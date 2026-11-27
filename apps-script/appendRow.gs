// ─── FORM FILLER → GOOGLE SHEET ──────────────────────────────────────────────
//
// Este script se pega UNA VEZ en el Google Sheet de destino y NO forma parte de
// la extensión: la extensión le hace un POST a la URL del Web App.
//
// Instalación
// ───────────
// 1. Abrir el spreadsheet → Extensiones → Apps Script.
// 2. Borrar lo que haya y pegar este archivo completo.
// 3. Implementar → Nueva implementación.
//      - Tipo: Aplicación web
//      - Ejecutar como: Yo
//      - Quién tiene acceso: Cualquier persona
// 4. Copiar la URL que termina en /exec.
// 5. En el panel de la extensión, tocar el engranaje (⚙) de "Registrar venta
//    en el Sheet" y pegar esa URL. Guardar.
//
// Para comprobar que quedó bien, abrir la URL /exec en el navegador: tiene que
// responder {"ok":true,"mensaje":"Form Filler: Web App activo."}.
//
// Cómo escribe
// ────────────
// - El panel manda un POST con Content-Type text/plain (con application/json
//   el navegador haría un preflight OPTIONS que Apps Script no responde).
// - `gid` identifica la PESTAÑA abierta en el navegador; si no viene o no
//   existe, se usa la primera hoja.
// - `appendRow` agrega debajo de la última fila con datos (no en la fila 2).
// - Columnas: Día | ID | Hora | Venta.
//
// OJO: "Quién tiene acceso: Cualquier persona" significa que quien tenga la URL
// puede agregar filas. La URL es larga y aleatoria: tratala como una clave.
// ─────────────────────────────────────────────────────────────────────────────

function doGet() {
  return jsonResponse({ ok: true, mensaje: 'Form Filler: Web App activo.' });
}

function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');

    const dia = String(data.dia || '').trim();
    const id = String(data.id || '').trim();
    const hora = String(data.hora || '').trim();
    const venta = String(data.venta || '').trim();

    if (!id || !venta) {
      return jsonResponse({ ok: false, error: 'Faltan datos (ID o Venta).' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const gid = Number(data.gid);
    // getSheetById devuelve null si el gid no existe (o es NaN).
    const sheet = ss.getSheetById(gid) || ss.getSheets()[0];

    sheet.appendRow([dia, id, hora, venta]);

    return jsonResponse({ ok: true, hoja: sheet.getName() });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
