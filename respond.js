// ─── DETECCIÓN DE DATOS EN RESPOND.IO ───────────────────────────────────────
//
// Se inyecta on-demand desde el panel con:
//   chrome.scripting.executeScript({ files: ['respond.js'] })
//
// El archivo es un IIFE que devuelve una promesa: Chrome espera la promesa y
// entrega el resultado al panel. En Node (tests) exporta las funciones puras
// por module.exports.
//
// Reglas de detección (ver AGENTS.md → "Detección desde respond.io"):
//
//   - Contact details: ID del chat, teléfono (DN de chat) y campo Producto.
//   - Composer: etiqueta del canal ("Reaperturas GOOGLE - to: …") → dropdown.
//   - Tags del contacto: sólo interesan "Reapertura" y "Prospección IA".
//   - Comentarios (burbujas naranjas, data-pw="comment-bubble"): se leen de
//     ABAJO hacia ARRIBA. El primero que matchea cada tipo gana (el más
//     reciente). Tipos: CURP, línea (correo), dirección, CAC y EID.
//
// El auto-scroll sube por el hilo para que la lista virtualizada renderice
// comentarios viejos. Al terminar restaura la posición del operador.

(function initRespondDetector() {
  'use strict';

  // ─── Selectores del DOM de respond.io ────────────────────────────────────
  // Verificados contra la app real. Si respond cambia el DOM, actualizar acá.
  var RESPOND_SELECTORS = {
    contactDrawer: '[data-pw="div-contact-drawer"]',
    contactToggle: '[data-pw="btn-toggle-contact-drawer"]',
    contactField: '[data-read-only-field-id]',
    phoneField: '[data-read-only-field-id="phone"]',
    contactName: '[data-pw="lbl-contact-name"]',
    tags: '[data-pendo="messages-add-tag"]',
    composer:
      '[data-pendo="messages-message-composer-channel-switcher"]',
    comments: '[data-pw="comment-bubble"]',
    threadScroll: '[data-pw="messages-thread-scroll"]',
  };

  // Qué comentarios necesita cada producto para que el auto-scroll pueda
  // dejar de subir. Si el producto no se conoce, se busca todo.
  var PRODUCT_COMMENT_NEEDS = {
    POS_ESIM: ['curp', 'linea', 'direccion', 'eid'],
    POS_CAC: ['curp', 'linea', 'direccion', 'cac'],
    LN_ESIM: ['curp', 'linea', 'direccion', 'eid'],
    LN_CAC: ['curp', 'linea', 'direccion', 'cac'],
    PRE_ESIM: ['curp', 'linea', 'eid'],
    PREPAGO: ['curp', 'linea', 'cac'],
    ADIC_CAC: ['curp', 'linea', 'cac'],
  };

  // ─── Regexes de los comentarios ──────────────────────────────────────────
  var RESPOND_EMAIL_RE = /[^\s@]+@[^\s@]+\.[A-Za-z]{2,}/;
  var RESPOND_CURP_TOKEN_RE = /[A-Z]{4}\d{6}[A-Z]{6}[A-Z0-9]{2}/i;
  var RESPOND_DATE_RE = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/;
  // CP de 4-5 dígitos; tolera un punto/coma final ("12345,").
  var RESPOND_CP_RE = /^(\d{4,5})[.,]?$/;
  var RESPOND_CP_LABELED_RE = /^(?:cp|c\.p\.)\s*[:\-]?\s*(\d{4,5})[.,]?$/i;
  var RESPOND_EID_RE = /^(?:EID\s*[:\-]?\s*)?(\d{5})$/i;
  var RESPOND_NAME_CHARS_RE = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/;
  // Vigencia del NIP ("09-12-26", "09/12/26", "09-12-2026"). Se ignora: no
  // viaja al panel, pero no puede hacer que el comentario deje de ser de línea.
  var RESPOND_VALIDITY_RE = /^\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?$/;
  // Palabras que acompañan al NIP en el comentario ("NIP: 5821 al 09-12-26").
  // Se comparan ya normalizadas (sin acentos ni mayúsculas).
  var RESPOND_NIP_WORD_RE =
    /^(?:nip|npi|al|es|vigencia|vence|vencimiento|valido|hasta|el|del|de|fecha)$/;

  // ─── Utilidades ──────────────────────────────────────────────────────────

  // Normaliza una etiqueta: sin acentos, minúsculas y espacios colapsados.
  // Mismo criterio que normalizeLabel/normalizeTagLabel del panel.
  function normalizeLabel(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Normaliza el teléfono del chat. El DN siempre trae lada (+xx): si viene
  // con "+", esa lada es la que manda y NO se pasa a +52 (+19052439316 se
  // queda completo). La excepción es +521, el "1" legado de WhatsApp en
  // México. Sin "+", 10 dígitos se completan con +52. Misma regla que
  // formatDnChat() de parser.js.
  function normalizeChatDn(raw) {
    var trimmed = String(raw || '').trim();
    var digits = trimmed.replace(/\D/g, '');
    if (!digits) return '';

    var hasPlus = trimmed.charAt(0) === '+';
    var mexicanLada = digits.indexOf('52') === 0;
    // Lada extranjera explícita (o un número largo sin "+"): se respeta entera.
    if (!mexicanLada && (hasPlus || digits.length > 10)) return '+' + digits;

    // WhatsApp mexicano legado: 521 + 10 dígitos → 52 + 10 dígitos.
    if (digits.indexOf('521') === 0 && digits.length > 12) {
      digits = '52' + digits.slice(3);
    } else if (digits.indexOf('52') === 0 && digits.length > 12) {
      digits = digits.slice(0, 2) + digits.slice(3);
    }
    // La lada 52 ya viene en el número: no se vuelve a anteponer.
    if (mexicanLada) return '+' + digits;
    return '+52' + digits;
  }

  // Dígitos de una línea, sin prefijo de país. Es la misma idea que
  // cleanPhone() de parser.js, pero tolera el "1" extra de WhatsApp.
  function digitsFromLine(line) {
    var digits = String(line || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.indexOf('521') === 0 && digits.length > 12) {
      digits = '52' + digits.slice(3);
    }
    if (digits.indexOf('52') === 0 && digits.length > 10) {
      digits = digits.slice(2);
    }
    if (digits.length === 11 && digits.charAt(0) === '1') {
      digits = digits.slice(1);
    }
    return digits;
  }

  // Fecha dd/mm, dd/mm/yy o dd/mm/yyyy con día y mes válidos.
  function looksLikeDate(line) {
    var match = String(line || '').trim().match(RESPOND_DATE_RE);
    if (!match) return false;
    var day = Number(match[1]);
    var month = Number(match[2]);
    return day >= 1 && day <= 31 && month >= 1 && month <= 12;
  }

  // Vigencia del NIP con guion o barra ("09-12-26"). Es un dato del
  // comentario, no de la línea: se descarta al armar el textarea.
  function looksLikeValidityDate(token) {
    return RESPOND_VALIDITY_RE.test(String(token || '').trim());
  }

  // Un token con la puntuación del borde ("NIP:", "5821,") → sin puntuación.
  function stripLineToken(token) {
    return String(token || '')
      .replace(/^[\s.,;:()\-]+/, '')
      .replace(/[\s.,;:()\-]+$/, '');
  }

  // Comentario que es SÓLO datos de línea (sin correo): el cliente contesta
  // el NIP con su vigencia ("5821 AL 09-12-26") o pasa DNs sueltos. Antes
  // sólo se detectaba la línea si traía correo, así que el NIP se perdía.
  //
  // Se aceptan únicamente 4 dígitos (NIP), 8-15 dígitos (DN), la vigencia y
  // las palabras que acompañan al NIP. Cualquier otro token (texto, etiquetas
  // de dirección, CURP) descarta el comentario completo: así "Si pero aqui
  // dimos mucha vuelta" o "La nip esta vencida" siguen sin matchear.
  function detectLineaOnly(text) {
    var tokens = String(text || '')
      .split(/[\s,;()]+/)
      .map(stripLineToken)
      .filter(Boolean);
    if (!tokens.length) return '';

    var values = [];
    for (var i = 0; i < tokens.length; i += 1) {
      var token = tokens[i];

      if (/^\d{4}$/.test(token)) {
        values.push(token);
        continue;
      }
      if (/^\d{8,15}$/.test(token)) {
        values.push(token);
        continue;
      }
      if (looksLikeValidityDate(token)) continue;

      var word = normalizeLabel(token.replace(/\./g, ''));
      if (RESPOND_NIP_WORD_RE.test(word)) continue;
      return '';
    }

    return values.join('\n');
  }

  // Partes de un bloque de línea, para poder combinar comentarios distintos:
  // el cliente suele mandar el NIP en un mensaje y el correo/DN en otro.
  function lineaParts(text) {
    var parts = { emails: [], nips: [], phones: [] };

    String(text || '')
      .split('\n')
      .map(function (line) { return line.trim(); })
      .filter(Boolean)
      .forEach(function (line) {
        if (line.indexOf('@') !== -1) {
          var email = line.match(RESPOND_EMAIL_RE);
          if (email) parts.emails.push(email[0].toLowerCase());
          return;
        }

        // Línea sin letras ("5512345678", "55 1234 5678"): se limpia entera,
        // así un DN con espacios no se parte en pedazos.
        if (!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(line)) {
          var digits = digitsFromLine(line);
          if (/^\d{4}$/.test(digits)) parts.nips.push(digits);
          else if (/^\d{8,15}$/.test(digits)) parts.phones.push(digits);
          return;
        }

        // Con etiquetas ("NIP: 5821 al 09-12-26") se toman los tokens
        // numéricos; la vigencia y las palabras se descartan.
        line
          .split(/\s+/)
          .map(stripLineToken)
          .filter(Boolean)
          .forEach(function (token) {
            if (/^\d{4}$/.test(token)) parts.nips.push(token);
            else if (/^\d{8,15}$/.test(token)) parts.phones.push(token);
          });
      });

    return parts;
  }

  // Combina dos bloques de línea de comentarios distintos. `current` viene
  // del comentario más reciente y manda: del más viejo (`incoming`) sólo se
  // completan los datos que al nuevo le faltan (por ejemplo el correo si el
  // comentario nuevo sólo traía el NIP). Así se suma sin pisar.
  function mergeLineaData(current, incoming) {
    var cur = lineaParts(current);
    var inc = lineaParts(incoming);

    var phones = cur.phones.length ? cur.phones : inc.phones;
    var nips = cur.nips.length ? cur.nips : inc.nips;
    var emails = cur.emails.length ? cur.emails : inc.emails;

    // Se rearma en el orden que espera el parser: DNs, NIP y correo.
    return phones
      .concat(nips.slice(0, 1))
      .concat(emails.slice(0, 1))
      .join('\n');
  }

  // Plan a partir del texto del campo Producto de respond.
  //
  //   "porta pro 13 esim"      -> "13"
  //   "p 13 s"                 -> "13"
  //   "porta pro ilimitado"    -> "ilimitado"
  //   "p 13 ilimitado"         -> "13"
  //   "porta prepago"          -> "Prepago"
  //
  // El panel normaliza el resultado con normalizePlan(): "13" se convierte
  // en "PLAN PRO 13 ILIMITADO".
  function extractPlanFromProduct(text) {
    var normalized = normalizeLabel(text);
    if (!normalized) return '';
    if (/\bprepago\b/.test(normalized)) return 'Prepago';

    var numberMatch = normalized.match(/(?:^|\D)(\d{1,2})(?!\d)/);
    var number = numberMatch ? numberMatch[1] : '';
    // "ilimitado", "ilim" o la abreviatura "i" como palabra suelta.
    var unlimited = /\bilimitad[oa]?\b|\bilim\b|\bi\b/.test(normalized);

    if (unlimited) {
      if (!number) return 'ilimitado';
      // 13 ya es ILIMITADO en el catálogo del form.
      if (number === '13') return '13';
      return 'pro ' + number + ' ilimitado';
    }

    return number;
  }

  // ─── Clasificación de comentarios ────────────────────────────────────────

  // Bloque CAC: nombre + CP + fecha. La fecha es la señal que lo distingue
  // de una dirección. Soporta tanto "CAC / 12345 / 01/01/2026" como
  // "CAC / Calle … Cp: 12345 / 01/01/2026".
  function detectCacBlock(lines) {
    if (!lines || lines.length < 3) return null;

    // Se normalizan las etiquetas de dirección ("Calle:", "CP:", etc.) antes
    // de buscar el CP y el nombre.
    var normalizedLines = lines.map(normalizeAddressLine);

    var dateIndex = -1;
    for (var i = normalizedLines.length - 1; i >= 1; i -= 1) {
      if (looksLikeDate(normalizedLines[i])) {
        dateIndex = i;
        break;
      }
    }
    if (dateIndex < 1) return null;

    var cp = '';
    var cpIndex = -1;
    for (var j = dateIndex - 1; j >= 0; j -= 1) {
      var cpLineMatch = normalizedLines[j].match(RESPOND_CP_RE);
      if (cpLineMatch) {
        cp = cpLineMatch[1];
        cpIndex = j;
        break;
      }
      var cpMatch = normalizedLines[j].match(/(?:^|\D)(\d{4,5})[.,]?\s*$/);
      if (cpMatch) {
        cp = cpMatch[1];
        cpIndex = j;
        break;
      }
    }
    if (!cp || cpIndex < 1) return null;

    var name = normalizedLines
      .slice(0, cpIndex)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!RESPOND_NAME_CHARS_RE.test(name)) return null;

    return {
      name: name,
      cp: cp,
      date: normalizedLines[dateIndex],
      text: [name, cp, normalizedLines[dateIndex]].join('\n'),
    };
  }

  // "ext 1" / "int 27" → "1" / "27". El parser de dirección asigna por
  // posición, así que el número tiene que ir limpio (sin la etiqueta).
  function normalizeAddressLine(line) {
    var value = String(line).trim();

    // "Calle: marte" / "Colonia: copada" → se saca la etiqueta. Sin dos
    // puntos no se toca: "Calle 5 de Mayo" es un nombre válido.
    value = value
      .replace(/^(?:calle|colonia|col\.?)\s*[:\-]\s*/i, '')
      .trim();

    // "CP: 12345" / "C.P. 12345" → "12345".
    var labeledCp = value.match(RESPOND_CP_LABELED_RE);
    if (labeledCp) return labeledCp[1];

    var ext = value.match(
      /^(?:no\.?\s*)?(?:n[uú]m(?:ero)?\.?\s*)?ext(?:erior)?\.?\s*[:\-]?\s*(\d+[A-Za-z]?)$/i,
    );
    if (ext) return ext[1];
    var interior = value.match(
      /^(?:no\.?\s*)?(?:n[uú]m(?:ero)?\.?\s*)?int(?:erior)?\.?\s*[:\-]?\s*(\d+[A-Za-z]?)$/i,
    );
    if (interior) return interior[1];
    return value;
  }

  // Dirección: calle + CP (4 o 5 dígitos) + colonia, opcionalmente con
  // número exterior/interior en el medio. Sin fecha y sin correo (esas son
  // las señales de CAC y de línea respectivamente).
  function detectDireccionBlock(lines) {
    if (!lines || lines.length < 3) return null;
    if (lines.some(looksLikeDate)) return null;
    if (lines.some(function (line) { return line.indexOf('@') !== -1; })) {
      return null;
    }

    var normalizedLines = lines.map(normalizeAddressLine);
    var cpIndex = -1;
    var cpValue = '';
    for (var i = 1; i < normalizedLines.length - 1; i += 1) {
      var cpMatch = normalizedLines[i].match(RESPOND_CP_RE);
      if (cpMatch) {
        cpIndex = i;
        cpValue = cpMatch[1];
        break;
      }
    }
    if (cpIndex < 0) return null;

    var before = normalizedLines.slice(0, cpIndex).join(' ');
    var after = normalizedLines.slice(cpIndex + 1).join(' ');
    if (!RESPOND_NAME_CHARS_RE.test(before)) return null;
    if (!RESPOND_NAME_CHARS_RE.test(after)) return null;

    // El CP va limpio al textarea del parser (sin punto/coma final).
    normalizedLines[cpIndex] = cpValue;
    return { text: normalizedLines.join('\n') };
  }

  // Detecta qué tipo(s) de dato es un comentario. Devuelve null si no es
  // ninguno (comentarios normales, notas, etc.).
  function classifyComment(text) {
    var raw = String(text || '')
      .replace(/\r\n?/g, '\n')
      .replace(/\u00a0/g, ' ')
      .trim();
    if (!raw) return null;

    var lines = raw
      .split('\n')
      .map(function (line) { return line.trim(); })
      .filter(Boolean);
    if (!lines.length) return null;

    var found = {};

    // CURP: la palabra CURP + un token con formato de CURP o las etiquetas
    // del bloque de identidad. Se guarda el bloque entero: el parser del
    // panel sabe leerlo.
    if (
      /\bCURP\b/i.test(raw) &&
      (RESPOND_CURP_TOKEN_RE.test(raw) ||
        /nombre\s*\(?s?\)?\s*:/i.test(raw))
    ) {
      found.curp = raw;
    }

    // EID: un único dato de 5 dígitos. Se acepta "EID: 12345" por si el
    // operador lo pegó con etiqueta (normalmente va solo).
    if (lines.length === 1) {
      var eidMatch = lines[0].match(RESPOND_EID_RE);
      if (eidMatch) found.eid = eidMatch[1];
    }

    // Datos de línea: el correo es la señal inequívoca. A partir de ahí se
    // extraen los DNs (10 dígitos, en orden) y el NIP (4 dígitos).
    if (RESPOND_EMAIL_RE.test(raw)) {
      var emailMatch = raw.match(RESPOND_EMAIL_RE);
      var email = emailMatch ? emailMatch[0].toLowerCase() : '';
      var values = [];
      var phoneCount = 0;
      var nipUsed = false;
      var emailUsed = false;

      lines.forEach(function (line) {
        if (line.indexOf('@') !== -1) {
          if (!emailUsed && email) {
            values.push(email);
            emailUsed = true;
          }
          return;
        }
        if (looksLikeDate(line)) return;

        var digits = digitsFromLine(line);
        if (/^\d{10}$/.test(digits)) {
          // El parser usa los dos primeros teléfonos; el resto se descarta.
          if (phoneCount < 2) {
            values.push(digits);
            phoneCount += 1;
          }
          return;
        }
        if (/^\d{4}$/.test(digits)) {
          if (!nipUsed) {
            values.push(digits);
            nipUsed = true;
          }
          return;
        }

        // Texto suelto: se descarta. En adición el nombre del titular sale
        // del bloque de CURP, no de la línea, así que no hay que arrastrar
        // nombres al textarea de datos de línea.
      });

      if (email) found.linea = values.join('\n');
    } else {
      // Sin correo: puede ser un comentario de NIP + vigencia
      // ("5821 AL 09-12-26") o DNs sueltos. Se suma como datos de línea; el
      // correo se completa desde otro comentario (mergeLineaData).
      var lineaOnly = detectLineaOnly(raw);
      if (lineaOnly) found.linea = lineaOnly;
    }

    // CAC: nombre + CP + fecha.
    var cac = detectCacBlock(lines);
    if (cac) found.cac = cac.text;

    // Dirección: calle + CP + colonia. Se excluye si ya matcheó CAC.
    if (!cac) {
      var direccion = detectDireccionBlock(lines);
      if (direccion) found.direccion = direccion.text;
    }

    return Object.keys(found).length ? found : null;
  }

  // Acumula los comentarios en `found` sin pisar lo ya encontrado. Se
  // recorre de ABAJO hacia ARRIBA: el primer match de cada tipo es el más
  // reciente.
  function parseCommentsInto(found, texts) {
    var list = Array.isArray(texts) ? texts : [];
    var matches = [];

    for (var i = list.length - 1; i >= 0; i -= 1) {
      var classified = classifyComment(list[i]);
      if (!classified) continue;

      var types = Object.keys(classified);
      matches.push({ index: i, types: types });
      types.forEach(function (type) {
        if (!classified[type]) return;
        // Los datos de línea se reparten en varios comentarios (NIP en uno,
        // correo/DN en otro): se combinan en vez de pisarse.
        if (type === 'linea' && found.linea) {
          found.linea = mergeLineaData(found.linea, classified[type]);
          return;
        }
        if (!found[type]) found[type] = classified[type];
      });
    }

    return matches;
  }

  function emptyFound() {
    return { curp: '', linea: '', direccion: '', cac: '', eid: '' };
  }

  function parseComments(texts) {
    var found = emptyFound();
    var matches = parseCommentsInto(found, texts);
    return { found: found, matches: matches };
  }

  // ¿Ya tenemos lo que el producto necesita? Si no se conoce el producto,
  // se exige CURP + línea + dirección + (CAC o EID).
  //
  // La línea cuenta como completa recién cuando hay correo: un comentario con
  // sólo el NIP también se detecta como línea, pero el correo puede estar en
  // otro comentario más viejo y hay que seguir subiendo por el hilo.
  function isLineaComplete(value) {
    return !!value && String(value).indexOf('@') !== -1;
  }

  function isTargetMet(found, productKey) {
    var needs = PRODUCT_COMMENT_NEEDS[productKey];
    var lineaOk = isLineaComplete(found.linea);

    if (!needs) {
      return !!(
        lineaOk &&
        found.curp &&
        found.direccion &&
        (found.eid || found.cac)
      );
    }
    if (needs.indexOf('linea') !== -1 && !lineaOk) return false;

    return needs.every(function (key) { return !!found[key]; });
  }

  // ─── Lectura del DOM ─────────────────────────────────────────────────────

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  async function waitFor(predicate, timeoutMs) {
    var start = Date.now();
    var wait = 30;
    while (Date.now() - start < timeoutMs) {
      if (predicate()) return true;
      await sleep(wait);
      wait = Math.min(200, wait + 30);
    }
    return !!predicate();
  }

  function elementText(el) {
    if (!el) return '';
    return (el.innerText || el.textContent || '')
      .replace(/\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Etiqueta y valor de un bloque de campo de Contact details.
  //
  // NO alcanza con leer block.innerText y cortar por salto de línea: según el
  // layout, el navegador puede devolver "🛒Producto nueva 20 eSIM" en una sola
  // línea y entonces el valor queda vacío. Se leen las dos piezas por su
  // estructura real:
  //   - etiqueta: [class*="txt-caption"]
  //   - valor:    [class*="txt-body"] que NO esté dentro de la etiqueta
  // Los campos vacíos muestran "Add <etiqueta>".
  //
  // OJO: cuando respond muestra el campo en modo edición (Vuetify), el valor
  // NO está en ningún `txt-body`: vive en el `<input>` (o `<textarea>`) del
  // bloque, con `value="nueva 11 eSIM"`. Para esos casos está
  // fieldInputValue().
  function fieldLines(block) {
    if (!block) return { caption: '', value: '', lines: [] };

    // Fallback posicional (layout viejo o test): primera línea = etiqueta.
    var raw = (block.innerText || block.textContent) || '';
    var lines = raw
      .replace(/\u00a0/g, ' ')
      .split('\n')
      .map(function (line) { return line.trim(); })
      .filter(Boolean);
    var legacyCaption = lines.length ? lines[0] : '';
    var legacyValue = lines
      .slice(1)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    var captionEl = block.querySelector
      ? block.querySelector('[class*="txt-caption"]')
      : null;
    var caption = elementText(captionEl) || legacyCaption;

    var value = '';
    var bodyEls = block.querySelectorAll
      ? block.querySelectorAll('[class*="txt-body"]')
      : [];
    Array.prototype.forEach.call(bodyEls, function (el) {
      if (captionEl && captionEl.contains && captionEl.contains(el)) return;
      var text = elementText(el);
      if (text) value = text;
    });

    // Si la estructura no dio valor, se usa el fallback posicional.
    if (!value) value = legacyValue;

    if (!value || /^add\s/i.test(value)) value = '';
    return { caption: caption, value: value, lines: lines };
  }

  // Valor actual de un bloque cuando respond lo renderiza como input
  // (Vuetify, "modo edición"): el dato NO está en el texto, vive en
  // `input.value`. Fue el caso de Producto con "nueva 11 eSIM": el bloque
  // tenía el caption y el `<input>` con el valor, y ningún `txt-body`.
  function fieldInputValue(block) {
    if (!block || !block.querySelector) return '';

    var field = block.querySelector('input, textarea');
    if (!field) return '';

    var value = field.value;
    if (value === undefined || value === null) {
      value = field.getAttribute ? field.getAttribute('value') : '';
    }
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function readChatIdFromUrl(href) {
    var match = String(href || '').match(/\/inbox\/(\d{6,12})(?:[/?#]|$)/);
    return match ? match[1] : '';
  }

  function readContactName(doc) {
    var el = doc.querySelector(RESPOND_SELECTORS.contactName);
    return el ? (el.innerText || el.textContent || '').trim() : '';
  }

  function readContactDetails(doc) {
    var drawer = doc.querySelector(RESPOND_SELECTORS.contactDrawer);
    if (!drawer) {
      return {
        ok: false,
        error:
          'No encontré "Contact details". Abrí un chat en respond.io y volvé a intentar.',
      };
    }

    var text = (drawer.innerText || drawer.textContent || '').replace(
      /\u00a0/g,
      ' ',
    );
    var idMatch =
      text.match(/\bID:\s*(\d{9})\b/) || text.match(/\bID:\s*(\d{6,12})\b/);
    var chatId = idMatch ? idMatch[1] : '';

    var blocks = drawer.querySelectorAll(RESPOND_SELECTORS.contactField);

    var phoneBlock = drawer.querySelector(RESPOND_SELECTORS.phoneField);
    if (!phoneBlock) {
      // Fallback si cambia el id: buscar el bloque por su etiqueta.
      Array.prototype.some.call(blocks, function (block) {
        if (/phone\s*number|tel[eé]fono/i.test(fieldLines(block).caption)) {
          phoneBlock = block;
          return true;
        }
        return false;
      });
    }
    var phoneInput = phoneBlock ? phoneBlock.querySelector('input') : null;
    var phoneRaw = phoneInput
      ? phoneInput.value || phoneInput.getAttribute('value') || ''
      : '';

    var productText = '';
    var productFound = false;
    Array.prototype.forEach.call(blocks, function (block) {
      var info = fieldLines(block);
      if (!/producto/i.test(info.caption)) return;
      // El bloque puede estar montado pero vacío ("Add Producto").
      productFound = true;
      var value = info.value || fieldInputValue(block);
      if (value) productText = value;
    });

    return {
      ok: true,
      chatId: chatId,
      chatDn: normalizeChatDn(phoneRaw),
      phoneRaw: phoneRaw,
      productText: productText,
      productFound: productFound,
    };
  }

  // Contact details se hidrata en dos tiempos: primero el ID/teléfono y
  // después los campos personalizados (Producto). Leer apenas existe el
  // drawer dejaba el plan vacío (y había que recargar respond para que lo
  // tomara). Se reintenta hasta que Producto tenga valor; si el bloque ya
  // está montado y vacío, no se espera el timeout completo.
  async function readContactDetailsSettled(doc, timeoutMs) {
    var details = readContactDetails(doc);
    if (!details.ok || details.productText) return details;

    var started = Date.now();
    var graceMs = 250;
    var settled = details;

    await waitFor(function () {
      var next = readContactDetails(doc);
      if (next.ok) settled = next;
      if (settled.productText) return true;
      return !!(settled.productFound && Date.now() - started >= graceMs);
    }, timeoutMs);

    return settled;
  }

  function readTags(doc) {
    var container = doc.querySelector(RESPOND_SELECTORS.tags);
    if (!container) return { found: false, tags: [] };

    var tags = [];
    var chips = container.querySelectorAll('.v-chip');
    Array.prototype.forEach.call(chips, function (chip) {
      // El texto del chip vive en el primer span del contenido; el botón de
      // cerrar es un icono y no debe contaminar la etiqueta.
      var labelEl = chip.querySelector('.v-chip__content span') || chip;
      var text = (labelEl.innerText || labelEl.textContent || '')
        .replace(/\s+/g, ' ')
        .replace(/[×✕✖]\s*$/, '')
        .trim();
      if (text) tags.push(text);
    });

    return { found: true, tags: tags };
  }

  function readChannelTag(doc) {
    // CANAL del composer ("Reaperturas GOOGLE - to: …"). Va al dropdown
    // "¿Línea telefónica a la que se comunica?" del form, no a las casillas.
    var composer = doc.querySelector(RESPOND_SELECTORS.composer);
    if (!composer) return '';

    var trigger =
      composer.querySelector('[role="combobox"]') ||
      composer.querySelector('button');
    var label = trigger ? trigger.getAttribute('label') || '' : '';
    if (!label && trigger) label = trigger.innerText || trigger.textContent || '';
    if (!label) label = composer.innerText || composer.textContent || '';

    label = String(label).replace(/\s+/g, ' ').trim();
    if (!label || /no channels selected|select a channel/i.test(label)) {
      return '';
    }

    // "Reaperturas GOOGLE - to: 5215586861648" → "Reaperturas GOOGLE"
    return label.split(/\s*[-–—]\s*to\s*:/i)[0].trim();
  }

  // ─── Correos recortados en los comentarios ───────────────────────────────
  //
  // respond recorta el texto visible de los correos largos y deja el recorte
  // EN EL DOM: `yesenia.ramos292302@gma…`. El <a> sí conserva el valor
  // completo en href/title (`mailto:…`). Leer sólo el texto perdía el correo
  // (o peor: `user@dominio.co…` matcheaba un TLD cortado como "dominio.co").
  var RESPOND_FULL_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/;

  function decodeEmailCandidate(value) {
    var candidate = String(value || '').trim();
    try {
      candidate = decodeURIComponent(candidate);
    } catch (e) {
      // Un % mal formado se deja como está; el regex de abajo lo descarta.
    }
    return candidate.replace(/\s+/g, '');
  }

  // Correo completo de un <a>. Devuelve '' si el enlace no apunta a un correo.
  function emailFromAnchor(anchor) {
    if (!anchor || !anchor.getAttribute) return '';

    var href = anchor.getAttribute('href') || '';
    var title = anchor.getAttribute('title') || '';
    var candidates = [];

    var hrefMailto = href.match(/^mailto:([^?#]+)/i);
    if (hrefMailto) candidates.push(hrefMailto[1]);

    var titleMailto = title.match(/^mailto:([^?#]+)/i);
    if (titleMailto) candidates.push(titleMailto[1]);
    else if (title) candidates.push(title);

    for (var i = 0; i < candidates.length; i += 1) {
      var email = decodeEmailCandidate(candidates[i]);
      if (RESPOND_FULL_EMAIL_RE.test(email)) return email;
    }
    return '';
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Reemplaza en el texto los correos recortados por el valor completo del
  // enlace. `fixes` son pares { visible, email }. Función pura: el DOM lo lee
  // collectEmailFixes().
  function expandTruncatedEmails(text, fixes) {
    var result = String(text || '');
    var list = Array.isArray(fixes) ? fixes : [];

    list.forEach(function (fix) {
      var email = decodeEmailCandidate(fix && fix.email);
      if (!RESPOND_FULL_EMAIL_RE.test(email)) return;

      // Si el texto ya trae el correo completo, el recorte era sólo visual.
      if (result.toLowerCase().indexOf(email.toLowerCase()) !== -1) return;

      var visible = String((fix && fix.visible) || '').trim();
      if (!visible || visible === email) return;

      // El recorte puede venir con "…" o con "..."; se toleran las dos.
      var variants = [escapeRegExp(visible)];
      var stripped = visible.replace(/(?:…|\.\.\.)$/, '');
      if (stripped && stripped !== visible) {
        variants.push(escapeRegExp(stripped) + '(?:…|\\.{3})');
      }

      for (var i = 0; i < variants.length; i += 1) {
        var regex = new RegExp(variants[i], 'i');
        if (regex.test(result)) {
          result = result.replace(regex, email);
          return;
        }
      }
    });

    return result;
  }

  // Pares { visible, email } de los enlaces de un comentario. Sólo se agregan
  // los que están recortados: si el texto visible ya es el correo completo no
  // hay nada que arreglar.
  function collectEmailFixes(bubble) {
    var fixes = [];
    if (!bubble || !bubble.querySelectorAll) return fixes;

    var anchors = bubble.querySelectorAll('a');
    Array.prototype.forEach.call(anchors, function (anchor) {
      var email = emailFromAnchor(anchor);
      if (!email) return;

      var visible = String(anchor.textContent || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!visible || visible === email) return;
      if (visible.toLowerCase().indexOf(email.toLowerCase()) !== -1) return;

      fixes.push({ visible: visible, email: email });
    });

    return fixes;
  }

  function commentText(bubble) {
    if (!bubble) return '';

    var text = bubble.innerText || '';
    if (!text.trim()) {
      // Fallback sin layout: convierte los <br> en saltos de línea.
      var clone = bubble.cloneNode(true);
      var doc = bubble.ownerDocument || globalThis.document;
      var brs = clone.querySelectorAll('br');
      Array.prototype.forEach.call(brs, function (br) {
        if (br.parentNode && doc && doc.createTextNode) {
          br.parentNode.replaceChild(doc.createTextNode('\n'), br);
        }
      });
      text = (clone.textContent || '').replace(/\u00a0/g, ' ');
    }

    // El correo completo sale del <a>, no del texto recortado.
    return expandTruncatedEmails(text, collectEmailFixes(bubble));
  }

  function getCommentBubbles(doc) {
    var thread =
      doc.querySelector(RESPOND_SELECTORS.threadScroll) || doc;
    return Array.prototype.slice.call(
      thread.querySelectorAll(RESPOND_SELECTORS.comments),
    );
  }

  function commentTexts(doc) {
    return getCommentBubbles(doc).map(commentText);
  }

  // Espera a que el hilo renderice comentarios nuevos después de un scroll.
  // La lista es virtualizada: los comentarios viejos no están en el DOM
  // hasta que se scrollea.
  async function waitForNewComments(doc, seen, timeoutMs) {
    var start = Date.now();
    var wait = 50;
    while (Date.now() - start < timeoutMs) {
      await sleep(wait);
      var texts = commentTexts(doc);
      var newTexts = texts.filter(function (text) {
        return !seen.has(text);
      });
      if (newTexts.length) return { texts: texts, newTexts: newTexts };
      wait = Math.min(200, wait + 50);
    }
    return { texts: commentTexts(doc), newTexts: [] };
  }

  // Lee los comentarios del DOM y, si falta algo, sube por el hilo hasta
  // encontrarlo (o hasta agotar el tope). Restaura la posición original.
  async function collectComments(doc, productKey) {
    var found = emptyFound();
    var scroller = doc.querySelector(RESPOND_SELECTORS.threadScroll);
    var originalTop = scroller ? scroller.scrollTop : 0;
    var atBottom = scroller
      ? originalTop + scroller.clientHeight >= scroller.scrollHeight - 40
      : true;

    // Si el operador estaba más arriba, primero bajamos al final: el
    // "último gana" tiene que ser sobre el comentario más nuevo de la
    // conversación, no sobre el último que se ve en pantalla.
    if (scroller && !atBottom) {
      scroller.scrollTop = scroller.scrollHeight;
      await sleep(250);
    }

    var texts = commentTexts(doc);
    var initialCount = texts.length;
    var matches = parseCommentsInto(found, texts);

    var scrolled = false;
    var steps = 0;
    var warnings = [];

    if (!scroller || isTargetMet(found, productKey)) {
      // Si nos habíamos movido al final, volvemos a la posición del operador.
      if (scroller && !atBottom) scroller.scrollTop = originalTop;
      return {
        found: found,
        matches: matches,
        initialCount: initialCount,
        scrolled: scrolled,
        steps: steps,
        warnings: warnings,
      };
    }

    var seen = new Set(texts);
    var idleAtTop = 0;
    var maxSteps = 18;
    var waitMs = 600;

    for (var step = 0; step < maxSteps; step += 1) {
      if (isTargetMet(found, productKey)) break;

      var before = scroller.scrollTop;
      var stepSize = Math.max(240, Math.floor(scroller.clientHeight * 0.85));
      scroller.scrollTop = Math.max(0, before - stepSize);
      scrolled = true;
      steps += 1;

      var batch = await waitForNewComments(doc, seen, waitMs);
      batch.texts.forEach(function (text) { seen.add(text); });
      if (batch.newTexts.length) {
        parseCommentsInto(found, batch.newTexts);
      }

      if (scroller.scrollTop <= 0 && batch.newTexts.length === 0) {
        idleAtTop += 1;
        if (idleAtTop >= 2) break;
      } else {
        idleAtTop = 0;
      }
    }

    // Volver a donde estaba el operador: si estaba abajo, al final del hilo;
    // si estaba leyendo algo, a su posición.
    if (atBottom) scroller.scrollTop = scroller.scrollHeight;
    else scroller.scrollTop = originalTop;

    if (!isTargetMet(found, productKey)) {
      warnings.push(
        'Subí por el hilo pero no aparecieron todos los comentarios. Scrolleá más arriba y volvé a detectar.',
      );
    }

    return {
      found: found,
      matches: matches,
      initialCount: initialCount,
      scrolled: scrolled,
      steps: steps,
      warnings: warnings,
    };
  }

  function countFound(found) {
    return Object.keys(found).filter(function (key) {
      return !!found[key];
    }).length;
  }

  // ─── Entry point inyectado ───────────────────────────────────────────────

  async function detectRespondData() {
    var doc = globalThis.document;
    if (!doc) return { ok: false, error: 'No hay documento para leer.' };

    // Si Contact details está cerrado, se abre para poder leer ID/teléfono.
    if (!doc.querySelector(RESPOND_SELECTORS.contactDrawer)) {
      var toggle = doc.querySelector(RESPOND_SELECTORS.contactToggle);
      if (toggle && toggle.click) {
        toggle.click();
        await waitFor(function () {
          return !!doc.querySelector(RESPOND_SELECTORS.contactDrawer);
        }, 900);
      }
    }

    var contact = await readContactDetailsSettled(doc, 900);
    if (!contact.ok) return { ok: false, error: contact.error };

    var tags = readTags(doc);
    var channelTag = readChannelTag(doc);
    var productKey =
      (globalThis && globalThis.__ffRespondProduct) || '';

    var commentResult = await collectComments(doc, productKey);

    // El drawer puede terminar de renderizar mientras se recorre el hilo.
    // Se completa con lo último leído (no se pisa con vacíos).
    var refreshed = readContactDetails(doc);
    if (refreshed.ok) {
      contact.chatId = refreshed.chatId || contact.chatId;
      contact.chatDn = refreshed.chatDn || contact.chatDn;
      contact.productText = refreshed.productText || contact.productText;
    }

    var chatId =
      contact.chatId ||
      readChatIdFromUrl(globalThis.location && globalThis.location.href);

    var data = {
      chatId: chatId,
      chatDn: contact.chatDn,
      plan: extractPlanFromProduct(contact.productText),
      productText: contact.productText,
      tags: tags.tags,
      tagsFound: tags.found,
      channelTag: channelTag,
      curp: commentResult.found.curp,
      linea: commentResult.found.linea,
      direccion: commentResult.found.direccion,
      cac: commentResult.found.cac,
      eid: commentResult.found.eid,
    };

    var missing = [];
    if (!data.chatId) missing.push('chatId');
    if (!data.chatDn) missing.push('dnChat');
    if (!data.plan) missing.push('plan');
    if (!data.curp) missing.push('curp');
    if (!data.linea) missing.push('linea');
    if (!data.direccion) missing.push('direccion');
    if (!data.cac && !data.eid) missing.push('cacEid');

    var warnings = commentResult.warnings.slice();
    if (!tags.found) {
      warnings.push('No encontré la sección de tags del contacto.');
    }
    if (!channelTag) {
      warnings.push('No encontré el canal del compositor (dropdown de canal).');
    }

    try {
      delete globalThis.__ffRespondProduct;
    } catch (e) {
      globalThis.__ffRespondProduct = '';
    }

    return {
      ok: true,
      data: data,
      meta: {
        contactName: readContactName(doc),
        productText: contact.productText,
        commentsFound: countFound(commentResult.found),
        commentsScanned: commentResult.initialCount,
        scrolled: commentResult.scrolled,
        scrollSteps: commentResult.steps,
        tagsFound: tags.found,
        missing: missing,
        warnings: warnings,
      },
    };
  }

  // ─── API para tests / conditional export ─────────────────────────────────
  var api = {
    RESPOND_SELECTORS,
    PRODUCT_COMMENT_NEEDS,
    normalizeLabel,
    normalizeChatDn,
    digitsFromLine,
    looksLikeDate,
    looksLikeValidityDate,
    detectLineaOnly,
    lineaParts,
    mergeLineaData,
    extractPlanFromProduct,
    detectCacBlock,
    detectDireccionBlock,
    classifyComment,
    emailFromAnchor,
    expandTruncatedEmails,
    collectEmailFixes,
    commentText,
    parseComments,
    parseCommentsInto,
    isTargetMet,
    emptyFound,
    readChatIdFromUrl,
    fieldLines,
    fieldInputValue,
    readContactDetails,
    readContactDetailsSettled,
    detectRespondData,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return api;
  }

  // En Node sin module (ESM) no se intenta tocar el DOM.
  if (typeof document === 'undefined') return api;

  return detectRespondData();
})();
