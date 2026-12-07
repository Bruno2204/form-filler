import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

// respond.js es un script clásico (IIFE + module.exports) que se inyecta en
// respond.io. En Node se carga como CJS para probar la lógica pura.
const require = createRequire(import.meta.url);
const respond = require('../respond.js');

const {
  normalizeChatDn,
  normalizeLabel,
  extractPlanFromProduct,
  classifyComment,
  detectLineaOnly,
  mergeLineaData,
  commentText,
  collectEmailFixes,
  emailFromAnchor,
  expandTruncatedEmails,
  parseComments,
  isTargetMet,
  readChatIdFromUrl,
  fieldLines,
  detectRespondData,
  PRODUCT_COMMENT_NEEDS,
} = respond;

const CURP_COMMENT = `CURP: AOGN990212MMCRRN08
Nombre(s): NANCY PAOLA
Primer apellido: ARROYO
Segundo apellido: GUERRERO
Sexo: MUJER
Fecha de nacimiento: 12/02/1999
Nacionalidad: MEXICO
Entidad de nacimiento: MEXICO`;

describe('normalizeChatDn', () => {
  it('deja +52 + 10 dígitos', () => {
    expect(normalizeChatDn('+525586861648')).toBe('+525586861648');
  });

  it('quita el 1 extra que agrega WhatsApp', () => {
    expect(normalizeChatDn('5215586861648')).toBe('+525586861648');
  });

  it('agrega +52 a un número de 10 dígitos', () => {
    expect(normalizeChatDn('5586861648')).toBe('+525586861648');
  });

  it('acepta un número con espacios', () => {
    expect(normalizeChatDn('+52 55 8686 1648')).toBe('+525586861648');
  });

  it('devuelve vacío si no hay dígitos', () => {
    expect(normalizeChatDn('')).toBe('');
  });

  it('NO pasa a +52 un DN que no es mexicano', () => {
    expect(normalizeChatDn('+1 905-243-9316')).toBe('+19052439316');
    expect(normalizeChatDn('19052439316')).toBe('+19052439316');
    expect(normalizeChatDn('+57 300 123 4567')).toBe('+573001234567');
  });

  it('respeta el "+52" que ya viene (no lo duplica)', () => {
    expect(normalizeChatDn('+5212345678')).toBe('+5212345678');
  });
});

describe('extractPlanFromProduct', () => {
  it.each([
    ['porta pro 13 esim', '13'],
    ['p 13 s', '13'],
    ['p 13', '13'],
    ['porta pro 20 cac', '20'],
    ['nueva 20 eSIM', '20'],
    ['linea nueva pro 30', '30'],
    ['porta pro ilimitado', 'ilimitado'],
    ['p ilim', 'ilimitado'],
    ['p i', 'ilimitado'],
    ['p 13 i', '13'],
    ['porta pro 13 ilimitado', '13'],
    ['porta prepago', 'Prepago'],
  ])('%s → %s', (text, expected) => {
    expect(extractPlanFromProduct(text)).toBe(expected);
  });

  it('devuelve vacío si el producto no tiene plan', () => {
    expect(extractPlanFromProduct('linea nueva esim')).toBe('');
    expect(extractPlanFromProduct('')).toBe('');
  });
});

describe('fieldLines (Contact details)', () => {
  function makeBlock(rawText, captionText, valueText) {
    const captionBody = { innerText: captionText };
    const captionEl = {
      innerText: captionText,
      contains: (el) => el === captionBody,
    };
    const valueEl = { innerText: valueText };
    return {
      innerText: rawText,
      querySelector: (selector) =>
        selector === '[class*="txt-caption"]' ? captionEl : null,
      querySelectorAll: (selector) =>
        selector === '[class*="txt-body"]' ? [captionBody, valueEl] : [],
    };
  }

  it('lee etiqueta y valor por estructura aunque innerText venga en una sola línea', () => {
    // Este es el caso real: "nueva 20 eSIM" no se detectaba como plan porque
    // innerText devolvía todo junto y el valor quedaba vacío.
    const block = makeBlock(
      '🛒​Producto nueva 20 eSIM',
      '🛒​Producto',
      'nueva 20 eSIM',
    );

    expect(fieldLines(block)).toMatchObject({
      caption: '🛒​Producto',
      value: 'nueva 20 eSIM',
    });
  });

  it('deja value vacío si el campo muestra el placeholder "Add …"', () => {
    const block = makeBlock(
      '🛒​Producto\nAdd 🛒​Producto',
      '🛒​Producto',
      'Add 🛒​Producto',
    );

    expect(fieldLines(block).value).toBe('');
  });
});

describe('normalizeLabel', () => {
  it('ignora acentos, mayúsculas y espacios extra', () => {
    expect(normalizeLabel('  Prospección   IA ')).toBe('prospeccion ia');
  });
});

describe('classifyComment — CURP', () => {
  it('detecta el bloque completo de la CURP', () => {
    const result = classifyComment(CURP_COMMENT);
    expect(result.curp).toBe(CURP_COMMENT);
    expect(result.linea).toBeUndefined();
    expect(result.direccion).toBeUndefined();
    expect(result.cac).toBeUndefined();
    expect(result.eid).toBeUndefined();
  });

  it('no confunde un comentario normal con CURP', () => {
    expect(classifyComment('Si pero aqui dimos mucha vuelta con el plan')).toBe(
      null,
    );
  });
});

describe('classifyComment — EID', () => {
  it('detecta un comentario con sólo 5 dígitos', () => {
    expect(classifyComment('78945')).toEqual({ eid: '78945' });
  });

  it('acepta "EID: 78945" por robustez', () => {
    expect(classifyComment('EID: 78945')).toEqual({ eid: '78945' });
  });

  it('no toma un NIP de 4 dígitos como EID', () => {
    const result = classifyComment('8097');
    expect(result && result.eid).toBeUndefined();
  });

  it('no toma una CURP como EID', () => {
    expect(classifyComment(CURP_COMMENT).eid).toBeUndefined();
  });
});

describe('classifyComment — datos de línea', () => {
  it('extrae dos DNs, NIP y correo en orden', () => {
    const result = classifyComment(
      '5512345678\n1234\n5512345679\ncliente@example.com',
    );
    expect(result.linea).toBe(
      '5512345678\n1234\n5512345679\ncliente@example.com',
    );
  });

  it('acepta un comentario con sólo el correo', () => {
    expect(classifyComment('cliente@example.com')).toEqual({
      linea: 'cliente@example.com',
    });
  });

  it('normaliza el DN con +52 y el 1 extra', () => {
    const result = classifyComment(
      '+52 1 55 1234 5678\n1234\ncliente@example.com',
    );
    expect(result.linea).toBe('5512345678\n1234\ncliente@example.com');
  });

  it('descarta el texto suelto de la línea (el titular sale de la CURP)', () => {
    const result = classifyComment(
      '5512345678\n5512345679\ncliente@example.com\nCarlos López',
    );
    expect(result.linea).toBe(
      '5512345678\n5512345679\ncliente@example.com',
    );
  });

  it('no detecta línea si no hay correo', () => {
    expect(
      classifyComment('avanzaremos con el cambio de la línea 222222'),
    ).toBe(null);
  });
});

describe('classifyComment — NIP suelto (sin correo)', () => {
  it('detecta el NIP con su vigencia: "5821 AL 09-12-26"', () => {
    expect(classifyComment('5821 AL 09-12-26')).toEqual({ linea: '5821' });
  });

  it('acepta el NIP con etiqueta y el NIP solo', () => {
    expect(classifyComment('NIP: 5821')).toEqual({ linea: '5821' });
    expect(classifyComment('8097')).toEqual({ linea: '8097' });
  });

  it('acepta la vigencia con barra y el año largo', () => {
    expect(classifyComment('5821 al 09/12/2026')).toEqual({ linea: '5821' });
  });

  it('detecta DNs sueltos sin correo', () => {
    expect(classifyComment('5512345678\n5821')).toEqual({
      linea: '5512345678\n5821',
    });
  });

  it('no confunde texto suelto con el NIP', () => {
    expect(classifyComment('La nip esta vencida')).toBe(null);
    expect(classifyComment('son 5821 pesos')).toBe(null);
    expect(classifyComment('al 09-12-26')).toBe(null);
  });
});

describe('mergeLineaData — NIP y correo en comentarios distintos', () => {
  it('completa el correo y los DNs del comentario viejo', () => {
    expect(
      mergeLineaData(
        '5821 AL 09-12-26',
        '5512345678\n5512345679\ncliente@example.com',
      ),
    ).toBe('5512345678\n5512345679\n5821\ncliente@example.com');
  });

  it('el comentario nuevo manda: no pisa el correo con el viejo', () => {
    expect(
      mergeLineaData(
        '5512222222\n5678\nnuevo@example.com',
        '5511111111\n1234\nviejo@example.com',
      ),
    ).toBe('5512222222\n5678\nnuevo@example.com');
  });

  it('no duplica datos que ya están', () => {
    expect(
      mergeLineaData('5512345678\n5821', '5512345678\n5821\ncliente@example.com'),
    ).toBe('5512345678\n5821\ncliente@example.com');
  });
});

describe('classifyComment — dirección', () => {
  it('detecta calle + CP + colonia', () => {
    const text = 'calle marte\n12345\ncolonia copada';
    expect(classifyComment(text)).toEqual({ direccion: text });
  });

  it('detecta la variante con número exterior e interior y limpia las etiquetas', () => {
    expect(
      classifyComment('calle marta\next 1\nint 27\n12345\ncolonia copada'),
    ).toEqual({
      direccion: 'calle marta\n1\n27\n12345\ncolonia copada',
    });
  });

  it('limpia un punto/coma final del CP', () => {
    expect(
      classifyComment('calle marte\n12345,\ncolonia copada'),
    ).toEqual({ direccion: 'calle marte\n12345\ncolonia copada' });
  });

  it('limpia las etiquetas Calle/CP/Colonia', () => {
    expect(
      classifyComment('Calle: calle marte\nCP: 12345\nColonia: copada'),
    ).toEqual({ direccion: 'calle marte\n12345\ncopada' });
  });

  it('no confunde un comentario normal con una dirección', () => {
    expect(
      classifyComment(
        'Si pero aqui dimos mucha vuelta con el plan\n\nalgo mas así:\n\navanzaremos con el cambio de la línea 222222 con el plan pro 13',
      ),
    ).toBe(null);
  });
});

describe('classifyComment — CAC', () => {
  it('detecta nombre + CP de 5 dígitos + fecha', () => {
    expect(classifyComment('CAC Hermosillo\n83170\n01/01/2026')).toEqual({
      cac: 'CAC Hermosillo\n83170\n01/01/2026',
    });
  });

  it('acepta CP de 4 dígitos', () => {
    expect(classifyComment('CAC Centro\n1234\n01/01/2026')).toEqual({
      cac: 'CAC Centro\n1234\n01/01/2026',
    });
  });

  it('limpia un punto/coma final del CP', () => {
    expect(classifyComment('CAC Centro\n1234,\n01/01/2026')).toEqual({
      cac: 'CAC Centro\n1234\n01/01/2026',
    });
  });

  it('acepta el CP con etiqueta', () => {
    expect(classifyComment('CAC Centro\nCP: 12345\n01/01/2026')).toEqual({
      cac: 'CAC Centro\n12345\n01/01/2026',
    });
  });

  it('acepta el formato con la dirección en una línea', () => {
    expect(
      classifyComment(
        'CAC Hermosillo\nCalle: Blvd. Solidaridad 56, Col: El Sahuaro, Cp: 83170\n03/11/2026',
      ),
    ).toEqual({ cac: 'CAC Hermosillo\n83170\n03/11/2026' });
  });

  it('no toma una dirección sin fecha como CAC', () => {
    expect(classifyComment('calle marte\n12345\ncolonia copada').cac).toBe(
      undefined,
    );
  });
});

describe('parseComments — de abajo hacia arriba', () => {
  it('se queda con el último comentario de línea (el más reciente)', () => {
    const result = parseComments([
      '5511111111\n1234\nviejo@example.com',
      '5512222222\n5678\nnuevo@example.com',
    ]);
    expect(result.found.linea).toBe(
      '5512222222\n5678\nnuevo@example.com',
    );
  });

  it('junta el NIP de un comentario con el correo de otro', () => {
    const result = parseComments([
      '5512345678\n5512345679\ncliente@example.com',
      '5821 AL 09-12-26',
    ]);
    expect(result.found.linea).toBe(
      '5512345678\n5512345679\n5821\ncliente@example.com',
    );
  });

  it('acumula los cuatro tipos de comentario', () => {
    const result = parseComments([
      CURP_COMMENT,
      '5512345678\n1234\ncliente@example.com',
      'calle marte\n12345\ncolonia copada',
      '78945',
    ]);
    expect(result.found.curp).toBe(CURP_COMMENT);
    expect(result.found.linea).toBe(
      '5512345678\n1234\ncliente@example.com',
    );
    expect(result.found.direccion).toBe(
      'calle marte\n12345\ncolonia copada',
    );
    expect(result.found.eid).toBe('78945');
  });

  it('ignora comentarios normales', () => {
    const result = parseComments([
      'Si pero aqui dimos mucha vuelta con el plan 😅',
      'La nip esta vencida',
      'okay entiendo',
    ]);
    expect(result.found).toEqual({
      curp: '',
      linea: '',
      direccion: '',
      cac: '',
      eid: '',
    });
    expect(result.matches).toHaveLength(0);
  });
});

describe('isTargetMet', () => {
  // La línea cuenta como completa recién con correo: el NIP puede venir en un
  // comentario distinto y el correo seguir más arriba en el hilo.
  const LINEA = '5512345678\n1234\ncliente@example.com';

  it('no da la línea por completa si sólo hay NIP', () => {
    expect(
      isTargetMet(
        { curp: 'x', linea: '5821', direccion: 'x', cac: '', eid: '1' },
        'POS_ESIM',
      ),
    ).toBe(false);
  });

  it('POS_ESIM pide CURP, línea, dirección y EID', () => {
    const base = { curp: 'x', linea: LINEA, direccion: 'x', cac: '', eid: '' };
    expect(isTargetMet(base, 'POS_ESIM')).toBe(false);
    expect(isTargetMet({ ...base, eid: '1' }, 'POS_ESIM')).toBe(true);
    expect(isTargetMet({ ...base, cac: '1' }, 'POS_ESIM')).toBe(false);
  });

  it('POS_CAC pide CAC en vez de EID', () => {
    const base = { curp: 'x', linea: LINEA, direccion: 'x', cac: '', eid: '' };
    expect(isTargetMet({ ...base, eid: '1' }, 'POS_CAC')).toBe(false);
    expect(isTargetMet({ ...base, cac: '1' }, 'POS_CAC')).toBe(true);
  });

  it('PREPAGO no pide dirección', () => {
    expect(
      isTargetMet(
        { curp: 'x', linea: LINEA, direccion: '', cac: '1', eid: '' },
        'PREPAGO',
      ),
    ).toBe(true);
  });

  it('ADIC_CAC pide CURP, línea y CAC', () => {
    const base = { curp: '', linea: LINEA, direccion: '', cac: '1', eid: '' };
    expect(isTargetMet(base, 'ADIC_CAC')).toBe(false);
    expect(isTargetMet({ ...base, curp: 'x' }, 'ADIC_CAC')).toBe(true);
  });

  it('sin producto conocido pide todo (CAC o EID)', () => {
    expect(
      isTargetMet(
        { curp: 'x', linea: LINEA, direccion: 'x', cac: '', eid: '' },
        '',
      ),
    ).toBe(false);
    expect(
      isTargetMet(
        { curp: 'x', linea: LINEA, direccion: 'x', cac: '', eid: '1' },
        '',
      ),
    ).toBe(true);
  });

  it('cada producto tiene su lista de necesidades', () => {
    expect(PRODUCT_COMMENT_NEEDS.POS_ESIM).toContain('eid');
    expect(PRODUCT_COMMENT_NEEDS.POS_CAC).toContain('cac');
    expect(PRODUCT_COMMENT_NEEDS.ADIC_CAC).toContain('curp');
  });
});

describe('readChatIdFromUrl', () => {
  it('lee el id del chat de la URL de respond', () => {
    expect(
      readChatIdFromUrl(
        'https://app.respond.io/space/168774/inbox/563981990',
      ),
    ).toBe('563981990');
  });

  it('devuelve vacío si la URL no tiene id', () => {
    expect(
      readChatIdFromUrl('https://app.respond.io/space/168774/inbox/'),
    ).toBe('');
  });
});

// ─── Correos recortados por respond ────────────────────────────────────────
//
// respond recorta el texto visible del correo y el recorte queda EN EL DOM
// ("yesenia.ramos292302@gma…"). El <a> mantiene el valor completo en
// href/title ("mailto:…"), así que el correo se lee de ahí y no del texto.

const TRUNCATED_EMAIL = 'yesenia.ramos292302@gma…';
const FULL_EMAIL = 'yesenia.ramos292302@gmail.com';

function fakeAnchor(text, attrs = {}) {
  return {
    textContent: text,
    getAttribute(name) {
      return attrs[name] ?? null;
    },
  };
}

describe('correos recortados — texto', () => {
  it('el recorte no alcanza para detectar los datos de línea (bug de origen)', () => {
    expect(classifyComment(`${TRUNCATED_EMAIL}\n8993048468`)).toBe(null);
  });

  it('expande el correo recortado con el valor completo del enlace', () => {
    expect(
      expandTruncatedEmails(`${TRUNCATED_EMAIL}\n8993048468`, [
        { visible: TRUNCATED_EMAIL, email: FULL_EMAIL },
      ]),
    ).toBe(`${FULL_EMAIL}\n8993048468`);
  });

  it('con el correo completo sí se detectan los datos de línea', () => {
    const expanded = expandTruncatedEmails(`${TRUNCATED_EMAIL}\n8993048468`, [
      { visible: TRUNCATED_EMAIL, email: FULL_EMAIL },
    ]);
    expect(classifyComment(expanded)).toEqual({
      linea: `${FULL_EMAIL}\n8993048468`,
    });
  });

  it('también expande un recorte con tres puntos y un TLD cortado', () => {
    expect(
      expandTruncatedEmails('ana@dominio.co...', [
        { visible: 'ana@dominio.co...', email: 'ana@dominio.com' },
      ]),
    ).toBe('ana@dominio.com');
  });

  it('no toca el texto si el correo ya está completo', () => {
    expect(
      expandTruncatedEmails(FULL_EMAIL, [
        { visible: TRUNCATED_EMAIL, email: FULL_EMAIL },
      ]),
    ).toBe(FULL_EMAIL);
  });

  it('devuelve el texto tal cual si no hay enlaces de correo', () => {
    expect(expandTruncatedEmails('hola\n12345', [])).toBe('hola\n12345');
    expect(expandTruncatedEmails('hola', null)).toBe('hola');
  });
});

describe('correos recortados — DOM', () => {
  it('lee el correo completo del href mailto', () => {
    expect(
      emailFromAnchor(
        fakeAnchor(TRUNCATED_EMAIL, {
          href: `mailto:${FULL_EMAIL}`,
          title: `mailto:${FULL_EMAIL}`,
        }),
      ),
    ).toBe(FULL_EMAIL);
  });

  it('acepta el correo en el title si el href no es mailto', () => {
    expect(
      emailFromAnchor(fakeAnchor(TRUNCATED_EMAIL, { href: '#', title: FULL_EMAIL })),
    ).toBe(FULL_EMAIL);
  });

  it('ignora un enlace que no apunta a un correo', () => {
    expect(
      emailFromAnchor(
        fakeAnchor('Reaperturas GOOGLE', {
          href: 'https://app.respond.io/x',
          title: 'Reaperturas GOOGLE',
        }),
      ),
    ).toBe('');
  });

  it('no agrega un fix si el enlace ya muestra el correo completo', () => {
    const bubble = {
      querySelectorAll: () => [
        fakeAnchor(FULL_EMAIL, { href: `mailto:${FULL_EMAIL}` }),
      ],
    };
    expect(collectEmailFixes(bubble)).toEqual([]);
  });

  it('commentText devuelve el comentario con el correo completo', () => {
    const bubble = {
      innerText: `${TRUNCATED_EMAIL}\n8993048468`,
      querySelectorAll(selector) {
        return selector === 'a'
          ? [fakeAnchor(TRUNCATED_EMAIL, { href: `mailto:${FULL_EMAIL}` })]
          : [];
      },
    };
    expect(commentText(bubble)).toBe(`${FULL_EMAIL}\n8993048468`);
  });
});

describe('detectRespondData — Contact details', () => {
  // El ID y el teléfono se renderizan antes que los campos personalizados.
  // Leer apenas existe el drawer dejaba el plan vacío hasta recargar respond.
  // Además, respond puede mostrar Producto como input (Vuetify): el valor vive
  // en `input.value` y no en `txt-body`.
  function makeFieldBlock({ caption = '', value = '', phone, inputValue } = {}) {
    const state = { caption, value };
    return {
      set(next) {
        Object.assign(state, next);
      },
      get innerText() {
        return [state.caption, state.value].filter(Boolean).join('\n');
      },
      querySelector(selector) {
        if (selector === '[class*="txt-caption"]' && state.caption) {
          return { innerText: state.caption, contains: () => false };
        }
        if (selector === 'input, textarea' && inputValue !== undefined) {
          return { value: inputValue, getAttribute: () => null };
        }
        if (selector === 'input' && phone !== undefined) {
          return { value: phone };
        }
        return null;
      },
      querySelectorAll(selector) {
        if (selector !== '[class*="txt-body"]') return [];
        return state.value ? [{ innerText: state.value }] : [];
      },
    };
  }

  function makeDocument(blocks) {
    const drawer = {
      innerText: 'ID: 590140319',
      querySelectorAll: (selector) =>
        selector === '[data-read-only-field-id]' ? blocks : [],
      querySelector: (selector) =>
        selector === '[data-read-only-field-id="phone"]' ? blocks[0] : null,
    };

    return {
      querySelector(selector) {
        if (selector === '[data-pw="div-contact-drawer"]') return drawer;
        if (selector === '[data-read-only-field-id="phone"]') return blocks[0];
        return null;
      },
      querySelectorAll: () => [],
    };
  }

  it('espera a que Producto se renderice y detecta el plan', async () => {
    const phone = makeFieldBlock({
      caption: 'Phone number',
      phone: '+525586861648',
    });
    // El bloque de Producto tarda en montarse: al principio no existe.
    const product = makeFieldBlock();
    const doc = makeDocument([phone, product]);

    const previousDocument = globalThis.document;
    const previousLocation = globalThis.location;
    globalThis.document = doc;
    globalThis.location = { href: 'https://app.respond.io/inbox/590140319' };

    const timer = setTimeout(() => {
      product.set({ caption: '🛒​Producto', value: 'nueva 30 eSIM' });
    }, 40);

    try {
      const result = await detectRespondData();

      expect(result.ok).toBe(true);
      expect(result.data.plan).toBe('30');
      expect(result.meta.productText).toBe('nueva 30 eSIM');
      expect(result.meta.missing).not.toContain('plan');
    } finally {
      clearTimeout(timer);
      globalThis.document = previousDocument;
      globalThis.location = previousLocation;
    }
  });

  it('lee el plan cuando Producto se renderiza como input (Vuetify)', async () => {
    // Caso real: el campo está en modo edición y el valor vive en
    // `input.value` ("nueva 11 eSIM"); no hay ningún `txt-body` con el dato.
    const phone = makeFieldBlock({
      caption: 'Phone number',
      phone: '+525586861648',
    });
    const product = makeFieldBlock({
      caption: '🛒​Producto',
      inputValue: 'nueva 11 eSIM',
    });
    const doc = makeDocument([phone, product]);

    const previousDocument = globalThis.document;
    const previousLocation = globalThis.location;
    globalThis.document = doc;
    globalThis.location = { href: 'https://app.respond.io/inbox/597408529' };

    try {
      const result = await detectRespondData();

      expect(result.ok).toBe(true);
      expect(result.data.plan).toBe('11');
      expect(result.meta.productText).toBe('nueva 11 eSIM');
      expect(result.meta.missing).not.toContain('plan');
    } finally {
      globalThis.document = previousDocument;
      globalThis.location = previousLocation;
    }
  });
});
