/**
 * Gains & Grades · backend en Google Apps Script
 * - Registros de usuarios (con inicio de sesión de Google)
 * - Solicitudes de kinesiólogos que quieren sumarse
 * - Lista pública de kinesiólogos activos (la app la lee)
 * - Panel de creador protegido por clave
 *
 * Cómo instalarlo o actualizarlo:
 * 1. En tu Google Sheet: Extensiones > Apps Script. Borra todo y pega este archivo.
 * 2. Engranaje "Configuración del proyecto" > Propiedades de la secuencia de comandos >
 *    Agregar propiedad:  CLAVE_ADMIN  =  (tu clave del panel de creador)
 *    La clave NO va en este archivo: el repositorio es público.
 * 3. Implementar > Administrar implementaciones > lápiz > Versión: Nueva versión > Implementar.
 *    Así la URL /exec sigue siendo la misma.
 */
const CLIENT_ID = "646234191968-dfi7md4dmfiqgrqmksd7i0lh22t2o4mv.apps.googleusercontent.com";
const HOJA = "Registros";
const COLS = ["Fecha", "Correo", "Nombre", "Objetivo", "Universidad", "Carrera", "Año", "Ramos", "Evaluaciones", "Experiencia", "Lugar", "Días", "Minutos", "Carga", "Interés Pro", "Perfil (JSON)"];
const HOJA_SOL = "Solicitudes kine";
const COLS_SOL = ["ID", "Fecha", "Nombre", "Teléfono", "Correo", "Título", "Universidad", "Registro SIS", "Comunas", "Servicios", "Instagram", "Mensaje", "Estado"];
const HOJA_KINE = "Kinesiólogos";
const COLS_KINE = ["ID", "Nombre", "Teléfono", "Título", "Universidad", "Registro SIS", "Comunas", "Servicios", "Bio", "Precio evaluación", "Plan", "Vence", "Activo", "Verificado", "Creado"];
const CAMPOS_KINE = ["id", "nombre", "telefono", "titulo", "univ", "registro", "comunas", "servicios", "bio", "precio", "plan", "vence", "activo", "verificado", "creado"];

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.tipo === "registro") return registro(body);
    if (body.tipo === "kine_solicitud") return solicitud(body.datos || {});
    if (body.tipo === "admin") return admin(body);
    return json({ ok: false, error: "tipo" });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

// Lectura pública: kinesiólogos activos para la app
function doGet(e) {
  const tipo = e && e.parameter && e.parameter.tipo;
  if (tipo === "kines") {
    const lista = leerKines().filter(k => k.activo === true || k.activo === "TRUE" || k.activo === "Sí")
      .map(k => ({ id: k.id, nombre: k.nombre, telefono: soloNumeros(k.telefono), titulo: k.titulo, univ: k.univ, comunas: k.comunas,
        servicios: k.servicios, bio: k.bio, precio: k.precio, verificado: k.verificado === true || k.verificado === "TRUE" || k.verificado === "Sí" }));
    return json({ ok: true, kines: lista });
  }
  return json({ ok: true });
}

// ---------------------------------------------------------------- usuarios
function registro(body) {
  const user = verificar(body.credential);
  if (!user) return json({ ok: false, error: "token" });
  const p = body.perfil || {};
  const hoja = obtenerHoja(HOJA, COLS);
  let perfil = JSON.stringify(p);
  if (perfil.length > 45000) { const q = Object.assign({}, p); delete q.entrenos; perfil = JSON.stringify(q).slice(0, 45000); }
  const fila = [
    new Date(), user.email, user.name || "", p.objetivo || "", p.uni || "", p.carrera || "", p.anio || "",
    (p.ramos || []).map(r => r.nombre).join(", "),
    (p.pruebas || []).map(x => `${x.tipo} ${x.ramo} ${x.fecha}`).join("; "),
    p.exp || "", p.lugar || "", p.dias || "", p.min || "", (p.plan && p.plan.carga) || "",
    p.interesPro ? "Sí" : "No", perfil
  ];
  const correos = hoja.getRange(2, 2, Math.max(hoja.getLastRow() - 1, 1), 1).getValues().map(r => r[0]);
  const i = correos.indexOf(user.email);
  if (i >= 0) hoja.getRange(i + 2, 1, 1, fila.length).setValues([fila]);
  else hoja.appendRow(fila);
  return json({ ok: true });
}

function verificar(token) {
  if (!token) return null;
  const r = UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(token), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return null;
  const info = JSON.parse(r.getContentText());
  if (info.aud !== CLIENT_ID || info.email_verified !== "true") return null;
  return { email: String(info.email).toLowerCase(), name: info.name };
}

// ---------------------------------------------------------------- solicitudes de kinesiólogos
function solicitud(d) {
  const tel = soloNumeros(d.telefono);
  if (!d.nombre || tel.length < 8) return json({ ok: false, error: "datos" });
  // freno simple contra spam: máximo 3 solicitudes por teléfono cada 6 horas
  const cache = CacheService.getScriptCache(), k = "sol_" + tel, n = Number(cache.get(k) || 0);
  if (n >= 3) return json({ ok: false, error: "espera" });
  cache.put(k, String(n + 1), 21600);
  const h = obtenerHoja(HOJA_SOL, COLS_SOL), id = "s" + Date.now().toString(36);
  h.appendRow([id, new Date(), corto(d.nombre, 80), tel, corto(d.correo, 120), corto(d.titulo, 60), corto(d.univ, 120), corto(d.registro, 40),
    corto(d.comunas, 200), corto(d.servicios, 300), corto(d.instagram, 80), corto(d.mensaje, 1000), "Nueva"]);
  return json({ ok: true });
}

// ---------------------------------------------------------------- panel de creador
function admin(body) {
  const cache = CacheService.getScriptCache(), fallos = Number(cache.get("admin_fallos") || 0);
  if (fallos >= 8) return json({ ok: false, error: "bloqueado" });
  const clave = PropertiesService.getScriptProperties().getProperty("CLAVE_ADMIN");
  if (!clave) return json({ ok: false, error: "sin_clave" });
  if (String(body.clave || "") !== clave) { cache.put("admin_fallos", String(fallos + 1), 900); return json({ ok: false, error: "clave" }); }
  const a = body.accion;
  if (a === "listar") {
    const sol = leerTabla(HOJA_SOL, COLS_SOL).map(r => ({ id: r[0], fecha: r[1], nombre: r[2], telefono: r[3], correo: r[4], titulo: r[5], univ: r[6], registro: r[7], comunas: r[8], servicios: r[9], instagram: r[10], mensaje: r[11], estado: r[12] }));
    const usuarios = Math.max(0, obtenerHoja(HOJA, COLS).getLastRow() - 1);
    return json({ ok: true, solicitudes: sol.reverse(), kines: leerKines(), usuarios });
  }
  if (a === "guardar_kine") {
    const k = body.kine || {}, h = obtenerHoja(HOJA_KINE, COLS_KINE);
    if (!k.id) { k.id = "k" + Date.now().toString(36); k.creado = new Date(); }
    const fila = CAMPOS_KINE.map(c => c === "telefono" ? soloNumeros(k[c]) : c === "activo" || c === "verificado" ? !!k[c] : k[c] === undefined ? "" : k[c]);
    const ids = h.getLastRow() > 1 ? h.getRange(2, 1, h.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : [];
    const i = ids.indexOf(String(k.id));
    if (i >= 0) { fila[14] = h.getRange(i + 2, 15).getValue() || new Date(); h.getRange(i + 2, 1, 1, fila.length).setValues([fila]); }
    else h.appendRow(fila);
    if (body.solicitud) marcar(body.solicitud, "Registrado");
    return json({ ok: true, id: k.id });
  }
  if (a === "borrar_kine") {
    const h = obtenerHoja(HOJA_KINE, COLS_KINE), ids = h.getLastRow() > 1 ? h.getRange(2, 1, h.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : [];
    const i = ids.indexOf(String(body.id)); if (i >= 0) h.deleteRow(i + 2);
    return json({ ok: true });
  }
  if (a === "marcar_solicitud") { marcar(body.id, body.estado || "Revisada"); return json({ ok: true }); }
  return json({ ok: true });
}

function marcar(id, estado) {
  const h = obtenerHoja(HOJA_SOL, COLS_SOL); if (h.getLastRow() < 2) return;
  const ids = h.getRange(2, 1, h.getLastRow() - 1, 1).getValues().map(r => String(r[0]));
  const i = ids.indexOf(String(id)); if (i >= 0) h.getRange(i + 2, 13).setValue(estado);
}

// ---------------------------------------------------------------- utilidades
function leerKines() {
  return leerTabla(HOJA_KINE, COLS_KINE).map(r => { const o = {}; CAMPOS_KINE.forEach((c, i) => o[c] = r[i] instanceof Date ? Utilities.formatDate(r[i], "America/Santiago", "yyyy-MM-dd") : r[i]); return o; });
}
function leerTabla(nombre, cols) {
  const h = obtenerHoja(nombre, cols); if (h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, cols.length).getValues().filter(r => r[0] !== "");
}
function obtenerHoja(nombre, cols) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(nombre);
  if (!h) { h = ss.insertSheet(nombre); h.appendRow(cols); h.setFrozenRows(1); }
  return h;
}
const soloNumeros = (t) => String(t || "").replace(/\D/g, "");
const corto = (t, n) => String(t || "").slice(0, n);
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
