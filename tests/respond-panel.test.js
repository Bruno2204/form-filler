import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  vi,
} from 'vitest';

// ─── Smoke test del glue de "Detectar de Respond" (popup.js) ────────────────
//
// Monta el mismo mini-DOM que tests/helper-panel.test.js (sin jsdom), mockea
// chrome.tabs / chrome.scripting y clickea el botón real. Así se cubre el
// camino completo panel → pestaña de respond → applyRespondData → inputs.
//
// Regla del proyecto: un test de regresión tiene que FALLAR con el bug
// aplicado. Si se rompe la búsqueda de pestañas (por ejemplo, usando sólo la
// pestaña activa), el test de "otra ventana" falla.

function makeClassList() {
  const set = new Set();
  return {
    add: (cls) => set.add(cls),
    remove: (cls) => set.delete(cls),
    contains: (cls) => set.has(cls),
    toggle: (cls, force) => {
      const on = force === undefined ? !set.has(cls) : !!force;
      if (on) set.add(cls);
      else set.delete(cls);
      return on;
    },
  };
}

class El {
  constructor(id = '') {
    this.id = id;
    this.value = '';
    this.textContent = '';
    this.innerHTML = '';
    this.style = {};
    this.checked = false;
    this.disabled = false;
    this.classList = makeClassList();
    this.listeners = [];
  }

  addEventListener(type, handler) {
    this.listeners.push({ type, handler });
  }

  removeEventListener() {}

  fire(type, event = {}) {
    const evt = { type, target: this, ...event };
    this.listeners
      .filter((listener) => listener.type === type)
      .forEach((listener) => listener.handler(evt));
  }

  dispatchEvent(event) {
    this.fire(event.type, event);
    return true;
  }

  focus() {}
  select() {}
  setAttribute() {}
  getAttribute() {
    return null;
  }

  appendChild(child) {
    this.children = this.children || [];
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    this.children = (this.children || []).filter((item) => item !== child);
    return child;
  }

  querySelector() {
    return null;
  }

  querySelectorAll() {
    return [];
  }
}

const PRODUCT_KEYS = [
  'POS_ESIM',
  'POS_CAC',
  'LN_ESIM',
  'LN_CAC',
  'PRE_ESIM',
  'PREPAGO',
  'ADIC_CAC',
];

function makeDocument() {
  const elements = new Map();
  const productButtons = PRODUCT_KEYS.map((key) => {
    const btn = new El(`btn-${key}`);
    btn.getAttribute = (name) => (name === 'data-product' ? key : null);
    return btn;
  });

  return {
    elements,
    productButtons,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new El(id));
      return elements.get(id);
    },
    querySelectorAll: (sel) => (sel === '.btn-product' ? productButtons : []),
    querySelector: () => null,
    createElement: (tag) => new El(tag),
    addEventListener() {},
    execCommand: () => true,
    body: new El('body'),
  };
}

function makeStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
  };
}

// Estado del mock de Chrome que cada test ajusta.
const chromeState = {
  tabs: [],
  result: null,
  throwOnInject: false,
};

function makeChrome() {
  return {
    tabs: {
      query: async () => chromeState.tabs,
    },
    scripting: {
      executeScript: async (options) => {
        if (options && options.func) return [{ result: undefined }];
        if (chromeState.throwOnInject) {
          throw new Error('Cannot access contents of the page');
        }
        return [{ result: chromeState.result }];
      },
    },
  };
}

let originalDocument;
let originalLocalStorage;
let originalChrome;
let popupModule;

beforeAll(async () => {
  originalDocument = globalThis.document;
  originalLocalStorage = globalThis.localStorage;
  originalChrome = globalThis.chrome;

  globalThis.document = makeDocument();
  globalThis.localStorage = makeStorage();
  globalThis.chrome = makeChrome();

  const helper = await import('../helper.js');
  globalThis.validateLineaData = helper.validateLineaData;
  globalThis.formatFullName = helper.formatFullName;
  globalThis.formatNameMessage = helper.formatNameMessage;
  globalThis.HELPER_NAME_MESSAGES = helper.HELPER_NAME_MESSAGES;
  globalThis.parseCacBlock = helper.parseCacBlock;
  globalThis.formatCacBlock = helper.formatCacBlock;

  const parser = await import('../parser.js');
  globalThis.parseData = parser.parseData;
  globalThis.cleanPhone = parser.cleanPhone;
  globalThis.normalizePlan = parser.normalizePlan;
  globalThis.formatPlanForOutput = parser.formatPlanForOutput;
  globalThis.parseChatField = parser.parseChatField;
  globalThis.parseLineaField = parser.parseLineaField;
  globalThis.parseCacField = parser.parseCacField;
  globalThis.parseDireccionField = parser.parseDireccionField;
  globalThis.isEsimProduct = parser.isEsimProduct;

  popupModule = await import('../popup.js');
});

afterAll(() => {
  globalThis.document = originalDocument;
  globalThis.localStorage = originalLocalStorage;
  globalThis.chrome = originalChrome;
});

beforeEach(() => {
  chromeState.tabs = [];
  chromeState.result = null;
  chromeState.throwOnInject = false;

  // Limpia inputs, cache y etiquetas con el botón real del panel.
  el('btnClear').fire('click');
  el('detect-info').textContent = '';
  el('detect-info').classList.remove('ok', 'warn', 'error');
});

function el(id) {
  return globalThis.document.getElementById(id);
}

function respondTab(overrides = {}) {
  return {
    id: 42,
    url: 'https://app.respond.io/space/168774/inbox/563981990',
    active: true,
    lastAccessed: 1000,
    windowId: 1,
    ...overrides,
  };
}

function detectedData(overrides = {}) {
  return {
    chatId: '563981990',
    chatDn: '+525586861648',
    plan: '13',
    productText: 'porta pro 13 esim',
    tags: ['Reapertura', 'Prospección IA'],
    tagsFound: true,
    channelTag: 'Reaperturas GOOGLE',
    curp: 'CURP: AOGN990212MMCRRN08',
    linea: '5512345678\n1234\ncliente@example.com',
    direccion: 'calle marte\n12345\ncolonia copada',
    cac: '',
    eid: '',
    ...overrides,
  };
}

function detectedResult(overrides = {}) {
  return {
    ok: true,
    data: detectedData(overrides),
    meta: {
      commentsFound: 3,
      commentsScanned: 5,
      scrolled: false,
      scrollSteps: 0,
      tagsFound: true,
      warnings: [],
    },
  };
}

async function clickDetect() {
  el('btn-detect').fire('click');
  await vi.waitFor(() => {
    expect(el('btn-detect').disabled).toBe(false);
  });
}

describe('Detectar de Respond', () => {
  it('detecta en una pestaña de respond que NO es la activa (otra ventana)', async () => {
    chromeState.tabs = [respondTab({ active: false, windowId: 2 })];
    chromeState.result = detectedResult();

    await clickDetect();

    expect(el('input-chat-id').value).toBe('563981990');
    expect(el('input-chat-dn').value).toBe('+525586861648');
    expect(el('input-plan').value).toBe('13');
    expect(el('input-linea').value).toBe(
      '5512345678\n1234\ncliente@example.com',
    );
    expect(el('input-curp').value).toContain('CURP: AOGN990212MMCRRN08');
    expect(el('input-direccion').value).toBe(
      'calle marte\n12345\ncolonia copada',
    );
    expect(el('input-eid').value).toBe('');
  });

  it('marca Reapertura y Prospección IA y elige el canal del composer', async () => {
    chromeState.tabs = [respondTab()];
    chromeState.result = detectedResult();

    await clickDetect();

    expect(el('input-etiqueta-reapertura').checked).toBe(true);
    expect(el('input-etiqueta-prospeccion-ia').checked).toBe(true);
    expect(el('select-canal').value).toBe('Reaperturas GOOGLE');
  });

  it('el canal también va a las casillas (se selecciona dos veces)', () => {
    el('input-etiqueta-reapertura').checked = true;
    el('input-etiqueta-prospeccion-ia').checked = false;
    el('select-canal').value = 'Reaperturas GOOGLE';

    expect(popupModule.getSelectedTags()).toEqual([
      'Reapertura',
      'Reaperturas GOOGLE',
    ]);
  });

  it('marca también las etiquetas del chat que están en el catálogo', async () => {
    chromeState.tabs = [respondTab()];
    chromeState.result = detectedResult({
      tags: ['Reapertura', 'Prospección IA', 'CCN 3'],
      channelTag: '',
    });

    await clickDetect();

    expect(el('input-etiqueta-reapertura').checked).toBe(true);
    expect(el('input-etiqueta-prospeccion-ia').checked).toBe(true);
    expect(popupModule.getSelectedTags()).toEqual([
      'Reapertura',
      'Prospección IA',
      'CCN 3',
    ]);
    expect(el('detected-tags').textContent).toBe('Del chat: CCN 3');
  });

  it('ignora los tags del chat que no están en el catálogo', async () => {
    chromeState.tabs = [respondTab()];
    chromeState.result = detectedResult({
      tags: ['tagrandom1234', 'Reapertura'],
      channelTag: '',
    });

    await clickDetect();

    expect(popupModule.getSelectedTags()).toEqual(['Reapertura']);
    expect(el('detected-tags').textContent).toBe('');
  });

  it('la coincidencia es EXACTA: mayúsculas y minúsculas importan', async () => {
    chromeState.tabs = [respondTab()];
    chromeState.result = detectedResult({
      tags: ['reapertura', 'prospeccion ia', 'ccn 3'],
      channelTag: '',
    });

    await clickDetect();

    expect(el('input-etiqueta-reapertura').checked).toBe(false);
    expect(el('input-etiqueta-prospeccion-ia').checked).toBe(false);
    expect(popupModule.getSelectedTags()).toEqual([]);
  });

  it('no manda a las casillas un tag que solo existe en el canal', async () => {
    chromeState.tabs = [respondTab()];
    chromeState.result = detectedResult({
      tags: ['Abandono Google', 'Reapertura'],
      channelTag: '',
    });

    await clickDetect();

    expect(popupModule.getSelectedTags()).toEqual(['Reapertura']);
    expect(el('detected-tags').textContent).toBe('');
  });

  it('Limpiar borra las etiquetas extra detectadas', async () => {
    chromeState.tabs = [respondTab()];
    chromeState.result = detectedResult({ tags: ['CCN 3'], channelTag: '' });

    await clickDetect();
    expect(popupModule.getSelectedTags()).toContain('CCN 3');

    el('btnClear').fire('click');

    expect(popupModule.getSelectedTags()).toEqual([]);
    expect(el('detected-tags').textContent).toBe('');
  });

  it('avisa qué falta según el producto activo', async () => {
    chromeState.tabs = [respondTab()];
    chromeState.result = detectedResult();

    await clickDetect();

    // POS_ESIM pide EID y el mock no lo trae.
    expect(el('detect-info').textContent).toContain('Faltan: EID');
    expect(el('detect-info').classList.contains('warn')).toBe(true);
  });

  it('si no hay pestaña de respond, avisa y no rompe', async () => {
    chromeState.tabs = [];

    await clickDetect();

    expect(el('detect-info').textContent).toContain('respond.io');
    expect(el('detect-info').classList.contains('error')).toBe(true);
    expect(el('input-chat-id').value).toBe('');
  });

  it('si la inyección falla, muestra el error', async () => {
    chromeState.tabs = [respondTab()];
    chromeState.throwOnInject = true;

    await clickDetect();

    expect(el('detect-info').textContent).toContain(
      'Cannot access contents of the page',
    );
    expect(el('detect-info').classList.contains('error')).toBe(true);
  });

  it('una segunda detección suma datos sin borrar lo anterior', async () => {
    chromeState.tabs = [respondTab()];
    chromeState.result = detectedResult();

    await clickDetect();
    expect(el('input-direccion').value).toBe(
      'calle marte\n12345\ncolonia copada',
    );

    // El operador scrolleó y encontró una CURP nueva (sin dirección).
    chromeState.result = detectedResult({
      curp: 'CURP: NUEVA990212MMCRRN08',
      direccion: '',
    });

    await clickDetect();

    expect(el('input-curp').value).toContain('NUEVA990212MMCRRN08');
    // Lo anterior no se borra: el detector sólo escribe lo que encontró.
    expect(el('input-direccion').value).toBe(
      'calle marte\n12345\ncolonia copada',
    );
  });

  it('avisa si el canal detectado no está en el catálogo del panel', async () => {
    chromeState.tabs = [respondTab()];
    chromeState.result = detectedResult({ channelTag: 'Etiqueta Rara' });

    await clickDetect();

    expect(el('detect-info').textContent).toContain(
      'no está en el dropdown del panel',
    );
    expect(el('select-canal').value).toBe('');
  });
});
