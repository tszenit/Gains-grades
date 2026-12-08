/**
 * Gains & Grades: guarda cada registro de la web en una Google Sheet.
 *
 * Cómo instalarlo (una vez):
 * 1. Crea una Google Sheet nueva llamada "Gains & Grades · Registros".
 * 2. Extensiones > Apps Script. Borra lo que haya y pega este archivo.
 * 3. Cambia CLIENT_ID si usas otro ID de Google (debe ser el mismo de config.js).
 * 4. Implementar > Nueva implementación > Aplicación web.
 *    Ejecutar como: Yo. Quién tiene acceso: Cualquier usuario.
 * 5. Copia la URL que termina en /exec y pégala en config.js como "endpoint".
 */
const CLIENT_ID = "646234191968-dfi7md4dmfiqgrqmksd7i0lh22t2o4mv.apps.googleusercontent.com";
const HOJA = "Registros";
const COLS = ["Fecha", "Correo", "Nombre", "Objetivo", "Universidad", "Carrera", "Año", "Ramos", "Evaluaciones", "Experiencia", "Lugar", "Días", "Minutos", "Carga", "Interés Pro", "Perfil (JSON)"];

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.tipo !== "registro") return json({ ok: false, error: "tipo" });
    const user = verificar(body.credential);
    if (!user) return json({ ok: false, error: "token" });
    const p = body.perfil || {};
    const hoja = obtenerHoja();
    const fila = [
      new Date(), user.email, user.name || "", p.objetivo || "", p.uni || "", p.carrera || "", p.anio || "",
      (p.ramos || []).map(r => r.nombre).join(", "),
      (p.pruebas || []).map(x => `${x.tipo} ${x.ramo} ${x.fecha}`).join("; "),
      p.exp || "", p.lugar || "", p.dias || "", p.min || "", (p.plan && p.plan.carga) || "",
      p.interesPro ? "Sí" : "No", JSON.stringify(p)
    ];
    // Un registro por correo: si ya existe, se actualiza su fila
    const correos = hoja.getRange(2, 2, Math.max(hoja.getLastRow() - 1, 1), 1).getValues().map(r => r[0]);
    const i = correos.indexOf(user.email);
    if (i >= 0) hoja.getRange(i + 2, 1, 1, fila.length).setValues([fila]);
    else hoja.appendRow(fila);
    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

// Comprueba con Google que el token de inicio de sesión es real y es para esta app
function verificar(token) {
  if (!token) return null;
  const r = UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(token), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return null;
  const info = JSON.parse(r.getContentText());
  if (info.aud !== CLIENT_ID || info.email_verified !== "true") return null;
  return { email: String(info.email).toLowerCase(), name: info.name };
}

function obtenerHoja() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(HOJA);
  if (!h) { h = ss.insertSheet(HOJA); h.appendRow(COLS); h.setFrozenRows(1); }
  return h;
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
