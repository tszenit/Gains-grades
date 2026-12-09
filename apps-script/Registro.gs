/**
 * Gains & Grades · backend en Google Apps Script
 * - Registros de usuarios (con inicio de sesión de Google)
 * - Solicitudes de kinesiólogos que quieren sumarse
 * - Lista pública de kinesiólogos activos (la app la lee)
 * - Panel de creador protegido por clave
 * - Cuentas: entrar con Google o con correo y contraseña (web y app) y sincronizar perfil, rutinas y entrenos
 *   Las sesiones no vencen: duran hasta que la persona cierra sesión o cambia su contraseña.
 *
 * Cómo instalarlo o actualizarlo:
 * 1. En tu Google Sheet: Extensiones > Apps Script. Borra todo y pega este archivo.
 * 2. Engranaje "Configuración del proyecto" > Propiedades de la secuencia de comandos >
 *    Agregar propiedad:  CLAVE_ADMIN  =  (tu clave del panel de creador)
 *    La clave NO va en este archivo: el repositorio es público.
 * 3. Implementar > Administrar implementaciones > lápiz > Versión: Nueva versión > Implementar.
 *    Así la URL /exec sigue siendo la misma.
 * 4. Solo la primera vez con esta versión: arriba elige la función "autorizarCorreo" y aprieta Ejecutar.
 *    Google te pide permiso para enviar correos (los códigos para crear cuenta y recuperar contraseña).
 */
const CLIENT_ID = "646234191968-dfi7md4dmfiqgrqmksd7i0lh22t2o4mv.apps.googleusercontent.com";
const IOS_CLIENT_ID = "646234191968-q6cijqoepstamih4nu5gp5odff2acvjt.apps.googleusercontent.com"; // inicio con Google en la app de iPhone
const HOJA = "Registros";
const COLS = ["Fecha", "Correo", "Nombre", "Objetivo", "Universidad", "Carrera", "Año", "Ramos", "Evaluaciones", "Experiencia", "Lugar", "Días", "Minutos", "Carga", "Interés Pro", "Perfil (JSON)"];
const HOJA_SOL = "Solicitudes kine";
const COLS_SOL = ["ID", "Fecha", "Nombre", "Teléfono", "Correo", "Título", "Universidad", "Registro SIS", "Comunas", "Servicios", "Instagram", "Mensaje", "Estado", "Especialidades"];
const HOJA_KINE = "Kinesiólogos";
const COLS_KINE = ["ID", "Nombre", "Teléfono", "Título", "Universidad", "Registro SIS", "Comunas", "Servicios", "Bio", "Precio evaluación", "Plan", "Vence", "Activo", "Verificado", "Creado", "Certificado vence", "Especialidades"];
const HOJA_SES = "Sesiones";
const COLS_SES = ["Token (hash)", "Correo", "Nombre", "Creada", "Último uso", "Dispositivo"];
const HOJA_CTA = "Cuentas";
const COLS_CTA = ["Correo", "Nombre", "Clave (hash)", "Con Google", "Creada", "Actualizada"];
const ITER_CLAVE = 3000;
const HOJA_VID = "Videos";
const COLS_VID = ["Ejercicio (id)", "Nombre", "Video (link)", "Actualizado"];
const HOJA_DAT = "Datos usuarios";
const COLS_DAT = ["Correo", "Versión", "Actualizado", "Entrenos", "Partes"]; // desde la columna F van los datos en trozos
const TROZO = 45000, MAX_TROZOS = 60; // ~2,7 MB por usuario
const HOJA_REC = "Recomendaciones";
const COLS_REC = ["ID", "Kine ID", "Correo", "Recomienda", "Elogios", "Comentario", "Creada", "Actualizada", "Oculta"];
const HOJA_CON = "Contactos kine";
const COLS_CON = ["Kine ID", "Correo", "Primera vez", "Última vez", "Veces"];
const ELOGIOS = ["Explica bien", "Buenas correcciones", "Puntual", "Responde rápido", "Buen plan", "Buena onda"];
const HOJA_AP = "Amigos perfiles";
const COLS_AP = ["Correo", "Código", "Alias", "Universidad", "Gimnasio", "Visible cerca", "Lat", "Lng", "Ubicación actualizada", "Menor", "Resumen (JSON)", "Actualizado"];
const HOJA_AMI = "Amistades";
const COLS_AMI = ["De", "Para", "Estado", "Creada", "Actualizada"];
const HOJA_DES = "Desafíos";
const COLS_DES = ["ID", "Creador", "Tipo", "Ejercicio", "Nombre ejercicio", "Título", "Inicio", "Fin", "Participantes", "Creado"];
const HOJA_REP = "Reportes amigos";
const COLS_REP = ["Fecha", "Reporta", "Reportado", "Alias reportado", "Código reportado"];
const HOJA_RC = "Rutinas compartidas";
const COLS_RC = ["ID", "De", "Para", "Nombre", "Rutina (JSON)", "Enviada", "Estado"];
const CAMPOS_KINE = ["id", "nombre", "telefono", "titulo", "univ", "registro", "comunas", "servicios", "bio", "precio", "plan", "vence", "activo", "verificado", "creado", "certVence", "especialidades"];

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
    if (body.tipo === "crear_cuenta") return crearCuenta(body);
    if (body.tipo === "confirmar_cuenta") return confirmarCuenta(body);
    if (body.tipo === "olvide_clave") return olvideClave(body);
    if (body.tipo === "restablecer_clave") return restablecerClave(body);
    if (body.tipo === "entrar") return entrar(body);
    if (body.tipo === "cambiar_clave") return cambiarClave(body);
    if (body.tipo === "borrar_cuenta") return borrarCuenta(body);
    if (body.tipo === "kine_contacto") return kineContacto(body);
    if (body.tipo === "kine_recomendar") return kineRecomendar(body);
    if (body.tipo === "kine_mias") return kineMias(body);
    if (["amigos", "amigo_agregar", "amigo_responder", "amigo_quitar", "cerca", "desafio_crear", "desafio_salir", "rutina_enviar", "rutina_abrir"].indexOf(body.tipo) >= 0) return amigosApi(body);
    return json({ ok: false, error: "tipo" });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

// Lectura pública: kinesiólogos activos para la app
function doGet(e) {
  const tipo = e && e.parameter && e.parameter.tipo;
  if (tipo === "kines") {
    const est = statsKines();
    const lista = leerKines().filter(k => k.activo === true || k.activo === "TRUE" || k.activo === "Sí")
      .map(k => Object.assign({}, est[k.id] || statVacia(), { id: k.id, nombre: k.nombre, telefono: soloNumeros(k.telefono), titulo: k.titulo, univ: k.univ, comunas: k.comunas,
        servicios: k.servicios, especialidades: k.especialidades || "", bio: k.bio, precio: k.precio, estudiante: esEstudiante(k),
        // estudiantes: la verificación vale mientras el certificado de alumno regular esté vigente
        verificado: (k.verificado === true || k.verificado === "TRUE" || k.verificado === "Sí") && (!esEstudiante(k) || (!!k.certVence && String(k.certVence) >= hoyTxt())) }));
    return json({ ok: true, kines: lista });
  }
  if (tipo === "videos") return json({ ok: true, videos: leerVideos() });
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
  // web/Android usan el ID web; iPhone usa su propio ID (propiedad IOS_CLIENT_ID del proyecto, opcional)
  const ids = [CLIENT_ID, IOS_CLIENT_ID, PropertiesService.getScriptProperties().getProperty("IOS_CLIENT_ID") || ""].filter(Boolean);
  if (ids.indexOf(info.aud) < 0 || String(info.email_verified) !== "true") return null;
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
  cuentaGoogle(c.email, c.nombre);
  return json(Object.assign({ ok: true }, nuevaSesion(c.email, c.nombre, body.dispositivo || "app")));
}
// Web: ya tiene el credential de Google; lo cambia por un token de sesión que dura más que la hora del credential.
function sesionWeb(body) {
  const user = verificar(body.credential);
  if (!user) return json({ ok: false, error: "token" });
  cuentaGoogle(user.email, user.name || "");
  return json(Object.assign({ ok: true }, nuevaSesion(user.email, user.name || "", corto(body.dispositivo || "web", 20))));
}
function nuevaSesion(email, nombre, dispositivo) {
  const token = aleatorio(32), cta = cuentaDe(email);
  obtenerHoja(HOJA_SES, COLS_SES).appendRow([hash(token), email, nombre, new Date(), new Date(), corto(dispositivo, 40)]);
  return { token, email, nombre, tieneClave: !!(cta && cta.clave) };
}

// ---------------------------------------------------------------- correo y contraseña
const normCorreo = (c) => String(c || "").trim().toLowerCase();
const correoValido = (c) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c) && c.length <= 120;
// mínimo 8 caracteres, con al menos una letra y un número
function errorClave(c) {
  c = String(c || "");
  if (c.length < 8) return "clave_corta";
  if (c.length > 128) return "clave_larga";
  if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(c) || !/[0-9]/.test(c)) return "clave_debil";
  return "";
}
function hashClave(clave, sal) {
  const k = Utilities.newBlob(String(clave)).getBytes();
  let h = Utilities.computeHmacSha256Signature(Utilities.newBlob(sal).getBytes(), k);
  for (let i = 1; i < ITER_CLAVE; i++) h = Utilities.computeHmacSha256Signature(h, k);
  return b64url(h);
}
function guardarClave(clave) { const sal = aleatorio(24); return ["v1", ITER_CLAVE, sal, hashClave(clave, sal)].join("$"); }
function claveOk(clave, guardada) {
  const p = String(guardada || "").split("$");
  if (p.length !== 4) return false;
  const calc = hashClave(clave, p[2]);
  let dif = calc.length ^ p[3].length; // comparación sin cortar al primer carácter distinto
  for (let i = 0; i < Math.min(calc.length, p[3].length); i++) dif |= calc.charCodeAt(i) ^ p[3].charCodeAt(i);
  return dif === 0;
}
function cuentaDe(email) {
  const hoja = obtenerHoja(HOJA_CTA, COLS_CTA), n = hoja.getLastRow() - 1;
  if (n < 1) return null;
  const filas = hoja.getRange(2, 1, n, 4).getValues();
  for (let i = 0; i < filas.length; i++) if (filas[i][0] === email) return { fila: i + 2, correo: filas[i][0], nombre: filas[i][1], clave: filas[i][2], google: filas[i][3] === true || filas[i][3] === "Sí" };
  return null;
}
function cuentaGoogle(email, nombre) {
  const cta = cuentaDe(email), hoja = obtenerHoja(HOJA_CTA, COLS_CTA);
  if (!cta) hoja.appendRow([email, nombre, "", "Sí", new Date(), new Date()]);
  else if (!cta.google) hoja.getRange(cta.fila, 4, 1, 3).setValues([["Sí", hoja.getRange(cta.fila, 5).getValue(), new Date()]]);
}
function crearCuenta(body) {
  const email = normCorreo(body.correo), nombre = corto(String(body.nombre || "").trim(), 80);
  if (!correoValido(email)) return json({ ok: false, error: "correo_invalido" });
  if (nombre.length < 2) return json({ ok: false, error: "nombre" });
  const e = errorClave(body.clave); if (e) return json({ ok: false, error: e });
  if (cuentaDe(email)) return json({ ok: false, error: "existe" });
  // se confirma con un código de 6 dígitos que llega al correo (así nadie crea cuentas con correos ajenos)
  const codigo = codigo6(), cache = CacheService.getScriptCache();
  cache.put("pend_" + email, JSON.stringify({ nombre, clave: guardarClave(body.clave), codigo, intentos: 0 }), 900);
  if (!enviarCodigo(email, codigo, "Confirma tu cuenta", "Tu código para crear tu cuenta en Gains & Grades es:")) return json({ ok: false, error: "correo_envio" });
  return json({ ok: true, verificar: true });
}
function confirmarCuenta(body) {
  const email = normCorreo(body.correo), cache = CacheService.getScriptCache(), k = "pend_" + email, raw = cache.get(k);
  if (!raw) return json({ ok: false, error: "codigo_vencido" });
  const p = JSON.parse(raw);
  if (String(body.codigo || "").trim() !== p.codigo) {
    p.intentos++; if (p.intentos >= 5) { cache.remove(k); return json({ ok: false, error: "codigo_vencido" }); }
    cache.put(k, JSON.stringify(p), 900); return json({ ok: false, error: "codigo" });
  }
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (cuentaDe(email)) { cache.remove(k); return json({ ok: false, error: "existe" }); }
    obtenerHoja(HOJA_CTA, COLS_CTA).appendRow([email, p.nombre, p.clave, "No", new Date(), new Date()]);
  } finally { lock.releaseLock(); }
  cache.remove(k);
  return json(Object.assign({ ok: true }, nuevaSesion(email, p.nombre, body.dispositivo || "correo")));
}
// Olvidé mi contraseña: código al correo y luego una clave nueva
function olvideClave(body) {
  const email = normCorreo(body.correo);
  if (!correoValido(email) || !cuentaDe(email)) return json({ ok: false, error: "no_existe" });
  const cache = CacheService.getScriptCache(), k = "rec_" + email;
  const prev = cache.get(k); if (prev && Date.now() - JSON.parse(prev).t < 60000) return json({ ok: false, error: "espera" });
  const codigo = codigo6();
  cache.put(k, JSON.stringify({ codigo, intentos: 0, t: Date.now() }), 900);
  if (!enviarCodigo(email, codigo, "Recupera tu contraseña", "Tu código para crear una contraseña nueva en Gains & Grades es:")) return json({ ok: false, error: "correo_envio" });
  return json({ ok: true });
}
function restablecerClave(body) {
  const email = normCorreo(body.correo), cache = CacheService.getScriptCache(), k = "rec_" + email, raw = cache.get(k);
  if (!raw) return json({ ok: false, error: "codigo_vencido" });
  const r = JSON.parse(raw);
  if (String(body.codigo || "").trim() !== r.codigo) {
    r.intentos++; if (r.intentos >= 5) { cache.remove(k); return json({ ok: false, error: "codigo_vencido" }); }
    cache.put(k, JSON.stringify(r), 900); return json({ ok: false, error: "codigo" });
  }
  const e = errorClave(body.nueva); if (e) return json({ ok: false, error: e });
  const cta = cuentaDe(email); if (!cta) return json({ ok: false, error: "no_existe" });
  const hoja = obtenerHoja(HOJA_CTA, COLS_CTA);
  hoja.getRange(cta.fila, 3).setValue(guardarClave(body.nueva)); hoja.getRange(cta.fila, 6).setValue(new Date());
  cerrarSesiones(email, null);
  cache.remove(k); cache.remove("fallos_" + email);
  return json(Object.assign({ ok: true }, nuevaSesion(email, cta.nombre, body.dispositivo || "correo")));
}
function cerrarSesiones(email, salvo) {
  const ses = obtenerHoja(HOJA_SES, COLS_SES), cache = CacheService.getScriptCache();
  const n = ses.getLastRow() - 1, filas = n > 0 ? ses.getRange(2, 1, n, 2).getValues() : [];
  for (let i = filas.length - 1; i >= 0; i--) if (filas[i][1] === email && filas[i][0] !== salvo) { cache.remove("ses_" + filas[i][0]); ses.deleteRow(i + 2); }
}
function codigo6() { return String(100000 + parseInt(Utilities.getUuid().replace(/-/g, "").slice(0, 8), 16) % 900000); }
function enviarCodigo(email, codigo, asunto, texto) {
  try {
    MailApp.sendEmail({ to: email, subject: asunto + " · Gains & Grades", name: "Gains & Grades",
      htmlBody: `<div style="font-family:Arial,sans-serif;font-size:16px;color:#121316"><p>${texto}</p><p style="font-size:32px;font-weight:bold;letter-spacing:6px">${codigo}</p><p style="color:#666">Vence en 15 minutos. Si no fuiste tú, ignora este correo.</p></div>`,
      body: `${texto} ${codigo}\nVence en 15 minutos. Si no fuiste tú, ignora este correo.` });
    return true;
  } catch (e) { return false; }
}
// Ejecútala una vez desde el editor para dar permiso de enviar correos.
function autorizarCorreo() {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "Gains & Grades: correos activados", "Listo: la app ya puede enviar códigos de verificación.");
}
function entrar(body) {
  const email = normCorreo(body.correo), cache = CacheService.getScriptCache(), kf = "fallos_" + email;
  const fallos = Number(cache.get(kf) || 0);
  if (fallos >= 8) return json({ ok: false, error: "bloqueado" }); // 8 intentos fallidos: 15 minutos de espera
  const cta = correoValido(email) ? cuentaDe(email) : null;
  if (!cta) return json({ ok: false, error: "no_existe" });
  if (!cta.clave) return json({ ok: false, error: "solo_google" });
  if (!claveOk(body.clave, cta.clave)) { cache.put(kf, String(fallos + 1), 900); return json({ ok: false, error: "clave", quedan: Math.max(0, 7 - fallos) }); }
  cache.remove(kf);
  return json(Object.assign({ ok: true }, nuevaSesion(email, cta.nombre, body.dispositivo || "correo")));
}
// Cambia (o crea, si la cuenta era solo de Google) la contraseña. Cierra las demás sesiones de esa cuenta.
function cambiarClave(body) {
  const u = usuarioDe(body.token, true);
  if (!u) return json({ ok: false, error: "sesion" });
  let cta = cuentaDe(u.email);
  if (!cta) { cuentaGoogle(u.email, u.nombre); cta = cuentaDe(u.email); }
  if (cta.clave && !claveOk(body.actual, cta.clave)) return json({ ok: false, error: "clave_actual" });
  const e = errorClave(body.nueva); if (e) return json({ ok: false, error: e });
  if (cta.clave && claveOk(body.nueva, cta.clave)) return json({ ok: false, error: "clave_igual" });
  const hoja = obtenerHoja(HOJA_CTA, COLS_CTA);
  hoja.getRange(cta.fila, 3).setValue(guardarClave(body.nueva)); hoja.getRange(cta.fila, 6).setValue(new Date());
  cerrarSesiones(u.email, hash(body.token));
  return json({ ok: true, tieneClave: true });
}
// Elimina la cuenta y todo lo guardado de esa persona (lo exige Apple y Google Play).
// Si la cuenta tiene contraseña, se pide; si es solo de Google, basta con escribir ELIMINAR en la app.
function borrarCuenta(body) {
  const u = usuarioDe(body.token, true);
  if (!u) return json({ ok: false, error: "sesion" });
  const cta = cuentaDe(u.email);
  if (cta && cta.clave && !claveOk(body.clave, cta.clave)) return json({ ok: false, error: "clave_actual" });
  if (!(cta && cta.clave) && String(body.confirmar || "").trim().toUpperCase() !== "ELIMINAR") return json({ ok: false, error: "confirmar" });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    borrarFilas(HOJA_CTA, COLS_CTA, 1, u.email);
    borrarFilas(HOJA_DAT, COLS_DAT, 1, u.email);
    borrarFilas(HOJA, COLS, 2, u.email);
    borrarFilas(HOJA_REC, COLS_REC, 3, u.email);
    borrarFilas(HOJA_CON, COLS_CON, 2, u.email);
    borrarFilas(HOJA_AP, COLS_AP, 1, u.email);
    borrarFilas(HOJA_AMI, COLS_AMI, 1, u.email); borrarFilas(HOJA_AMI, COLS_AMI, 2, u.email);
    borrarFilas(HOJA_RC, COLS_RC, 2, u.email); borrarFilas(HOJA_RC, COLS_RC, 3, u.email);
    cerrarSesiones(u.email, null);
  } finally { lock.releaseLock(); }
  return json({ ok: true });
}
function borrarFilas(nombre, cols, col, email) {
  const h = obtenerHoja(nombre, cols), n = h.getLastRow() - 1;
  if (n < 1) return;
  const v = h.getRange(2, col, n, 1).getValues();
  for (let i = v.length - 1; i >= 0; i--) if (String(v[i][0]).toLowerCase() === email) h.deleteRow(i + 2);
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
    cache.put("ses_" + h, JSON.stringify(u), 600);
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
  const cta = cuentaDe(u.email), tieneClave = !!(cta && cta.clave);
  if (fila < 0) return json({ ok: true, email: u.email, nombre: u.nombre, tieneClave, version: 0, datos: null });
  const d = leerDatos(hoja, fila);
  return json({ ok: true, email: u.email, nombre: u.nombre, tieneClave, version: d.version, datos: d.datos });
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
    corto(d.comunas, 200), corto(d.servicios, 300), corto(d.instagram, 80), corto(d.mensaje, 1000), "Nueva", corto(d.especialidades, 300)]);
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
    const sol = leerTabla(HOJA_SOL, COLS_SOL).map(r => ({ id: r[0], fecha: r[1], nombre: r[2], telefono: r[3], correo: r[4], titulo: r[5], univ: r[6], registro: r[7], comunas: r[8], servicios: r[9], instagram: r[10], mensaje: r[11], estado: r[12], especialidades: r[13] || "" }));
    const usuarios = Math.max(Math.max(0, obtenerHoja(HOJA, COLS).getLastRow() - 1), Math.max(0, obtenerHoja(HOJA_CTA, COLS_CTA).getLastRow() - 1));
    const est = statsKines(true);
    const kines = leerKines().map(k => Object.assign(k, est[k.id] || statVacia()));
    const rec = leerTabla(HOJA_REC, COLS_REC).map(r => ({ id: r[0], kine: String(r[1]), correo: r[2], recomienda: r[3] === true || r[3] === "TRUE", elogios: r[4], comentario: r[5], fecha: r[7] || r[6], oculta: r[8] === true || r[8] === "TRUE" })).reverse().slice(0, 300);
    return json({ ok: true, solicitudes: sol.reverse(), kines, usuarios, videos: leerVideos(), recomendaciones: rec });
  }
  if (a === "guardar_kine") {
    const k = body.kine || {}, h = obtenerHoja(HOJA_KINE, COLS_KINE);
    h.getRange(1, 1, 1, COLS_KINE.length).setValues([COLS_KINE]); // agrega columnas nuevas en hojas antiguas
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
  if (a === "ocultar_rec") {
    const h = obtenerHoja(HOJA_REC, COLS_REC), n = h.getLastRow() - 1, ids = n > 0 ? h.getRange(2, 1, n, 1).getValues().map(r => String(r[0])) : [];
    const i = ids.indexOf(String(body.id)); if (i >= 0) h.getRange(i + 2, 9).setValue(!!body.oculta);
    return json({ ok: true });
  }
  if (a === "marcar_solicitud") { marcar(body.id, body.estado || "Revisada"); return json({ ok: true }); }
  if (a === "guardar_video") {
    const id = String(body.id || "").trim(), url = String(body.url || "").trim();
    if (!id || !/^https:\/\//.test(url)) return json({ ok: false, error: "video_link" });
    const h = obtenerHoja(HOJA_VID, COLS_VID), n = h.getLastRow() - 1, ids = n > 0 ? h.getRange(2, 1, n, 1).getValues().map(r => String(r[0])) : [];
    const i = ids.indexOf(id), fila = [id, corto(body.nombre, 80), corto(url, 500), new Date()];
    if (i >= 0) h.getRange(i + 2, 1, 1, 4).setValues([fila]); else h.appendRow(fila);
    return json({ ok: true, videos: leerVideos() });
  }
  if (a === "borrar_video") {
    const h = obtenerHoja(HOJA_VID, COLS_VID), n = h.getLastRow() - 1, ids = n > 0 ? h.getRange(2, 1, n, 1).getValues().map(r => String(r[0])) : [];
    const i = ids.indexOf(String(body.id)); if (i >= 0) h.deleteRow(i + 2);
    return json({ ok: true, videos: leerVideos() });
  }
  return json({ ok: true });
}

// ---------------------------------------------------------------- calificaciones (1 a 5 estrellas, una por cuenta y kinesiólogo)
function kineContacto(body) {
  const u = usuarioDe(body.token); if (!u) return json({ ok: false, error: "sesion" });
  const id = corto(body.kine, 40); if (!id) return json({ ok: false, error: "kine" });
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const h = obtenerHoja(HOJA_CON, COLS_CON), n = h.getLastRow() - 1, v = n > 0 ? h.getRange(2, 1, n, 5).getValues() : [];
    const i = v.findIndex(r => String(r[0]) === id && String(r[1]).toLowerCase() === u.email);
    if (i >= 0) h.getRange(i + 2, 4, 1, 2).setValues([[new Date(), Number(v[i][4] || 1) + 1]]);
    else h.appendRow([id, u.email, new Date(), new Date(), 1]);
  } finally { lock.releaseLock(); }
  return json({ ok: true });
}
// "¿Lo recomendarías?": sí o no, con elogios opcionales. Público: solo los sí y los elogios.
function kineRecomendar(body) {
  const u = usuarioDe(body.token); if (!u) return json({ ok: false, error: "sesion" });
  const id = String(body.kine || ""), si = body.recomienda === true;
  if (typeof body.recomienda !== "boolean") return json({ ok: false, error: "datos" });
  if (!leerKines().some(k => String(k.id) === id)) return json({ ok: false, error: "kine" });
  const el = si ? (Array.isArray(body.elogios) ? body.elogios : []).filter(x => ELOGIOS.indexOf(x) >= 0).join(", ") : "", com = corto(body.comentario, 300);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const h = obtenerHoja(HOJA_REC, COLS_REC), n = h.getLastRow() - 1, v = n > 0 ? h.getRange(2, 1, n, 3).getValues() : [];
    const i = v.findIndex(r => String(r[1]) === id && String(r[2]).toLowerCase() === u.email);
    if (i >= 0) { h.getRange(i + 2, 4, 1, 3).setValues([[si, el, com]]); h.getRange(i + 2, 8).setValue(new Date()); }
    else h.appendRow(["r" + Date.now().toString(36) + aleatorio(3), id, u.email, si, el, com, new Date(), new Date(), false]);
  } finally { lock.releaseLock(); }
  return json({ ok: true, stats: statsKines()[id] || statVacia() });
}
function kineMias(body) {
  const u = usuarioDe(body.token); if (!u) return json({ ok: false, error: "sesion" });
  const rec = {}, contactos = [];
  leerTabla(HOJA_REC, COLS_REC).forEach(r => { if (String(r[2]).toLowerCase() === u.email) rec[String(r[1])] = { si: r[3] === true || r[3] === "TRUE", elogios: String(r[4] || "").split(", ").filter(Boolean) }; });
  leerTabla(HOJA_CON, COLS_CON).forEach(r => { if (String(r[1]).toLowerCase() === u.email) contactos.push(String(r[0])); });
  return json({ ok: true, rec, contactos });
}
const statVacia = () => ({ rec: 0, elogios: [], consultas: 0 });
// recomendaciones (sí), elogios más repetidos y consultas por la app; con admin, también los "no"
function statsKines(admin) {
  const out = {}, de = (id) => out[id] || (out[id] = { rec: 0, no: 0, el: {}, consultas: 0 });
  leerTabla(HOJA_REC, COLS_REC).forEach(r => { if (r[8] === true || r[8] === "TRUE") return; const s = de(String(r[1]));
    if (r[3] === true || r[3] === "TRUE") { s.rec++; String(r[4] || "").split(", ").filter(Boolean).forEach(e => s.el[e] = (s.el[e] || 0) + 1); } else s.no++; });
  leerTabla(HOJA_CON, COLS_CON).forEach(r => { de(String(r[0])).consultas++; });
  Object.keys(out).forEach(id => { const s = out[id];
    out[id] = { rec: s.rec, elogios: Object.keys(s.el).sort((a, b) => s.el[b] - s.el[a]).slice(0, 3).map(t => ({ t, n: s.el[t] })), consultas: s.consultas };
    if (admin) out[id].no = s.no; });
  return out;
}

// ---------------------------------------------------------------- amigos
// Nadie ve el correo de otro: entre usuarios solo circulan el código (6 letras), el alias y la universidad.
// "Cerca de ti" es opcional, guarda la ubicación redondeada (~1 km) y muestra solo distancias aproximadas.
const ALFA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function amigosApi(body) {
  const u = usuarioDe(body.token); if (!u) return json({ ok: false, error: "sesion" });
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const hp = obtenerHoja(HOJA_AP, COLS_AP), P = leerPerfiles(hp);
    let yo = P.find(x => x.correo === u.email);
    if (!yo) {
      let c; do { c = ""; for (let i = 0; i < 6; i++) c += ALFA[Math.floor(Math.random() * ALFA.length)]; } while (P.some(x => x.codigo === c));
      yo = { correo: u.email, codigo: c, alias: corto(String(u.nombre || "").split(" ")[0] || "Atleta", 24), uni: "", gimnasio: "", visible: false, lat: "", lng: "", ubicFecha: "", menor: false, resumen: {}, fila: hp.getLastRow() + 1 };
      P.push(yo); guardarPerfil(hp, yo);
    }
    const t = body.tipo, porCodigo = (c) => P.find(x => x.codigo === String(c || "").trim().toUpperCase());
    const ha = obtenerHoja(HOJA_AMI, COLS_AMI), A = leerTabla(HOJA_AMI, COLS_AMI).map((r, i) => ({ de: String(r[0]).toLowerCase(), para: String(r[1]).toLowerCase(), estado: r[2], fila: i + 2 }));
    const rel = (a, b) => A.find(x => x.de === a && x.para === b);
    const bloqueo = (a, b) => A.some(x => x.estado === "bloqueado" && ((x.de === a && x.para === b) || (x.de === b && x.para === a)));
    const amigos = (e) => A.filter(x => x.estado === "aceptada" && (x.de === e || x.para === e)).map(x => x.de === e ? x.para : x.de).filter(o => !bloqueo(e, o));
    const err = (e) => json({ ok: false, error: e });
    if (t === "amigos" && body.perfil) {
      const pf = body.perfil;
      yo.alias = corto(String(pf.alias || yo.alias).replace(/[<>]/g, "").trim(), 24) || yo.alias;
      yo.uni = corto(pf.uni, 80); yo.gimnasio = corto(pf.gimnasio, 80); yo.menor = !!pf.menor;
      if (yo.menor) { yo.visible = false; yo.lat = ""; yo.lng = ""; }
      if (pf.resumen && typeof pf.resumen === "object") yo.resumen = pf.resumen;
      guardarPerfil(hp, yo);
    }
    if (t === "amigo_agregar") {
      const o = porCodigo(body.codigo); if (!o) return err("codigo");
      if (o.correo === u.email) return err("yo");
      if (bloqueo(u.email, o.correo)) return err("codigo");
      const inv = rel(o.correo, u.email), mia = rel(u.email, o.correo);
      if (inv && inv.estado === "pendiente") ha.getRange(inv.fila, 3, 1, 1).setValue("aceptada"), ha.getRange(inv.fila, 5).setValue(new Date());
      else if (!mia && !(inv && inv.estado === "aceptada")) ha.appendRow([u.email, o.correo, "pendiente", new Date(), new Date()]);
    }
    if (t === "amigo_responder") {
      const o = porCodigo(body.codigo), x = o && rel(o.correo, u.email);
      if (x && x.estado === "pendiente") { if (body.aceptar) { ha.getRange(x.fila, 3).setValue("aceptada"); ha.getRange(x.fila, 5).setValue(new Date()); } else ha.deleteRow(x.fila); }
    }
    if (t === "amigo_quitar") {
      const o = porCodigo(body.codigo); if (!o) return err("codigo");
      A.filter(x => (x.de === u.email && x.para === o.correo) || (x.de === o.correo && x.para === u.email)).sort((a, b) => b.fila - a.fila).forEach(x => ha.deleteRow(x.fila));
      if (body.bloquear) { ha.appendRow([u.email, o.correo, "bloqueado", new Date(), new Date()]); obtenerHoja(HOJA_REP, COLS_REP).appendRow([new Date(), u.email, o.correo, o.alias, o.codigo]); }
    }
    if (t === "cerca") {
      if (yo.menor) return err("menor");
      yo.visible = !!body.visible;
      const la = Number(body.lat), ln = Number(body.lng);
      if (yo.visible && isFinite(la) && isFinite(ln) && Math.abs(la) <= 90 && Math.abs(ln) <= 180) { yo.lat = Math.round(la * 100) / 100; yo.lng = Math.round(ln * 100) / 100; yo.ubicFecha = new Date(); }
      if (!yo.visible) { yo.lat = ""; yo.lng = ""; yo.ubicFecha = ""; }
      guardarPerfil(hp, yo);
      if (!yo.visible || yo.lat === "") return json({ ok: true, cerca: [] });
      const mis = amigos(u.email), hace14 = Date.now() - 14 * 864e5, nu = norm(yo.uni), ng = norm(yo.gimnasio);
      const lista = P.filter(o => o.correo !== u.email && o.visible && !o.menor && o.lat !== "" && o.ubicFecha && new Date(o.ubicFecha).getTime() > hace14 && !bloqueo(u.email, o.correo))
        .map(o => ({ o, d: km(yo.lat, yo.lng, o.lat, o.lng) })).filter(x => x.d <= 30).sort((a, b) => a.d - b.d).slice(0, 40)
        .map(({ o, d }) => ({ codigo: o.codigo, alias: o.alias, uni: o.uni, dist: d < 1.5 ? "a menos de 2 km" : d < 3.5 ? "a unos 3 km" : d < 7 ? "a unos 5 km" : d < 15 ? "a unos 10 km" : "a unos 20 km",
          mismaU: !!nu && norm(o.uni) === nu, mismoGym: !!ng && norm(o.gimnasio) === ng,
          estado: mis.indexOf(o.correo) >= 0 ? "amigo" : rel(u.email, o.correo) ? "enviada" : rel(o.correo, u.email) ? "recibida" : "" }));
      return json({ ok: true, cerca: lista });
    }
    if (t === "desafio_crear") {
      const tipo = ["dias", "kg", "pr"].indexOf(body.tipoDesafio) >= 0 ? body.tipoDesafio : "dias", dias = Math.min(60, Math.max(3, Number(body.dias) || 7));
      const mis = amigos(u.email), inv = (body.invitados || []).map(c => porCodigo(c)).filter(o => o && mis.indexOf(o.correo) >= 0).map(o => o.correo);
      if (!inv.length) return err("sin_amigos");
      const ini = hoyTxt(), fin = Utilities.formatDate(new Date(Date.now() + (dias - 1) * 864e5), "America/Santiago", "yyyy-MM-dd");
      obtenerHoja(HOJA_DES, COLS_DES).appendRow(["d" + Date.now().toString(36) + aleatorio(3), u.email, tipo, tipo === "pr" ? corto(body.ej, 60) : "", tipo === "pr" ? corto(body.ejN, 80) : "",
        corto(body.titulo, 80) || (tipo === "dias" ? "Más días entrenados" : tipo === "kg" ? "Más kilos levantados" : "Mejor marca"), ini, fin, [u.email].concat(inv).join(","), new Date()]);
    }
    if (t === "desafio_salir") {
      const hd = obtenerHoja(HOJA_DES, COLS_DES), D = leerTabla(HOJA_DES, COLS_DES), i = D.findIndex(r => String(r[0]) === String(body.id));
      if (i >= 0) { const ps = String(D[i][8]).split(",").filter(e => e && e !== u.email); if (!ps.length || String(D[i][1]) === u.email && ps.length < 2) hd.deleteRow(i + 2); else hd.getRange(i + 2, 9).setValue(ps.join(",")); }
    }
    if (t === "rutina_enviar") {
      const o = porCodigo(body.codigo); if (!o || amigos(u.email).indexOf(o.correo) < 0) return err("no_amigo");
      const txt = JSON.stringify(body.rutina || {}); if (txt.length > 45000) return err("grande");
      obtenerHoja(HOJA_RC, COLS_RC).appendRow(["c" + Date.now().toString(36) + aleatorio(3), u.email, o.correo, corto(body.rutina && body.rutina.nombre, 60), txt, new Date(), "pendiente"]);
      return json({ ok: true });
    }
    if (t === "rutina_abrir") {
      const hr = obtenerHoja(HOJA_RC, COLS_RC), R = leerTabla(HOJA_RC, COLS_RC), i = R.findIndex(r => String(r[0]) === String(body.id) && String(r[2]).toLowerCase() === u.email);
      if (i < 0) return err("rutina");
      hr.getRange(i + 2, 7).setValue(body.aceptar ? "copiada" : "descartada");
      if (body.aceptar) { let rut = null; try { rut = JSON.parse(R[i][4]); } catch (e) {} return json({ ok: true, rutina: rut }); }
      return json({ ok: true });
    }
    // estado completo (se devuelve después de cada acción)
    const A2 = leerTabla(HOJA_AMI, COLS_AMI).map(r => ({ de: String(r[0]).toLowerCase(), para: String(r[1]).toLowerCase(), estado: r[2] }));
    const bl = (a, b) => A2.some(x => x.estado === "bloqueado" && ((x.de === a && x.para === b) || (x.de === b && x.para === a)));
    const porCorreo = (e) => P.find(x => x.correo === e);
    const pub = (o) => ({ codigo: o.codigo, alias: o.alias, uni: o.uni });
    const misA = A2.filter(x => x.estado === "aceptada" && (x.de === u.email || x.para === u.email)).map(x => x.de === u.email ? x.para : x.de).filter(o => !bl(u.email, o));
    const lista = misA.map(porCorreo).filter(Boolean).map(o => Object.assign(pub(o), { gimnasio: o.gimnasio, racha: Number((o.resumen || {}).racha) || 0, semana: Number((o.resumen || {}).semana) || 0, prs: (o.resumen || {}).prs || {} }));
    const recibidas = A2.filter(x => x.para === u.email && x.estado === "pendiente").map(x => porCorreo(x.de)).filter(Boolean).map(pub);
    const enviadas = A2.filter(x => x.de === u.email && x.estado === "pendiente").map(x => porCorreo(x.para)).filter(Boolean).map(pub);
    const hace7 = Utilities.formatDate(new Date(Date.now() - 7 * 864e5), "America/Santiago", "yyyy-MM-dd");
    const fecha = (v) => v instanceof Date ? Utilities.formatDate(v, "America/Santiago", "yyyy-MM-dd") : String(v);
    const desafios = leerTabla(HOJA_DES, COLS_DES).filter(r => String(r[8]).split(",").indexOf(u.email) >= 0 && fecha(r[7]) >= hace7).map(r => {
      const ini = fecha(r[6]), fin = fecha(r[7]), tipo = r[2], ej = String(r[3]);
      const ranking = String(r[8]).split(",").map(porCorreo).filter(Boolean).map(o => ({ codigo: o.codigo, alias: o.alias, yo: o.correo === u.email, valor: valorDesafio(o.resumen, tipo, ej, ini, fin) })).sort((a, b) => b.valor - a.valor);
      return { id: r[0], tipo, ej, ejN: r[4], titulo: r[5], inicio: ini, fin, soyCreador: String(r[1]) === u.email, ranking };
    });
    const rutinas = leerTabla(HOJA_RC, COLS_RC).filter(r => String(r[2]).toLowerCase() === u.email && r[6] === "pendiente").map(r => ({ id: r[0], de: (porCorreo(String(r[1]).toLowerCase()) || { alias: "Un amigo" }).alias, nombre: r[3] }));
    return json({ ok: true, yo: { codigo: yo.codigo, alias: yo.alias, visible: !!yo.visible, menor: !!yo.menor }, amigos: lista, recibidas, enviadas, desafios, rutinas });
  } finally { lock.releaseLock(); }
}
function valorDesafio(res, tipo, ej, ini, fin) {
  const act = (res && res.act) || {}; let v = 0;
  Object.keys(act).forEach(d => { if (d < ini || d > fin) return; const a = act[d] || {};
    if (tipo === "dias") v += 1; else if (tipo === "kg") v += Number(a.kg) || 0; else v = Math.max(v, Number((a.e || {})[ej]) || 0); });
  return Math.round(v * 10) / 10;
}
function leerPerfiles(h) {
  const n = h.getLastRow() - 1; if (n < 1) return [];
  return h.getRange(2, 1, n, COLS_AP.length).getValues().map((r, i) => { let res = {}; try { res = JSON.parse(r[10] || "{}"); } catch (e) {}
    return { correo: String(r[0]).toLowerCase(), codigo: String(r[1]), alias: String(r[2]), uni: String(r[3]), gimnasio: String(r[4]), visible: r[5] === true || r[5] === "TRUE", lat: r[6], lng: r[7], ubicFecha: r[8], menor: r[9] === true || r[9] === "TRUE", resumen: res, fila: i + 2 }; }).filter(x => x.correo);
}
function guardarPerfil(h, o) {
  let res = JSON.stringify(o.resumen || {}); if (res.length > 45000) res = JSON.stringify({ racha: o.resumen.racha, semana: o.resumen.semana, prs: o.resumen.prs });
  h.getRange(o.fila, 1, 1, COLS_AP.length).setValues([[o.correo, o.codigo, o.alias, o.uni, o.gimnasio, !!o.visible, o.lat, o.lng, o.ubicFecha || "", !!o.menor, res, new Date()]]);
}
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
function km(a, b, c, d) {
  const R = 6371, r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

function leerVideos() {
  const h = obtenerHoja(HOJA_VID, COLS_VID), n = h.getLastRow() - 1, out = {};
  if (n > 0) h.getRange(2, 1, n, 3).getValues().forEach(r => { if (r[0] && r[2]) out[String(r[0])] = String(r[2]); });
  return out;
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
const esEstudiante = (k) => /estudiante/i.test(String(k.titulo || ""));
const hoyTxt = () => Utilities.formatDate(new Date(), "America/Santiago", "yyyy-MM-dd");
const soloNumeros = (t) => String(t || "").replace(/\D/g, "");
const corto = (t, n) => String(t || "").slice(0, n);
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
