// ─── REGISTRO DE VENTA EN GOOGLE SHEET ───────────────────────────────────────
//
// El botón "Añadir al Sheet" agrega una fila (Día | ID | Hora | Venta) al final
// de la hoja abierta. Google Sheets no tiene inputs como el Google Form (las
// celdas se dibujan en canvas), así que la escritura NO se hace por DOM: el
// panel le hace un POST a un Apps Script Web App publicado una sola vez en el
// spreadsheet (ver apps-script/appendRow.gs).
//
// Este archivo es lógica PURA (sin DOM) para poder probarla desde
// tests/sheets.test.js. El glue de UI vive en popup.js.
//
// Partes del link:
//   https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit?gid=<GID>#gid=<GID>
//   - SPREADSHEET_ID identifica el archivo. Es lo único que se restringe: la
//     feature no escribe en ningún otro spreadsheet.
//   - GID identifica la PESTAÑA (hoja) adentro del archivo. No se restringe:
//     puede ser cualquiera, y es lo que le dice al script a qué hoja agregar.

const SHEET_SPREADSHEET_ID = '1dtzZmKcgNLIf-8V8A8YgMyMtEpS1T4EdFPfttl3HHI0';

// ⚠ PEGAR ACÁ la URL del Web App publicada (la que termina en /exec).
// Ejemplo: 'https://script.google.com/macros/s/AKfy.../exec'
// No hay UI de configuración: se pega una sola vez en este archivo.
const SHEET_WEBAPP_URL = '';

// Columna "Venta": prepago → "pre", pospago → "pos".
// Es una tabla explícita (y no un if por producto) para que agregar un producto
// obligue a decidir su valor acá.
const SHEET_VENTA_BY_PRODUCT = {
  POS_ESIM: 'pos',
  POS_CAC: 'pos',
  LN_ESIM: 'pos',
  LN_CAC: 'pos',
  ADIC_CAC: 'pos',
  PRE_ESIM: 'pre',
  PREPAGO: 'pre',
};

// ─── Utilidades ─────────────────────────────────────────────────────────────

function sheetPad2(value) {
  return String(value).padStart(2, '0');
}

function sheetVentaFor(productKey) {
  return SHEET_VENTA_BY_PRODUCT[productKey] || '';
}

// ─── Fila a escribir ────────────────────────────────────────────────────────

// Arma el contenido de la fila. `now` se inyecta para que el test no dependa
// del reloj (mismo enfoque que la FVC del helper).
function buildSheetRow({ productKey, chatId, now = new Date() } = {}) {
  const date = now instanceof Date ? now : new Date(now);
  return {
    dia: `${sheetPad2(date.getDate())}/${sheetPad2(date.getMonth() + 1)}`,
    id: String(chatId === undefined || chatId === null ? '' : chatId).trim(),
    hora: `${sheetPad2(date.getHours())}:${sheetPad2(date.getMinutes())}`,
    venta: sheetVentaFor(productKey),
  };
}

// ─── URL del spreadsheet ────────────────────────────────────────────────────

// Acepta /spreadsheets/d/ID/edit, /spreadsheets/u/1/d/ID/edit, con o sin
// ?gid= / #gid=. El segmento después del ID (edit, preview, etc.) y el gid
// son estado de la vista: no identifican el archivo.
const SHEET_SPREADSHEET_URL_RE =
  /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)(?:[/?#]|$)/;

function sheetSpreadsheetIdFromUrl(url) {
  const match = SHEET_SPREADSHEET_URL_RE.exec(String(url || ''));
  return match ? match[1] : '';
}

// ¿La pestaña activa es el spreadsheet habilitado (cualquier hoja/gid)?
function isTargetSheetUrl(url) {
  return sheetSpreadsheetIdFromUrl(url) === SHEET_SPREADSHEET_ID;
}

// gid = la pestaña abierta. Puede venir en el query (?gid=) o en el hash
// (#gid=). Si no viene, se devuelve '' y el script usa la primera hoja.
function gidFromSheetUrl(url) {
  const match = /[#?&]gid=(\d+)/.exec(String(url || ''));
  return match ? match[1] : '';
}

// ─── Validación de la URL del Web App ───────────────────────────────────────

// La URL que se copia al implementar el script: .../macros/s/<id>/exec
const SHEET_WEBAPP_URL_RE =
  /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;

function isSheetWebAppUrl(value) {
  return SHEET_WEBAPP_URL_RE.test(String(value || ''));
}

// ─── Decisión completa (testeable sin DOM) ──────────────────────────────────

// Devuelve { ok: true, payload } o { ok: false, error } con el motivo.
// El orden importa: primero la pestaña (es la restricción de la feature),
// después los datos que sí puede corregir el operador.
function resolveSheetEntry({ tabUrl, productKey, chatId, now } = {}) {
  if (!isTargetSheetUrl(tabUrl)) {
    return {
      ok: false,
      error: 'Abrí el Google Sheet habilitado en la pestaña activa.',
    };
  }

  const row = buildSheetRow({ productKey, chatId, now });

  if (!row.id) {
    return { ok: false, error: 'Falta el ID del chat.' };
  }
  if (!row.venta) {
    return { ok: false, error: 'Elegí un producto (pre o pos).' };
  }

  return {
    ok: true,
    payload: {
      gid: gidFromSheetUrl(tabUrl),
      dia: row.dia,
      id: row.id,
      hora: row.hora,
      venta: row.venta,
    },
  };
}

// ─── POST al Apps Script ────────────────────────────────────────────────────

// Content-Type text/plain a propósito: con application/json el navegador
// dispara un preflight OPTIONS que Apps Script no responde. El script parsea
// el JSON de e.postData.contents igual.
//
// Nunca lanza: devuelve { ok, hoja?, error? } para que la UI muestre el
// resultado real del Sheet.
async function postSheetRow(webAppUrl, payload, fetchImpl = fetch) {
  let response;
  try {
    response = await fetchImpl(webAppUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });
  } catch (err) {
    return {
      ok: false,
      error: 'No se pudo conectar con el Sheet. Revisá la URL del script.',
    };
  }

  if (!response.ok) {
    return { ok: false, error: `El script respondió HTTP ${response.status}.` };
  }

  const text = await response.text().catch(() => '');
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (err) {
    data = null;
  }

  if (data && data.ok) {
    return { ok: true, hoja: data.hoja || '' };
  }
  return {
    ok: false,
    error: (data && data.error) || 'El script respondió algo inesperado.',
  };
}

// Conditional exports for Node.js / CJS testing (browser-safe, no behavior change).
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SHEET_SPREADSHEET_ID,
    SHEET_WEBAPP_URL,
    SHEET_VENTA_BY_PRODUCT,
    sheetVentaFor,
    buildSheetRow,
    sheetSpreadsheetIdFromUrl,
    isTargetSheetUrl,
    gidFromSheetUrl,
    isSheetWebAppUrl,
    resolveSheetEntry,
    postSheetRow,
  };
}
