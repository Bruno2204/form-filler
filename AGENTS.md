# Form Filler — Guía del proyecto

Documento de referencia para humanos y agentes de IA. **Leer antes de modificar código.**

## Propósito

Extensión Chrome (Manifest V3) que:

1. Recibe bloques de texto pegados por el operador (datos de línea, CURP, dirección, CAC, chat, etc.).
2. Los parsea y valida según el **tipo de producto** seleccionado.
3. Muestra un **resultado formateado** listo para copiar.
4. **Autocompleta** un Google Form (`docs.google.com/forms/*`) en 3 páginas mediante los content scripts de `content/`.

La UI vive en el **panel lateral** (`side_panel` → `popup.html`). No hay popup clásico ni botón flotante en la página.

Para pasar el **dominio** (planes, parseo, validaciones, etiquetas, mapeo al form)
a otra IA o a un proyecto hermano, enviar `PROJECT-BRIEF.md`. Este archivo
(`AGENTS.md`) es la guía de desarrollo de la extensión.

---

## Arquitectura de archivos

| Archivo | Rol |
|---------|-----|
| `manifest.json` | MV3: permisos, side panel, service worker, orden de los content scripts |
| `background.js` | Abre el side panel al clic en el icono de la extensión |
| `popup.html` | UI: estilos inline, inputs, checkboxes, botones, resultado, zona helper |
| `popup.js` | Lógica UI, plantillas, validación, inyección al form, vista del helper |
| `parser.js` | Parseo heurístico de textareas → objeto `parsed` |
| `helper.js` | Zona auxiliar: validación de línea, nombre completo y bloque CAC (funciones puras) |
| `respond.js` | Detección desde respond.io: se inyecta on-demand con `chrome.scripting.executeScript`. Lee contact details, tags, canal del composer y comentarios. Funciones puras + extracción DOM |
| `content/constants.js` | `SELECTORS` del DOM de Google Forms |
| `content/utils.js` | Helpers puros: normalización de texto, matching de opciones |
| `content/helpers.js` | Helpers DOM: `setInput`, `findInputByLabel`, `selectDropdownOption`, `fillCheckboxes` |
| `content/fillPage1.js` | Relleno de la página 1 (incluye las etiquetas de contacto) |
| `content/fillPage2.js` | Relleno de la página 2 (forma de envío) |
| `content/fillPage3.js` | Relleno de la página 3 (plan elegido, género, EID…) |
| `content/index.js` | Expone `window.FormFiller` |
| `sheets.js` | *(parkeado)* Registro de venta en el Sheet: fila, link/gid, validación y POST al Apps Script (funciones puras). No está conectado al panel |
| `apps-script/appendRow.gs` | *(parkeado)* Script que se pega una vez en el spreadsheet (no lo carga la extensión) |

```
Usuario pega datos → popup.js (processData)
                         ↓
                   parser.js (parseData)
                         ↓
              PRODUCT_TEMPLATES → lastResult → botón Copiar
                         ↓
         btn1/btn2/btn3 → chrome.scripting → content/fillPageN.js

Botón Helper → helper.js (validación / formateo) → resultados propios (no toca el form)

Botón Detectar → chrome.tabs.query(respond.io) → executeScript(respond.js)
                         ↓
              inputs del panel (mismos campos, mismo cache)
```

Los content scripts se cargan solos vía `content_scripts` del manifest (en orden):
`constants` → `utils` → `helpers` → `fillPage1` → `fillPage2` → `fillPage3` → `index`.
Al agregar un archivo nuevo, agregarlo también al manifest.

---

## Permisos (`manifest.json`)

| Permiso | Uso |
|---------|-----|
| `activeTab` | Pestaña activa para inyectar script |
| `scripting` | `executeScript` con `content.js` |
| `sidePanel` | Panel lateral con `popup.html` |
| `clipboardRead` | Botones ⎘ pegar desde portapapeles |
| `host_permissions` | `https://docs.google.com/forms/*` (autollenado) y `https://app.respond.io/*` (detección desde otra ventana). Al reactivar el registro en el Sheet hay que volver a agregar los hosts de esa feature |

Tras añadir permisos, el usuario debe **recargar la extensión** en `chrome://extensions`.

---

## Tipos de producto

Claves internas (`data-product` / `activeProduct`):

| Clave | Etiqueta UI | ESIM | CAC | Plan requerido | Venta |
|-------|-------------|------|-----|----------------|-------|
| `POS_ESIM` | POS ESIM | ✓ | — | ✓ | `pos` |
| `POS_CAC` | POS CAC | ✓ | ✓ | ✓ | `pos` |
| `LN_ESIM` | LN ESIM | ✓ | — | ✓ | `pos` |
| `LN_CAC` | LN CAC | — | ✓ | ✓ | `pos` |
| `PRE_ESIM` | PRE ESIM | ✓ | — | — | `pre` |
| `PREPAGO` | PREPAGO | — | ✓ | — | `pre` |
| `ADIC_CAC` | ADIC CAC | — | ✓ | ✓ | `pos` |

### Mapeo producto → Google Form (`getCleanProductName`)

Usado en `content.js` para seleccionar el radio **Producto**:

| Clave | `data.producto` |
|-------|-----------------|
| `POS_ESIM` | `PORTABILIDAD POSPAGO E-SIM` |
| `POS_CAC` | `PORTABILIDAD POSPAGO` |
| `LN_ESIM` | `LÍNEA NUEVA E-SIM` |
| `LN_CAC` | `LÍNEA NUEVA` |
| `PRE_ESIM` | `LÍNEA NUEVA PREPAGO` |
| `PREPAGO` | `PORTABILIDAD PREPAGO` |
| `ADIC_CAC` | `ADICIÓN` |

**No cambiar estos strings** sin verificar que coinciden con los `data-value` del formulario real.

---

## Inputs de la UI

Convención de IDs: `input-{field}` y `group-{field}`.

| Campo | ID input | Tipo | Contenido esperado |
|-------|----------|------|-------------------|
| Plan | `input-plan` | text | Nombre o código corto del plan (campo dedicado, no va en línea) |
| Línea | `input-linea` | textarea | DN, NIP, correo (heurístico por línea) |
| CURP | `input-curp` | textarea | Nombre, apellidos, CURP, sexo, fecha, estado |
| Dirección | `input-direccion` | textarea | Calle, CP, colonia, números |
| CAC | `input-cac` | textarea | Línea 1: CAC, 2: CP, 3: FVC |
| Chat ID | `input-chat-id` | text | ID del chat / lead |
| Chat DN | `input-chat-dn` | text | DN Respond (`+52…`) |
| EID | `input-eid` | text | 5 dígitos (solo productos ESIM) |
| Etiquetas | `input-etiqueta-*` | checkbox | Reapertura / Prospección IA (visibles en **todos** los productos) |

### Etiquetas vs. canal (vocabulario)

Son **dos campos distintos** del form y no hay que mezclarlos:

| Término | Qué es | En el form | Catálogo | En el código |
|---------|--------|------------|----------|--------------|
| **Etiquetas** | Casillas (checkboxes) | «Etiquetas del contacto (Selecciona todas las etiquetas que tenga el contacto)» | **88** | `QUICK_TAGS` (las 2 fijas), `CHECKBOX_TAGS` (las 88), `TAG_CATALOG` (referencia: 88 + 4 solo canal) → `parsed.etiquetas` |
| **Canal** | Dropdown (una sola opción) | «¿Línea telefónica a la que se comunica?» | **65** | `CHANNEL_OPTIONS` (las 65 en el panel) → `parsed.canal` |

Los catálogos **no** son iguales: 61 en común; solo del canal,
`Abandono Google`, `Abandono Meta`, `Convertia Google eSIM` y
`reapertura_IA_VOZ`; solo de las casillas, las 27 `Reapertura_*`, `CCN *`,
`Recupero *`, `Prospección IA`, etc. El panel ofrece las 65 del canal (incluye
las 4 que no son casillas).

**La pregunta de etiquetas es obligatoria en el form**: si el operador no
marca ninguna, Google Forms no deja enviar. La extensión no lo valida (las
etiquetas no son obligatorias en el panel); sólo rellena las que se marquen.

`TAG_CATALOG` es el catálogo de **referencia** (92): las 88 de las casillas
más las 4 que solo existen en el canal (marcadas). No es el catálogo del
canal: sirve de referencia de qué etiquetas existen y para agregar opciones
nuevas al dropdown (las 65 del panel están acá).

Ambas listas se mantienen en **orden alfabético** (sin distinguir mayúsculas ni
tildes): el `<select>` del panel se llena en el orden del array, así que agregar
una etiqueta es insertarla en su lugar alfabético. `tests/popup.test.js` lo
verifica para las dos listas.

### Etiquetas del contacto (casillas)

| Fuente | Constante | UI | Cache |
|--------|-----------|-----|-------|
| Casillas fijas | `QUICK_TAGS` | `input-etiqueta-*` (checkbox) | `input_cache_{id}` = `'1'`/`'0'` |
| Etiquetas extra detectadas | `detectedTags` | `#detected-tags` (solo lectura) | `input_cache_detected_tags` (JSON) |
| Canal (una sola) | `CHANNEL_OPTIONS` | `select-canal` | `input_cache_canal` (label) |

`detectedTags` son las etiquetas del chat de respond.io que **son casillas del
form** pero no tienen checkbox propio en el panel (ej. `CCN 3`, `Reaperturas
META`). Se suman a `parsed.etiquetas` y se listan bajo el dropdown para que el
operador sepa qué se va a marcar.

Los checkboxes **no** son campos de texto: viven en `QUICK_TAGS`, fuera de
`ALL_INPUT_FIELDS` (que asume `input-{field}.value`). Su grupo nunca se oculta
y no son obligatorios.

**Cómo funcionan:**

- El dropdown del canal es un `<select>` con un placeholder (`"Sin etiqueta
  adicional"`) y las opciones de `CHANNEL_OPTIONS`. Elige **un solo** canal: no
  hay botón de agregar ni chips, el `value` del select ES el estado.
- El placeholder (valor vacío) significa "ningún canal".
- `getSelectedTags()` combina las casillas fijas, `detectedTags` y el canal con
  `mergeTagLabels()` (dedupe sin acentos ni mayúsculas). **A propósito**: el
  canal se manda dos veces al form, a las casillas y al dropdown (ver abajo).
- **Limpiar** vacía las casillas, borra `detectedTags`, resetea el dropdown y
  borra los caches (también la clave legacy `input_cache_etiqueta_extra`).
- `readChannelCache()` migra el canal guardado con la clave vieja
  (`input_cache_etiqueta_extra`) a `input_cache_canal`, así el operador no
  pierde la selección al actualizar.

**Reapertura ≠ variantes.** "Reapertura" a secas es una etiqueta distinta de
`Reapertura_Caido`, `Reapertura_Nip`, `Reapertura_Prospecto`, etc. La que se usa
siempre es la simple — por eso está en `QUICK_TAGS` y no en el canal.
"Reaperturas META" y "Reaperturas GOOGLE" (en plural) son etiquetas **distintas**
de "Reapertura", no sus variantes con guion bajo: ésas sí están en el canal.

### El canal se manda a DOS campos del form

El canal elegido en el dropdown del panel se selecciona **dos veces** en el
form, a propósito:

| Dato | Campo | Destino en el form |
|------|-------|--------------------|
| `parsed.etiquetas` (array) | Casillas "Etiquetas del contacto" | `fillCheckboxes` |
| `parsed.canal` (string) | Dropdown "¿Línea telefónica a la que se comunica?" (Pág 1) | `selectDropdownByHeading` |

`getSelectedTags()` mete el canal dentro de `parsed.etiquetas` (merge con las
casillas) y `getFieldOverrides()` lo manda además en `parsed.canal`. **No es un
bug**: el form pide el canal en las casillas y en el dropdown.

El dropdown del form exige **coincidencia exacta** (`minScore = 95`): sin eso
"Reapertura" haría match con "Reaperturas META" (prefijo, score 70) y se
marcaría la opción vecina. Las 65 opciones del panel matchean exacto (100).

El texto canónico conserva la tilde (`Prospección IA`) y el matching con el form es
**insensible a acentos y mayúsculas** (`normalizeLabel` en `content/utils.js`), así que el
match sigue funcionando si el form escribe "Prospeccion IA".

### Visibilidad por producto (`PRODUCT_FIELDS` en `popup.js`)

Actualizar **las tres** tablas al añadir un producto o campo:

- `PRODUCT_FIELDS` — qué grupos mostrar
- `PRODUCT_REQUIRED_FIELDS` — qué campos parseados son obligatorios
- `PRODUCT_TEMPLATES` — texto del resultado formateado

```javascript
// popup.js — fuente de verdad para visibilidad
PRODUCT_FIELDS = {
  POS_ESIM:  ['plan', 'linea', 'curp', 'direccion', 'chat-id', 'chat-dn', 'eid'],
  POS_CAC:   ['plan', 'linea', 'curp', 'direccion', 'cac', 'chat-id', 'chat-dn'],
  LN_ESIM:   ['plan', 'linea', 'curp', 'direccion', 'chat-id', 'chat-dn', 'eid'],
  LN_CAC:    ['plan', 'linea', 'curp', 'direccion', 'cac', 'chat-id', 'chat-dn'],
  PRE_ESIM:  ['linea', 'curp', 'chat-id', 'chat-dn', 'eid'],
  PREPAGO:   ['linea', 'curp', 'cac', 'chat-id', 'chat-dn'],
  ADIC_CAC:  ['plan', 'linea', 'curp', 'cac', 'chat-id', 'chat-dn'],
}
```

`ALL_INPUT_FIELDS` debe listar **todos** los campos posibles (usado en clear, cache, listeners).

Campos dedicados pasados al parser vía `getFieldOverrides()`:

```javascript
{ plan, chatId, dnChat, eid, etiquetas }
// desde input-plan, input-chat-id, input-chat-dn, input-eid y los checkboxes marcados
```

`getFieldOverrides()` es la **fuente única**: la usan `processData` y `getAccumulatedData`,
así el form nunca recibe datos distintos de los que muestra el panel.

---

## Flujo de parseo (`parser.js`)

### Entrada principal

```javascript
parseData(raw, productKey, lineaRawText, cacRawText, direccionRawText, fieldOverrides)
```

- `raw`: texto concatenado de campos visibles (para regex `ETIQUETA: valor`).
- `lineaRawText`, `cacRawText`, `direccionRawText`: textareas específicos.
- `fieldOverrides`: `{ plan, chatId, dnChat, eid, etiquetas }` — **prioridad sobre heurística**.

### Plan: normalización (`normalizePlan`)

El dropdown **Plan elegido** del form ofrece exactamente:

`Prepago`, `PLAN PRO 11`, `PLAN PRO 13 ILIMITADO`, `PLAN PRO 16`, `PLAN PRO 20`,
`PLAN PRO 30`, `PLAN PRO ILIMITADO`, `PLAN 10`.

`PLAN_OPTIONS` (lista real del form) y `PLAN_ALIASES` (código corto → plan canónico) son la
fuente de verdad en `parser.js`:

| El operador escribe | Se resuelve a |
|---------------------|---------------|
| `30`, `20`, `16`, `11`, `10` | `PLAN PRO 30`, `PLAN PRO 20`, `PLAN PRO 16`, `PLAN PRO 11`, `PLAN 10` |
| `13` | `PLAN PRO 13 ILIMITADO` |
| `ilimitado` | `PLAN PRO ILIMITADO` |
| `pro 30`, `PRO 30`, `plan pro 30` | `PLAN PRO 30` |
| `pro 13 ilimitado` | `PLAN PRO 13 ILIMITADO` |
| texto libre (`Plan Anual`) | sin cambios |

El plan ya normalizado viaja al **resultado formateado** y al dropdown del form.
El panel muestra la resolución en vivo bajo el input (`30 → PLAN PRO 30`).
Si cambia la lista de opciones del form, actualizar `PLAN_OPTIONS` y `PLAN_ALIASES`.

### Reglas heurísticas

**`parseLineaField`** — por línea, sin etiquetas:

| Patrón | Asignación |
|--------|------------|
| Contiene `@` | email (normalizado: minúsculas y sin acentos) |
| 4 dígitos exactos | NIP |
| 8–15 dígitos | teléfono (orden según producto) |
| Texto restante | se ignora (el nombre del titular de `ADIC_CAC` sale de la CURP) |

**Correo (`normalizeEmail` / `isEmailValid`)**: se pasa a minúsculas y se le
quitan los acentos (`Adrián@gmail.com` → `adrian@gmail.com`), pero **la ñ se
conserva** (`Muñoz@Gmail.com` → `muñoz@gmail.com`); el panel avisa porque no
todos los sistemas la aceptan. Sólo se permiten letras (incluida ñ), números y
`. _ - +` (además de `@`): cualquier otro símbolo (`espacios`, `#`, `$`, `%`,
`&`, comas…) es un **carácter especial no permitido** y el correo queda
inválido. La estructura debe ser `usuario@dominio.tld`.

**eSIM sólo Gmail/iCloud (`isEsimAllowedEmail`)**: para `POS_ESIM`, `LN_ESIM` y
`PRE_ESIM` el sistema sólo envía la eSIM a correos `gmail.com` o `icloud.com`.
Si el dominio es otro, el panel muestra alerta y bloquea Pág 1/2/3. La lista
vive en `ESIM_ALLOWED_EMAIL_DOMAINS` (`parser.js`). En productos CAC no aplica.

`parseData` expone `emailValid`, `emailHadAccents`, `emailHasEnie`,
`emailInvalidChars` y `emailAllowedForEsim` para que el panel avise y bloquee el
autollenado.

Teléfonos por producto:

| Productos | phones[0] | phones[1] |
|-----------|-----------|-----------|
| POS_ESIM, POS_CAC, PREPAGO | dnPortar | dnAdicional |
| LN_ESIM, LN_CAC, PRE_ESIM | dnContacto | — |
| ADIC_CAC | dnMovistar (línea base del titular) | dnContacto |

En **ADIC_CAC** el primer DN es la línea base a la que se adiciona: viaja al
mensaje formateado (`DN MOVISTAR`) pero **no** al Google Form. El form sólo
recibe `dnContacto` (segundo DN) en "DN de contacto".

**LN (LN_ESIM, LN_CAC, PRE_ESIM) — regla de fallback en `parseData`:** el operador puede pegar un DN de contacto en `input-linea` y ese dato **no se overridea nunca**. Si no hay DN en el textarea de línea, `dnContacto` cae al `dnChat` (DN por el cual el cliente se comunica — DN Respond). Cadena de fallback:

1. `lineaData.dnContacto` (primer phone en `input-linea`) si existe.
2. `formatContactPhone(dnChat)` si no hay phone en línea (los mexicanos quedan
   en 10 dígitos; los internacionales, completos con `+`).
3. `cleanPhone(get('DN CONTACTO'))` (regex sobre el texto crudo) como último recurso.

Misma regla aplica a `data.dn` (que se usa en `fillPage1` para el campo "DN de contacto" del Google Form).

**`parseCacField`**: línea 1 = CAC, 2 = CP, 3 = FVC (año actual vía `new Date().getFullYear()` si solo dd/mm — el reloj del sistema se usa en parseo; los tests congelan el reloj con `vi.setSystemTime`).

**`parseDireccionField`**: 1–4+ líneas con reglas de calle/colonia/CP/números.

**Teléfonos**: `cleanPhone()` quita no-dígitos y prefijo `52` si length > 10.

**DN chat**: el DN del chat **siempre trae lada** (`+xx`). `formatDnChat()` la
respeta: si viene con `+` y no es `+52`, no se adivina ni se pasa a `+52`
(`+1 905-243-9316` → `+19052439316`), sin recortar a los últimos 10 dígitos.
`+521` es el "1" legado de WhatsApp en México y se reduce a `+52` + 10 dígitos.
Sin `+`, 10 dígitos se completan con `+52`. `normalizeChatDn()` en `respond.js`
aplica la misma regla. El DN de contacto de LN usa `formatContactPhone()` (10
dígitos para México, número completo con `+` para el resto) y
`isPhoneFieldInvalid()` acepta `+` + 11–15 dígitos.

**Correo**: `normalizeEmail()` (minúsculas + sin acentos) y `isEmailValid()`
(caracteres permitidos + estructura `usuario@dominio.tld`). Ver la nota de
correo en «Reglas heurísticas».

**EID**: exactamente 5 dígitos; `eidValid` boolean; obligatorio solo si `esEsim` (`POS_ESIM`, `LN_ESIM`, `PRE_ESIM`).

### Salida (`parsed`)

Campos clave usados downstream:

`nombres`, `apellido1`, `apellido2`, `nombreCompleto`, `email`, `emailValid`, `emailHadAccents`, `emailHasEnie`, `emailInvalidChars`, `emailAllowedForEsim`, `plan`, `planRaw`, `planShort`, `nip`, `dnPortar`, `dnAdicional`, `dnContacto`, `dnMovistar`, `dn` (= dnContacto), `curp`, `fecha`, `genero`, `lugarNacimiento`, `calle`, `numExt`, `numInt`, `cpDireccion`, `colonia`, `nombreCAV`, `cpCAC`, `fvc`, `chatId`, `dnChat`, `eid`, `eidValid`, `nombreTitular`, `esEsim`, `esCAC`, `etiquetas`, `producto` (añadido en popup.js).

- `plan` → plan ya normalizado y **completo** (`PLAN PRO 20`): es lo que recibe el dropdown del form.
- `planShort` → la forma **corta** (`PRO 20`): es lo que se muestra en "PLAN:" del resultado formateado.
- `planRaw` → lo que escribió el operador (se usa para el preview `30 → PLAN PRO 30`).
- `etiquetas` → array con las etiquetas de contacto que se mandan a las
  casillas del form: las 2 fijas, las **extra detectadas en respond.io**
  (`detectedTags`) y el **canal** del dropdown (que se manda también a las
  casillas).
- `nombreTitular` → sólo en `ADIC_CAC`; se arma con el nombre del bloque de
  CURP (`nombre(s)` + apellidos). El texto suelto de "Datos de línea" se ignora.

---

## Validación (`popup.js`)

Cuatro capas independientes:

1. **`validatePhones`** — alertas inline si DN ≠ 10 dígitos o portar === adicional.
2. **`validateChat`** — alertas si chat parcial o EID inválido en ESIM.
3. **`validateEmail`** — alerta inline si el correo tiene **caracteres especiales
   no permitidos**, estructura inválida, o (en eSIM) un dominio que no sea
   Gmail/iCloud. Si sólo se quitaron acentos, muestra el correo formateado
   (`email-info`); si lleva **ñ**, muestra un aviso amarillo (`email-warn`) sin
   bloquear.
4. **`validateRequiredData`** — bloquea botones Pág 1/2/3; muestra badge «Faltan datos».

Reglas especiales:

- `curp` es obligatoria en **todos** los productos, sin excepción: si falta, se
  bloquean Pág 1/2/3. `tests/popup.test.js` lo verifica como invariante.
- `eid` solo se exige si `d.esEsim`.
- `email` se bloquea si `emailValid === false`, si `emailInvalidChars` no está
  vacío, si termina en `...` (texto truncado al copiar) o si es eSIM con un
  dominio distinto de `gmail.com` / `icloud.com` (`emailAllowedForEsim === false`).
- `dnSame` si `dnPortar === dnAdicional` en productos de portabilidad.
- `dnAdicional` es **opcional** en porta (POS_ESIM, POS_CAC, PREPAGO): si falta, la plantilla renderiza `DN ADICIONAL: SN` y los botones Pág 1/2/3 quedan habilitados (no bloquea avance). El chequeo `dnSame` se preserva gateado por `required.includes('dnPortar')` para que el duplicado silenciosamente no deje de chequearse al sacar `dnAdicional` del required.

---

## Resultado formateado

`PRODUCT_TEMPLATES[activeProduct](parsed)` genera el texto del resultado.

**El panel NO lo muestra**: no hay título "Resultado Formateado" ni textarea. El texto
queda en la variable `lastResult` (`popup.js`) y el botón verde **Copiar** lo manda al
portapapeles con `copyText()` (textarea temporal + `execCommand('copy')`).

Para verlo, hay que copiarlo. Al agregar campos a las plantillas, verificar que el texto
siga siendo lo que el operador espera pegar en el sistema de destino.

---

## Zona auxiliar — Helper (`helper.js`)

Botón **Helper** en el header (al lado de los productos). **No es un producto**: no
rellena el Google Form, sólo valida y formatea datos. Es una **vista alternativa**
del panel: al activarla se esconden los campos de producto, el resultado y los
botones de acción; al elegir un producto vuelve el flujo normal.

| Pieza | Dónde | Qué hace |
|-------|-------|----------|
| Botón | `popup.html` (`#btn-helper`) + `.btn-helper` | Abre/cierra la vista del helper |
| Textareas | `#input-helper-linea`, `#input-helper-nombres`, `#input-helper-cac` | Datos a validar/formatear |
| Lógica pura | `helper.js` | `validateLineaData`, `formatFullName`, `parseCacBlock`, `formatCacBlock` |
| UI | `popup.js` (`setupHelper`, `renderHelper*`, `setHelperMode`) | Render y eventos |

`helper.js` se carga como script clásico **después** de `parser.js` y **antes** de
`popup.js` (ver el `<script>` al final de `popup.html`). Sus funciones son puras
(sin DOM): se prueban desde `tests/helper.test.js`.

### 1. Validación de la línea

Mismo formato que los textareas de portabilidad (un valor por línea, sin
etiquetas): 1er teléfono = DN a portar, 2º = DN de contacto, 4 dígitos = NIP,
línea con `@` = correo.

`validateLineaData(text)` devuelve un check por dato (`ok` / `invalid` /
`missing`) más `oddNumbers` (números que no son NIP ni DN y el parser
descarta en silencio) y `extraTexts` (texto que el parser ignora).

- Los DNs se normalizan con la **misma regla que `cleanPhone()`** de `parser.js`
  (se acepta `+52` / `52` con 12 dígitos). La equivalencia está blindada por un
  test: si `helperDigits()` y `cleanPhone()` divergen, el test falla.
- El correo se normaliza y valida con las **mismas reglas que `parser.js`**
  (`helperNormalizeEmail` / `helperIsEmailValid`): minúsculas, sin acentos y sólo
  los caracteres permitidos. La equivalencia también está blindada por un test.
  Si sólo se quitaron acentos, el check queda `ok` y el detalle avisa; los
  caracteres especiales se reportan como `invalid`.
- Un número de 5 a 7 dígitos se reporta como **NIP mal pegado**, no como
  "no encontrado".
- El `DN de contacto` es **opcional** (en portabilidad es el DN adicional): si
  falta se muestra neutro, no como error.

### 2. Nombre completo

`formatFullName(text)` arma el nombre completo a partir del bloque de la CURP,
con o sin etiquetas:

```
Nombre(s): Carlos Alberto          Carlos Alberto
Primer apellido: López      →     López
Segundo apellido: Duarte         Duarte
```

→ `Carlos Alberto López Duarte`

Las etiquetas se detectan con una **lista cerrada** (`HELPER_NAME_LABEL_RE`), no
con un patrón genérico "lo que haya antes de los dos puntos": con un patrón
genérico, `Carlos Alberto Primer apellido: López` (todo en una línea) perdería
el nombre, porque "Carlos Alberto Primer apellido" parece una etiqueta.

#### Mensajes de chat

Debajo del resultado hay **4 botones** (`.btn-msg`, grid de 2 columnas) que
arman el mensaje que se le manda al cliente con el nombre ya puesto. Los
textos viven en `HELPER_NAME_MESSAGES` (`helper.js`) y el placeholder `{nombre}`
se reemplaza por el nombre completo:

| Botón | Mensaje |
|-------|---------|
| Cambio cía. + Plan Pro | `Bien, haremos el cambio de compañía a nombre de {nombre} con el Plan Pro ` |
| Línea nueva + Plan Pro | `Bien, haremos la línea nueva (con número nuevo) a nombre de {nombre} con el Plan Pro ` |
| Cambio cía. (prepago) | `Bien, haremos el cambio de compañía a nombre de {nombre}` |
| Línea nueva (prepago) | `Bien, haremos la línea nueva (con número nuevo) a nombre de {nombre}` |

Los dos primeros son para productos **con plan**; los dos últimos son los de
**prepago** (`PREPAGO` y `PRE_ESIM`, que no tienen plan).

Los dos con plan **terminan en espacio** ("con el Plan Pro "): el operador
manda el mensaje al cliente y escribe el plan justo después, sin tener que
agregar el espacio a mano. **No hacer `.trim()` de estos textos** — el test
`los mensajes con plan dejan un espacio al final` lo blinda.

Al clickear un botón: el mensaje aparece en el resultado de la sección, se
copia al portapapeles y el botón muestra "¡Copiado!". Si no hay nombre, no
hace nada y avisa en la barra de estado.

### 3. CAC → CAC / CP / FVC

```
CAC Hermosillo
                                              ← (línea vacía)
Calle: Blvd. Solidaridad 56, Col: El Sahuaro, Hermosillo, Sonora, Cp: 83170
03/11/2026                                   ← (opcional)
```

→ tres líneas: `CAC Hermosillo` / `83170` / `03/11/2026` (el mismo formato que
el textarea "Datos CAC" del panel).

- 1ª línea no vacía → el CAC (textual).
- Dirección → la 1ª línea que **no** es fecha y termina en 4 o 5 dígitos
  (`HELPER_CP_RE`). El dígito anterior no puede ser un número, para no tomar los
  últimos 5 dígitos de un número más largo.
- Fecha → `dd/mm/yyyy`, `dd/mm/yy` o `dd/mm` (se completa con el año actual).
  Una línea de 2 partes sólo es una fecha si la segunda parte **cabe como mes**
  (`03/26` no es una fecha: no trae mes).

**Fecha por defecto (FVC)**: el día siguiente. Si hoy es **sábado o domingo** se
salta un día extra (sábado → lunes, domingo → martes). Después se salta cualquier
día de `HELPER_NO_FVC_DATES` (`YYYY-MM-DD`, feriados/puentes); si ese salto cae en
fin de semana, sigue al día hábil (sábado → lunes, domingo → martes). El resultado
siempre lleva el año de 4 dígitos.

```javascript
// helper.js — días que no tienen FVC
const HELPER_NO_FVC_DATES = new Set([
  '2026-11-16',
  '2026-11-17',
  '2026-11-18',
]); // TEMPORAL: el 19/11 sí hay
```

Los días se agregan como **datos**: no hace falta tocar lógica. Si un día deja de
aplicar, se borra su entrada (y el `describe "defaultFvcDate — días sin FVC"` de
`tests/helper.test.js`).

---

## Autocompletado Google Form (`content/`)

Los content scripts se inyectan solos vía `content_scripts` del manifest (no hace falta
`executeScript` para cargarlos). API global:

```javascript
window.FormFiller.fillPage1(data)
window.FormFiller.fillPage2(data)
window.FormFiller.fillPage3(data)
```

Cada `fillPageN` devuelve `{ ok, filled, failed[] }`: `failed` lista los campos que **no**
se pudieron rellenar, y el panel los muestra ("⚠ 8 campos rellenados. No se pudo: Plan elegido").
Antes se contaba un intento como un acierto y el panel podía dar un ✅ falso.

### Página 1

- Dropdown **Nombre** → fijo `"Bruno"`.
- Radio **Producto** → `data.producto`.
- Inputs: nombre cliente, fecha nacimiento, CURP, DN contacto, email, id lead, dn chat. En ADIC el nombre/CURP/fecha/sexo/estado son los del **titular** (salen del bloque de CURP) y el DN de contacto es el segundo DN de la línea.
- Checkboxes **Etiquetas del contacto** → las marcadas en `data.etiquetas`.
- Dropdown **¿Línea telefónica a la que se comunica?** → `data.canal`
  (el del dropdown del panel). Coincidencia **exacta** (`minScore = 95`): sin
  ese umbral "Reapertura" matchearía "Reaperturas META". El heading del form
  termina en `&nbsp;` — `normalizeLabel` lo colapsa.

### Página 2

- Radio **Forma de envío**: CAC / ESIM pospago / ESIM línea nueva según `data.esEsim` y tipo.
- CAC: nombre CAV, CP.

### Página 3

- DN portar (o `"En espera"` en línea nueva y adición), NIP, número orden, lugar nacimiento, género, ESIM sí/no, línea nueva, equipo EID, FVC (CAC), plan elegido, últimos 5 dígitos EID.
- Dropdown **Usuario Backend** → siempre `"CHT00096"` (fijo, como el nombre "Bruno").

### Helpers DOM (`content/helpers.js`)

- `setInput` — setter nativo + eventos `input`/`change`/`blur`.
- `findInputByLabel` — busca por texto en `.M7eMe`.
- `selectDropdownOption` — abre el listbox, matchea por `data-value` → texto exacto →
  número de plan, hace **click directo** en la opción y **verifica** que quedó
  seleccionada. Devuelve `{ ok, label, error }`.
- `fillCheckboxes` — marca los checkboxes de una sección (ej. "Etiquetas del contacto")
  verificando `aria-checked`. Lo que el operador no marcó se deja como esté.
  Busca en **todos** los bloques de la sección (`findQuestionBlocks`), no sólo
  en el primero: el form puede repartir las casillas en varios bloques del DOM
  y buscar uno solo dejaba tags sin marcar (hoy las 88 vienen en uno, pero la
  regla sigue). `collectCheckboxes` deduplica los
  elementos repetidos (el selector de bloques matchea la misma pregunta dos
  veces: contenedor `CP1oW` + hijo `geS5n`).
- `findQuestionBlock`, `findQuestionBlocks`, `collectCheckboxes`, `toggleCheckbox` — supporting de los anteriores.
- `selectDropdownByHeading(heading, valor, minScore)` — `minScore > 0` exige
  coincidencia **exacta** (data-value o texto). Sin él, el matching laxo
  (prefijo = 70, contiene = 50) puede marcar la opción vecina: en el catálogo
  de etiquetas "Reapertura" haría match con "Reaperturas META". El dropdown de
  etiquetas de la Pág 1 usa `minScore = 95`; el de planes usa `0` (porque
  resuelve códigos cortos como "30" → "PLAN PRO 30").

### Esperas: MICROTASK primero, nunca fija

**Regla del proyecto: NUNCA `sleep(ms)` para esperar un cambio de estado del
DOM.** Se usa `waitFor(predicado, timeout)`, que espera en **dos fases**:

1. **Microtask** (primero, y es lo habitual). Google Forms corre sobre Angular:
   tras el click, el change detection se dispara al **vaciar el microtask
   queue**. Un yield de microtask alcanza para que el DOM ya esté actualizado.
2. **Macrotask** (respaldo). Si el cambio no llegó por microtask (un rAF o un
   timer dentro del form), se cede al event loop. El primer fallback usa **0 ms**
   (el cambio se aplica al final de la tarea en curso) y después se separa:
   `[0, 0, 1, 2, 4, 8]` y luego 16 ms.

**Por qué el orden importa.** Un microtask **no deja pintar al navegador**; un
macrotask sí. Medido en el navegador (simulando el change detection de Angular):

| Estrategia | Tiempo | Pinturas |
|------------|--------|----------|
| `setTimeout(16)` (macrotask) | 34 ms | **4** → el menú se ve parpadear |
| Yield de microtask | **0 ms** | **0** → el menú nunca se ve |

O sea: con microtask primero, el relleno no sólo es rápido — **el menú abierto
no llega a pintarse nunca**. El operador sólo ve el dropdown ya con el valor.

**No cerrar el popup con Escape.** Tras seleccionar, NO se llama
`closeListbox`: Google Forms cierra el popup solo en su propio ciclo, y Escape
podría **deseleccionar** lo recién elegido. `closeListbox` queda sólo para la
ruta de fallo (donde no hay selección que perder).

**La detección de "ya está abierto" va ACOTADA a la opción buscada.** La Pág 1
tiene varios dropdowns ("Nombre" con 25 opciones, "Producto" con 64) y al abrir
uno sus opciones se van a un popup en el body. Si la detección mirara
*CUALQUIER* opción fuera del trigger, el dropdown siguiente creería que ya
está abierto sin haberlo abierto: el click caería sobre la opción recortada
(que no recibe el click) y no se seleccionaría nada. Por eso
`hasPopupOption(trigger, valor)` busca sólo la opción con ese `data-value`.

Reglas:

- El `timeout` de `waitFor` es el **peor caso**, no el caso normal. No se
  agranda "por las dudas": un timeout holgado hace que un fallo tarde más en
  detectarse.
- Después de un click, la verificación mira **todas** las opciones con ese
  `data-value` (`isSelectedAnywhere`): el marcador puede quedar en la copia
  del popup o en el original del trigger.


### DOM real de los dropdowns de Google Forms

Verificado contra el form real (experimento del botón de prueba). **Ojo: el click
sintético NO es un click de usuario y hay que respectar esta mecánica:**

- El trigger es `div[role="listbox"]` (`jsname="W85ice"`) y las opciones cuelgan de
  él: `div[role="option"][data-value="…"]`.
- **El click va al div interno** (`div[jsname="LgbsSe"]`), no al listbox. Google Forms
  delega los handlers por `jsname`: el handler del listbox espera `LgbsSe`, así que
  clickear el `div[role=listbox]` no dispara nada.
- **Para abrir van `mousedown` + `mouseup`, y NADA de `click`**: el `mouseup` abre el
  menú y el `click` lo vuelve a cerrar (por eso se veía abrir dos veces). El `click`
  se reserva para elegir la opción.
- Si el operador dejó el dropdown abierto a mano, no se manda ningún evento (el
  `mouseup` haría toggle y lo cerraría).
- `aria-expanded="true"` del trigger es la única señal fiable de que el menú abrió.
  Las opciones **siempre están en el DOM** (con el menú cerrado están recortadas pero
  conservan su layout), así que su visibilidad no dice nada.
- Al abrir, las opciones **se mueven** al popup (`div.OA0qNb`), y el popup **se va del
  bloque de la pregunta** (al body). Hay que elegir la opción que está **fuera** del
  trigger (`findVisibleOption`): la original queda recortada y no recibe el click.
- Al seleccionar, la opción vuelve al trigger con `aria-selected="true"` (y
  `tabindex="0"`). El marcador puede quedar en la original o en la copia: la
  verificación busca `aria-selected` en **todas** las opciones con ese `data-value`.
- La primera opción es el placeholder (`data-value=""`, texto "Elegir") → se descarta.
- La **misma página tiene varios dropdowns** con sus opciones en el DOM (pág. 1:
  "Nombre" con 25 y "Producto" con 64). Además, al abrir un dropdown, los popups de
  los OTROS pueden quedar visibles: nunca se buscan las opciones "en general", se
  toman del popup del dropdown que se está llenando.
- **Nunca barrer el menú con las flechas**: deja el dropdown scrolleado al final y
  el form hecho un bollo. Si el click no selecciona, se informa el fallo.
- Efecto colateral: al abrir/cerrar el menú, el trigger puede quedar con opciones
  duplicadas (25 → 50) hasta la siguiente apertura. No afecta: el matching es por
  `data-value` y al abrir se elige la copia del popup.

### Matching de opciones (`content/utils.js`, funciones puras y testeables)

`optionMatchScore` ordena: `data-value` exacto (100) > texto exacto (95) > número de plan
(90/88) > prefijo (70/65) > contiene (50/45). `findBestOption` elige el mejor y desempata
por etiqueta más corta. La comparación es **insensible a acentos y mayúsculas**.

**Fragilidad**: selectores acoplados al DOM de Google Forms (`div[jsmodel="CP1oW"]`,
`div.geS5n`, `.M7eMe`, `div[role="radio"]`, `div[role="checkbox"]`). Cambios en el form
pueden romper el relleno sin afectar parseo/plantillas.

### OJO: la pregunta aparece DOS veces en el DOM

El selector de bloques `div[jsmodel="CP1oW"], div.geS5n` matchea **la misma pregunta dos
veces** (el contenedor `CP1oW` y su hijo `geS5n`). Consecuencias:

- Rellenar **por heading** (`selectDropdownByHeading`) llenaba el mismo dropdown dos
  veces: se veía abrir y cerrar dos veces. Ahora se agrupan los bloques por **identidad
  del trigger** (un trigger = un dropdown).
- El resto del código (radio, inputs, dropdowns con `break`) toma solo el primer match,
  así que no sufre el duplicado.

---

## Detección desde respond.io

Botón **Detectar de Respond** (barra debajo del grid de productos). Lee el chat
abierto en `https://app.respond.io/` y vuelca los datos en los mismos inputs del
panel. **No** rellena el Google Form: eso sigue siendo `btn1`/`btn2`/`btn3`.

### Funciona con respond en OTRA ventana

El panel no usa la pestaña activa. Busca **todas** las pestañas de respond con
`chrome.tabs.query({ url: 'https://app.respond.io/*' })`, las ordena (activa
primero, después `lastAccessed`) y les inyecta `respond.js` con
`chrome.scripting.executeScript({ files: ['respond.js'] })`. Si la primera
pestaña no tiene un chat abierto, prueba la siguiente.

Por eso `host_permissions` incluye `https://app.respond.io/*`. **No** hace falta
el permiso `tabs`: el host permission alcanza para filtrar por URL y leer
`tab.url` de esas pestañas. El `host_permission` también permite inyectar en una
pestaña que no está activa.

### Qué lee

| Dato | Origen en respond | Destino en el panel |
|------|-------------------|---------------------|
| ID del chat | `Contact details` → texto `ID: 563981990` (fallback: URL `/inbox/<id>`) | `input-chat-id` |
| DN de chat | `[data-read-only-field-id="phone"] input` | `input-chat-dn` (`+52…`) |
| Producto | bloque `[data-read-only-field-id]` cuya etiqueta contiene `Producto` (valor en `txt-body` o en el `input`) | `input-plan` (sólo el número/plan) |
| Tags del contacto | `[data-pendo="messages-add-tag"] .v-chip` | casillas fijas (`QUICK_TAGS`) + etiquetas extra (`detectedTags`) |
| Canal del composer | `[data-pendo="messages-message-composer-channel-switcher"]` (label "Reaperturas GOOGLE - to: …") | `select-canal` (se corta en `- to:`) |
| CURP / línea / dirección / CAC / EID | comentarios `[data-pw="comment-bubble"]` | `input-curp`, `input-linea`, `input-direccion`, `input-cac`, `input-eid` |

El valor de cada bloque de `Contact details` se lee por **estructura**
(`[class*="txt-caption"]` para la etiqueta y `[class*="txt-body"]` fuera de la
etiqueta para el valor), no sólo por `innerText`: respond puede devolver
`"🛒Producto nueva 20 eSIM"` en una sola línea y entonces el valor quedaría
vacío (fue el bug de "nueva 20 eSIM" sin plan). El fallback posicional queda
para layouts viejos.

**Cuando el campo está en modo edición (Vuetify) el valor NO está en
`txt-body`**: el bloque trae un `<input>` (o `<textarea>`) y el dato vive en
`input.value` — por ejemplo `value="nueva 11 eSIM"`. `fieldInputValue()` lo lee
y se usa cuando `fieldLines()` no encontró valor. Es el caso que dejaba
«Faltan: Plan» con cualquier plan: el caption se encontraba, pero el valor
parecía vacío.

Si `Contact details` está cerrado, se clickea `[data-pw="btn-toggle-contact-drawer"]`
y se espera a que aparezca el drawer. Las etiquetas de los campos de
`Contact details` se comparan sin acentos ni mayúsculas (`normalizeLabel`),
igual que en el form. El canal del composer se busca en `CHANNEL_OPTIONS`; si
no está, se limpia el dropdown y se avisa (no se inventa una opción).

**Etiquetas del chat: coincidencia EXACTA.** `readTags()` devuelve el texto de
los chips. `applyRespondData()` se queda sólo con las que están en
`CHECKBOX_TAGS` (las 88 casillas del form) comparando con `===`: `CCN 3` entra;
`ccn 3` o `tagrandom1234` no. Las dos fijas (Reapertura, Prospección IA) marcan
sus checkboxes; el resto va a `detectedTags` y se manda a las casillas del
form. Las 4 de `CANAL_ONLY_TAGS` se ignoran como casilla. Bajo el dropdown se
muestra `Del chat: …` con lo detectado, y **Limpiar** lo borra.

**El drawer puede hidratarse en dos tiempos.** Primero renderiza el ID y el
teléfono; los campos personalizados (Producto) pueden aparecer después. Por eso
`detectRespondData` usa `readContactDetailsSettled()`: reintenta hasta que
Producto tenga valor (hasta 900 ms; si el bloque ya está montado y vacío, corta
a los 250 ms). Además, al terminar de recorrer los comentarios se **vuelve a
leer** `Contact details` y se completa lo que faltaba, porque el hilo puede
tardar en scrollear. Los valores vacíos nunca pisan a los ya leídos.

Esperar no alcanza si el valor **nunca** aparece como texto: en este DOM Producto
estaba montado desde los 0 ms con el valor en `input.value` (ver
`fieldInputValue()` más arriba). Eso se comprobó con una captura temporal del DOM
que ya se retiró.

### Plan desde el campo Producto

El texto real suele ser `porta pro 13 esim`, `p 13 s`, `porta pro ilimitado`,
`p 13 i`, etc. `extractPlanFromProduct()` se queda con:

- `porta pro 13 esim` / `p 13 s` → `13` (el panel lo normaliza a
  `PLAN PRO 13 ILIMITADO`).
- `ilimitado` / `ilim` / `i` suelto → `ilimitado` (o `13` si además hay 13).
- `porta prepago` → `Prepago`.
- Sin número ni ilimitado → `''` (no se toca el plan).

**No se auto-selecciona el producto** (POS/LN, ESIM/CAC): el operador lo elige
como siempre. El plan detectado se escribe en `input-plan` aunque el producto
activo no lo use; queda cacheado para cuando cambie de producto.

### Comentarios: de abajo hacia arriba

Los comentarios internos son las burbujas naranjas
`[data-pw="comment-bubble"]` (no son mensajes del cliente). Se leen de **abajo
hacia arriba**: el primer comentario que matchea cada tipo es el más reciente y
gana. Si el cliente cambió el correo, se queda el último bloque de línea.

`classifyComment()` reconoce:

| Tipo | Regla |
|------|-------|
| **CURP** | Contiene `CURP` + token de CURP o etiquetas `Nombre(s):`. Se guarda el bloque entero. |
| **EID** | Un único dato de 5 dígitos (se tolera `EID: 12345`). |
| **Línea** | Tiene un correo válido (`usuario@dominio.tld`) o es un comentario que **sólo** trae datos de línea (NIP, DNs y la vigencia): `5821 AL 09-12-26` → `5821`. Se extraen DNs de 10 dígitos, NIP de 4 y el correo respetando el orden de las líneas (máx. 2 DNs y 1 NIP, que es lo que usa el parser). El `@` solo no alcanza: las menciones tipo `@Bruno` no son datos de línea. |
| **CAC** | Nombre + CP (4-5 dígitos) + fecha `dd/mm[/yy|/yyyy]`. La fecha es la señal que lo distingue de una dirección. Soporta también el formato con la dirección en una línea (`Calle: … Cp: 83170`). |
| **Dirección** | Calle + CP (4-5 dígitos) + colonia, con o sin `ext`/`int` en el medio. Se limpian las etiquetas `Calle:`/`Colonia:`/`CP:` y `ext 1`/`int 27` quedan como `1`/`27`. Rechaza fechas y correos. |

Los comentarios normales (`Si pero aqui dimos mucha vuelta con el plan`,
`La nip esta vencida`, etc.) no matchean y se ignoran.

#### Datos de línea repartidos en varios comentarios

El cliente suele contestar el NIP (`5821 AL 09-12-26`) en un mensaje y el
correo / DN en otro. Por eso los datos de línea **se combinan**, no se pisan:
`mergeLineaData()` completa con el comentario viejo lo que al nuevo le falta
(DNs, NIP o correo) y el nuevo manda cuando ya trae el dato. El valor final se
rearma como DNs → NIP → correo, que es el orden que espera `parseLineaField`.

Para que esto no corte el auto-scroll antes de tiempo, `isTargetMet()` sólo da
la línea por completa cuando el texto detectado incluye un correo: un
comentario con sólo el NIP ya se detecta (y se ve en el panel), pero el hilo
sigue subiendo a buscar el correo.

#### Correos recortados

respond recorta el texto visible de los correos largos y **el recorte queda en el
DOM**: `yesenia.ramos292302@gma…` (no es sólo CSS). El `<a>` sí conserva el correo
completo en `href`/`title` (`mailto:…`), así que el correo se lee de ahí: como es
texto recortado, sin esto el regex de correo no matchea (o, peor, toma un TLD
cortado como `user@dominio.co` y deja un correo inválido).

`commentText()` aplica el arreglo sobre el texto del comentario, no sobre el DOM
real (no se muta la página):

| Función | Qué hace |
|---------|----------|
| `emailFromAnchor(anchor)` | Correo completo desde `href`/`title` (`mailto:`), si el enlace es un correo |
| `collectEmailFixes(bubble)` | Pares `{ visible, email }` de los enlaces cuyo texto está recortado |
| `expandTruncatedEmails(text, fixes)` | Reemplaza el recorte (`…` o `...`) por el correo completo |

Los tests están en `tests/respond.test.js` → `correos recortados` (texto y DOM);
el de `commentText` es el que falla si se vuelve a leer sólo el texto visible.

### Auto-scroll

La lista de mensajes está virtualizada: los comentarios viejos no existen en el
DOM hasta scrollear. `collectComments()`:

1. Lee los comentarios visibles.
2. Si al producto activo le falta algún tipo (`PRODUCT_COMMENT_NEEDS`), sube por
   `[data-pw="messages-thread-scroll"]` en pasos de ~85% del viewport.
3. Después de cada paso espera a que aparezcan comentarios nuevos (máx. 600 ms
   por paso, 18 pasos). Si llega arriba y no aparecen más, corta.
4. Al terminar vuelve a la posición original (o al final del hilo si el operador
   estaba abajo).

Si no encuentra todo, el panel lo dice: «Faltan: …». El operador puede scrollear
a mano y volver a clickear **Detectar**: lo nuevo se **suma** sin borrar lo
anterior (sólo se escriben los campos no vacíos). Si el ID del chat detectado es
distinto del que ya estaba en el panel, se avisa para que revise lo que no se
detectó (no se limpia automáticamente; para eso está **Limpiar**).

### Tests

| Archivo | Qué cubre |
|---------|-----------|
| `tests/respond.test.js` | Funciones puras: plan desde Producto, normalización de DN, clasificación de comentarios (CAC/dirección/EID, NIP suelto y `mergeLineaData`), último gana, correos recortados, `isTargetMet`. |
| `tests/respond-panel.test.js` | Glue del panel con mini-DOM + `chrome` mockeado: pestaña en otra ventana, volcado de inputs, checkboxes, dropdown, faltantes, errores, re-detección incremental. |

Los selectores de respond.io son un snapshot de la app real: si respond cambia
el DOM, actualizar `RESPOND_SELECTORS` en `respond.js` y verificar a mano.

---

## Registro de venta en Google Sheet

> **Estado: parkeado (24/11/2026).** El botón **Añadir al Sheet** no está en el
> panel. Queda el código listo para retomar: `sheets.js`, `apps-script/appendRow.gs`
> y `tests/sheets.test.js`. Para reactivarlo: publicar el Web App, pegar la URL en
> `SHEET_WEBAPP_URL`, volver a cargar `sheets.js` en `popup.html`, conectar el botón
> en `popup.js`, agregar los `host_permissions` y restaurar el test del glue.

Cuando está activo, el botón agrega una fila al final de la hoja abierta en la
pestaña activa, con las columnas `Día | ID | Hora | Venta`:

| Columna | Valor |
|---------|-------|
| Día | Fecha del click, `dd/mm` (reloj local) |
| ID | `input-chat-id` (no vacío) |
| Hora | Hora del click, `HH:MM` (24 h) |
| Venta | `pre` para `PREPAGO` / `PRE_ESIM`; `pos` para el resto |

La fila la arma `buildSheetRow()` (`sheets.js`). El valor de Venta sale de
`SHEET_VENTA_BY_PRODUCT`, una tabla explícita: agregar un producto obliga a
decidir pre/pos en vez de caer en un default silencioso.

### Por qué Apps Script y no DOM

Google Sheets dibuja las celdas en **canvas**: no hay inputs que setear como en
el Google Form. Simular clicks/teclas sobre la grilla depende del DOM interno de
Sheets y se rompe sin aviso. Por eso la escritura va por un **Apps Script Web
App** pegado una sola vez en el spreadsheet:

1. Abrir el Sheet → **Extensiones → Apps Script**.
2. Pegar `apps-script/appendRow.gs`.
3. **Implementar → Nueva implementación → Aplicación web**
   - Ejecutar como: **Yo**
   - Quién tiene acceso: **Cualquier persona**
4. Copiar la URL que termina en `/exec`.
5. Pegarla en `SHEET_WEBAPP_URL` (`sheets.js`). No hay configuración en el panel.

La URL vive en el código (constante `SHEET_WEBAPP_URL`), no en `localStorage`. El
script usa `appendRow`, que agrega debajo de la última fila **con datos**.

Ojo con el acceso: "Cualquier persona" significa que quien tenga la URL puede
agregar filas. La URL es larga y aleatoria: tratala como una clave.

### Restricción: solo ese spreadsheet, cualquier pestaña

El link tiene dos identificadores distintos:

```
https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit?gid=<GID>#gid=<GID>
                                          └── el archivo           └── la pestaña
```

- `SPREADSHEET_ID` (`SHEET_SPREADSHEET_ID` en `sheets.js`) es **lo único que se
  restringe**: el botón no escribe en ningún otro spreadsheet.
- `gid` es la **pestaña** (hoja) adentro del archivo. Puede ser cualquiera y
  viaja en el POST para que el script haga `getSheetById(gid)`. Si el link no
  trae gid (o no existe), el script usa la primera hoja.
- `?gid=` y `#gid=` son el mismo dato en dos formatos; `sheets.js` acepta los dos
  y también la variante `/spreadsheets/u/<n>/d/...`.

Si la pestaña activa no es ese spreadsheet, `resolveSheetEntry()` devuelve error
y **no se hace ningún POST**. El chequeo del link va primero; después los datos
que el operador sí puede corregir (ID del chat, producto).

### Request

`postSheetRow()` manda `POST` a la URL del Web App con `Content-Type:
text/plain` (**no** `application/json`: eso dispara un preflight `OPTIONS` que
Apps Script no responde) y este JSON:

```json
{ "gid": "584139336", "dia": "24/11", "id": "123456789", "hora": "13:45", "venta": "pos" }
```

El script responde `{ "ok": true, "hoja": "Ventas" }` o
`{ "ok": false, "error": "…" }`. `postSheetRow()` no lanza: devuelve
`{ ok, hoja?, error? }` y el panel muestra el resultado real. Apps Script
redirige a `script.googleusercontent.com`, por eso ese host también hace falta
en `host_permissions` cuando se reactive.

Pruebas manuales (al reactivar): recargar la extensión y abrir el spreadsheet en
la pestaña activa → completar el ID del chat → **Añadir al Sheet** → la fila
aparece debajo de la última con día/hora del click. Repetir con **otra hoja**
(otro gid) y comprobar que va a esa hoja. Con una pestaña que no es el
spreadsheet, o sin ID del chat, tiene que avisar y no escribir.

---

## Persistencia (`localStorage`)

| Clave | Contenido |
|-------|-----------|
| `active_product` | Clave de producto activo |
| `input_cache_{field}` | Valor de cada input (`plan`, `linea`, `curp`, …) |
| `input_cache_{input-etiqueta-*}` | Estado de cada checkbox de etiquetas (`'1'` / `'0'`) |
| `input_cache_canal` | Canal elegido en el dropdown (un label) |
| `input_cache_detected_tags` | Etiquetas extra detectadas en respond.io (JSON array de labels de casilla) |
| `input_cache_etiqueta_extra` | *(legacy)* clave vieja del canal; `readChannelCache()` la migra a `input_cache_canal` |
| `input_cache_helper-{field}` | Valor de cada textarea del helper (`helper-linea`, `helper-nombres`, `helper-cac`) |

Migración legacy: si `input_cache_eid` contiene saltos de línea, se reparte en chat-id / chat-dn / eid al cargar.

---

## UI — convenciones actuales

- Panel lateral compacto; **sin** bloque de resultado visible (solo el botón Copiar y los datos faltantes).
- Botón pegar: icono `⎘`, 22×22 px, clase `.btn-paste`.
- Productos: grid 4 columnas, clase `.btn-product.active`.
- **Helper**: botón `.btn-helper` en el mismo grid (8ª celda), clase `.view-hidden`
  para esconder una vista. Es una vista **alternativa**: nunca hay un producto y el
  helper activos a la vez.
- **Detectar de Respond**: barra `.detect-section` debajo del grid (`.btn-detect`
  + `.detect-info`). Se esconde en la vista del helper. No es un producto: no
  cambia `activeProduct`, sólo completa inputs.
- **Eliminado**: `floating-button.js` y modal iframe — no reintroducir sin petición explícita.

---

## Checklist al hacer cambios

### Nuevo campo de input

- [ ] HTML: `group-{field}`, `input-{field}`, botón `.btn-paste`
- [ ] `ALL_INPUT_FIELDS`
- [ ] `PRODUCT_FIELDS` por producto afectado
- [ ] `parser.js`: extracción o override
- [ ] `PRODUCT_REQUIRED_FIELDS` si es obligatorio
- [ ] `PRODUCT_TEMPLATES` si aparece en resultado
- [ ] `FIELD_LABELS` para panel de faltantes
- [ ] `content/` si debe rellenar un campo del form
- [ ] Validación inline si aplica (teléfono, EID, etc.)

### Nueva casilla de etiqueta (etiqueta de contacto)

- [ ] `QUICK_TAGS` en `popup.js` (id + label canónico con tilde)
- [ ] HTML: `input-etiqueta-*` en `group-etiquetas` + estilo `.checkbox-item`
- [ ] Cache `input_cache_{id}` y reset en **Limpiar**
- [ ] `parsed.etiquetas` (array) y `fillCheckboxes` en `content/helpers.js`
- [ ] Test de matching con y sin tilde

### Nueva opción del canal (dropdown)

- [ ] `CHANNEL_OPTIONS` en `popup.js` (las 65 del canal; el operador elige una),
      **en su lugar alfabético** (el `<select>` respeta el orden del array)
- [ ] `TAG_CATALOG` en `popup.js` (referencia: casillas + las 4 solo canal),
      también en orden alfabético
- [ ] `CHANNEL_PANEL` en `tests/dropdown-tags.test.js` (misma lista, mismo orden)
- [ ] Test: toda opción del canal existe en `TAG_CATALOG`
- [ ] No duplicar con `QUICK_TAGS` (Reapertura / Prospección IA ya son casillas)

### Canal hacia el form

- [ ] `parsed.canal` en `parser.js` (override + trim)
- [ ] `getFieldOverrides()` en `popup.js` lo pasa como `canal`
- [ ] `getSelectedTags()` lo mete también en `parsed.etiquetas`: el canal se
      selecciona DOS veces en el form (casillas + dropdown)
- [ ] `fillPage1.js`: `selectDropdownByHeading` con `minScore = 95` (exacto)
- [ ] Test: la opción matchea exacta contra el catálogo real del canal
- [ ] Ojo: el catálogo del canal del form (65) ≠ el de las casillas (88)
- [ ] Si cambia el `<select>`: `CHANNEL_CACHE_KEY` + migración en `readChannelCache()`

### Nuevo producto

- [ ] Botón en `.products-grid` con `data-product`
- [ ] Las 4 tablas en `popup.js` (fields, required, template, clean name)
- [ ] Reglas en `parseLineaField` si la asignación de teléfonos difiere
- [ ] Lógica ESIM/CAC en `content/fillPage2/3`

### Cambios en parser

- [ ] Verificar que `processData` y `getAccumulatedData` usan `getFieldOverrides()`
- [ ] No romper `fieldOverrides` para plan/chat/eid/etiquetas
- [ ] Si cambia el plan del form: actualizar `PLAN_OPTIONS` y `PLAN_ALIASES`

### Cambios en el selector de dropdown

- [ ] La lógica de matching va en `content/utils.js` ( pura, testeable)
- [ ] `tests/dropdown.test.js` actualizado
- [ ] Verificar el dropdown sobre el form real (Pág 1 para "Nombre", Pág 3 para "Plan
      elegido" y "Usuario Backend")
- [ ] **Nunca `sleep(ms)` para esperar un cambio del DOM**: usar `waitFor`
      (microtask primero). Un sleep fijo se paga completo aunque el cambio
      ya haya ocurrido, y hace que el navegador pinte el menú abierto

### Cambios en la detección de respond.io

- [ ] Regla pura en `respond.js` (`classifyComment`, `extractPlanFromProduct`,
      `normalizeChatDn`, etc.) + export en el `api` del final
- [ ] `tests/respond.test.js`: caso del comentario real (y un comentario normal
      que NO debe matchear)
- [ ] `tests/respond-panel.test.js`: si cambia el glue del panel, el mini-DOM
      tiene que seguir cubriendo el botón y el volcado de inputs
- [ ] Selector nuevo en `RESPOND_SELECTORS` + verificar contra respond.io real
- [ ] Si cambia `PRODUCT_COMMENT_NEEDS`, revisar el auto-scroll de cada producto
- [ ] Si cambia el catálogo del canal, el composer de respond tiene que
      seguir matcheando una de las opciones de `CHANNEL_OPTIONS`
- [ ] Si cambia el catálogo de casillas: `CHECKBOX_TAGS` (y el test de las
      etiquetas del chat con coincidencia exacta)
- [ ] Recargar la extensión si se tocó `manifest.json` (host_permissions)

### Cambios en manifest

- [ ] JSON válido (sin comas finales)
- [ ] Documentar permiso nuevo en este archivo
- [ ] Content script nuevo listado en `content_scripts` (en orden)

### Cambios en la zona auxiliar (helper)

- [ ] `helper.js`: función pura nueva + export en `module.exports`
- [ ] `popup.html`: textarea (`input-helper-*`) o botón nuevo
- [ ] `popup.js`: `HELPER_FIELDS` (cache) + render + botón `Copiar`
- [ ] `tests/helper.test.js`: caso de la función pura
- [ ] `tests/helper-panel.test.js`: el render (el mini-DOM monta `popup.js` y
      dispara el evento `input`: un `ReferenceError` en esa ruta sale acá)
- [ ] Cache: `input_cache_helper-{field}` + reset en **Limpiar** del helper
- [ ] Si cambia la normalización de DNs: actualizar el test de equivalencia
      con `cleanPhone()` de `parser.js`

### Cambios en el registro del Sheet

- [ ] Lógica pura en `sheets.js` (fila, link/gid, validación, POST) + exports
- [ ] `tests/sheets.test.js`: fila, pre/pos, link/gid y errores del POST
- [ ] (Reactivar) `tests/sheet-panel.test.js`: el mini-DOM monta `popup.js` y clickea el botón
- [ ] (Reactivar) `sheets.js` en `popup.html` + botón en `popup.js` + `host_permissions`
- [ ] `apps-script/appendRow.gs` si cambia el contrato del POST
- [ ] Si cambia el spreadsheet habilitado: `SHEET_SPREADSHEET_ID`
- [ ] Si cambia el deployment: `SHEET_WEBAPP_URL` (constante en `sheets.js`)
- [ ] Recargar la extensión (cambian `host_permissions`) y volver a implementar el
      Web App si cambia el script (**Implementar → Administrar implementaciones**)

---

## Pruebas manuales recomendadas

1. Recargar extensión en `chrome://extensions`.
2. Por cada producto: pegar datos de prueba → verificar resultado formateado y badge de faltantes.
   - **Correo**: `Adrián@Gmail.com` → resultado `adrian@gmail.com` y aviso azul de
     que se quitaron los acentos; `Muñoz@Gmail.com` → se conserva la ñ con aviso
     amarillo; `ana#tag@mail.com` → alerta roja y botones Pág 1/2/3 bloqueados.
   - **eSIM**: con `ana@hotmail.com` → alerta roja «debe ser Gmail o iCloud» y
     botones bloqueados; con `ana@gmail.com` o `ana@icloud.com` → pasa.
3. Botón ⎘ en cada input (requiere `clipboardRead`).
4. Abrir Google Form → Pág 1 (Nombre → Bruno, Producto, etiquetas) / Pág 2 / Pág 3
   (Plan elegido, Usuario Backend → CHT00096, Equipo Modelo → EID).
5. **Limpiar** borra inputs, cache, alertas, desmarca las etiquetas y resetea el dropdown.
6. Cambiar producto oculta/muestra grupos correctos sin perder cache de otros campos.
7. Dropdown de etiquetas: elegir una, volver a elegir otra (reemplaza), recargar el
   panel (persiste) y **Limpiar** (vuelve al placeholder).
8. Pág 1 → el dropdown **¿Línea telefónica a la que se comunica?** queda con la
   etiqueta elegida (es un `<select>` del form, no las casillas).
9. Botón **Helper**: abre la zona auxiliar (los campos de producto se esconden),
   al elegir un producto vuelve al flujo normal, y sólo un botón queda activo.
10. Helper → línea con DN de 9 dígitos, NIP de 5 y correo sin `@` → los tres
    tienen que marcar problema; con datos válidos → "Datos de línea correctos".
11. Helper → nombre con etiquetas y sin etiquetas → los dos dan el nombre completo.
12. Helper → CAC sin fecha → la fecha por defecto es el día siguiente hábil (el
    martes si hoy es lunes; el lunes si hoy es sábado; el martes si hoy es domingo,
    y salta los días de `HELPER_NO_FVC_DATES`).
13. Helper → **Limpiar** (el del helper) vacía sus textareas y su cache; recargar
    el panel conserva lo escrito.
14. Recargar la extensión (hay `host_permissions` nuevo) y abrir
    `https://app.respond.io/` en **otra ventana**.
15. Abrir un chat con `Contact details` visible y clickear **Detectar de
    Respond**: tienen que quedar el ID, el DN de chat, el plan, las dos
    etiquetas y los comentarios (CURP, línea, dirección, CAC/EID).
16. Repetir con el panel en una ventana y respond en otra que **no** está
    activa: la detección no depende de la pestaña activa.
17. Cambiar de chat y clickear **Detectar** enseguida (drawer recién abierto):
    el plan tiene que detectarse sin recargar respond. El valor de Producto
    puede estar en `txt-body` o en el `input` (modo edición de Vuetify): las dos
    formas tienen que dar el plan.
18. Chat con comentarios viejos: clickear **Detectar** sin scrollear → tiene que
    subir solo por el hilo, encontrar los comentarios y volver a la posición
    original.
19. Scrollear a mano hasta un comentario nuevo y volver a clickear **Detectar**:
    lo nuevo se suma y no borra lo que ya estaba.
20. Cambiar a otro chat y detectar: avisa que el ID es distinto para que se
    revisen los campos que no se detectaron. **Limpiar** sigue borrando todo.

---

## Pruebas automatizadas

`npm test` (vitest). Cobertura:

| Archivo | Qué cubre |
|---------|-----------|
| `tests/e2e.test.js` | Cadena completa: datos crudos → `parseData` → resultado formateado (texto exacto esperado) |
| `tests/parser.test.js` | `parser.js`: parseo, `normalizePlan`, plan aliases, `formatPlanForOutput`, overrides |
| `tests/popup.test.js` | `popup.js`: constantes, validación, plantillas, `QUICK_TAGS`, `CHANNEL_OPTIONS`, `TAG_CATALOG`, `mergeTagLabels`, migración del cache del canal |
| `tests/dropdown.test.js` | `content/utils.js`: matching de opciones y etiquetas (puro, sin DOM) |
| `tests/helpers.test.js` | `content/helpers.js`: `fillCheckboxes` y `selectDropdownByHeading` con un mini-DOM simulado |
| `tests/dropdown-tags.test.js` | Matching de los 65 canales del panel contra el catálogo REAL del dropdown del form (65 opciones) |
| `tests/timing.test.js` | Tiempos de las esperas activas: que el camino feliz NO duerma (para que no se pinte el menú) |
| `tests/helper.test.js` | `helper.js`: validación de la línea, nombre completo, bloque CAC y fecha por defecto |
| `tests/helper-panel.test.js` | Render del helper en `popup.js`: mini-DOM + evento `input` real (smoke test del glue de DOM) |
| `tests/respond.test.js` | `respond.js`: plan desde Producto (texto o `input`), DN de chat, clasificación de comentarios (CURP/línea/dirección/CAC/EID, NIP suelto y `mergeLineaData`), correos recortados por respond, último gana, `isTargetMet` y la espera a que `Contact details` hidrate Producto |
| `tests/respond-panel.test.js` | Detección desde respond en `popup.js`: mini-DOM + `chrome` mockeado (otra ventana, volcado de inputs, etiquetas, errores, re-detección) |
| `tests/sheets.test.js` | *(parkeado)* `sheets.js`: fila, pre/pos, link/gid y POST (éxito, error del script, HTTP, sin conexión) |

El resto del código DOM de `content/` **no** tiene tests: se verifica a mano contra el form real.

---

## Trampas de Git en Windows

- **Nunca** `git show :archivo | Set-Content archivo`: PowerShell decodifica la salida con
  el code page de la consola y la reescribe como UTF-8 → **mojibake** (`García` →
  `GarcÃ-a`, `─` → `ÔöÇ`) y el blob commiteado queda corrupto. Usar
  `cmd /c "git show :archivo > archivo"` (redirección cruda) o `[IO.File]::WriteAllText`.
- Al escribir archivos con acentos desde PowerShell, usar
  `[IO.File]::WriteAllText($path, $texto, (New-Object Text.UTF8Encoding($false)))`
  (sin BOM).
- `git add -p` con la entrada pipeada se puede quedar sin respuestas y dejar hunks sin
  staged: **siempre** revisar `git diff --cached` antes de commitear, y verificar que el
  árbol del commit nuevo sea el esperado (`git rev-parse 'HEAD^{tree}'`).

---

## Errores cometidos (leer antes de tocar `content/helpers.js`)

Esta sección existe porque los tres errores de abajo **pasaron los tests** y sólo
se detectaron contra el form real. Ninguno se deduce leyendo el código.

### 1. `closeListbox` (Escape) en la ruta de ÉXITO deseleccionaba

Se agregó "cerrar el popup tras seleccionar" para quitar el tiempo muerto entre
dropdowns. Error: `closeListbox` manda **Escape**, y Escape sobre un listbox
abierto **deselecciona** lo recién elegido. La secuencia era click → verificar
`aria-selected=true` ✓ → Escape → Forms revierte → devolver `ok:true` mentiroso.

Antes de este cambio, `closeListbox` sólo se usaba en la ruta de **fallo**
(donde no hay selección que perder). **No volver a meterlo en la ruta de éxito.**

### 2. La detección de "dropdown abierto" miraba CUALQUIER opción

`hasPopup(trigger)` devolvía `true` si había cualquier opción fuera del
trigger. En la Pág 1 hay varios dropdowns y al abrir uno sus opciones se van a
un popup en el body → el dropdown siguiente creía que ya estaba abierto sin
haberlo abierto → el click caía sobre la opción recortada (que no recibe el
click) → **no seleccionaba nada**.

Por eso `hasPopupOption(trigger, valor)` busca sólo la opción con ese
`data-value`.

### 3. El mini-DOM de los tests era demasiado permisivo

El mock inicial marcaba `aria-selected` con cualquier click y movía las
opciones en un microtask. Con eso el test de regresión **pasaba con el bug y
sin él**: no probaba nada.

Para que un test del DOM de Forms sirva, el mock tiene que replicar **las
tres** cosas del DOM real:

| Comportamiento real | Por qué importa |
|----------------------|----------------|
| Las opciones se mueven a un popup en el **body** | El popup de un dropdown confunde a los demás |
| La mudanza tarda un **macrotask** (layout) | Con microtask el `await` se reanuda después y enmascara la detección prematura |
| La opción recortada (dentro del trigger) **no** recibe el click | Si no, el click "funciona" siempre y el test no falla |

**Regla: un test de regresión tiene que FALLAR con el bug aplicado.** Si pasa
con y sin el fix, no sirve. Verificar revirtiendo el fix a mano.

### 4. Un `ReferenceError` en el render del helper llegó al navegador

El render del helper vive en `popup.js`, y `popup.js` estaba explícitamente
fuera de los tests (`vitest.config.mjs`: "DOM-coupled code … is out of scope").
Efecto: una variable sin declarar (`now`) en `renderHelperCac()` **no la
detectaba ningún test** y llegó al panel del operador como
`Uncaught ReferenceError: now is not defined`.

El fix fue un minuto de más, pero el bug había llegado a producción. El hueco
no era el código: era **no tener tests del glue de DOM de `popup.js`**.

Ahora `tests/helper-panel.test.js` monta un mini-DOM (mismo patrón que
`tests/helpers.test.js`, sin jsdom), importa `popup.js` y dispara el evento
`input` real: es el camino que usa el operador. Cualquier variable sin
declarar en el render revienta el test.

**Reglas que salen de acá:**

- El mini-DOM tiene que replicar lo que el código usa: `classList` real
  (`add`/`remove`/`contains`/`toggle`), `e.target` en los eventos disparados
  (el click de un producto lee `e.target.getAttribute('data-product')`) y
  `querySelectorAll('.btn-product')` devolviendo botones con su
  `data-product`.
- En el navegador `parser.js` / `helper.js` / `popup.js` son **scripts
  clásicos**: sus funciones top-level son GLOBALS y `popup.js` las llama por
  nombre. El test tiene que replicar ese entorno (puente explícito a
  `globalThis`) o el código bajo prueba no encuentra lo que llama.
- Verificado: con el bug aplicado el test falla con el mismo mensaje que el
  navegador (`ReferenceError: now is not defined`).

### 5. El plan faltaba porque Producto se renderiza como `<input>`, no como texto

Síntoma: «Faltan: Plan» en todos los productos; al recargar respond aparecía.
`extractPlanFromProduct()` estaba bien: lo que llegaba vacío era `productText`.

**La primera hipótesis fue que el drawer se hidrataba tarde**, y se agregó la
espera `readContactDetailsSettled()`. Una captura temporal del DOM (pasos a 0,
169, 421 y 938 ms + el HTML del bloque; ya se retiró) la descartó: los cuatro
pasos daban `drawerFound: true`, 18 bloques y `productText: ""`. El HTML del
bloque Producto tenía `<input ... value="nueva 11 eSIM">`: respond usa un campo
Vuetify editable y el dato **no está en `txt-body`**.

Fix: `fieldInputValue()` (lee `input.value` / `textarea.value`) y el producto se
arma con `info.value || fieldInputValue(block)`. La espera se mantuvo como
defensa para el drawer recién abierto.

El test de regresión está en `tests/respond.test.js` → «lee el plan cuando
Producto se renderiza como input (Vuetify)». Verificado que falla con el bug
aplicado (`plan` queda en `''`).

**Reglas que salen de acá:**

- Un formulario editable no siempre expone el valor como texto: hay que leer
  también el control (`input`/`textarea`).
- Una hipótesis de timing no se da por confirmada sin medirla: sin los cuatro
  pasos y el HTML del bloque se hubiera seguido agrandando la espera sin
  arreglar nada. La captura fue temporal y se retiró cuando terminó el
  diagnóstico; si hace falta otra vez, se vuelve a escribir.

### Reglas de proceso que fallan

- **No presentar como "pedido por el usuario" algo que fue interpretación
  propia.** Una vez se anunció "el punto que pediste" sobre un cambio que el
  usuario sólo había descrito como síntoma. Si la solución sale de una
  inferencia, se dice: "esto es lo que encontré que podría ser la causa".
- **Trabajar en una rama desde el principio**, no sobre master (aunque el
  working tree esté limpio: un commit accidental sobre master ya no se
  deshace fácil).
- **Un cambio de performance se mide antes de darse por bueno.** Los tiempos
  se comparan con un banco, no con la impresión.
- **Una extensión cargada en el navegador corre el código que estaba en disco
  cuando se cargó.** Si se edita un archivo y el panel sigue con el error
  viejo, no es que el fix no esté: hay que recargar la extensión y reabrir
  el panel. Antes de culpar al código, comparar la línea del stack trace con
  el archivo actual.

---

## Commits

Un commit = una unidad de trabajo revisable (feature, fix, docs), con sus tests en el
mismo commit. Sin atribución de IA ni `Co-Authored-By`. Si un fix sale de una sesión de
debugging, se **aplastan** los commits iterativos antes de mergear: el historial final
tiene que contar la historia del producto, no la de la depuración.

---

## Decisiones históricas (no revertir sin consultar)

| Decisión | Motivo |
|----------|--------|
| Side panel en lugar de popup/botón flotante | UX preferida del usuario |
| Plan / chat / EID en inputs separados | Pegado granular por campo |
| `clipboardRead` en manifest | API Clipboard en side panel |
| Plan fuera de `parseLineaField` | Campo dedicado `input-plan` |
| Matching de planes por `data-value` + número de plan | "30" no debe elegir "Pro 130" |
| Texto canónico con tilde + matching insensible a acentos | El form puede cambiar "Prospección" por "Prospeccion" |
| Las etiquetas NO van en el Resultado Formateado | Solo se usan para el Google Form |
| Checkboxes de etiquetas fuera de `ALL_INPUT_FIELDS` | Ese array asume inputs de texto |
| Dropdown de canal único, sin botón `+` ni chips | Del dropdown sólo se usa un canal a la vez: el `value` del select es el estado y el form recibe una sola opción |
| Catálogo de las casillas (`TAG_CATALOG`) aparte del subconjunto del canal | `TAG_CATALOG` es la referencia de qué etiquetas existen en las casillas; `CHANNEL_OPTIONS` es lo que el operador elige en el dropdown |
| "Reapertura" simple separada de las variantes `Reapertura_*` | Son casillas distintas en el form; la simple es la que se usa |
| El canal se manda a DOS campos (`etiquetas` + `canal`) | El form pide el canal en las casillas "Etiquetas del contacto" (88 opciones) y en el dropdown "¿Línea telefónica...?" (65 opciones). Son catálogos distintos, pero la misma etiqueta se selecciona en los dos |
| `minScore = 95` para el dropdown del canal | Sin coincidencia exacta, "Reapertura" matchea "Reaperturas META" (prefijo) y se marca la opción vecina |
| Vocabulario "etiquetas" (casillas) vs. "canal" (dropdown) | Son dos campos distintos del form con catálogos distintos (88 vs 65). Llamar a los dos "etiquetas" hacía confundir `FORM_TAGS` (hoy `TAG_CATALOG`) con el catálogo del dropdown |
| Clave de cache `input_cache_canal` con migración desde `input_cache_etiqueta_extra` | Renombrar la clave sin migrar borraba el canal elegido por el operador al recargar el panel |
| El Helper es una **vista alternativa**, no un producto más | No rellena el Google Form: valida y formatea datos. Por eso es excluyente con la vista de producto y no entra en `PRODUCT_FIELDS` / `PRODUCT_TEMPLATES` |
| La FVC por defecto es "el día siguiente", y saltando un día extra si hoy es sábado o domingo | Regla pedida por el operador: sábado → lunes, domingo → martes, lunes → martes |
| Los días sin FVC (feriados/puentes) son **datos** (`HELPER_NO_FVC_DATES`), no lógica | Agregar o quitar un día es editar una entrada; no hay código temporal que recordar borrar |
| La FVC siempre lleva el año de 4 dígitos | El destino espera `dd/mm/yyyy` |
| Etiquetas de nombres con lista cerrada, no patrón genérico | "Carlos Alberto Primer apellido: López" (una sola línea) perdería el nombre con un patrón genérico |
| El helper tiene su propio botón **Limpiar** | El "Limpiar" del panel está escondido en la vista del helper: sin él no había forma de vaciar los textareas |
| Escritura al Sheet vía **Apps Script Web App**, no por DOM | Sheets dibuja las celdas en canvas: simular clicks/teclas es frágil. `appendRow` escribe debajo de la última fila con datos |
| Restringir por `SPREADSHEET_ID`, no por `gid` | El gid identifica la **pestaña**: la feature tiene que funcionar en cualquier hoja del archivo |
| `Content-Type: text/plain` en el POST al Web App | `application/json` dispara un preflight `OPTIONS` que Apps Script no responde |
| `Venta` como tabla (`SHEET_VENTA_BY_PRODUCT`) | Agregar un producto obliga a decidir pre/pos en vez de caer en un default |
| El Sheet debe estar en la pestaña activa | De ahí sale el `gid` de la hoja destino y, a la vez, es la restricción de "solo ese link" |
| La URL del Web App va en `SHEET_WEBAPP_URL` (`sheets.js`), sin UI en el panel | El panel queda sólo con el botón de acción; la URL es un dato de deployment, no algo que el operador cambie seguido |
| Detección de respond vía `tabs.query` + `executeScript` on-demand | El panel vive en otra ventana: no se puede depender de la pestaña activa ni cargar un content script fijo en respond |
| Comentarios de respond de abajo hacia arriba, el último gana | Si el cliente corrigió el correo (o cualquier dato), el comentario más nuevo es el válido |
| Auto-scroll con tope y restauración de la posición | La lista de mensajes está virtualizada: los comentarios viejos no están en el DOM. Se sube solo, pero el operador no pierde el lugar donde estaba leyendo |
| Detectar sólo escribe campos no vacíos (merge) | Permite scrollear a mano y volver a clickear para completar sin perder lo ya detectado. **Limpiar** sigue siendo la acción explícita para borrar |
| Para datos de línea se exige un correo con formato, no sólo `@` | Las menciones de los comentarios (`@Bruno …`) se confundirían con el correo del cliente |
| No auto-seleccionar el producto desde respond | El texto de Producto sólo se usa para el plan; POS/LN y ESIM/CAC los decide el operador |
