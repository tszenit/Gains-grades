/**
 * Gains & Grades · backend en Google Apps Script
 * - Registros de usuarios (con inicio de sesión de Google)
 * - Solicitudes de kinesiólogos que quieren sumarse
 * - Lista pública de kinesiólogos activos (la app la lee)
 * - Panel de creador protegido por clave
 * - Cuentas: entrar con Google (web y app) y sincronizar perfil, rutinas y entrenos entre dispositivos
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
const HOJA_SES = "Sesiones";
const COLS_SES = ["Token (hash)", "Correo", "Nombre", "Creada", "Último uso", "Dispositivo"];
const HOJA_DAT = "Datos usuarios";
const COLS_DAT = ["Correo", "Versión", "Actualizado", "Entrenos", "Partes"]; // desde la columna F van los datos en trozos
const TROZO = 45000, MAX_TROZOS = 60; // ~2,7 MB por usuario
const CAMPOS_KINE = ["id", "nombre", "telefono", "titulo", "univ", "registro", "comunas", "servicios", "bio", "precio", "plan", "vence", "activo", "verificado", "creado"];

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.tipo === "registro") return registro(body);
    if (body.tipo === "kine_solicitud") return solicitud(body.datos || {});
    if (body.tipo === "admin") return admin(body);
    if (body.tipo === "app_codigo") return appCodigo(body);
    if (body.tipo === "app_token") return appToken(body);
    if (body.tipo === "sesion_web") return sesionWeb(body);
    if (body.tipo === "sync_bajar") return syncBajar(body);
    if (body.tipo === "sync_subir") return syncSubir(body);
    if (body.tipo === "salir") return salir(body);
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

// ---------------------------------------------------------------- cuentas y sincronización
// App: la página app-login/ entra con Google y pide un código de un solo uso, atado al "challenge" que generó la app (PKCE).
// La app canjea el código con su "verifier" y recibe un token de sesión. El token nunca viaja por la URL.
function appCodigo(body) {
  const user = verificar(body.credential);
  if (!user) return json({ ok: false, error: "token" });
  const challenge = String(body.challenge || ""), metodo = body.metodo === "plain" ? "plain" : "S256";
  if (challenge.length < 32 || challenge.length > 128) return json({ ok: false, error: "challenge" });
  const code = aleatorio(24);
  CacheService.getScriptCache().put("cod_" + code, JSON.stringify({ email: user.email, nombre: user.name || "", challenge, metodo }), 600);
  return json({ ok: true, code });
}
function appToken(body) {
  const cache = CacheService.getScriptCache(), k = "cod_" + String(body.code || "");
  const raw = cache.get(k);
  if (!raw) return json({ ok: false, error: "codigo" });
  cache.remove(k); // un solo uso
  const c = JSON.parse(raw), v = String(body.verifier || "");
  const calc = c.metodo === "plain" ? v : b64url(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, v, Utilities.Charset.UTF_8));
  if (!v || calc !== c.challenge) return json({ ok: false, error: "verifier" });
  return json(Object.assign({ ok: true }, nuevaSesion(c.email, c.nombre, body.dispositivo || "app")));
}
// Web: ya tiene el credential de Google; lo cambia por un token de sesión que dura más que la hora del credential.
function sesionWeb(body) {
  const user = verificar(body.credential);
  if (!user) return json({ ok: false, error: "token" });
  return json(Object.assign({ ok: true }, nuevaSesion(user.email, user.name || "", "web")));
}
function nuevaSesion(email, nombre, dispositivo) {
  const token = aleatorio(32);
  obtenerHoja(HOJA_SES, COLS_SES).appendRow([hash(token), email, nombre, new Date(), new Date(), corto(dispositivo, 40)]);
  return { token, email, nombre };
}
function usuarioDe(token, fresco) {
  if (!token) return null;
  const h = hash(token), cache = CacheService.getScriptCache(), enCache = fresco ? null : cache.get("ses_" + h);
  if (enCache) return JSON.parse(enCache);
  const hoja = obtenerHoja(HOJA_SES, COLS_SES), n = hoja.getLastRow() - 1;
  if (n < 1) return null;
  const filas = hoja.getRange(2, 1, n, 3).getValues();
  for (let i = filas.length - 1; i >= 0; i--) if (filas[i][0] === h) {
    hoja.getRange(i + 2, 5).setValue(new Date());
    const u = { email: filas[i][1], nombre: filas[i][2], fila: i + 2 }; // fila solo sirve sin caché (salir)
    cache.put("ses_" + h, JSON.stringify(u), 3600);
    return u;
  }
  return null;
}
function salir(body) {
  const u = usuarioDe(body.token, true);
  if (u) { obtenerHoja(HOJA_SES, COLS_SES).deleteRow(u.fila); CacheService.getScriptCache().remove("ses_" + hash(body.token)); }
  return json({ ok: true });
}
function filaDatos(hoja, email) {
  const n = hoja.getLastRow() - 1;
  if (n < 1) return -1;
  const correos = hoja.getRange(2, 1, n, 1).getValues().map(r => r[0]);
  const i = correos.indexOf(email);
  return i < 0 ? -1 : i + 2;
}
function leerDatos(hoja, fila) {
  const meta = hoja.getRange(fila, 1, 1, 5).getValues()[0], partes = Number(meta[4] || 0);
  if (!partes) return { version: Number(meta[1] || 0), datos: null };
  const txt = hoja.getRange(fila, 6, 1, partes).getValues()[0].join("");
  return { version: Number(meta[1] || 0), datos: JSON.parse(txt) };
}
function syncBajar(body) {
  const u = usuarioDe(body.token);
  if (!u) return json({ ok: false, error: "sesion" });
  const hoja = obtenerHoja(HOJA_DAT, COLS_DAT), fila = filaDatos(hoja, u.email);
  if (fila < 0) return json({ ok: true, email: u.email, nombre: u.nombre, version: 0, datos: null });
  const d = leerDatos(hoja, fila);
  return json({ ok: true, email: u.email, nombre: u.nombre, version: d.version, datos: d.datos });
}
// Sube perfil y entrenos. Los entrenos se juntan con los que ya están (no se pierde ninguno); el perfil queda el que llega.
function syncSubir(body) {
  const u = usuarioDe(body.token);
  if (!u) return json({ ok: false, error: "sesion" });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const hoja = obtenerHoja(HOJA_DAT, COLS_DAT);
    let fila = filaDatos(hoja, u.email);
    const antes = fila > 0 ? leerDatos(hoja, fila) : { version: 0, datos: null };
    const llega = body.datos || {};
    const log = juntarLog((antes.datos && antes.datos.log) || [], llega.log || []);
    const datos = { perfil: llega.perfil || (antes.datos && antes.datos.perfil) || {}, log, actualizado: new Date().toISOString() };
    const txt = JSON.stringify(datos), partes = [];
    for (let i = 0; i < txt.length; i += TROZO) partes.push(txt.slice(i, i + TROZO));
    if (partes.length > MAX_TROZOS) return json({ ok: false, error: "grande" });
    const version = antes.version + 1;
    if (fila < 0) { hoja.appendRow([u.email]); fila = hoja.getLastRow(); }
    const viejas = fila > 0 ? Number(hoja.getRange(fila, 5).getValue() || 0) : 0;
    hoja.getRange(fila, 1, 1, 5).setValues([[u.email, version, new Date(), log.length, partes.length]]);
    hoja.getRange(fila, 6, 1, partes.length).setValues([partes]);
    if (viejas > partes.length) hoja.getRange(fila, 6 + partes.length, 1, viejas - partes.length).clearContent();
    return json({ ok: true, version, entrenos: log.length, log: log.length !== (llega.log || []).length ? log : undefined });
  } finally { lock.releaseLock(); }
}
function juntarLog(a, b) {
  const m = {};
  a.concat(b).forEach(l => { if (l && l.fecha) m[l.fecha] = l; });
  return Object.keys(m).sort().map(k => m[k]).slice(-1000);
}
function aleatorio(n) {
  let s = "";
  while (s.length < n) s += Utilities.getUuid().replace(/-/g, "");
  return s.slice(0, n);
}
function b64url(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ""); }
function hash(t) { return b64url(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t), Utilities.Charset.UTF_8)); }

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
