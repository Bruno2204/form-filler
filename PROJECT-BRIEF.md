# Form Filler — Brief de dominio

Documento **autocontenido** para pasar el conocimiento de este proyecto a otra IA
(o a otro proyecto que reutilice las mismas reglas de negocio). Describe **qué
datos maneja**, **cómo se interpretan**, **qué se valida** y **qué se envía**.

No habla de la extensión de Chrome en sí (manifest, side panel, service worker,
tests): para eso está `AGENTS.md`. Si el otro proyecto no es una extensión, este
es el archivo que hay que mandar.

---

## 1. Contexto

Operación de venta telefónica de líneas móviles (pospago y prepago). El operador
recibe los datos del cliente por chat/CRM como **texto libre** y los pega en un
panel. El panel:

1. **Parsea** el texto según el tipo de producto (sin etiquetas; el orden de las
   líneas es la estructura).
2. **Valida** los datos y marca los que faltan o están mal.
3. Genera un **texto formateado** para pegar en el sistema de destino.
4. **Autocompleta** un Google Form de 3 páginas con el alta de la línea.

Reglas clave del negocio: los DNs son de 10 dígitos, los NIP de 4, los EID de 5
(solo eSIM), los folios de chat de 9. Los planes se escriben como código corto
(`30`, `13 ilimitado`) y se resuelven contra un catálogo cerrado del formulario.

---

## 2. Glosario

| Término | Significado |
|---------|-------------|
| **DN** | Número telefónico de 10 dígitos (México). Puede venir con `+52`. |
| **DN a portar** | Número del cliente que se cambia de compañía. |
| **DN adicional** | Segundo número del cliente. En portabilidad es opcional. |
| **DN de contacto** | Número por el que se contacta al cliente. En línea nueva es el único número. |
| **DN Movistar** | En adiciones, el número Movistar del cliente. |
| **DN Respond** | Número desde el que el cliente escribió. Formato `+52XXXXXXXXXX`. |
| **NIP** | Clave de 4 dígitos para autorizar la portabilidad. |
| **EID** | Últimos 5 dígitos del identificador del eSIM. Solo productos eSIM. |
| **CAC / CAV** | Centro de Atención / Centro de Atención y Ventas (sucursal). Se registra su nombre, su CP y la FVC. |
| **FVC** | Fecha de venta con el CAC, en `dd/mm/yyyy`. |
| **Chat ID** | Folio del lead: exactamente 9 dígitos. |
| **CURP** | Documento de identidad mexicano (18 caracteres). Se transporta como texto; **no** se valida su formato. |
| **Plan** | Nombre comercial del plan (`PLAN PRO 20`, `Prepago`, …). |
| **Etiqueta** | Tag de marketing/origen del lead. |
| **Producto** | Combinación de tipo de alta (portabilidad / línea nueva / adición) y modalidad de entrega (CAC físico o eSIM). |

---

## 3. Catálogo de productos

Clave interna → etiqueta en el panel → características:

| Clave | UI | eSIM | CAC | ¿Lleva plan? | Lo que pide |
|-------|----|------|-----|--------------|-------------|
| `POS_ESIM` | POS ESIM | ✓ | — | ✓ | plan, línea, CURP, dirección, chat, EID |
| `POS_CAC` | POS CAC | — | ✓ | ✓ | plan, línea, CURP, dirección, CAC, chat |
| `LN_ESIM` | LN ESIM | ✓ | — | ✓ | plan, línea, CURP, dirección, chat, EID |
| `LN_CAC` | LN CAC | — | ✓ | ✓ | plan, línea, CURP, dirección, CAC, chat |
| `PRE_ESIM` | PRE ESIM | ✓ | — | — | línea, CURP, chat, EID |
| `PREPAGO` | PREPAGO | — | ✓ | — | línea, CURP, CAC, chat |
| `ADIC_CAC` | ADIC CAC | — | ✓ | ✓ | plan, línea, CURP, CAC, chat |

Columnas del Google Form:

| Clave | Valor del radio **Producto** |
|-------|------------------------------|
| `POS_ESIM` | `PORTABILIDAD POSPAGO E-SIM` |
| `POS_CAC` | `PORTABILIDAD POSPAGO` |
| `LN_ESIM` | `LÍNEA NUEVA E-SIM` |
| `LN_CAC` | `LÍNEA NUEVA` |
| `PRE_ESIM` | `LÍNEA NUEVA PREPAGO` |
| `PREPAGO` | `PORTABILIDAD PREPAGO` |
| `ADIC_CAC` | `ADICIÓN` |

El matching contra el form es **insensible a acentos y mayúsculas**
(`ADICION` matchea `ADICIÓN`).

Notas de negocio:

- **CAC** = entrega física en sucursal; **ESIM** = entrega digital. No son
  excluyentes con prepago/pospago.
- **Portabilidad** (`POS_*`, `PREPAGO`) = el cliente trae su número.
- **Línea nueva** (`LN_*`, `PRE_ESIM`) = número nuevo; el DN solo se usa como
  contacto.
- **Adición** (`ADIC_CAC`) = línea extra sobre una cuenta existente. Pide dos
  DNs: la **línea base del titular** (sólo va al mensaje) y el **DN de contacto**
  (el único que va al Google Form). El nombre, CURP, fecha, sexo y estado son
  los del titular y salen del bloque de CURP.
- `PRE_ESIM` es **línea nueva prepago** (aunque su clave empiece con `PRE`), y
  `PREPAGO` es **portabilidad prepago**.

---

## 4. Entradas del operador

Todo son bloques de texto **sin etiquetas**, un dato por línea. Cualquier orden
de líneas que respete el formato es válido (el tipo de dato se detecta por
forma, no por posición, salvo donde se indica).

### 4.1 `línea` (textarea)

Contenido por tipo de producto:

```
Portabilidad (POS_ESIM, POS_CAC, PREPAGO)
5512345678          ← DN a portar
5512345679          ← DN adicional (opcional, "SN" si falta)
1234                ← NIP
cliente@correo.com  ← correo
```

```
Línea nueva (LN_ESIM, LN_CAC, PRE_ESIM)
cliente@correo.com
5512345678          ← DN de contacto (opcional: si falta se usa el DN Respond)
```

```
Adición (ADIC_CAC)
5512345678          ← DN de la línea base del titular (sólo mensaje)
5512345679          ← DN de contacto (el que va al form)
cliente@correo.com
```

En adición el nombre del titular **no** se pega acá: sale del bloque de CURP
(§4.2). Cualquier texto suelto en esta sección se ignora.

### 4.2 `CURP` (textarea)

Bloque copiado del sistema de identidad, **con o sin etiquetas**:

```
Nombre(s): Carlos Alberto
Primer apellido: López
Segundo apellido: Duarte
Sexo: Hombre
Fecha de nacimiento: 12/03/1990
Entidad de nacimiento: Sonora
CURP: LODC900312HSRPRR01
```

Se reconocen estas claves (sin distinguir mayúsculas):

| Dato | Claves aceptadas |
|------|------------------|
| nombres | `Nombre(s)`, `Nombre` |
| primer apellido | `Primer apellido`, `Primer_apellido` |
| segundo apellido | `Segundo apellido`, `Segundo_apellido` |
| nombre completo | `Nombre Completo`, `Nombre_Completo` (si no está, se une nombre + apellidos) |
| CURP | `CURP VERIFICADO`, `CURP` |
| fecha | `Fecha de nacimiento`, `FECHA NACIM`, `FECHA_NACIMIENTO` |
| sexo | `Sexo`, `Género`, `Genero` |
| estado | `Entidad de nacimiento`, `Estado de nacimiento`, `ESTADO NACIM`, `ESTADO_NACIMIENTO` |

### 4.3 `dirección` (textarea)

Según la cantidad de líneas:

```
1 línea:   Calle
2 líneas:  Calle / Colonia
3 líneas:  Calle / CP / Colonia
4+ líneas: Calle / …número exterior / …número interior / CP / Colonia
```

En el caso de 4+, la **antepenúltima** es el CP y la **última** la colonia; el
primer renglón del medio es el número exterior y el resto se une como número
interior.

### 4.4 `CAC` (textarea)

```
CAC Hermosillo
83170
03/11/2026
```

1. Nombre del CAC (textual, con o sin la palabra "CAC").
2. CP del CAC.
3. FVC (opcional). Si viene `dd/mm`, el parser le agrega el año en curso.

### 4.5 Campos dedicados

| Campo | Formato | Observaciones |
|-------|---------|---------------|
| **Plan** | `30`, `pro 20`, `13 ilimitado`, `ilimitado`, `Prepago`, texto libre | Se normaliza (ver §5.5). |
| **Chat ID** | 9 dígitos exactos | Folio del lead. |
| **DN Respond** | 10 dígitos o `+52…` | Se normaliza a `+52` + 10 dígitos. |
| **EID** | 5 dígitos | Solo se usa si el producto es eSIM. |

### 4.6 Etiquetas

Dos fuentes distintas, ver §7.

---

## 5. Reglas de parseo

### 5.1 Bloque de línea

Cada línea se clasifica **en este orden**:

1. Contiene `@` → **correo** (se pasa a minúsculas y se le quitan los acentos;
   la **ñ se conserva**: `Muñoz@Gmail.com` → `muñoz@gmail.com`, con aviso).
2. Solo dígitos y longitud **4** → **NIP**.
3. Solo dígitos y longitud **entre 8 y 15** → **teléfono**.
4. Cualquier otra cosa → texto libre que **se descarta**. El nombre del titular
   de `ADIC_CAC` sale del bloque de CURP, no de la línea.

**Caracteres del correo:** sólo se permiten letras (incluida `ñ`), números y
`. _ - +` (además de `@`). Cualquier otro símbolo (espacios, `#`, `$`, `%`, `&`,
comas, etc.) es un **carácter especial no permitido** y el correo queda
inválido. La estructura debe ser `usuario@dominio.tld`.

**eSIM sólo Gmail/iCloud:** para `POS_ESIM`, `LN_ESIM` y `PRE_ESIM` el correo
debe ser `gmail.com` o `icloud.com`; cualquier otro dominio se marca como error
y bloquea el autollenado. En productos CAC no aplica. La lista vive en
`ESIM_ALLOWED_EMAIL_DOMAINS` (`parser.js`).

Antes de medir, se limpia el número: se quitan los no-dígitos y, si empieza con
`52` y tiene más de 10 dígitos, se quita ese prefijo.

Asignación de teléfonos (por orden de aparición):

| Productos | phones[0] | phones[1] |
|-----------|-----------|-----------|
| `POS_ESIM`, `POS_CAC`, `PREPAGO` | `dnPortar` | `dnAdicional` |
| `LN_ESIM`, `LN_CAC`, `PRE_ESIM` | `dnContacto` | — |
| `ADIC_CAC` | `dnMovistar` | `dnContacto` |

En adición, `dnMovistar` es la línea base del titular y **no** se manda al
Google Form; el form recibe sólo `dnContacto`.

En portabilidad, `dnContacto` se **duplica** con `dnAdicional` por
compatibilidad.

**Fallback de línea nueva (importante):** si el operador pegó un DN en `línea`,
ese dato **nunca** se sobreescribe. Si no hay teléfono en `línea`, `dnContacto`
(y el campo `dn` que se manda al form) cae al **DN Respond**. Es el número por el
que el cliente se comunicó:

1. teléfono del textarea `línea`;
2. `DN Respond` normalizado;
3. texto `DN CONTACTO:` del bloque crudo (último recurso).

### 5.2 Bloque de chat

Se parsea por líneas: 1.ª = Chat ID; 2.ª = DN Respond; 3.ª = EID (solo si el
producto es eSIM; se extraen los dígitos y se valida que sean exactamente 5).

Normalización de DN Respond (`formatDnChat`):

- si ya empieza con `+52`, se deja igual;
- si son 12 dígitos y empiezan con `52`, se antepone `+`;
- si son 10 dígitos, se antepone `+52`;
- si no, se antepone `+52` a los dígitos.

### 5.3 CURP / nombre / sexo

- `nombres`, `apellido1`, `apellido2` se toman de las claves de §4.2.
- `nombreCompleto` se toma de `Nombre Completo`; si no existe, se arma uniendo
  nombre + apellidos. **Siempre se pasa a MAYÚSCULAS.**
- `curp` se pasa a mayúsculas. **No se valida** su estructura.
- `fecha` y `lugarNacimiento` se transportan como texto, sin reformatear.

### 5.4 Dirección y CAC

Ver formatos en §4.3 y §4.4. Extra:

- `CAC` (nombre del CAC) se guarda como `nombreCAV`.
- `esCAC` es verdadero si hay nombre de CAC, no por el tipo de producto.
- Si la FVC viene sin año (`dd/mm`), se completa con el año del reloj del
  sistema **en el momento del parseo**.

### 5.5 Plan (`normalizePlan`)

Catálogo real del formulario (dropdown "Plan elegido"), en este orden:

```
Prepago
PLAN PRO 11
PLAN PRO 13 ILIMITADO
PLAN PRO 16
PLAN PRO 20
PLAN PRO 30
PLAN PRO ILIMITADO
PLAN 10
```

Resolución, en este orden:

1. Si coincide con una opción del catálogo (ignorando acentos, mayúsculas y
   espacios extra) → forma canónica.
2. Alias conocido → forma canónica:

   | Escribe | Queda |
   |---------|-------|
   | `10` | `PLAN 10` |
   | `11` | `PLAN PRO 11` |
   | `13` | `PLAN PRO 13 ILIMITADO` |
   | `16` | `PLAN PRO 16` |
   | `20` | `PLAN PRO 20` |
   | `30` | `PLAN PRO 30` |
   | `ilimitado` | `PLAN PRO ILIMITADO` |

3. Número desconocido → `PLAN PRO <n>` (ej. `45` → `PLAN PRO 45`).
4. Forma corta `pro <n> [ilimitado]` → `PLAN PRO <n> [ILIMITADO]`.
5. Cualquier otro texto → se deja tal cual (`Plan Anual`).

Dos representaciones:

- `plan` = forma **completa** (`PLAN PRO 20`) → es la que recibe el dropdown del
  form.
- `planShort` = forma **corta** (`PRO 20`) → es la que se muestra en el texto
  formateado. Se obtiene quitando el prefijo `PLAN `; `Prepago` y `Plan Anual`
  quedan igual.

### 5.6 Precedencia de campos

Los campos dedicados del panel **mandan sobre** la heurística y sobre lo que
aparezca en el texto crudo. Para plan, Chat ID, DN Respond y EID: el input
dedicado gana si tiene contenido. Si no, se intenta el textarea correspondiente
y, al final, una regex `ETIQUETA: valor` sobre el texto acumulado.

---

## 6. Validaciones

### 6.1 Reglas generales

| Regla | Detalle |
|-------|---------|
| Teléfonos | Deben tener exactamente **10 dígitos** (se cuentan solo los dígitos). Aplica a DN a portar, adicional, contacto y Movistar. |
| DN repetido | `dnPortar` y `dnAdicional` no pueden ser iguales (solo en productos que portan). |
| Chat ID | Exactamente **9 dígitos**. |
| DN Respond | Debe **empezar con `+`** (se normaliza a `+52…`). |
| EID | Exactamente **5 dígitos**, y solo se exige si el producto es eSIM. |
| Correo | No vacío, con estructura `usuario@dominio.tld`, **sólo caracteres permitidos** (letras incluida ñ, números y `. _ - +`) y **no debe terminar en `...`** (texto truncado al copiar). Los acentos se quitan solos y se avisa; la ñ se conserva y se avisa. En eSIM el dominio debe ser **Gmail o iCloud**. |

### 6.2 Campos obligatorios por producto

| Clave | Obligatorios |
|-------|--------------|
| `POS_ESIM` | plan, dnPortar, nip, email, nombres, apellido1, genero, fecha, lugarNacimiento, curp, calle, cpDireccion, colonia, chatId, dnChat, eid |
| `POS_CAC` | plan, dnPortar, nip, email, nombres, apellido1, genero, fecha, lugarNacimiento, curp, calle, cpDireccion, colonia, nombreCAV, cpCAC, fvc, chatId, dnChat |
| `LN_ESIM` | plan, email, nombres, apellido1, dnContacto, fecha, genero, lugarNacimiento, curp, calle, cpDireccion, colonia, chatId, dnChat, eid |
| `LN_CAC` | plan, email, nombres, apellido1, dnContacto, fecha, genero, lugarNacimiento, curp, calle, cpDireccion, colonia, nombreCAV, cpCAC, fvc, chatId, dnChat |
| `PRE_ESIM` | email, nombres, apellido1, dnContacto, fecha, genero, lugarNacimiento, curp, chatId, dnChat, eid |
| `PREPAGO` | dnPortar, nip, email, nombres, apellido1, genero, fecha, lugarNacimiento, curp, nombreCAV, cpCAC, fvc, chatId, dnChat |
| `ADIC_CAC` | plan, dnMovistar, dnContacto, email, nombres, apellido1, fecha, genero, lugarNacimiento, curp, nombreCAV, cpCAC, chatId, dnChat |

Detalles que **no** son obvios:

- **`curp` es obligatoria en todos los productos, sin excepción.** Es una regla
  del negocio: el panel bloquea Pág 1/2/3 si falta.
- `apellido2` (segundo apellido) **nunca** es obligatorio.
- `dnAdicional` **no** es obligatorio en portabilidad: si falta se sigue, y el
  texto formateado imprime `DN ADICIONAL: SN`.
- `eid` aparece en la lista de eSIM, pero el chequeo se salta si el producto no
  es eSIM.
- Línea nueva **no** exige NIP (no porta), pero sí CURP, correo, nombre,
  apellido1, contacto, fecha, sexo, estado y dirección.
- Adición exige CURP, fecha, sexo y estado (son los datos del titular), pero
  **no** dirección ni FVC. El nombre del titular se arma con esos mismos datos.
- Prepago (`PREPAGO`) exige CURP y CAC, pero **no** dirección.

Si algo falta, el panel bloquea los botones de llenado del form y muestra el
listado de faltantes con etiquetas humanas (`Plan`, `DN a portar`, `EID`, …).

---

## 7. Etiquetas vs. canal (dos campos distintos)

Son **dos campos distintos** del form, con catálogos distintos. Vocabulario:

| Término | Pieza | Dónde vive | Cantidad | Destino |
|---------|-------|-----------|----------|---------|
| **Etiquetas** (casillas) | Casillas fijas | `QUICK_TAGS` | 2 | Casillas "Etiquetas del contacto" (Pág 1) |
| **Etiquetas** (casillas) | Catálogo de referencia | `TAG_CATALOG` | 92 | Referencia (88 casillas + 4 solo canal) |
| **Canal** | Dropdown del panel | `CHANNEL_OPTIONS` | 65 | Dropdown "¿Línea telefónica a la que se comunica?" (Pág 1) |
| **Canal** | Catálogo real del form | `CHANNEL_FORM` (test) | 65 | Referencia de las opciones del dropdown |

Reglas:

- Las **casillas** fijas son `Reapertura` y `Prospección IA` (las dos del panel).
  Están disponibles en todos los productos y no son obligatorias **en el
  panel**; la pregunta del form sí es obligatoria, así que hay que marcar al
  menos una etiqueta para poder enviar.
- Al **Detectar de Respond**, las etiquetas del chat que son casillas del form
  (`CHECKBOX_TAGS`, 88) se marcan también: las dos fijas en sus checkboxes y el
  resto en `detectedTags` (se manda a las casillas del form y se lista bajo el
  dropdown). La comparación es **exacta**: mayúsculas y minúsculas importan, y
  un tag que no está en el catálogo (ej. `tagrandom1234`) se ignora. Las 4
  etiquetas que solo existen en el canal no se mandan a las casillas.
- El **canal** (dropdown) deja elegir **uno solo** (o ninguno). El valor vacío
  es "ningún canal". Se cachea en `input_cache_canal` (la clave legacy
  `input_cache_etiqueta_extra` se migra sola).
- El panel ofrece las 65 del canal: 61 también son casillas y 4
  (`Abandono Google`, `Abandono Meta`, `Convertia Google eSIM`,
  `reapertura_IA_VOZ`) solo existen en el canal. Las 88 casillas no están
  todas en el panel.
- Las casillas y el dropdown del form son **campos diferentes**, pero el canal
  se selecciona en **los dos**: viaja dentro de `etiquetas` (casillas) y además
  en `canal` (dropdown). El form lo pide dos veces.
- El catálogo del dropdown del form (65 opciones) es distinto del de las
  casillas (88). Cuatro etiquetas están en el dropdown del form y no en las
  casillas: `Abandono Google`, `Abandono Meta`, `Convertia Google eSIM` y
  `reapertura_IA_VOZ`.
- **`Reapertura` a secas ≠ `Reapertura_Caido`, `Reapertura_Nip`, etc.** Son
  etiquetas distintas en el form; la simple es la que se usa siempre.
- **`Reaperturas META` y `Reaperturas GOOGLE`** (plural) también son distintas
  de `Reapertura`.
- Comparación: sin acentos, sin distinguir mayúsculas, espacios colapsados. Se
  conserva el texto canónico de la primera aparición al deduplicar.
- El dropdown del form exige **coincidencia exacta** (data-value o texto). Un
  match por prefijo haría que `Reapertura` marcara `Reaperturas META`.
- Están en **orden alfabético** (ignorando acentos y mayúsculas) porque así se
  muestran en el `<select>`.

---

## 8. Resultado formateado

Texto que el operador copia al sistema de destino. El plan se imprime en forma
corta (`PRO 20`). Los valores vacíos dejan la etiqueta vacía; `DN ADICIONAL`
imprime `SN` cuando falta.

### POS_ESIM

```
PORTABILIDAD POSPAGO ESIM
EID: {eid}
PLAN: {planShort}
DN A PORTAR: {dnPortar}
NIP: {nip}
DN ADICIONAL: {dnAdicional | SN}
CORREO: {email}

NOMBRE: {nombres}
PRIMER APELLIDO: {apellido1}
SEGUNDO APELLIDO: {apellido2}
Sexo: {genero}
FECHA NACIM: {fecha}
ESTADO NACIM: {lugarNacimiento}
CURP VERIFICADO: {curp}

CALLE: {calle}
NUMERO EXTERIOR: {numExt}
NÚMERO INTERIOR: {numInt}
CÓDIGO POSTAL: {cpDireccion}
COLONIA: {colonia}
```

### POS_CAC

```
PORTABILIDAD POSPAGO CAC
PLAN: {planShort}
DN A PORTAR: {dnPortar}
NIP: {nip}
DN ADICIONAL: {dnAdicional | SN}
CORREO: {email}

NOMBRE: {nombres}
PRIMER APELLIDO: {apellido1}
SEGUNDO APELLIDO: {apellido2}
Sexo: {genero}
FECHA NACIM: {fecha}
ESTADO NACIM: {lugarNacimiento}
CURP VERIFICADO: {curp}

CAC: {nombreCAV}
CP: {cpCAC}
FVC: {fvc}

CALLE: {calle}
NUMERO EXTERIOR: {numExt}
NÚMERO INTERIOR: {numInt}
CÓDIGO POSTAL: {cpDireccion}
COLONIA: {colonia}
```

### LN_ESIM / LN_CAC

```
LINEA NUEVA ESIM            (o "LINEA NUEVA CAC")
PLAN: {planShort}
EID: {eid}                  (solo LN_ESIM)
CORREO: {email}

NOMBRE: {nombres}
PRIMER APELLIDO: {apellido1}
SEGUNDO APELLIDO: {apellido2}

DN CONTACTO: {dnContacto}
FECHA NACIM: {fecha}
SEXO: {genero}
CURP: {curp}
Estado de nacimiento: {lugarNacimiento}

CALLE: {calle}
NUMERO EXTERIOR: {numExt}
NÚMERO INTERIOR: {numInt}
CÓDIGO POSTAL: {cpDireccion}
COLONIA: {colonia}

CAC: {nombreCAV}            (solo LN_CAC)
CP: {cpCAC}                 (solo LN_CAC)
FVC: {fvc}                  (solo LN_CAC)
```

### PRE_ESIM

```
Línea Nueva Prepago ESIM
EID: {eid}
CORREO: {email}

NOMBRE: {nombres}
PRIMER APELLIDO: {apellido1}
SEGUNDO APELLIDO: {apellido2}

DN CONTACTO: {dnContacto}
FECHA NACIM: {fecha}
SEXO: {genero}
CURP: {curp}
Estado de nacimiento: {lugarNacimiento}
```

### PREPAGO

```
PORTABILIDAD PREPAGO
DN A PORTAR: {dnPortar}
NIP: {nip}
DN ADICIONAL: {dnAdicional | SN}
CORREO: {email}

NOMBRE: {nombres}
PRIMER APELLIDO: {apellido1}
SEGUNDO APELLIDO: {apellido2}
Sexo: {genero}
FECHA NACIM: {fecha}
ESTADO NACIM: {lugarNacimiento}
CURP VERIFICADO: {curp}

CAC: {nombreCAV}
CP: {cpCAC}
FVC: {fvc}
```

### ADIC_CAC

```
ADICION CAC
PLAN: {planShort}
DN MOVISTAR: {dnMovistar}

DN CONTACTO: {dnContacto}
CORREO: {email}
NOMBRE TITULAR: {nombreTitular}

CAC: {nombreCAV}
CP: {cpCAC}
```

---

## 9. Autocompletado del Google Form

Tres páginas. Cada botón del panel rellena **una** página de la pestaña activa.

### Página 1 — identificación y contacto

| Campo del form | Valor |
|----------------|-------|
| Dropdown **Nombre** | `Bruno` (fijo) |
| Radio **Producto** | el valor de §3 |
| **Nombre del cliente** | `nombreCompleto` (mayúsculas) |
| **Fecha de nacimiento** | `fecha` (tal cual) |
| **CURP** | `curp` |
| **DN de contacto** | `dn` (= `dnContacto`) |
| **E-mail** | `email` |
| **id lead** | `chatId` |
| **dn con el que se comunica** | `dnChat` (`+52…`) |
| **Etiquetas del contacto** (casillas) | cada etiqueta de `etiquetas` (incluye el canal) |
| Dropdown **¿Línea telefónica a la que se comunica?** | `canal` (coincidencia exacta; la misma etiqueta que va en las casillas) |

### Página 2 — forma de envío

| Condición | Radio **Forma de envío** |
|-----------|--------------------------|
| producto eSIM y línea nueva (`LN_ESIM`, `PRE_ESIM`) | opción de eSIM línea nueva |
| producto eSIM pospago (`POS_ESIM`) | opción de eSIM pospago / portabilidad |
| cualquier otro (CAC) | `CAV` |

Si es CAV, se llenan además **nombre del CAV** (`nombreCAV`) y **CP**
(`cpCAC`).

### Página 3 — plan, equipo y fechas

| Campo | Valor |
|-------|-------|
| **DN a portar** | `dnPortar`; en línea nueva y adición, `En espera` |
| **NIP** | `nip` |
| **Número de orden** | `En espera` (fijo) |
| **Lugar de nacimiento** | `lugarNacimiento` |
| Radio **Género** | `Hombre`/`Masculino`/`H` → `Masculino`; `Mujer`/`Femenino`/`M`/`F` → `Femenino` |
| Radio **¿Es con eSIM?** | `Sí` si el producto es eSIM, si no `No` |
| Radio **¿Es con envío de UBER?** | `No` (fijo) |
| Radio **En caso de ser línea nueva** | línea nueva o adición → opción de "lo pidió el cliente / explícitamente"; portabilidad → "No aplica / porta" |
| Dropdown **Equipo Modelo** (solo eSIM) | `EID` (fijo) |
| **FVC asignada** (solo con CAC) | `fvc` convertida de `dd/mm/yyyy` a `yyyy-mm-dd` |
| Dropdown **Plan elegido** | `plan` (completo); si el producto es prepago, siempre `Prepago` |
| Dropdown **Usuario Backend** | `CHT00096` (fijo) |
| **Últimos 5 dígitos del EID** | `eid`; si no es eSIM, `NA` |

---

## 10. Zona auxiliar "Helper"

No rellena el form: valida y formatea datos antes de cargarlos. Tres utilidades.

### 10.1 Validación del bloque de línea

Mismas reglas de clasificación que §5.1, con estas particularidades:

- DN a portar: obligatorio, debe quedar en 10 dígitos.
- DN de contacto: **opcional**, pero si está debe tener 10 dígitos.
- NIP: obligatorio, 4 dígitos. Si hay un número de 5 a 7 dígitos, se reporta
  como **"posible NIP mal pegado"** en lugar de "no encontrado".
- Correo: obligatorio, con formato `usuario@dominio.tld`. Se normaliza a
  minúsculas y sin acentos (la ñ se conserva y se avisa); los caracteres
  especiales fuera de `. _ - +` se reportan como error.
- Números que no son NIP ni DN se listan aparte (el parser los descartaría en
  silencio). Los textos sueltos solo se avisan, no son error.
- La normalización de DNs es la misma que la del parser: acepta `+52` y quita
  el prefijo `52`.

### 10.2 Nombre completo y mensajes

Arma el nombre desde el bloque de la CURP, con o sin etiquetas: `Nombre(s)` +
`Primer apellido` + `Segundo apellido` → `Carlos Alberto López Duarte`.

Las etiquetas se reconocen con una **lista cerrada** (`nombre(s)`, `nombres`,
`primer apellido`, `segundo apellido`, `apellido paterno/materno/[1|2]`). Con un
patrón genérico "lo que haya antes de los dos puntos", el caso
`Carlos Alberto Primer apellido: López` (todo en una línea) perdería el nombre.

Mensajes de chat (el placeholder `{nombre}` se reemplaza por el nombre completo):

| Botón | Mensaje |
|-------|---------|
| Cambio cía. + Plan Pro | `Bien, haremos el cambio de compañía a nombre de {nombre} con el Plan Pro ` |
| Línea nueva + Plan Pro | `Bien, haremos la línea nueva (con número nuevo) a nombre de {nombre} con el Plan Pro ` |
| Cambio cía. (prepago) | `Bien, haremos el cambio de compañía a nombre de {nombre}` |
| Línea nueva (prepago) | `Bien, haremos la línea nueva (con número nuevo) a nombre de {nombre}` |

Los dos primeros **terminan en espacio** a propósito: el operador escribe el
plan justo después. No hacer `trim()` de esos textos.

### 10.3 Bloque CAC → CAC / CP / FVC

Entrada:

```
CAC Hermosillo

Calle: Blvd. Solidaridad 56, Col: El Sahuaro, Hermosillo, Sonora, Cp: 83170
03/11/2026
```

Salida (tres líneas, listas para el textarea de CAC):

```
CAC Hermosillo
83170
03/11/2026
```

Reglas:

- 1.ª línea no vacía → CAC (textual).
- Dirección → la primera línea que no es fecha y **termina en 4 o 5 dígitos**.
  El carácter anterior al CP no puede ser un dígito (para no tomar los últimos
  5 dígitos de un número más largo).
- Fecha → `dd/mm/yyyy`, `dd/mm/yy` o `dd/mm`. Con dos partes, solo es fecha si
  la segunda cabe como mes (`03/26` no es fecha).
- Si no hay fecha, se usa la **fecha por defecto**.

**Fecha por defecto (FVC):** el día siguiente. Si hoy es **sábado** se usa el
**lunes**; si es **domingo**, el **martes**. Luego se saltan los días sin FVC
(feriados/puentes, lista `HELPER_NO_FVC_DATES`); si el salto cae en fin de
semana, pasa al lunes o martes. Siempre `dd/mm/yyyy`.

Días sin FVC cargados actualmente (temporales):

```
2026-11-16
2026-11-17
2026-11-18
```

---

## 11. Reglas de negocio que no se deducen del código

1. **El plan tiene dos formas.** `PLAN PRO 20` para el dropdown del form,
   `PRO 20` para el texto que se pega en el sistema. No mezclarlas.
2. **Prepago fuerza `Prepago`** en el dropdown "Plan elegido" de la Página 3,
   aunque el campo plan tenga otro texto.
3. **En línea nueva y adición el DN a portar se llena con `En espera`** en el
   form, aunque el dato exista.
4. **El correo que termina en `...` es basura de copiado** y se rechaza.
5. **`DN ADICIONAL: SN`** significa "sin número"; `SN` no es un DN válido, es un
   marcador de ausencia.
6. **El DN Respond siempre lleva `+52`**; los demás DNs van sin prefijo.
7. **El EID no es un ICCID completo**: son los últimos 5 dígitos. Solo existe en
   eSIM.
8. **La FVC no es la fecha de hoy**: es el día siguiente hábil de la venta, con
   la regla de fin de semana y la lista de feriados.
9. **El canal del dropdown del panel va a DOS campos del form**: a las casillas
   "Etiquetas del contacto" y al dropdown "¿Línea telefónica a la que se
   comunica?". Los dos catálogos son distintos (88 vs 65), pero la misma
   etiqueta se selecciona en ambos.
10. **Adición toma el nombre del titular del bloque de CURP**, no del texto
    libre de la línea.
11. **El producto "Prepago" del form** es portabilidad prepago; la línea nueva
    prepago se llama `LÍNEA NUEVA PREPAGO` en el radio Producto.
12. **Valores fijos del form**: `Nombre` = `Bruno`, `Usuario Backend` =
    `CHT00096`, `Número de orden` = `En espera`, envío UBER = `No`, Equipo
    Modelo = `EID`, últimos 5 del EID = `NA` si no es eSIM.

---

## 12. Si se reutiliza en otro proyecto

**Reutilizable tal cual (funciones puras, sin DOM):**

- `parser.js`: `cleanPhone`, `formatDnChat`, `normalizePlan`, `formatPlanForOutput`,
  `PLAN_OPTIONS`, `PLAN_ALIASES`, `parseLineaField`, `parseCacField`,
  `parseDireccionField`, `parseChatField`, `parseData`.
- `helper.js`: `validateLineaData`, `formatFullName`, `formatNameMessage`,
  `HELPER_NAME_MESSAGES`, `parseCacBlock`, `formatCacBlock`, `defaultFvcDate`.
- `respond.js`: `extractPlanFromProduct`, `normalizeChatDn`, `classifyComment`,
  `parseComments`, `isTargetMet` (la extracción DOM y los selectores son de este
  proyecto).

**Acoplado a este proyecto (reimplementar):**

- Selectores del DOM de Google Forms y la mecánica de dropdowns de Angular.
- Side panel / manifest / service worker.
- Persistencia en `localStorage` y nombres de cache.

**Riesgos conocidos:**

- Los catálogos de planes y etiquetas son **snapshots del form real**: si el form
  cambia, hay que actualizarlos.
- Los selectores del form son frágiles (clases tipo `CP1oW`, `geS5n`, `M7eMe`).
- `Bruno` y `CHT00096` están hardcodeados.
- El parseo es heurístico por forma de la línea: un DN de 4 dígitos se
  interpretaría como NIP.
- Las etiquetas se comparan por texto, no por id.

---

## 13. Detección automática desde respond.io

El operador trabaja con el chat en `app.respond.io` y el panel en otra ventana.
La extensión busca la pestaña de respond, le inyecta `respond.js` y vuelca los
datos en los mismos inputs de §4.

### 13.1 Datos de contacto

| Dato | De dónde sale |
|------|---------------|
| Chat ID | Texto `ID: <9 dígitos>` dentro de `Contact details` (fallback: URL `/inbox/<id>`) |
| DN de chat | Input del campo `Phone Number`; se normaliza a `+52` + 10 dígitos (se descarta el `1` extra de WhatsApp: `52155…` → `+5255…`) |
| Producto | Campo `Producto` del contact drawer. Sólo se usa para el plan |
| Canal del composer | Nombre del canal del composer, antes de ` - to:`. Ej. `Reaperturas GOOGLE - to: 521…` → `Reaperturas GOOGLE` (`channelTag` en `respond.js`) |
| Tags de las casillas | Chips de la sección `Tags`. Se toman los que están en `CHECKBOX_TAGS` (88 casillas) con **coincidencia exacta** (mayúsculas y minúsculas incluidas): `Reapertura` y `Prospección IA` van a sus checkboxes y el resto a `detectedTags`; un tag fuera del catálogo se ignora |

### 13.2 Plan desde el texto de Producto

El campo suele decir `porta pro 13 esim`, `p 13 s`, `porta pro ilimitado`, etc.
Se extrae **sólo el plan** (el producto POS/LN y ESIM/CAC lo elige el operador):

| Texto | Plan |
|-------|------|
| `porta pro 13 esim`, `p 13 s`, `p 13` | `13` → `PLAN PRO 13 ILIMITADO` |
| `porta pro 20 cac` | `20` → `PLAN PRO 20` |
| `porta pro ilimitado`, `p ilim`, `p i` | `ilimitado` → `PLAN PRO ILIMITADO` |
| `p 13 i`, `porta pro 13 ilimitado` | `13` → `PLAN PRO 13 ILIMITADO` |
| `porta prepago` | `Prepago` |

### 13.3 Comentarios internos

Los comentarios del equipo son burbujas naranjas (no son mensajes del cliente).
Se leen de **abajo hacia arriba**: el primer comentario que matchea cada tipo es
el más reciente y gana. Tipos:

| Tipo | Forma | Regla |
|------|-------|-------|
| CURP | Bloque con `CURP:` + `Nombre(s):` + apellidos + sexo + fecha + entidad | Se guarda el bloque entero; el parser de §4.2 lo interpreta |
| Línea | `dn1 / nip / dn2 / correo`, o sólo el correo | Se exige un correo con formato `usuario@dominio.tld`. Se extraen DNs de 10 dígitos, NIP de 4 y el correo respetando el orden de las líneas (máx. 2 DNs y 1 NIP) |
| Dirección | `calle / [ext] / [int] / CP / colonia` | CP de 4-5 dígitos entre texto antes y después. Se limpian las etiquetas `Calle:`/`Colonia:`/`CP:` y `ext 1` / `int 27` quedan como `1` / `27`. Sin fecha y sin correo |
| CAC | `nombre / CP / dd/mm/yyyy` | La fecha es la señal que lo distingue de una dirección. También acepta `nombre / Calle … Cp: 12345 / fecha` |
| EID | Sólo `12345` | Exactamente 5 dígitos, un único dato |

Un comentario normal (`La nip esta vencida`, `avanzaremos con el cambio de la
línea 222222…`) no matchea ninguna regla y se ignora.

### 13.4 Auto-scroll

La lista de mensajes está virtualizada. Si falta algún comentario, la extensión
sube por el hilo en pasos (máx. 18) esperando que se rendericen los viejos, y al
terminar vuelve a la posición del operador. Si no encuentra todo, el panel dice
qué falta; el operador puede scrollear a mano y volver a detectar: lo nuevo se
suma sin borrar lo anterior.

---

## Apéndice A — Opciones del canal en el panel (65)

Las 65 del dropdown del form, que es el catálogo completo.

```
Abandono Google
Abandono Meta
Adición Pospago
ADQUISITION
ADQUISITION B Pospago
ADQUISITION Pospago
Afiliado ActualS 4
AI Pospago
Amazon
BOTÓN FLOTANTE ESIM
Competitors Pospago Integral
Competitors V2
Concentra 5
Convertia Google eSIM
Dayparting Pospago Integral
DIBBI-Meta
DN BOTÓN FLOTANTE
DN PMAX
DN SEM - 1
DN SEM - 2
DN SEM - 3
DN SEM - 4
DN SEM - 5
eSIM organico
eSIM Portabilidad organico
Generica integral V1
Generica integral V2
Globant Google
Globant Meta
GOOGLE AMPLIA ABT PB
GOOGLE AT&T ABT CONQUER
Google banner Pro 11
GOOGLE CDMX ABT CATEGORY
Google eSIM
GOOGLE EXACTA ABT PB
GOOGLE EXACTA RMKT PB
GOOGLE MOVISTAR ABT BRAND
GOOGLE MOVISTAR RMKT BRAND
Google plan 16
Google Plan 20
Google Plan 30
GOOGLE PMAX
Google RMK Pro 11
HAVAS
LKL WSP Pospago Integral
Meta plan 16
Meta Pospago Dispositivo
NUEVO - MOVISTAR RMKT BRND
Nuevo SEM - 4
Orgánico META pospago
Orgánico PosPago
Orgánico PosPago Pop up
Piloto CAPI B Integral
Plan Pro 13 RMK
Prepago Google
Prepago Mailing
Prepago Organico
Prospecting Pospago Integral
reapertura_IA_VOZ
Reaperturas GOOGLE
Reaperturas META
RMK Pospago
Telefónica
TREBBEL
Volumen Pospago Integral
```

## Apéndice B — Catálogo completo de casillas del form (88)

```
Adición Pospago
ADQUISITION
ADQUISITION B Pospago
ADQUISITION Pospago
Afiliado ActualS 4
AI Pospago
Amazon
BOTÓN FLOTANTE ESIM
CCN 3
CCN 4
CCN B
Competitors Pospago Integral
Competitors V2
Concentra 5
Dayparting Pospago Integral
DIBBI-Meta
DN BOTÓN FLOTANTE
DN PMAX
DN SEM - 1
DN SEM - 2
DN SEM - 3
DN SEM - 4
DN SEM - 5
eSIM organico
eSIM Portabilidad organico
Generica integral V1
Generica integral V2
Globant Google
Globant Meta
GOOGLE AMPLIA ABT PB
GOOGLE AT&T ABT CONQUER
Google banner Pro 11
GOOGLE CDMX ABT CATEGORY
Google eSIM
GOOGLE EXACTA ABT PB
GOOGLE EXACTA RMKT PB
GOOGLE MOVISTAR ABT BRAND
GOOGLE MOVISTAR RMKT BRAND
Google plan 16
Google Plan 20
Google Plan 30
GOOGLE PMAX
Google RMK Pro 11
HAVAS
KW Brand ABT Autogestión +WSP
LKL WSP Pospago Integral
Meta plan 16
Meta Pospago Dispositivo
NUEVO - MOVISTAR RMKT BRND
Nuevo SEM - 4
Orgánico META pospago
Orgánico PosPago
Orgánico PosPago Pop up
Piloto CAPI B Integral
Plan Pro 13 RMK
Pospago Organico
Prepago Google
Prepago Mailing
Prepago Organico
Propuestas Pospago
Prospección IA
Prospecting Pospago Integral
Reapertura
Reapertura Abandono
Reapertura Cancelados
Reapertura llamada
Reapertura Referidos
Reapertura_Caido
Reapertura_Calificado
Reapertura_esim
Reapertura_Nip
Reapertura_NoContesta
Reapertura_Prospecto
Reapertura_Prospecto_cac
Reapertura_Prospecto_CURP/RFC
Reapertura_ProspectoCP
Reapertura_Rechazo_NIP
Reaperturas GOOGLE
Reaperturas META
Recupero Prospecto CAC
Recupero Prospecto ESIM
Recupero Trebbel
RMK Pospago
Telefónica
TREBBEL
Volumen Pospago
Volumen Pospago A
Volumen Pospago Integral
```
