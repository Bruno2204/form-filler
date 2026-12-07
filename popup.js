// ─── LÓGICA DE LA UI Y EVENTOS DE LA EXTENSIÓN ────────────────────────────────
// Utiliza la función parseData de parser.js, precargada en popup.html

const PRODUCT_TEMPLATES = {
  POS_ESIM: (d) => `PORTABILIDAD POSPAGO ESIM
EID: ${d.eid || ''}
PLAN: ${d.planShort || d.plan || ''}
DN A PORTAR: ${d.dnPortar || ''}
NIP: ${d.nip || ''}
DN ADICIONAL: ${d.dnAdicional || 'SN'}
CORREO: ${d.email || ''}

NOMBRE: ${d.nombres || ''}
PRIMER APELLIDO: ${d.apellido1 || ''}
SEGUNDO APELLIDO: ${d.apellido2 || ''}
Sexo: ${d.genero || ''}
FECHA NACIM: ${d.fecha || ''}
ESTADO NACIM: ${d.lugarNacimiento || ''}
CURP VERIFICADO: ${d.curp || ''}

CALLE: ${d.calle || ''}
NUMERO EXTERIOR: ${d.numExt || ''}
NÚMERO INTERIOR: ${d.numInt || ''}
CÓDIGO POSTAL: ${d.cpDireccion || ''}
COLONIA: ${d.colonia || ''}`,

  POS_CAC: (d) => `PORTABILIDAD POSPAGO CAC
PLAN: ${d.planShort || d.plan || ''}
DN A PORTAR: ${d.dnPortar || ''}
NIP: ${d.nip || ''}
DN ADICIONAL: ${d.dnAdicional || 'SN'}
CORREO: ${d.email || ''}

NOMBRE: ${d.nombres || ''}
PRIMER APELLIDO: ${d.apellido1 || ''}
SEGUNDO APELLIDO: ${d.apellido2 || ''}
Sexo: ${d.genero || ''}
FECHA NACIM: ${d.fecha || ''}
ESTADO NACIM: ${d.lugarNacimiento || ''}
CURP VERIFICADO: ${d.curp || ''}

CAC: ${d.nombreCAV || ''}
CP: ${d.cpCAC || ''}
FVC: ${d.fvc || ''}

CALLE: ${d.calle || ''}
NUMERO EXTERIOR: ${d.numExt || ''}
NÚMERO INTERIOR: ${d.numInt || ''}
CÓDIGO POSTAL: ${d.cpDireccion || ''}
COLONIA: ${d.colonia || ''}`,

  LN_ESIM: (d) => `LINEA NUEVA ESIM
PLAN: ${d.planShort || d.plan || ''}
EID: ${d.eid || ''}
CORREO: ${d.email || ''}

NOMBRE: ${d.nombres || ''}
PRIMER APELLIDO: ${d.apellido1 || ''}
SEGUNDO APELLIDO: ${d.apellido2 || ''}

DN CONTACTO: ${d.dnContacto || ''}
FECHA NACIM: ${d.fecha || ''}
SEXO: ${d.genero || ''}
CURP: ${d.curp || ''}
Estado de nacimiento: ${d.lugarNacimiento || ''}

CALLE: ${d.calle || ''}
NUMERO EXTERIOR: ${d.numExt || ''}
NÚMERO INTERIOR: ${d.numInt || ''}
CÓDIGO POSTAL: ${d.cpDireccion || ''}
COLONIA: ${d.colonia || ''}`,

  LN_CAC: (d) => `LINEA NUEVA CAC
PLAN: ${d.planShort || d.plan || ''}
CORREO: ${d.email || ''}

NOMBRE: ${d.nombres || ''}
PRIMER APELLIDO: ${d.apellido1 || ''}
SEGUNDO APELLIDO: ${d.apellido2 || ''}

DN CONTACTO: ${d.dnContacto || ''}
FECHA NACIM: ${d.fecha || ''}
SEXO: ${d.genero || ''}
CURP: ${d.curp || ''}
Estado de nacimiento: ${d.lugarNacimiento || ''}

CALLE: ${d.calle || ''}
NUMERO EXTERIOR: ${d.numExt || ''}
NÚMERO INTERIOR: ${d.numInt || ''}
CÓDIGO POSTAL: ${d.cpDireccion || ''}
COLONIA: ${d.colonia || ''}

CAC: ${d.nombreCAV || ''}
CP: ${d.cpCAC || ''}
FVC: ${d.fvc || ''}`,

  PRE_ESIM: (d) => `Línea Nueva Prepago ESIM
EID: ${d.eid || ''}
CORREO: ${d.email || ''}

NOMBRE: ${d.nombres || ''}
PRIMER APELLIDO: ${d.apellido1 || ''}
SEGUNDO APELLIDO: ${d.apellido2 || ''}

DN CONTACTO: ${d.dnContacto || ''}
FECHA NACIM: ${d.fecha || ''}
SEXO: ${d.genero || ''}
CURP: ${d.curp || ''}
Estado de nacimiento: ${d.lugarNacimiento || ''}`,

  PREPAGO: (d) => `PORTABILIDAD PREPAGO
DN A PORTAR: ${d.dnPortar || ''}
NIP: ${d.nip || ''}
DN ADICIONAL: ${d.dnAdicional || 'SN'}
CORREO: ${d.email || ''}

NOMBRE: ${d.nombres || ''}
PRIMER APELLIDO: ${d.apellido1 || ''}
SEGUNDO APELLIDO: ${d.apellido2 || ''}
Sexo: ${d.genero || ''}
FECHA NACIM: ${d.fecha || ''}
ESTADO NACIM: ${d.lugarNacimiento || ''}
CURP VERIFICADO: ${d.curp || ''}

CAC: ${d.nombreCAV || ''}
CP: ${d.cpCAC || ''}
FVC: ${d.fvc || ''}`,

  ADIC_CAC: (d) => `ADICION CAC
PLAN: ${d.planShort || d.plan || ''}
DN MOVISTAR: ${d.dnMovistar || ''}

DN CONTACTO: ${d.dnContacto || ''}
CORREO: ${d.email || ''}
NOMBRE TITULAR: ${d.nombreTitular || ''}

CAC: ${d.nombreCAV || ''}
CP: ${d.cpCAC || ''}`,
};

const PRODUCT_FIELDS = {
  POS_ESIM: ['plan', 'linea', 'curp', 'direccion', 'chat-id', 'chat-dn', 'eid'],
  POS_CAC: ['plan', 'linea', 'curp', 'direccion', 'cac', 'chat-id', 'chat-dn'],
  LN_ESIM: ['plan', 'linea', 'curp', 'direccion', 'chat-id', 'chat-dn', 'eid'],
  LN_CAC: ['plan', 'linea', 'curp', 'direccion', 'cac', 'chat-id', 'chat-dn'],
  PRE_ESIM: ['linea', 'curp', 'chat-id', 'chat-dn', 'eid'],
  PREPAGO: ['linea', 'curp', 'cac', 'chat-id', 'chat-dn'],
  ADIC_CAC: ['plan', 'linea', 'curp', 'cac', 'chat-id', 'chat-dn'],
};

const ALL_INPUT_FIELDS = [
  'plan',
  'linea',
  'curp',
  'direccion',
  'cac',
  'chat-id',
  'chat-dn',
  'eid',
];

// ETIQUETAS: las dos casillas fijas de la sección "Etiquetas del contacto"
// del Google Form (Reapertura y Prospección IA).
// Son checkboxes, no inputs de texto: por eso viven fuera de
// ALL_INPUT_FIELDS (que asume campos de texto) y su grupo nunca se
// oculta — están disponibles para todos los productos.
const QUICK_TAGS = [
  { id: 'input-etiqueta-reapertura', label: 'Reapertura' },
  { id: 'input-etiqueta-prospeccion-ia', label: 'Prospección IA' },
];

// CANAL: opciones del dropdown "¿Línea telefónica a la que se comunica?"
// (Pág 1). Es un campo DISTINTO de las casillas "Etiquetas del contacto":
// el form tiene dos catálogos (65 opciones de canal, 90 casillas). El panel
// ofrece las 65 del canal; el operador elige una sola.
//
// El texto es el ETIQUETADO CANÓNICO del form (con tildes y mayúsculas tal
// como aparecen). El matching contra el DOM normaliza ambos lados
// (normalizeLabel en content/utils.js), así que si el form escribe
// "Prospeccion IA" el match sigue funcionando.
// Ordenadas alfabéticamente (sin distinguir mayúsculas ni tildes): es el
// orden en que se muestran en el `<select>` del panel.
const CHANNEL_OPTIONS = [
  'Abandono Google',
  'Abandono Meta',
  'Adición Pospago',
  'ADQUISITION',
  'ADQUISITION B Pospago',
  'ADQUISITION Pospago',
  'Afiliado ActualS 4',
  'AI Pospago',
  'Amazon',
  'BOTÓN FLOTANTE ESIM',
  'Competitors Pospago Integral',
  'Competitors V2',
  'Concentra 5',
  'Convertia Google eSIM',
  'Dayparting Pospago Integral',
  'DIBBI-Meta',
  'DN BOTÓN FLOTANTE',
  'DN PMAX',
  'DN SEM - 1',
  'DN SEM - 2',
  'DN SEM - 3',
  'DN SEM - 4',
  'DN SEM - 5',
  'eSIM organico',
  'eSIM Portabilidad organico',
  'Generica integral V1',
  'Generica integral V2',
  'Globant Google',
  'Globant Meta',
  'GOOGLE AMPLIA ABT PB',
  'GOOGLE AT&T ABT CONQUER',
  'Google banner Pro 11',
  'GOOGLE CDMX ABT CATEGORY',
  'Google eSIM',
  'GOOGLE EXACTA ABT PB',
  'GOOGLE EXACTA RMKT PB',
  'GOOGLE MOVISTAR ABT BRAND',
  'GOOGLE MOVISTAR RMKT BRAND',
  'Google plan 16',
  'Google Plan 20',
  'Google Plan 30',
  'GOOGLE PMAX',
  'Google RMK Pro 11',
  'HAVAS',
  'LKL WSP Pospago Integral',
  'Meta plan 16',
  'Meta Pospago Dispositivo',
  'NUEVO - MOVISTAR RMKT BRND',
  'Nuevo SEM - 4',
  'Orgánico META pospago',
  'Orgánico PosPago',
  'Orgánico PosPago Pop up',
  'Piloto CAPI B Integral',
  'Plan Pro 13 RMK',
  'Prepago Google',
  'Prepago Mailing',
  'Prepago Organico',
  'Prospecting Pospago Integral',
  'reapertura_IA_VOZ',
  'Reaperturas GOOGLE',
  'Reaperturas META',
  'RMK Pospago',
  'Telefónica',
  'TREBBEL',
  'Volumen Pospago Integral',
];

// ETIQUETAS: catálogo de referencia de las etiquetas del form (Pág 1).
// Son las 88 de las casillas "Etiquetas del contacto" MÁS las 4 que solo
// existen en el CANAL (dropdown "¿Línea telefónica…?"), marcadas abajo:
// 92 en total. No confundir con CHANNEL_OPTIONS, que son las 65 del canal.
// Sirve de referencia de qué existe en el form y para agregar opciones al
// dropdown del canal (las 65 del panel están acá).
//
// Snapshot tomado del form real. Si el form cambia, actualizar acá.
//
// Nota: "Reapertura" a secas es una etiqueta DISTINTA de las variantes
// "Reapertura_*" / "Reapertura_*" (Reapertura_Caido, Reapertura_Nip, …).
// La que se usa siempre es la simple.
// Orden alfabético (sin distinguir mayúsculas ni tildes) para ubicar rápido
// una etiqueta al comparar contra el form.
const TAG_CATALOG = [
  // Solo canal: ya no está en las casillas.
  'Abandono Google',
  // Solo canal: ya no está en las casillas.
  'Abandono Meta',
  'Adición Pospago',
  'ADQUISITION',
  'ADQUISITION B Pospago',
  'ADQUISITION Pospago',
  'Afiliado ActualS 4',
  'AI Pospago',
  'Amazon',
  'BOTÓN FLOTANTE ESIM',
  'CCN 3',
  'CCN 4',
  'CCN B',
  'Competitors Pospago Integral',
  'Competitors V2',
  'Concentra 5',
  // Solo canal: no existe en las casillas.
  'Convertia Google eSIM',
  'Dayparting Pospago Integral',
  'DIBBI-Meta',
  'DN BOTÓN FLOTANTE',
  'DN PMAX',
  'DN SEM - 1',
  'DN SEM - 2',
  'DN SEM - 3',
  'DN SEM - 4',
  'DN SEM - 5',
  'eSIM organico',
  'eSIM Portabilidad organico',
  'Generica integral V1',
  'Generica integral V2',
  'Globant Google',
  'Globant Meta',
  'GOOGLE AMPLIA ABT PB',
  'GOOGLE AT&T ABT CONQUER',
  'Google banner Pro 11',
  'GOOGLE CDMX ABT CATEGORY',
  'Google eSIM',
  'GOOGLE EXACTA ABT PB',
  'GOOGLE EXACTA RMKT PB',
  'GOOGLE MOVISTAR ABT BRAND',
  'GOOGLE MOVISTAR RMKT BRAND',
  'Google plan 16',
  'Google Plan 20',
  'Google Plan 30',
  'GOOGLE PMAX',
  'Google RMK Pro 11',
  'HAVAS',
  'KW Brand ABT Autogestión +WSP',
  'LKL WSP Pospago Integral',
  'Meta plan 16',
  'Meta Pospago Dispositivo',
  'NUEVO - MOVISTAR RMKT BRND',
  'Nuevo SEM - 4',
  'Orgánico META pospago',
  'Orgánico PosPago',
  'Orgánico PosPago Pop up',
  'Piloto CAPI B Integral',
  'Plan Pro 13 RMK',
  'Pospago Organico',
  'Prepago Google',
  'Prepago Mailing',
  'Prepago Organico',
  'Propuestas Pospago',
  'Prospección IA',
  'Prospecting Pospago Integral',
  'Reapertura',
  'Reapertura Abandono',
  'Reapertura Cancelados',
  'Reapertura llamada',
  'Reapertura Referidos',
  'Reapertura_Caido',
  'Reapertura_Calificado',
  'Reapertura_esim',
  // Solo canal: no existe en las casillas (variante del composer).
  'reapertura_IA_VOZ',
  'Reapertura_Nip',
  'Reapertura_NoContesta',
  'Reapertura_Prospecto',
  'Reapertura_Prospecto_cac',
  'Reapertura_Prospecto_CURP/RFC',
  'Reapertura_ProspectoCP',
  'Reapertura_Rechazo_NIP',
  'Reaperturas GOOGLE',
  'Reaperturas META',
  'Recupero Prospecto CAC',
  'Recupero Prospecto ESIM',
  'Recupero Trebbel',
  'RMK Pospago',
  'Telefónica',
  'TREBBEL',
  'Volumen Pospago',
  'Volumen Pospago A',
  'Volumen Pospago Integral',
];

// Etiquetas que solo existen en el CANAL: no se pueden marcar en las casillas
// porque el form no las ofrece ahí (ver TAG_CATALOG).
const CANAL_ONLY_TAGS = [
  'Abandono Google',
  'Abandono Meta',
  'Convertia Google eSIM',
  'reapertura_IA_VOZ',
];

// Etiquetas que el form expone como CASILLAS ("Etiquetas del contacto").
// Es el catálogo contra el que se validan las etiquetas detectadas en
// respond.io: una etiqueta del chat que no esté acá no se manda al form.
const CHECKBOX_TAGS = TAG_CATALOG.filter(
  (tag) => !CANAL_ONLY_TAGS.includes(tag),
);

// Clave de cache del CANAL elegido en el dropdown.
// Antes se llamaba `input_cache_etiqueta_extra`; readChannelCache() migra
// el valor guardado con esa clave vieja, así el operador no pierde la
// selección al actualizar la extensión.
const CHANNEL_CACHE_KEY = 'input_cache_canal';
const LEGACY_CHANNEL_CACHE_KEY = 'input_cache_etiqueta_extra';

// Lee el canal cacheado, migrando la clave legacy si hace falta.
function readChannelCache() {
  const current = (localStorage.getItem(CHANNEL_CACHE_KEY) || '').trim();
  if (current) return current;
  const legacy = (localStorage.getItem(LEGACY_CHANNEL_CACHE_KEY) || '').trim();
  if (!legacy) return '';
  localStorage.setItem(CHANNEL_CACHE_KEY, legacy);
  localStorage.removeItem(LEGACY_CHANNEL_CACHE_KEY);
  return legacy;
}

// Cache de las etiquetas EXTRA detectadas en respond.io: las que son casillas
// del form pero no tienen checkbox propio en el panel (CCN 3, Reaperturas
// META, …). Se suman a parsed.etiquetas además de las dos fijas y del canal.
const DETECTED_TAGS_CACHE_KEY = 'input_cache_detected_tags';

let detectedTags = [];

function saveDetectedTags() {
  if (detectedTags.length > 0) {
    localStorage.setItem(DETECTED_TAGS_CACHE_KEY, JSON.stringify(detectedTags));
  } else {
    localStorage.removeItem(DETECTED_TAGS_CACHE_KEY);
  }
}

// Restaura las etiquetas detectadas. Se filtran contra el catálogo de
// casillas: un valor viejo o manipulado no se manda al form.
function loadDetectedTags() {
  let saved = [];
  try {
    saved = JSON.parse(localStorage.getItem(DETECTED_TAGS_CACHE_KEY) || '[]');
  } catch (e) {
    saved = [];
  }
  detectedTags = Array.isArray(saved)
    ? saved.filter(
        (tag) => typeof tag === 'string' && CHECKBOX_TAGS.includes(tag),
      )
    : [];
}

// Muestra en el panel las etiquetas extra detectadas (las que no tienen
// checkbox propio), para que el operador sepa qué se va a marcar en el form.
function renderDetectedTags() {
  const info = document.getElementById('detected-tags');
  if (!info) return;
  info.textContent =
    detectedTags.length > 0 ? `Del chat: ${detectedTags.join(' · ')}` : '';
  info.hidden = detectedTags.length === 0;
}

// Normaliza una etiqueta para comparar: sin acentos, minúsculas y sin
// espacios extra. Mismo criterio que normalizeLabel en content/utils.js,
// para que el dedupe del panel y el matching del form no diverjan.
function normalizeTagLabel(label) {
  if (!label) return '';
  return String(label)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Une varias listas de etiquetas sin duplicados. La comparación es
// insensible a acentos y mayúsculas, pero se conserva el TEXTO CANÓNICO
// de la primera aparición (el que espera el form).
function mergeTagLabels(...lists) {
  const seen = new Set();
  const merged = [];
  lists.forEach((list) => {
    (Array.isArray(list) ? list : []).forEach((label) => {
      if (typeof label !== 'string') return;
      const key = normalizeTagLabel(label);
      if (!key || seen.has(key)) return;
      seen.add(key);
      merged.push(label);
    });
  });
  return merged;
}

const PHONE_FIELDS = ['dnPortar', 'dnAdicional', 'dnContacto', 'dnMovistar'];

const PRODUCT_REQUIRED_FIELDS = {
  POS_ESIM: [
    'plan',
    'dnPortar',
    'nip',
    'email',
    'nombres',
    'apellido1',
    'genero',
    'fecha',
    'lugarNacimiento',
    'curp',
    'calle',
    'cpDireccion',
    'colonia',
    'chatId',
    'dnChat',
    'eid',
  ],
  POS_CAC: [
    'plan',
    'dnPortar',
    'nip',
    'email',
    'nombres',
    'apellido1',
    'genero',
    'fecha',
    'lugarNacimiento',
    'curp',
    'calle',
    'cpDireccion',
    'colonia',
    'nombreCAV',
    'cpCAC',
    'fvc',
    'chatId',
    'dnChat',
  ],
  LN_ESIM: [
    'plan',
    'email',
    'nombres',
    'apellido1',
    'dnContacto',
    'fecha',
    'genero',
    'lugarNacimiento',
    'curp',
    'calle',
    'cpDireccion',
    'colonia',
    'chatId',
    'dnChat',
    'eid',
  ],
  LN_CAC: [
    'plan',
    'email',
    'nombres',
    'apellido1',
    'dnContacto',
    'fecha',
    'genero',
    'lugarNacimiento',
    'curp',
    'calle',
    'cpDireccion',
    'colonia',
    'nombreCAV',
    'cpCAC',
    'fvc',
    'chatId',
    'dnChat',
  ],
  PRE_ESIM: [
    'email',
    'nombres',
    'apellido1',
    'dnContacto',
    'fecha',
    'genero',
    'lugarNacimiento',
    'curp',
    'chatId',
    'dnChat',
    'eid',
  ],
  PREPAGO: [
    'dnPortar',
    'nip',
    'email',
    'nombres',
    'apellido1',
    'genero',
    'fecha',
    'lugarNacimiento',
    'curp',
    'nombreCAV',
    'cpCAC',
    'fvc',
    'chatId',
    'dnChat',
  ],
  ADIC_CAC: [
    'plan',
    'dnMovistar',
    'dnContacto',
    'email',
    'nombres',
    'apellido1',
    'fecha',
    'genero',
    'lugarNacimiento',
    'curp',
    'nombreCAV',
    'cpCAC',
    'chatId',
    'dnChat',
  ],
};

const FIELD_LABELS = {
  plan: 'Plan',
  dnPortar: 'DN a portar',
  nip: 'NIP',
  dnAdicional: 'DN adicional',
  email: 'Correo',
  nombres: 'Nombre(s)',
  apellido1: 'Primer apellido',
  apellido2: 'Segundo apellido',
  genero: 'Sexo',
  fecha: 'Fecha de nacimiento',
  lugarNacimiento: 'Estado de nacimiento',
  curp: 'CURP',
  nombreCAV: 'CAC',
  cpCAC: 'C.P. CAC',
  fvc: 'FVC',
  dnContacto: 'DN contacto',
  dnMovistar: 'DN Movistar',
  nombreTitular: 'Nombre titular',
  calle: 'Calle',
  cpDireccion: 'Código postal',
  colonia: 'Colonia',
  chatId: 'ID del chat',
  dnChat: 'DN Respond',
  eid: 'EID',
  dnSame: 'DN portar y adicional (deben ser distintos)',
};

// Valor de un input por id ('' si no existe).
function valueOf(id) {
  const el = document.getElementById(id);
  return el ? el.value : '';
}

// Pega del portapapeles en el input; si ya tiene contenido, añade en nueva línea
async function pasteIntoInput(inputEl) {
  inputEl.focus();
  try {
    const text = await navigator.clipboard.readText();
    const current = inputEl.value.trim();
    inputEl.value = current ? current + '\n' + text.trim() : text.trim();
    inputEl.dispatchEvent(new Event('input', { bubbles: true }));
    // Feedback visual breve
    inputEl.style.backgroundColor = '#e6f4ea';
    setTimeout(() => {
      inputEl.style.backgroundColor = '';
    }, 500);
  } catch (err) {
    console.error('Clipboard read failed:', err);
    const status = document.getElementById('status');
    status.textContent = '⚠ No se pudo leer el portapapeles.';
    setTimeout(() => {
      status.textContent = '';
    }, 3000);
  }
}

// Copia texto al portapapeles. Usa un textarea temporal porque el
// resultado formateado ya no vive en un input visible del panel.
function copyText(text) {
  const helper = document.createElement('textarea');
  helper.value = text || '';
  helper.setAttribute('readonly', '');
  helper.style.position = 'fixed';
  helper.style.opacity = '0';
  document.body.appendChild(helper);
  helper.select();
  document.execCommand('copy');
  document.body.removeChild(helper);
}

// Feedback visual del botón "Copiar" (usado por el resultado y el helper).
// Restaura el texto y el color ORIGINALES: el botón Copiar y los de
// mensaje tienen colores distintos.
function flashCopyButton(btn) {
  if (!btn) return;
  const originalText = btn.textContent;
  const originalBackground = btn.style.background;
  btn.textContent = '¡Copiado!';
  btn.style.background = '#0f9d58';
  setTimeout(() => {
    btn.textContent = originalText;
    btn.style.background = originalBackground;
  }, 1500);
}

// Doble clic → pegar del portapapeles (nueva línea si ya hay contenido).
// Se usa mousedown para no interferir con la selección nativa del dblclick.
function attachPasteOnDoubleClick(el) {
  let lastClickTime = 0;
  el.addEventListener('mousedown', (e) => {
    const now = Date.now();
    if (now - lastClickTime < 300) {
      e.preventDefault(); // evita selección de texto
      pasteIntoInput(el);
      lastClickTime = 0;
      return;
    }
    lastClickTime = now;
  });
}

let activeProduct = 'POS_ESIM';
let missingPanelOpen = false;
// Último resultado formateado. No se muestra en el panel: el botón
// "Copiar" lo manda al portapapeles.
let lastResult = '';

// Vista auxiliar (helper): valida y formatea datos, no rellena el form.
// Es una vista ALTERNATIVA al flujo de producto, no un producto más.
let helperMode = false;

// Los campos del helper son textareas propios: viven fuera de
// ALL_INPUT_FIELDS (que asume campos de producto) y se cachean aparte.
const HELPER_FIELDS = ['helper-linea', 'helper-nombres', 'helper-cac'];

// Escapa texto que viene del portapapeles del operador antes de meterlo
// en innerHTML.
function escapeHtml(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Estado de interacción: qué campos han sido tocados al menos una vez.
// Se usa para evitar mostrar inline alerts (phone-alert-*, chat-alert-*) en
// campos que el operador aún no ha editado. El set se resetea al cambiar de
// producto o al hacer click en "Limpiar".
const touchedFields = new Set();

function markTouched(field) {
  touchedFields.add(field);
}

function isTouched(field) {
  return touchedFields.has(field);
}

function resetTouched() {
  touchedFields.clear();
}

function hasAnyTouchedInProduct(productKey, relevantFields) {
  if (!Object.prototype.hasOwnProperty.call(PRODUCT_FIELDS, productKey)) {
    return false;
  }
  return relevantFields.some((field) => touchedFields.has(field));
}

// Cambia de producto y actualiza la visibilidad de los textareas
function selectProduct(productKey) {
  activeProduct = productKey;
  localStorage.setItem('active_product', productKey);
  resetTouched();

  // Elegir un producto saca del helper (son vistas excluyentes).
  // setHelperMode(false) deja el botón del producto activo.
  setHelperMode(false);

  // Mostrar/ocultar textareas correspondientes
  const allowedFields = PRODUCT_FIELDS[productKey] || [];

  ALL_INPUT_FIELDS.forEach((field) => {
    const groupEl = document.getElementById(`group-${field}`);
    if (!groupEl) return;
    if (allowedFields.includes(field)) {
      groupEl.classList.remove('hidden');
    } else {
      groupEl.classList.add('hidden');
    }
  });

  // Forzar actualización del procesamiento de datos
  processData();
}

// Marca el botón activo: el del helper o el del producto, nunca los dos.
function updateActiveButtons() {
  document.querySelectorAll('.btn-product').forEach((btn) => {
    btn.classList.toggle(
      'active',
      !helperMode && btn.getAttribute('data-product') === activeProduct,
    );
  });
  const helperBtn = document.getElementById('btn-helper');
  if (helperBtn) helperBtn.classList.toggle('active', helperMode);
}

// Muestra la vista del helper o el flujo de producto (son excluyentes).
function setHelperMode(enabled) {
  helperMode = enabled;

  ['main-content', 'main-result', 'main-actions', 'detect-section'].forEach(
    (id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('view-hidden', enabled);
    },
  );

  const helperContainer = document.getElementById('helper-container');
  if (helperContainer) helperContainer.classList.toggle('view-hidden', !enabled);

  updateActiveButtons();

  if (enabled) updateHelperResults();
}

// Overrides de los campos dedicados (plan, chat, eid, etiquetas, canal).
// Fuente única para processData y getAccumulatedData: si se duplican,
// pueden divergir y el form recibe datos distintos a los mostrados.
function getFieldOverrides() {
  const valueOf = (id) => {
    const el = document.getElementById(id);
    return el ? el.value : '';
  };

  return {
    plan: valueOf('input-plan'),
    chatId: valueOf('input-chat-id'),
    dnChat: valueOf('input-chat-dn'),
    eid: valueOf('input-eid'),
    etiquetas: getSelectedTags(),
    // El canal viaja en DOS lugares a propósito:
    //   1. dentro de `etiquetas` (casillas "Etiquetas del contacto", vía
    //      getSelectedTags()), y
    //   2. acá, para el dropdown "¿Línea telefónica a la que se comunica?".
    // El form lo pide seleccionado en los dos lados.
    canal: getSelectedChannel(),
  };
}

// Etiquetas de contacto que se mandan a las casillas del form. Son tres
// fuentes: las casillas fijas del panel (Reapertura, Prospección IA), las
// etiquetas EXTRA detectadas en respond.io (detectedTags) y el CANAL elegido
// en el dropdown (uno solo). Se combinan sin duplicados.
//
// IMPORTANTE: el canal se manda DOS VECES al form, a propósito:
//   1. en las casillas "Etiquetas del contacto" (este array), y
//   2. en el dropdown "¿Línea telefónica a la que se comunica?"
//      (parsed.canal, ver getFieldOverrides).
// El form lo pide en los dos lados; no es un bug.
function getSelectedTags() {
  const checked = QUICK_TAGS.filter((tag) => {
    const el = document.getElementById(tag.id);
    return !!(el && el.checked);
  }).map((tag) => tag.label);
  return mergeTagLabels(checked, detectedTags, [getSelectedChannel()]);
}

// ─── ZONA AUXILIAR (HELPER) ─────────────────────────────────────────────────
//
// Valida y formatea datos. NO rellena el Google Form: es un helper para
// revisar los datos antes de cargarlos. La lógica vive en helper.js.

// Reporte de la validación de la línea: un renglón por dato.
function renderHelperLinea() {
  const report = document.getElementById('helper-linea-report');
  const input = document.getElementById('input-helper-linea');
  if (!report || !input) return;

  if (!input.value.trim()) {
    report.innerHTML = '';
    return;
  }

  const result = validateLineaData(input.value);
  const parts = [];

  if (result.problems > 0) {
    parts.push(
      `<div class="helper-summary invalid">⚠ ${result.problems} problema(s) en los datos</div>`,
    );
  } else if (result.missing.length > 0) {
    parts.push(
      `<div class="helper-summary warn">⚠ Faltan: ${escapeHtml(result.missing.join(', '))}</div>`,
    );
  } else {
    parts.push(
      '<div class="helper-summary ok">✓ Datos de línea correctos</div>',
    );
  }

  result.checks.forEach((check) => {
    parts.push(
      `<div class="helper-check ${check.status}">` +
        `<span class="helper-check-label">${escapeHtml(check.label)}</span>` +
        `<span class="helper-check-detail">${escapeHtml(check.detail)}</span>` +
        `</div>`,
    );
  });

  // Números que el parser descarta en silencio (no son NIP ni DN).
  result.oddNumbers.forEach((number) => {
    parts.push(
      '<div class="helper-check invalid">' +
        '<span class="helper-check-label">Número no reconocido</span>' +
        `<span class="helper-check-detail">${escapeHtml(number)} (no es NIP ni DN)</span>` +
        '</div>',
    );
  });

  // Texto que el parser ignora: no es un error, pero el operador tiene que
  // saber que esa línea no se va a usar.
  result.extraTexts.forEach((text) => {
    parts.push(
      '<div class="helper-check missing">' +
        '<span class="helper-check-label">Texto sin usar</span>' +
        `<span class="helper-check-detail">${escapeHtml(text)}</span>` +
        '</div>',
    );
  });

  report.innerHTML = parts.join('');
}

// Nombre completo a partir del bloque de la CURP.
function renderHelperNombres() {
  const result = document.getElementById('helper-nombres-result');
  const input = document.getElementById('input-helper-nombres');
  if (!result || !input) return;

  const value = formatFullName(input.value);
  result.textContent = value || '—';
  result.classList.toggle('helper-result-empty', !value);
}

// Bloque CAC: nombre del CAC, CP y FVC (fecha por defecto: el siguiente día
// hábil con FVC).
function renderHelperCac() {
  const result = document.getElementById('helper-cac-result');
  const report = document.getElementById('helper-cac-report');
  const input = document.getElementById('input-helper-cac');
  if (!result || !input) return;

  if (!input.value.trim()) {
    result.textContent = '—';
    result.classList.add('helper-result-empty');
    if (report) report.innerHTML = '';
    return;
  }

  // Un solo reloj para las dos lecturas: si el parseo y el formateo
  // tomaran el reloj por separado, cruzando la medianoche darían
  // fechas distintas.
  const now = new Date();
  const parsed = parseCacBlock(input.value, now);
  result.textContent = formatCacBlock(input.value, now);
  result.classList.remove('helper-result-empty');

  if (!report) return;
  const parts = [];
  if (parsed.fechaSource === 'default') {
    parts.push(
      '<div class="helper-summary info">ℹ Fecha por defecto: el siguiente día hábil</div>',
    );
  }
  parsed.warnings.forEach((warning) => {
    parts.push(
      `<div class="helper-check invalid"><span class="helper-check-detail">${escapeHtml(warning)}</span></div>`,
    );
  });
  report.innerHTML = parts.join('');
}

// Refresca los tres resultados del helper.
function updateHelperResults() {
  renderHelperLinea();
  renderHelperNombres();
  renderHelperCac();
}

// Copia un resultado del helper al portapapeles.
function copyHelperResult(value, btn) {
  if (!value) {
    setStatus('⚠ No hay nada para copiar.');
    return;
  }
  copyText(value);
  flashCopyButton(btn);
}

// Genera uno de los mensajes de chat con el nombre completo: lo muestra en
// el resultado y lo copia al portapapeles.
function generateNameMessage(key, btn) {
  const fullName = formatFullName(valueOf('input-helper-nombres'));
  if (!fullName) {
    setStatus('⚠ Escribí el nombre primero.');
    return;
  }

  const message = formatNameMessage(key, fullName);
  if (!message) return;

  const result = document.getElementById('helper-nombres-result');
  if (result) {
    result.textContent = message;
    result.classList.remove('helper-result-empty');
  }

  copyText(message);
  flashCopyButton(btn);
  setStatus('📋 Mensaje copiado.');
}

// Arma los botones de mensajes a partir del catálogo (una sola fuente de
// verdad: helper.js).
function populateHelperMessageButtons() {
  const grid = document.getElementById('helper-msg-grid');
  if (!grid) return;

  HELPER_NAME_MESSAGES.forEach((message) => {
    const btn = document.createElement('button');
    btn.className = 'btn-msg';
    btn.type = 'button';
    btn.textContent = message.label;
    btn.title = message.text;
    btn.addEventListener('click', () => generateNameMessage(message.key, btn));
    grid.appendChild(btn);
  });
}

// Listeners de la zona auxiliar.
function setupHelper() {
  const helperBtn = document.getElementById('btn-helper');
  if (helperBtn) {
    helperBtn.addEventListener('click', () => setHelperMode(!helperMode));
  }

  populateHelperMessageButtons();

  HELPER_FIELDS.forEach((field) => {
    const el = document.getElementById(`input-${field}`);
    if (!el) return;

    el.addEventListener('input', () => {
      localStorage.setItem(`input_cache_${field}`, el.value);
      updateHelperResults();
    });

    attachPasteOnDoubleClick(el);
  });

  const copyNombres = document.getElementById('btn-helper-nombres-copy');
  if (copyNombres) {
    copyNombres.addEventListener('click', () => {
      copyHelperResult(
        formatFullName(valueOf('input-helper-nombres')),
        copyNombres,
      );
    });
  }

  const copyCac = document.getElementById('btn-helper-cac-copy');
  if (copyCac) {
    copyCac.addEventListener('click', () => {
      copyHelperResult(
        formatCacBlock(valueOf('input-helper-cac'), new Date()),
        copyCac,
      );
    });
  }

  // Limpiar los textareas del helper (el "Limpiar" del panel no está
  // visible en esta vista).
  const clearBtn = document.getElementById('btn-helper-clear');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      HELPER_FIELDS.forEach((field) => {
        const el = document.getElementById(`input-${field}`);
        if (el) el.value = '';
        localStorage.removeItem(`input_cache_${field}`);
      });
      updateHelperResults();
      setStatus('🧹 Helper limpio.');
    });
  }
}

// ─── CANAL: DROPDOWN ────────────────────────────────────────────────────────
// El dropdown "¿Línea telefónica a la que se comunica?" elige UN canal
// (además de las etiquetas de las casillas). El `<select>` es el estado:
// su `value` es el canal elegido.

function getChannelSelect() {
  return document.getElementById('select-canal');
}

// Canal elegido en el dropdown ('' si no hay ninguno).
function getSelectedChannel() {
  const select = getChannelSelect();
  const value = select ? select.value : '';
  return typeof value === 'string' ? value.trim() : '';
}

// Llena el dropdown con las opciones del canal.
function populateChannelSelect() {
  const select = getChannelSelect();
  if (!select) return;
  // El placeholder ("Sin etiqueta adicional") ya está en el HTML.
  CHANNEL_OPTIONS.forEach((label) => {
    const option = document.createElement('option');
    option.value = label;
    option.textContent = label;
    select.appendChild(option);
  });
}

// Guarda el canal elegido en localStorage.
function saveChannel(label) {
  const value = (label || '').trim();
  if (value) {
    localStorage.setItem(CHANNEL_CACHE_KEY, value);
  } else {
    localStorage.removeItem(CHANNEL_CACHE_KEY);
  }
}

// Restaura el canal elegido desde localStorage (migra la clave vieja).
function loadChannel() {
  const select = getChannelSelect();
  if (!select) return;
  const saved = readChannelCache();
  if (saved && CHANNEL_OPTIONS.includes(saved)) {
    select.value = saved;
    return;
  }
  // El canal cacheado ya no existe en el catálogo (se cambió la lista):
  // se descarta para no dejar un valor huérfano en el cache.
  if (saved) localStorage.removeItem(CHANNEL_CACHE_KEY);
  select.value = '';
}

// Procesa y formatea los datos recopilados de los textareas visibles
function processData() {
  const allowedFields = PRODUCT_FIELDS[activeProduct] || [];
  let combinedText = '';

  // Concatenar el contenido de los campos habilitados para procesar todo junto
  allowedFields.forEach((field) => {
    const val = document.getElementById(`input-${field}`).value;
    combinedText += '\n' + val;
    // Guardar estado en localStorage
    localStorage.setItem(`input_cache_${field}`, val);
  });

  // Llamar al parser de parser.js
  const parsed = parseData(
    combinedText,
    activeProduct,
    document.getElementById('input-linea')
      ? document.getElementById('input-linea').value
      : '',
    document.getElementById('input-cac')
      ? document.getElementById('input-cac').value
      : '',
    document.getElementById('input-direccion')
      ? document.getElementById('input-direccion').value
      : '',
    getFieldOverrides(),
  );

  // Mapear "producto" para autocompletado en Google Forms si es necesario
  parsed.producto = getCleanProductName(activeProduct, parsed.esEsim);

  validatePhones(parsed);
  validateChat(parsed);
  validateEmail(parsed);
  updateFormActionsState(parsed);

  // Renderizar la plantilla correspondiente
  const formatter = PRODUCT_TEMPLATES[activeProduct];
  const formattedResult = formatter ? formatter(parsed) : '';

  // El resultado no se muestra en el panel: queda en memoria y se copia
  // con el botón "Copiar".
  lastResult = formattedResult;

  updatePlanPreview(parsed);
}

// Muestra cómo se resuelve el plan escrito por el operador.
// Ej.: el operador escribe "30" y el form va a recibir "Pro 30".
function updatePlanPreview(parsed) {
  const preview = document.getElementById('plan-preview');
  if (!preview) return;

  const raw = parsed.planRaw || '';
  const resolved = parsed.plan || '';
  if (!raw || !resolved || raw === resolved) {
    preview.textContent = '';
    return;
  }
  preview.textContent = `${raw} → ${resolved}`;
}

function isFieldEmpty(value) {
  return value === undefined || value === null || String(value).trim() === '';
}

function isPhoneFieldInvalid(field, value) {
  if (!PHONE_FIELDS.includes(field)) return false;
  if (isFieldEmpty(value)) return false;
  if (isInternationalPhone(value)) return false;
  return String(value).replace(/\D/g, '').length !== 10;
}

// DN internacional: "+" y lada completa (11-15 dígitos). Viaja tal cual al
// form: no se recorta a los últimos 10 dígitos ni se fuerza +52.
function isInternationalPhone(value) {
  return /^\+\d{11,15}$/.test(String(value || '').trim());
}

function validateRequiredData(d, productKey) {
  const required = PRODUCT_REQUIRED_FIELDS[productKey] || [];
  const missing = [];

  required.forEach((field) => {
    if (field === 'eid') {
      if (!d.esEsim) return;
      if (isFieldEmpty(d.eid) || !d.eidValid) missing.push(field);
      return;
    }
    if (field === 'chatId') {
      if (isFieldEmpty(d[field]) || !/^\d{9}$/.test(String(d[field]).trim()))
        missing.push(field);
      return;
    }
    if (field === 'dnChat') {
      if (isFieldEmpty(d[field]) || !String(d[field]).trim().startsWith('+'))
        missing.push(field);
      return;
    }
    if (field === 'email') {
      const value = String(d[field] || '').trim();
      const hasInvalidChars =
        Array.isArray(d.emailInvalidChars) && d.emailInvalidChars.length > 0;
      const wrongEsimDomain =
        !!d.esEsim && d.emailAllowedForEsim === false;
      if (
        isFieldEmpty(value) ||
        value.endsWith('...') ||
        d.emailValid === false ||
        hasInvalidChars ||
        wrongEsimDomain
      ) {
        missing.push(field);
      }
      return;
    }
    if (isFieldEmpty(d[field]) || isPhoneFieldInvalid(field, d[field])) {
      missing.push(field);
    }
  });

  if (required.includes('dnPortar')) {
    if (d.dnPortar && d.dnAdicional && d.dnPortar === d.dnAdicional) {
      missing.push('dnSame');
    }
  }

  return { valid: missing.length === 0, missing };
}

function getMissingFieldLabel(field, d) {
  if (field === 'dnSame') return FIELD_LABELS.dnSame;
  const label = FIELD_LABELS[field] || field;

  if (
    field === 'chatId' &&
    !isFieldEmpty(d[field]) &&
    !/^\d{9}$/.test(String(d[field]).trim())
  ) {
    return `${label} (debe tener exactamente 9 números)`;
  }
  if (
    field === 'dnChat' &&
    !isFieldEmpty(d[field]) &&
    !String(d[field]).trim().startsWith('+')
  ) {
    return `${label} (debe empezar con "+")`;
  }
  if (
    field === 'email' &&
    !isFieldEmpty(d[field]) &&
    String(d[field]).trim().endsWith('...')
  ) {
    return `${label} (no debe terminar en "...")`;
  }
  if (
    field === 'email' &&
    !isFieldEmpty(d[field]) &&
    Array.isArray(d.emailInvalidChars) &&
    d.emailInvalidChars.length > 0
  ) {
    return `${label} (caracteres no permitidos: ${d.emailInvalidChars.join(' ')})`;
  }
  if (field === 'email' && !isFieldEmpty(d[field]) && d.emailValid === false) {
    return `${label} (formato inválido: usuario@dominio.com)`;
  }
  if (
    field === 'email' &&
    !isFieldEmpty(d[field]) &&
    d.esEsim &&
    d.emailAllowedForEsim === false
  ) {
    return `${label} (para eSIM debe ser Gmail o iCloud)`;
  }

  if (
    PHONE_FIELDS.includes(field) &&
    !isFieldEmpty(d[field]) &&
    isPhoneFieldInvalid(field, d[field])
  ) {
    return `${label} (debe tener 10 dígitos)`;
  }
  if (field === 'eid' && !isFieldEmpty(d.eid) && !d.eidValid) {
    return 'EID (debe tener 5 dígitos)';
  }
  return label;
}

function updateFormActionsState(d) {
  const { valid, missing } = validateRequiredData(d, activeProduct);

  const badge = document.getElementById('missing-data-badge');
  const infoBtn = document.getElementById('btn-missing-info');
  const panel = document.getElementById('missing-details-panel');
  const list = document.getElementById('missing-details-list');

  badge.classList.toggle('visible', !valid);
  infoBtn.classList.toggle('visible', !valid);
  infoBtn.textContent = missing.length > 0 ? String(missing.length) : '?';

  if (valid) {
    missingPanelOpen = false;
    panel.classList.remove('visible');
    list.innerHTML = '';
  } else {
    list.innerHTML = missing
      .map((field) => `<li>${getMissingFieldLabel(field, d)}</li>`)
      .join('');
    panel.classList.toggle('visible', missingPanelOpen);
  }

  ['btn1', 'btn2', 'btn3'].forEach((id) => {
    document.getElementById(id).disabled = !valid;
  });
}

// Retorna el nombre legible del producto para que el content script lo detecte al llenar el form
function getCleanProductName(productKey, esEsim) {
  switch (productKey) {
    case 'ADIC_CAC':
      return 'ADICIÓN';
    case 'PRE_ESIM':
      return 'LÍNEA NUEVA PREPAGO';
    case 'PREPAGO':
      return 'PORTABILIDAD PREPAGO';
    case 'POS_ESIM':
      return 'PORTABILIDAD POSPAGO E-SIM';
    case 'POS_CAC':
      return 'PORTABILIDAD POSPAGO';
    case 'LN_ESIM':
      return 'LÍNEA NUEVA E-SIM';
    case 'LN_CAC':
      return 'LÍNEA NUEVA';
    default:
      return 'PORTABILIDAD POSPAGO';
  }
}

// Valida si los teléfonos del producto tienen exactamente 10 dígitos
function validatePhones(d) {
  const alertPortar = document.getElementById('phone-alert-portar');
  const alertAdicional = document.getElementById('phone-alert-adicional');
  const alertContacto = document.getElementById('phone-alert-contacto');
  const alertMovistar = document.getElementById('phone-alert-movistar');
  const alertSame = document.getElementById('phone-alert-same');

  // Gate: las inline alerts sólo aparecen si el campo 'linea' fue tocado
  // para el producto activo. Mantiene el comportamiento hide-then-show
  // original cuando el gate pasa.
  if (!hasAnyTouchedInProduct(activeProduct, ['linea'])) {
    alertPortar.style.display = 'none';
    alertAdicional.style.display = 'none';
    alertContacto.style.display = 'none';
    alertMovistar.style.display = 'none';
    alertSame.style.display = 'none';
    return;
  }

  // Ocultar por defecto
  alertPortar.style.display = 'none';
  alertAdicional.style.display = 'none';
  alertContacto.style.display = 'none';
  alertMovistar.style.display = 'none';
  alertSame.style.display = 'none';

  const templateStr = PRODUCT_TEMPLATES[activeProduct].toString();

  if (
    templateStr.includes('dnPortar') &&
    d.dnPortar &&
    !isInternationalPhone(d.dnPortar) &&
    d.dnPortar.length !== 10
  ) {
    alertPortar.style.display = 'block';
  }
  if (
    templateStr.includes('dnAdicional') &&
    d.dnAdicional &&
    !isInternationalPhone(d.dnAdicional) &&
    d.dnAdicional.length !== 10
  ) {
    alertAdicional.style.display = 'block';
  }
  if (
    templateStr.includes('dnContacto') &&
    d.dnContacto &&
    !isInternationalPhone(d.dnContacto) &&
    d.dnContacto.length !== 10
  ) {
    alertContacto.style.display = 'block';
  }
  if (
    templateStr.includes('dnMovistar') &&
    d.dnMovistar &&
    !isInternationalPhone(d.dnMovistar) &&
    d.dnMovistar.length !== 10
  ) {
    alertMovistar.style.display = 'block';
  }
  if (d.dnPortar && d.dnAdicional && d.dnPortar === d.dnAdicional) {
    alertSame.style.display = 'block';
  }
}

// El correo se normaliza en parser.js (minúsculas, sin acentos, con ñ). Acá se
// avisa lo que el operador tiene que corregir y los avisos que no bloquean
// (acentos quitados, ñ, dominio no permitido en eSIM).
function validateEmail(d) {
  const alertEl = document.getElementById('email-alert');
  const infoEl = document.getElementById('email-info');
  const warnEl = document.getElementById('email-warn');
  if (!alertEl || !infoEl || !warnEl) return;

  alertEl.style.display = 'none';
  infoEl.style.display = 'none';
  warnEl.style.display = 'none';
  alertEl.textContent = '';
  infoEl.textContent = '';
  warnEl.textContent = '';

  const value = String(d.email || '').trim();
  if (!value) return;

  if (Array.isArray(d.emailInvalidChars) && d.emailInvalidChars.length > 0) {
    alertEl.textContent =
      `⚠ El correo tiene caracteres no permitidos: ${d.emailInvalidChars.join(' ')}. ` +
      'Sólo se permiten letras (incluida ñ), números, punto, guion, guion bajo y +.';
    alertEl.style.display = 'block';
    return;
  }
  if (value.endsWith('...')) {
    alertEl.textContent = '⚠ El correo no debe terminar en "...".';
    alertEl.style.display = 'block';
    return;
  }
  if (d.emailValid === false) {
    alertEl.textContent =
      '⚠ El correo no tiene un formato válido (usuario@dominio.com).';
    alertEl.style.display = 'block';
    return;
  }
  if (d.esEsim && d.emailAllowedForEsim === false) {
    alertEl.textContent =
      '⚠ Para eSIM el correo debe ser Gmail o iCloud (gmail.com o icloud.com).';
    alertEl.style.display = 'block';
    return;
  }
  if (d.emailHadAccents) {
    infoEl.textContent = `ℹ Correo formateado: ${value} (se quitaron los acentos).`;
    infoEl.style.display = 'block';
  }
  if (d.emailHasEnie) {
    warnEl.textContent =
      `⚠ El correo contiene ñ (${value}). No todos los sistemas la aceptan; ` +
      'verifica con el cliente antes de continuar.';
    warnEl.style.display = 'block';
  }
}

function validateChat(d) {
  const alertChatId = document.getElementById('chat-alert-id');
  const alertDnChat = document.getElementById('chat-alert-dn');
  const alertEid = document.getElementById('chat-alert-eid');

  // Gate: las inline alerts sólo aparecen si alguno de los campos de chat
  // (chat-id, chat-dn, eid) fue tocado para el producto activo.
  if (!hasAnyTouchedInProduct(activeProduct, ['chat-id', 'chat-dn', 'eid'])) {
    alertChatId.style.display = 'none';
    alertDnChat.style.display = 'none';
    alertEid.style.display = 'none';
    return;
  }

  alertChatId.style.display = 'none';
  alertDnChat.style.display = 'none';
  alertEid.style.display = 'none';

  const chatIdVal = document.getElementById('input-chat-id')
    ? document.getElementById('input-chat-id').value.trim()
    : '';
  const chatDnVal = document.getElementById('input-chat-dn')
    ? document.getElementById('input-chat-dn').value.trim()
    : '';
  const eidVal = document.getElementById('input-eid')
    ? document.getElementById('input-eid').value.trim()
    : '';

  if (!chatIdVal && !chatDnVal && !eidVal) return;

  const isChatIdValid = /^\d{9}$/.test(chatIdVal);
  const isDnChatValid = chatDnVal.startsWith('+');

  if (chatIdVal && !isChatIdValid) {
    alertChatId.textContent =
      '⚠ El ID del chat debe tener exactamente 9 números.';
    alertChatId.style.display = 'block';
  }
  if (chatDnVal && !isDnChatValid) {
    alertDnChat.textContent = '⚠ El DN del chat debe empezar con "+".';
    alertDnChat.style.display = 'block';
  }
  if (d.esEsim && eidVal && (!d.eid || !d.eidValid))
    alertEid.style.display = 'block';
}

// Browser-only glue: registers DOM event listeners at module load.
// Guarded so the file is require()-able in Node for unit tests; the
// behavior is identical in the browser because `document` is always defined there.
if (typeof document !== 'undefined') {
  // Copiar resultado al portapapeles
  document.getElementById('btn-missing-info').addEventListener('click', () => {
    missingPanelOpen = !missingPanelOpen;
    document
      .getElementById('missing-details-panel')
      .classList.toggle('visible', missingPanelOpen);
  });

  document.getElementById('btnCopy').addEventListener('click', () => {
    copyText(lastResult);
    flashCopyButton(document.getElementById('btnCopy'));
  });

  // Limpiar todas las entradas y cache
  document.getElementById('btnClear').addEventListener('click', () => {
    ALL_INPUT_FIELDS.forEach((field) => {
      const el = document.getElementById(`input-${field}`);
      if (el) el.value = '';
      localStorage.removeItem(`input_cache_${field}`);
    });
    QUICK_TAGS.forEach((tag) => {
      const el = document.getElementById(tag.id);
      if (el) el.checked = false;
      localStorage.removeItem(`input_cache_${tag.id}`);
    });
    HELPER_FIELDS.forEach((field) => {
      const el = document.getElementById(`input-${field}`);
      if (el) el.value = '';
      localStorage.removeItem(`input_cache_${field}`);
    });
    updateHelperResults();
    localStorage.removeItem(CHANNEL_CACHE_KEY);
    localStorage.removeItem(LEGACY_CHANNEL_CACHE_KEY);
    const channelSelect = getChannelSelect();
    if (channelSelect) channelSelect.value = '';
    detectedTags = [];
    saveDetectedTags();
    renderDetectedTags();
    lastResult = '';
    setDetectInfo('');
    document.getElementById('phone-alert-portar').style.display = 'none';
    document.getElementById('phone-alert-adicional').style.display = 'none';
    document.getElementById('phone-alert-contacto').style.display = 'none';
    document.getElementById('phone-alert-movistar').style.display = 'none';
    document.getElementById('phone-alert-same').style.display = 'none';
    document.getElementById('chat-alert-id').style.display = 'none';
    document.getElementById('chat-alert-dn').style.display = 'none';
    document.getElementById('chat-alert-eid').style.display = 'none';
    resetTouched();
    missingPanelOpen = false;
    document
      .getElementById('missing-details-panel')
      .classList.remove('visible');
    updateFormActionsState({});
    document.getElementById('status').textContent = '🧹 Datos borrados.';
    setTimeout(() => {
      document.getElementById('status').textContent = '';
    }, 2000);
  });

  // Cargar estado inicial
  document.addEventListener('DOMContentLoaded', () => {
    // Cargar campos desde localStorage
    ALL_INPUT_FIELDS.forEach((field) => {
      const el = document.getElementById(`input-${field}`);
      if (!el) return;
      const saved = localStorage.getItem(`input_cache_${field}`);
      if (saved) el.value = saved;
    });

    // Cargar los campos del helper (viven en su propio cache)
    HELPER_FIELDS.forEach((field) => {
      const el = document.getElementById(`input-${field}`);
      if (!el) return;
      const saved = localStorage.getItem(`input_cache_${field}`);
      if (saved) el.value = saved;
    });

    // Restaurar las etiquetas de contacto marcadas
    QUICK_TAGS.forEach((tag) => {
      const el = document.getElementById(tag.id);
      if (!el) return;
      el.checked = localStorage.getItem(`input_cache_${tag.id}`) === '1';
      el.addEventListener('change', () => {
        localStorage.setItem(`input_cache_${tag.id}`, el.checked ? '1' : '0');
        processData();
      });
    });

    // Dropdown del canal: populate + restaurar el elegido
    populateChannelSelect();
    loadChannel();

    // Etiquetas extra detectadas en respond.io (persisten con el panel)
    loadDetectedTags();
    renderDetectedTags();

    const channelSelect = getChannelSelect();
    if (channelSelect) {
      channelSelect.addEventListener('change', () => {
        saveChannel(channelSelect.value);
        processData();
      });
    }

    // Restaurar producto activo
    const savedProduct = localStorage.getItem('active_product') || 'POS_ESIM';
    selectProduct(savedProduct);

    // Escuchar eventos input y doble clic en cada campo
    ALL_INPUT_FIELDS.forEach((field) => {
      const el = document.getElementById(`input-${field}`);
      if (!el) return;

      el.addEventListener('input', () => {
        // Marca el campo como tocado en la PRIMERA pulsación (no en blur) para
        // que las inline alerts aparezcan incluso si el operador nunca sale
        // del input. Idempotente: el guard evita reasignaciones innecesarias.
        if (!isTouched(field)) markTouched(field);
        processData();
      });

      // Doble clic → pegar del portapapeles (nueva línea si ya hay contenido)
      attachPasteOnDoubleClick(el);
    });

    // Refresca los resultados del helper con lo que se restauró del cache
    updateHelperResults();
  });

  // Zona auxiliar (helper)
  setupHelper();

  // Detección automática desde respond.io (funciona desde otra ventana).
  const detectBtn = document.getElementById('btn-detect');
  if (detectBtn) detectBtn.addEventListener('click', detectFromRespond);

  // Asignar click a botones de producto
  document.querySelectorAll('.btn-product').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const prod = e.target.getAttribute('data-product');
      selectProduct(prod);
    });
  });
}

// ─── HELPERS DE INYECCIÓN Y AUTOLLENADO ──────────────────────────────────────

async function getTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

// Obtiene los datos acumulados parseados
function getAccumulatedData() {
  const allowedFields = PRODUCT_FIELDS[activeProduct] || [];
  let combinedText = '';
  allowedFields.forEach((field) => {
    combinedText += '\n' + document.getElementById(`input-${field}`).value;
  });
  const parsed = parseData(
    combinedText,
    activeProduct,
    document.getElementById('input-linea')
      ? document.getElementById('input-linea').value
      : '',
    document.getElementById('input-cac')
      ? document.getElementById('input-cac').value
      : '',
    document.getElementById('input-direccion')
      ? document.getElementById('input-direccion').value
      : '',
    getFieldOverrides(),
  );
  parsed.producto = getCleanProductName(activeProduct, parsed.esEsim);
  return parsed;
}

// Muestra un mensaje en la barra de estado por un tiempo dado.
function setStatus(message, duration = 3000) {
  const status = document.getElementById('status');
  if (!status) return;
  status.textContent = message;
  setTimeout(() => {
    status.textContent = '';
  }, duration);
}

// ─── DETECCIÓN DESDE RESPOND.IO ─────────────────────────────────────────────
//
// El panel vive en su propia ventana y respond.io en otra. No se depende de
// la pestaña activa: se buscan todas las pestañas de respond.io, se elige la
// más reciente/activa y se le inyecta respond.js con chrome.scripting.
//
// respond.js devuelve una promesa con { ok, data, meta }. El panel sólo
// escribe los campos que encontró: si el operador scrollea y vuelve a
// detectar, lo nuevo se suma sin borrar lo anterior.

// Pestañas de respond.io, de la más probable a la menos probable.
async function getRespondTabs() {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query) return [];

  let tabs = [];
  try {
    tabs = await chrome.tabs.query({ url: 'https://app.respond.io/*' });
  } catch (err) {
    tabs = [];
  }

  // Fallback: algunos permisos no dejan filtrar por URL. Se piden todas y se
  // filtra por la URL que el host_permission permite leer.
  if (!tabs.length) {
    const allTabs = await chrome.tabs.query({}).catch(() => []);
    tabs = allTabs.filter((tab) =>
      (tab.url || '').startsWith('https://app.respond.io/'),
    );
  }

  return tabs
    .filter((tab) => typeof tab.id === 'number')
    .sort((a, b) => {
      if (a.active !== b.active) return a.active ? -1 : 1;
      const aAccessed = a.lastAccessed || 0;
      const bAccessed = b.lastAccessed || 0;
      if (aAccessed !== bAccessed) return bAccessed - aAccessed;
      return (b.id || 0) - (a.id || 0);
    });
}

// Campos que faltan según el producto activo. No se piden CAC y EID a la vez:
// el producto decide cuál corresponde.
function getDetectedMissing(data) {
  const fields = PRODUCT_FIELDS[activeProduct] || [];
  const missing = [];

  if (!data.chatId) missing.push('ID del chat');
  if (!data.chatDn) missing.push('DN del chat');
  if (fields.includes('plan') && !data.plan) missing.push('Plan');
  if (fields.includes('linea') && !data.linea) missing.push('Línea');
  if (fields.includes('curp') && !data.curp) missing.push('CURP');
  if (fields.includes('direccion') && !data.direccion) missing.push('Dirección');
  if (fields.includes('cac') && !data.cac) missing.push('CAC');
  if (fields.includes('eid') && !data.eid) missing.push('EID');

  return missing;
}

function setDetectInfo(message, tone) {
  const info = document.getElementById('detect-info');
  if (!info) return;
  info.textContent = message || '';
  info.classList.remove('ok', 'warn', 'error');
  if (tone) info.classList.add(tone);
}

// Vuelca lo detectado en los inputs del panel. Los campos vacíos NO se
// tocan: así el operador puede scrollear y volver a detectar para completar
// datos sin perder lo anterior.
function applyRespondData(data) {
  const setText = (id, value) => {
    if (value === undefined || value === null || value === '') return false;
    const el = document.getElementById(id);
    if (!el) return false;
    el.value = value;
    // Cache explícito: los campos ocultos para el producto activo no los
    // guarda processData(), pero tienen que sobrevivir al recargar el panel.
    localStorage.setItem(`input_cache_${id.replace(/^input-/, '')}`, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  };

  setText('input-plan', data.plan);
  setText('input-chat-id', data.chatId);
  setText('input-chat-dn', data.chatDn);
  setText('input-linea', data.linea);
  setText('input-curp', data.curp);
  setText('input-direccion', data.direccion);
  setText('input-cac', data.cac);
  setText('input-eid', data.eid);

  // Etiquetas del contacto que vinieron en el chat. Se comparan contra el
  // catálogo de casillas con coincidencia EXACTA (mayúsculas y minúsculas
  // incluidas): un tag inventado o con otra capitalización no se marca.
  const matchedTags =
    data.tagsFound && Array.isArray(data.tags)
      ? CHECKBOX_TAGS.filter((label) => data.tags.includes(label))
      : [];

  // Las dos casillas fijas del panel.
  if (data.tagsFound && Array.isArray(data.tags)) {
    QUICK_TAGS.forEach((tag) => {
      const el = document.getElementById(tag.id);
      if (!el) return;
      const present = matchedTags.includes(tag.label);
      el.checked = present;
      localStorage.setItem(`input_cache_${tag.id}`, present ? '1' : '0');
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // Las etiquetas que no tienen checkbox propio se guardan aparte para
    // mandarlas a las casillas del form (se muestran bajo el dropdown).
    detectedTags = matchedTags.filter(
      (label) => !QUICK_TAGS.some((tag) => tag.label === label),
    );
    saveDetectedTags();
    renderDetectedTags();
  }

  // El canal del composer va al dropdown del panel (otro campo del form).
  let unknownChannel = '';
  if (data.channelTag) {
    const match = CHANNEL_OPTIONS.find(
      (option) =>
        normalizeTagLabel(option) === normalizeTagLabel(data.channelTag),
    );
    if (match) {
      const select = getChannelSelect();
      if (select) {
        select.value = match;
        saveChannel(match);
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } else {
      // El canal existe en respond pero no en el catálogo del panel. Se
      // limpia el dropdown para no dejar un canal de otro chat.
      unknownChannel = data.channelTag;
      const select = getChannelSelect();
      if (select) {
        select.value = '';
        saveChannel('');
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }

  processData();
  return { unknownChannel, matchedTags };
}

async function detectFromRespond() {
  const btn = document.getElementById('btn-detect');
  if (!btn) return;

  const originalHtml = btn.innerHTML;
  btn.disabled = true;
  btn.textContent = 'Buscando…';
  setDetectInfo('Buscando datos en respond.io…', '');
  setStatus('🔎 Buscando datos en respond.io…', 60000);

  try {
    if (typeof chrome === 'undefined' || !chrome.scripting?.executeScript) {
      throw new Error('La API de extensiones no está disponible.');
    }

    const tabs = await getRespondTabs();
    if (!tabs.length) {
      throw new Error(
        'Abrí respond.io en otra pestaña (app.respond.io) y volvé a intentar.',
      );
    }

    let detected = null;
    let lastError = '';

    for (const tab of tabs) {
      try {
        // El auto-scroll necesita saber qué comentarios buscar. El producto
        // activo se pasa por un global del mundo aislado.
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: (productKey) => {
            globalThis.__ffRespondProduct = productKey;
          },
          args: [activeProduct],
        });

        const results = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['respond.js'],
        });

        const candidate = results?.[0]?.result;
        if (candidate?.ok) {
          detected = candidate;
          break;
        }
        lastError = candidate?.error || 'No se pudieron leer los datos.';
      } catch (err) {
        lastError = err?.message || String(err);
      }
    }

    if (!detected) {
      throw new Error(
        lastError || 'No se pudieron leer los datos de respond.io.',
      );
    }

    const previousChatId = valueOf('input-chat-id').trim();
    const applied = applyRespondData(detected.data);
    const missing = getDetectedMissing(detected.data);

    const foundParts = [];
    if (detected.data.chatId) foundParts.push(`ID ${detected.data.chatId}`);
    if (detected.data.plan) foundParts.push(`plan ${detected.data.plan}`);
    if (detected.data.linea) foundParts.push('línea');
    if (detected.data.curp) foundParts.push('CURP');
    if (detected.data.direccion) foundParts.push('dirección');
    if (detected.data.cac) foundParts.push('CAC');
    if (detected.data.eid) foundParts.push('EID');
    if (detected.data.tags?.length) {
      const names = applied.matchedTags;
      foundParts.push(
        names.length === 0
          ? `${detected.data.tags.length} tag(s) del chat, ninguno del catálogo`
          : names.length <= 3
            ? `etiquetas: ${names.join(', ')}`
            : `${names.length} etiquetas del catálogo`,
      );
    }
    if (detected.data.channelTag) {
      foundParts.push(detected.data.channelTag);
    }

    const notes = [];
    if (applied.unknownChannel) {
      notes.push(
        `"${applied.unknownChannel}" no está en el dropdown del panel`,
      );
    }
    if (
      previousChatId &&
      detected.data.chatId &&
      previousChatId !== detected.data.chatId
    ) {
      notes.push(
        `el panel tenía el chat ${previousChatId}; revisá lo que no se detectó`,
      );
    }

    const summary = foundParts.length
      ? foundParts.join(' · ')
      : 'no encontré datos';
    const chatLabel = detected.data.chatId || '?';

    if (missing.length > 0) {
      const extra = notes.length ? ` ${notes.join(' · ')}.` : '';
      setDetectInfo(
        `⚠ Chat ${chatLabel} · ${summary}. Faltan: ${missing.join(', ')}.${extra}`,
        'warn',
      );
      setStatus(`⚠ Detectado parcial. Faltan: ${missing.join(', ')}`, 7000);
    } else if (notes.length > 0) {
      setDetectInfo(
        `⚠ Chat ${chatLabel} · ${summary}. ${notes.join(' · ')}.`,
        'warn',
      );
      setStatus('⚠ Datos cargados, revisá las observaciones.', 6000);
    } else {
      setDetectInfo(`✅ Chat ${chatLabel} · ${summary}.`, 'ok');
      setStatus('✅ Datos detectados y cargados.', 2500);
    }

    if (detected.meta?.warnings?.length) {
      console.warn('[respond]', detected.meta.warnings);
    }
  } catch (err) {
    const message = err?.message || String(err);
    setDetectInfo(`⚠ ${message}`, 'error');
    setStatus(`⚠ ${message}`, 6000);
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalHtml;
  }
}

// Ejecuta una función del content script en la pestaña activa.
// Devuelve el resultado del content script, o null si no se pudo ejecutar.
async function executeOnForm(pageFunctionName, data) {
  const tab = await getTab();
  if (!tab?.id) {
    setStatus('⚠ No se encontró una pestaña activa.');
    return null;
  }

  if (!tab.url?.startsWith('https://docs.google.com/forms/')) {
    setStatus('⚠ Abre un Google Form en la pestaña activa.');
    return null;
  }

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async (pageFuncStr, d) => {
        if (!window.FormFiller) {
          return {
            ok: false,
            error:
              'Content script no inyectado. Hacé F5 en la pestaña del form y volvé a clickear.',
          };
        }
        const fn = window.FormFiller?.[pageFuncStr];
        if (typeof fn !== 'function') {
          return {
            ok: false,
            error: `window.FormFiller.${pageFuncStr} no es función (${typeof fn}). Recargá la extensión y la pestaña del form.`,
          };
        }
        return await fn(d);
      },
      // Chrome sólo acepta args serializables: si no hay datos (botón de
      // prueba), se manda sólo el nombre de la función.
      args: data === undefined ? [pageFunctionName] : [pageFunctionName, data],
    });

    return results?.[0]?.result || null;
  } catch (err) {
    console.error(err);
    setStatus('⚠ Sin permiso para esta página. Recarga la extensión.');
    return null;
  }
}

// Manda a rellenar la página N ejecutando fillPageN sobre la pestaña activa.
// content/index.js se inyecta automáticamente vía content_scripts (manifest.json).
async function runFillerOnPage(pageFunctionName) {
  const data = getAccumulatedData();
  if (!data) return;

  const { valid } = validateRequiredData(data, activeProduct);
  if (!valid) {
    setStatus('⚠ Completa todos los datos requeridos antes de rellenar.');
    return;
  }

  const r = await executeOnForm(pageFunctionName, data);
  if (!r) return;

  if (r.ok) {
    const failed = r.failed || [];
    if (failed.length > 0) {
      setStatus(
        `⚠ ${r.filled} campo(s) rellenados. No se pudo: ${failed.join(', ')}.`,
        6000,
      );
    } else {
      setStatus(`✅ ${r.filled} campo(s) rellenados.`, 2000);
    }
  } else {
    const errMsg = r?.error ? `: ${r.error}` : '';
    setStatus(`⚠ No se pudieron rellenar los campos${errMsg}`, 5000);
  }
}

// Eventos a los botones de autocompletar
if (typeof document !== 'undefined') {
  document
    .getElementById('btn1')
    .addEventListener('click', () => runFillerOnPage('fillPage1'));
  document
    .getElementById('btn2')
    .addEventListener('click', () => runFillerOnPage('fillPage2'));
  document
    .getElementById('btn3')
    .addEventListener('click', () => runFillerOnPage('fillPage3'));
}

// Conditional exports for Node.js / CJS testing (browser-safe, no behavior change).
// Exports are limited to pure values + functions; DOM-coupled glue
// (processData, selectProduct, updateFormActionsState, validatePhones,
// validateChat, getAccumulatedData, runFillerOnPage, pasteIntoInput) is
// intentionally omitted and tested at the integration / E2E layer.
// validateEmail is exported because its inline alerts are smoke-tested with
// the mini-DOM of tests/helper-panel.test.js.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    isFieldEmpty,
    isPhoneFieldInvalid,
    validateRequiredData,
    validateEmail,
    getMissingFieldLabel,
    getCleanProductName,
    getDetectedMissing,
    getSelectedTags,
    markTouched,
    isTouched,
    resetTouched,
    hasAnyTouchedInProduct,
    PRODUCT_TEMPLATES,
    FIELD_LABELS,
    PHONE_FIELDS,
    PRODUCT_FIELDS,
    PRODUCT_REQUIRED_FIELDS,
    ALL_INPUT_FIELDS,
    QUICK_TAGS,
    CHANNEL_OPTIONS,
    TAG_CATALOG,
    CANAL_ONLY_TAGS,
    CHECKBOX_TAGS,
    mergeTagLabels,
    normalizeTagLabel,
    readChannelCache,
  };
}
