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
const COLS_SOL = ["ID", "Fecha", "Nombre", "Teléfono", "Correo", "Título", "Universidad", "Registro SIS", "Comunas", "Servicios", "Instagram", "Mensaje", "Estado", "Especialidades", "Vigente hasta", "Documento", "Foto", "Cuenta app"];
const HOJA_KINE = "Kinesiólogos";
const COLS_KINE = ["ID", "Nombre", "Teléfono", "Título", "Universidad", "Registro SIS", "Comunas", "Servicios", "Bio", "Precio evaluación", "Plan", "Vence", "Activo", "Verificado", "Creado", "Certificado vence", "Especialidades", "Correo", "Clave portal (hash)", "Mercado Pago", "Estado pago", "Foto", "Cuenta app", "Disponible chat"];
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
const COLS_AP = ["Correo", "Código", "Alias", "Universidad", "Gimnasio", "Visible cerca", "Lat", "Lng", "Ubicación actualizada", "Menor", "Resumen (JSON)", "Actualizado", "Usuario", "Foto", "WhatsApp", "Instagram"];
const HOJA_AMI = "Amistades";
const COLS_AMI = ["De", "Para", "Estado", "Creada", "Actualizada"];
const HOJA_DES = "Desafíos";
const COLS_DES = ["ID", "Creador", "Tipo", "Ejercicio", "Nombre ejercicio", "Título", "Inicio", "Fin", "Participantes", "Creado"];
const HOJA_PRO = "Pro";
const COLS_PRO = ["Correo", "Pro hasta", "Origen", "Créditos revisión", "Revisión del mes usada", "Actualizado"];
const HOJA_RV = "Revisiones";
const COLS_RV = ["ID", "Fecha", "Correo", "Alias", "Kine ID", "Kine", "Ejercicio", "Nota", "Estado", "Respuesta", "Revisada", "Confirmación", "Mes de pago", "Pagada"];
const HOJA_DP = "Desafíos premio";
const COLS_DP = ["ID", "Título", "Tipo", "Ejercicio (id)", "Ejercicio", "Inicio", "Fin", "Ámbito", "Ámbito valor", "Premio", "Auspiciador", "Bases", "Activo", "Creado"];
// eventos y ofertas de temporada que se programan desde el panel privado
const HOJA_EV = "Eventos";
const COLS_EV = ["ID", "Tipo", "Celebración", "Título", "Descripción", "Publicar desde", "Inicio", "Fin", "Hora", "Lugar", "Modalidad", "Descuento %", "Aplica a", "Código", "Link", "Activo", "Creado"];
const TEMAS_EV = ["anio_nuevo", "verano", "san_valentin", "vuelta_clases", "dia_mujer", "pascua", "dia_madre", "cyber", "dia_padre", "fiestas_patrias", "halloween", "black_friday", "navidad", "aniversario", "otro"];
// sin fecha de publicación, el evento se anuncia una semana antes (o desde hoy si falta menos)
function unaSemanaAntes(iso) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() - 7); const t = Utilities.formatDate(d, "America/Santiago", "yyyy-MM-dd"); return t < hoyTxt() ? hoyTxt() : t; }
function leerEventos() {
  const f = (v) => v instanceof Date ? Utilities.formatDate(v, "America/Santiago", "yyyy-MM-dd") : String(v || "");
  const hh = (v) => v instanceof Date ? Utilities.formatDate(v, "America/Santiago", "HH:mm") : String(v || "");
  return leerTabla(HOJA_EV, COLS_EV).map(r => ({ id: String(r[0]), tipo: r[1] === "oferta" ? "oferta" : "evento", tema: String(r[2] || "otro"), titulo: String(r[3] || ""), texto: String(r[4] || ""),
    publicar: f(r[5]), inicio: f(r[6]), fin: f(r[7]), hora: hh(r[8]), lugar: String(r[9] || ""), modalidad: String(r[10] || ""), descuento: Number(r[11]) || 0, aplica: String(r[12] || ""),
    codigo: String(r[13] || ""), link: String(r[14] || ""), activo: r[15] === true || r[15] === "TRUE" }));
}
const HOJA_IP = "Inscritos premio";
const COLS_IP = ["Desafío", "Correo", "Fecha"];
// precios en pesos chilenos; se pueden cambiar con propiedades del script del mismo nombre
const PRECIO = (k, def) => Number(PropertiesService.getScriptProperties().getProperty(k)) || def;
const precios = () => ({ proMes: PRECIO("PRO_MES", 3990), proAnio: PRECIO("PRO_ANIO", 29990), revision: PRECIO("REV_PRECIO", 4990), pagoKine: PRECIO("REV_PAGO_KINE", 2500), kineMes: PRECIO("KINE_MES", 9990) });
const HOJA_RP = "Rutinas públicas";
const COLS_RP = ["ID", "Correo", "Nombre", "Descripción", "Rutina (JSON)", "Copias", "Creada", "Actualizada", "Activa", "Ejercicios", "Músculos"];
const HOJA_EJ = "Entrenos juntos";
const COLS_EJ = ["ID", "Creador", "Invitados", "Fecha", "Lugar", "Nota", "Respuestas (JSON)", "Creado"];
const HOJA_REP = "Reportes amigos";
const COLS_REP = ["Fecha", "Reporta", "Reportado", "Alias reportado", "Código reportado"];
const HOJA_RC = "Rutinas compartidas";
const COLS_RC = ["ID", "De", "Para", "Nombre", "Rutina (JSON)", "Enviada", "Estado"];
const HOJA_CH = "Chats";
const COLS_CH = ["ID", "Tipo", "A", "B", "Kine ID", "Estado", "Creada", "Último", "Último texto", "Último de", "Leído A", "Leído B"];
const HOJA_RCID = "Tiendas";
const COLS_RCID = ["ID RevenueCat", "Correo", "Actualizado"];
const HOJA_CP = "Compras";
const COLS_CP = ["Transacción", "Correo", "Producto", "Fecha", "Tienda"];
const HOJA_MSG = "Mensajes";
const COLS_MSG = ["ID", "Chat", "De", "Texto", "Fecha", "Tipo", "Datos (JSON)"];
const CAMPOS_KINE = ["id", "nombre", "telefono", "titulo", "univ", "registro", "comunas", "servicios", "bio", "precio", "plan", "vence", "activo", "verificado", "creado", "certVence", "especialidades", "correo", "claveHash", "mpId", "mpEstado", "foto", "cuenta", "disponible"];

function doPost(e) {
  try {
    if (e && e.parameter && e.parameter.rc) return rcWebhook(e);
    const body = JSON.parse(e.postData.contents);
    if (body.tipo === "registro") return registro(body);
    if (body.tipo === "kine_solicitud") return solicitud(body.datos || {}, body);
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
    if (body.tipo === "mi_entrenador") return miEntrenador(body);
    if (body.tipo === "kine_mias") return kineMias(body);
    if (["pro_estado", "rc_sync", "rev_crear", "rev_confirmar", "premio_unirse"].indexOf(body.tipo) >= 0) return proApi(body);
    if (body.tipo === "kine_portal") return kinePortal(body);
    if (body.tipo === "chat") return chatApi(body);
    if (body.tipo === "ent_panel") return entPanel(body);
    if (body.tipo === "vincular_entrenador") return vincularEntrenador(body);
    if (["amigos", "amigo_agregar", "amigo_responder", "amigo_quitar", "cerca", "desafio_crear", "desafio_salir", "rutina_enviar", "rutina_abrir", "usuario", "usuario_libre", "perfil_ver", "rut_publicar", "rut_despublicar", "rut_explorar", "rut_copiar", "plan_crear", "plan_responder", "plan_cancelar"].indexOf(body.tipo) >= 0) return amigosApi(body);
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
    const gracia = Utilities.formatDate(new Date(Date.now() - 3 * 864e5), "America/Santiago", "yyyy-MM-dd");
    const lista = leerKines().filter(k => (k.activo === true || k.activo === "TRUE" || k.activo === "Sí") && (!k.vence || String(k.vence) >= gracia))
      .map(k => Object.assign({}, est[k.id] || statVacia(), { id: k.id, nombre: k.nombre, telefono: soloNumeros(k.telefono), titulo: k.titulo, univ: k.univ, comunas: k.comunas,
        servicios: k.servicios, especialidades: k.especialidades || "", bio: k.bio, precio: k.precio, estudiante: esEstudiante(k), foto: fotoOk(k.foto), chat: !esNo(k.disponible), enApp: !!normCorreo(k.cuenta),
        // estudiantes y entrenadores certificados: la verificación vale mientras el certificado esté vigente
        verificado: (k.verificado === true || k.verificado === "TRUE" || k.verificado === "Sí") && (!requiereVigencia(k) || (!!k.certVence && String(k.certVence) >= hoyTxt())) }));
    return json({ ok: true, kines: lista });
  }
  if (tipo === "videos") return json({ ok: true, videos: leerVideos() });
  if (tipo === "eventos") {
    // solo lo que ya se puede mostrar: activo, con fecha de publicación cumplida y sin terminar
    const hoy = hoyTxt(), L = leerEventos().filter(x => x.activo && x.titulo && (!x.publicar || x.publicar <= hoy) && (!x.fin || x.fin >= hoy))
      .sort((a, b) => String(a.inicio).localeCompare(String(b.inicio))).map(x => { delete x.activo; delete x.publicar; return x; });
    return json({ ok: true, hoy, eventos: L });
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
    borrarFilas(HOJA_PRO, COLS_PRO, 1, u.email); borrarFilas(HOJA_IP, COLS_IP, 2, u.email); rcBorrar(u.email);
    { const hv = obtenerHoja(HOJA_RV, COLS_RV), n = hv.getLastRow() - 1; if (n > 0) hv.getRange(2, 3, n, 1).getValues().forEach((v, i) => { if (String(v[0]).toLowerCase() === u.email) hv.getRange(i + 2, 3, 1, 2).setValues([["cuenta eliminada", "—"]]); }); } // se guardan para pagar al kine
    borrarFilas(HOJA_AMI, COLS_AMI, 1, u.email); borrarFilas(HOJA_AMI, COLS_AMI, 2, u.email);
    borrarFilas(HOJA_RC, COLS_RC, 2, u.email); borrarFilas(HOJA_RC, COLS_RC, 3, u.email);
    borrarFilas(HOJA_RP, COLS_RP, 2, u.email); borrarFilas(HOJA_EJ, COLS_EJ, 2, u.email);
    borrarChatsDe(u.email);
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
function solicitud(d, body) {
  body = body || {};
  const tel = soloNumeros(d.telefono);
  if (!d.nombre || tel.length < 8) return json({ ok: false, error: "datos" });
  // freno simple contra spam: máximo 3 solicitudes por teléfono cada 6 horas
  const cache = CacheService.getScriptCache(), k = "sol_" + tel, n = Number(cache.get(k) || 0);
  if (n >= 3) return json({ ok: false, error: "espera" });
  cache.put(k, String(n + 1), 21600);
  const h = obtenerHoja(HOJA_SOL, COLS_SOL), id = "s" + Date.now().toString(36);
  // certificado adjunto (alumno regular, título o certificación): se guarda en una carpeta privada de tu Drive
  let doc = "";
  if (d.doc && d.doc.b64) {
    try { doc = guardarDocumento(d.doc, id + " · " + corto(d.nombre, 60)); } catch (e) { return json({ ok: false, error: "documento" }); }
  }
  const vence = /^\d{4}-\d{2}-\d{2}$/.test(String(d.vence || "")) ? String(d.vence) : "";
  // foto de perfil (JPEG chico, va directo en la planilla) y la cuenta de la app desde la que postuló
  const foto = fotoOk(d.foto), cu = body.token ? usuarioDe(body.token) : null;
  h.appendRow([id, new Date(), corto(d.nombre, 80), tel, corto(d.correo, 120), corto(d.titulo, 60), corto(d.univ, 120), corto(d.registro, 40),
    corto(d.comunas, 200), corto(d.servicios, 300), corto(d.instagram, 80), corto(d.mensaje, 1000), "Nueva", corto(d.especialidades, 300), vence, doc, foto, cu ? cu.email : ""]);
  return json({ ok: true });
}
// Guarda el certificado en la carpeta "Gains & Grades · Certificados" (solo tú la ves) y devuelve el link
const DOC_TIPOS = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
function guardarDocumento(doc, nombre) {
  const tipo = String(doc.tipo || ""), ext = DOC_TIPOS[tipo];
  if (!ext) throw new Error("tipo");
  const bytes = Utilities.base64Decode(String(doc.b64));
  if (bytes.length > 6 * 1024 * 1024) throw new Error("grande");
  const props = PropertiesService.getScriptProperties();
  let carpeta = null;
  try { const idc = props.getProperty("CARPETA_DOCS"); if (idc) carpeta = DriveApp.getFolderById(idc); } catch (e) { carpeta = null; }
  if (!carpeta) { carpeta = DriveApp.createFolder("Gains & Grades · Certificados"); props.setProperty("CARPETA_DOCS", carpeta.getId()); }
  const f = carpeta.createFile(Utilities.newBlob(bytes, tipo, nombre.replace(/[\\/:*?"<>|]/g, " ") + "." + ext));
  return f.getUrl();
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
    const sol = leerTabla(HOJA_SOL, COLS_SOL).map(r => ({ id: r[0], fecha: r[1], nombre: r[2], telefono: r[3], correo: r[4], titulo: r[5], univ: r[6], registro: r[7], comunas: r[8], servicios: r[9], instagram: r[10], mensaje: r[11], estado: r[12], especialidades: r[13] || "", vence: r[14] instanceof Date ? Utilities.formatDate(r[14], "America/Santiago", "yyyy-MM-dd") : String(r[14] || ""), documento: r[15] || "", foto: r[16] || "", cuenta: r[17] || "" }));
    const usuarios = Math.max(Math.max(0, obtenerHoja(HOJA, COLS).getLastRow() - 1), Math.max(0, obtenerHoja(HOJA_CTA, COLS_CTA).getLastRow() - 1));
    const est = statsKines(true);
    const kines = leerKines().map(k => { const o = Object.assign(k, est[k.id] || statVacia()); o.tienePortal = !!o.claveHash; delete o.claveHash; return o; });
    const rec = leerTabla(HOJA_REC, COLS_REC).map(r => ({ id: r[0], kine: String(r[1]), correo: r[2], recomienda: r[3] === true || r[3] === "TRUE", elogios: r[4], comentario: r[5], fecha: r[7] || r[6], oculta: r[8] === true || r[8] === "TRUE" })).reverse().slice(0, 300);
    const fch = (v) => v instanceof Date ? Utilities.formatDate(v, "America/Santiago", "yyyy-MM-dd") : String(v || "");
    const pro = leerTabla(HOJA_PRO, COLS_PRO).map(r => ({ correo: r[0], hasta: fch(r[1]), origen: r[2], creditos: Number(r[3]) || 0 }));
    const revisiones = leerTabla(HOJA_RV, COLS_RV).map(r => ({ id: r[0], fecha: fch(r[1]), correo: r[2], alias: r[3], kine: String(r[4]), kineN: r[5], ejercicio: r[6], estado: r[8], respuesta: r[9], revisada: fch(r[10]), confirmacion: r[11], mes: r[12], pagada: r[13] === true || r[13] === "TRUE" })).reverse().slice(0, 400);
    const premios = leerTabla(HOJA_DP, COLS_DP).map(r => ({ id: r[0], titulo: r[1], tipo: r[2], ej: r[3], ejN: r[4], inicio: fch(r[5]), fin: fch(r[6]), ambito: r[7], ambitoV: r[8], premio: r[9], auspiciador: r[10], bases: r[11], activo: r[12] === true || r[12] === "TRUE",
      inscritos: leerTabla(HOJA_IP, COLS_IP).filter(x => String(x[0]) === String(r[0])).length }));
    return json({ ok: true, solicitudes: sol.reverse(), kines, usuarios, videos: leerVideos(), recomendaciones: rec, pro, revisiones, premios, eventos: leerEventos().reverse(), precios: precios(), mp: !!PropertiesService.getScriptProperties().getProperty("MP_ACCESS_TOKEN") });
  }
  if (a === "guardar_kine") {
    const k = body.kine || {}, h = obtenerHoja(HOJA_KINE, COLS_KINE);
    h.getRange(1, 1, 1, COLS_KINE.length).setValues([COLS_KINE]); // agrega columnas nuevas en hojas antiguas
    if (!k.id) { k.id = "k" + Date.now().toString(36); k.creado = new Date(); }
    const ids = h.getLastRow() > 1 ? h.getRange(2, 1, h.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : [];
    const i = ids.indexOf(String(k.id)), antes = i >= 0 ? h.getRange(i + 2, 1, 1, COLS_KINE.length).getValues()[0] : [];
    ["claveHash", "mpId", "mpEstado"].forEach(c => { const j = CAMPOS_KINE.indexOf(c); k[c] = antes[j] || ""; });
    if (k.correo === undefined) k.correo = antes[CAMPOS_KINE.indexOf("correo")] || "";
    ["foto", "cuenta", "disponible"].forEach(c => { if (k[c] === undefined) k[c] = antes[CAMPOS_KINE.indexOf(c)] === undefined ? "" : antes[CAMPOS_KINE.indexOf(c)]; });
    k.foto = fotoOk(k.foto); k.cuenta = normCorreo(k.cuenta);
    if (k.clavePortal) { if (String(k.clavePortal).length < 6) return json({ ok: false, error: "clave_corta" }); k.claveHash = guardarClave(String(k.clavePortal)); }
    const fila = CAMPOS_KINE.map(c => c === "telefono" ? soloNumeros(k[c]) : c === "activo" || c === "verificado" ? !!k[c] : k[c] === undefined ? "" : k[c]);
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
  if (a === "dar_pro") {
    const correo = normCorreo(body.correo); if (!/@/.test(correo)) return json({ ok: false, error: "correo" });
    const p = proDe(correo), base = p.hasta && p.hasta > hoyTxt() ? new Date(p.hasta + "T12:00:00") : new Date();
    const hasta = Number(body.dias) > 0 ? Utilities.formatDate(new Date(base.getTime() + Number(body.dias) * 864e5), "America/Santiago", "yyyy-MM-dd") : p.hasta;
    guardarPro(correo, { hasta, origen: body.dias ? "manual" : p.origen, creditos: p.creditos + (Number(body.creditos) || 0) });
    return json({ ok: true });
  }
  if (a === "quitar_pro") { guardarPro(normCorreo(body.correo), { hasta: "", origen: "quitado" }); return json({ ok: true }); }
  if (a === "pagar_mes") {
    const h = obtenerHoja(HOJA_RV, COLS_RV), R = leerTabla(HOJA_RV, COLS_RV);
    R.forEach((r, i) => { if (String(r[4]) === String(body.kine) && r[12] === body.mes && r[8] === "revisada" && r[11] !== "reclamo") h.getRange(i + 2, 14).setValue(true); });
    return json({ ok: true });
  }
  if (a === "premio_guardar") {
    const d = body.premio || {}, h = obtenerHoja(HOJA_DP, COLS_DP), R = leerTabla(HOJA_DP, COLS_DP), id = d.id || "p" + Date.now().toString(36);
    const fila = [id, corto(d.titulo, 80), ["dias", "kg", "pr"].indexOf(d.tipo) >= 0 ? d.tipo : "dias", corto(d.ej, 60), corto(d.ejN, 80), corto(d.inicio, 10), corto(d.fin, 10), ["todos", "uni", "gym"].indexOf(d.ambito) >= 0 ? d.ambito : "todos", corto(d.ambitoV, 80), corto(d.premio, 200), corto(d.auspiciador, 80), corto(d.bases, 3000), d.activo !== false, new Date()];
    const i = R.findIndex(r => String(r[0]) === String(id)); if (i >= 0) h.getRange(i + 2, 1, 1, fila.length).setValues([fila]); else h.appendRow(fila);
    return json({ ok: true, id });
  }
  if (a === "ev_guardar") {
    const d = body.evento || {}, h = obtenerHoja(HOJA_EV, COLS_EV), R = leerTabla(HOJA_EV, COLS_EV), id = String(d.id || "e" + Date.now().toString(36) + aleatorio(3));
    const fecha = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "";
    if (!corto(d.titulo, 90) || !fecha(d.inicio) || !fecha(d.fin) || fecha(d.fin) < fecha(d.inicio)) return json({ ok: false, error: "datos" });
    const link = /^https:\/\/[^\s"<>]+$/.test(String(d.link || "")) ? corto(d.link, 300) : "";
    const fila = [id, d.tipo === "oferta" ? "oferta" : "evento", TEMAS_EV.indexOf(d.tema) >= 0 ? d.tema : "otro", corto(d.titulo, 90), corto(d.texto, 1200),
      fecha(d.publicar) || unaSemanaAntes(fecha(d.inicio)), fecha(d.inicio), fecha(d.fin), /^\d{2}:\d{2}$/.test(String(d.hora || "")) ? "'" + d.hora : "", corto(d.lugar, 120),
      ["presencial", "online", "app"].indexOf(d.modalidad) >= 0 ? d.modalidad : "", Math.max(0, Math.min(90, Math.round(Number(d.descuento) || 0))),
      ["pro", "revision", "entrenadores", "todo"].indexOf(d.aplica) >= 0 ? d.aplica : "", corto(String(d.codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), 30), link, d.activo !== false, new Date()];
    const i = R.findIndex(r => String(r[0]) === id);
    if (i >= 0) { fila[16] = R[i][16] || new Date(); h.getRange(i + 2, 1, 1, fila.length).setValues([fila]); } else h.appendRow(fila);
    return json({ ok: true, id });
  }
  if (a === "ev_borrar") { const h = obtenerHoja(HOJA_EV, COLS_EV), R = leerTabla(HOJA_EV, COLS_EV), i = R.findIndex(r => String(r[0]) === String(body.id)); if (i >= 0) h.deleteRow(i + 2); return json({ ok: true }); }
  if (a === "premio_borrar") { const h = obtenerHoja(HOJA_DP, COLS_DP), R = leerTabla(HOJA_DP, COLS_DP), i = R.findIndex(r => String(r[0]) === String(body.id)); if (i >= 0) h.deleteRow(i + 2); return json({ ok: true }); }
  if (a === "revisar_pagos") return json({ ok: true, revisados: revisarSuscripciones() });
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
  if (!kinesRevisados(u.email)[id]) return json({ ok: false, error: "sin_revision" });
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
  return json({ ok: true, rec, contactos, revisados: Object.keys(kinesRevisados(u.email)) });
}
const statVacia = () => ({ rec: 0, elogios: [], consultas: 0 });
// foto válida: data URL JPEG/PNG/WebP de máx. ~45 KB (cabe en una celda)
const fotoOk = (f) => { f = String(f || ""); return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(f) && f.length <= 45000 ? f : ""; };
// revisiones ya respondidas por ese entrenador a este usuario: solo entonces puede recomendarlo
function kinesRevisados(email) {
  const ok = {}; leerTabla(HOJA_RV, COLS_RV).forEach(r => { if (String(r[2]).toLowerCase() === email && (r[8] === "revisada" || String(r[9] || "").trim())) ok[String(r[4])] = true; }); return ok;
}
// estado de entrenador de esta cuenta: su postulación y, si ya fue aprobada, su perfil
function miEntrenador(body) {
  const u = usuarioDe(body.token); if (!u) return json({ ok: false, error: "sesion" });
  const K = leerKines();
  let k = K.find(x => normCorreo(x.cuenta) === u.email);
  // perfiles creados sin "Cuenta app" (postuló desde la web o con otro correo): se ligan por el correo de contacto
  if (!k) { const i = K.findIndex(x => !normCorreo(x.cuenta) && normCorreo(x.correo) === u.email); if (i >= 0) { k = K[i]; ligarCuenta(i, u.email); } }
  const sols = leerTabla(HOJA_SOL, COLS_SOL).filter(r => normCorreo(r[17]) === u.email || (!normCorreo(r[17]) && normCorreo(r[4]) === u.email));
  const s0 = sols[sols.length - 1];
  const gracia = Utilities.formatDate(new Date(Date.now() - 3 * 864e5), "America/Santiago", "yyyy-MM-dd");
  return json({ ok: true,
    solicitud: s0 ? { estado: String(s0[12] || "Nueva"), titulo: s0[5], fecha: s0[1] } : null,
    kine: k ? { id: k.id, nombre: k.nombre, titulo: k.titulo, activo: (k.activo === true || k.activo === "TRUE" || k.activo === "Sí") && (!k.vence || String(k.vence) >= gracia),
      verificado: (k.verificado === true || k.verificado === "TRUE" || k.verificado === "Sí") && (!requiereVigencia(k) || (!!k.certVence && String(k.certVence) >= hoyTxt())),
      vence: k.vence ? String(k.vence instanceof Date ? Utilities.formatDate(k.vence, "America/Santiago", "yyyy-MM-dd") : k.vence) : "", portal: !!k.claveHash, foto: !!fotoOk(k.foto), disponible: !esNo(k.disponible) } : null });
}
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

// ---------------------------------------------------------------- Pro (usuarios)
// El cobro a usuarios va por App Store / Google Play (obligatorio para funciones digitales); mientras no estén
// conectadas, Pro y créditos se dan desde el panel. Pro incluye 1 revisión de técnica al mes.
function proDe(correo) {
  const R = leerTabla(HOJA_PRO, COLS_PRO), i = R.findIndex(r => String(r[0]).toLowerCase() === correo), r = i >= 0 ? R[i] : [];
  const fch = (v) => v instanceof Date ? Utilities.formatDate(v, "America/Santiago", "yyyy-MM-dd") : String(v || "");
  const p = { fila: i >= 0 ? i + 2 : 0, hasta: fch(r[1]), origen: r[2] || "", creditos: Number(r[3]) || 0, mesUsado: String(r[4] || "") };
  // cuentas con Pro de cortesía sin vencimiento: propiedad PRO_CORTESIA = correos separados por coma
  const cortesia = String(PropertiesService.getScriptProperties().getProperty("PRO_CORTESIA") || "").toLowerCase().split(/[\s,;]+/).filter(Boolean);
  if (correo && cortesia.indexOf(String(correo).toLowerCase()) >= 0) { p.hasta = "2099-12-31"; p.origen = "cortesia"; }
  return p;
}
function guardarPro(correo, cambios) {
  const h = obtenerHoja(HOJA_PRO, COLS_PRO), p = Object.assign(proDe(correo), cambios);
  if (p.origen === "cortesia" && !cambios.hasta) { const R = leerTabla(HOJA_PRO, COLS_PRO).find(r => String(r[0]).toLowerCase() === correo); p.hasta = R ? (R[1] instanceof Date ? Utilities.formatDate(R[1], "America/Santiago", "yyyy-MM-dd") : String(R[1] || "")) : ""; p.origen = R ? String(R[2] || "") : ""; }
  const fila = [correo, p.hasta, p.origen, p.creditos, p.mesUsado, new Date()];
  if (p.fila) h.getRange(p.fila, 1, 1, fila.length).setValues([fila]); else h.appendRow(fila);
}
const esPro = (p) => !!p.hasta && p.hasta >= hoyTxt();

// ---------------------------------------------------------------- App Store y Google Play (RevenueCat)
// Todo lo que se paga dentro de la app va por Apple o Google, a través de RevenueCat:
//   · Pro (derecho «pro»): suscripción mensual o anual de los usuarios.
//   · Plan Entrenador (derecho «entrenador»): suscripción mensual del entrenador ligado a la cuenta.
//   · Revisión de técnica extra (producto consumible «gg_revision_extra»): suma 1 crédito por compra.
// Propiedades del script: RC_SECRET (clave secreta v1 de RevenueCat, empieza con sk_) y RC_WEBHOOK (texto largo
// al azar que va en la URL del webhook: .../exec?rc=ESE_TEXTO). Nunca se confía en lo que dice el webhook:
// solo avisa, y el script le pregunta a RevenueCat el estado real del usuario.
const RC_PRO = "pro", RC_KINE = "entrenador", RC_REV = "gg_revision_extra";
function rcIdDe(correo) {
  const d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, "gg-rc:" + normCorreo(correo), Utilities.Charset.UTF_8);
  return "gg" + d.slice(0, 12).map(b => ("0" + ((b + 256) % 256).toString(16)).slice(-2)).join("");
}
function rcRecordar(id, correo) {
  const h = obtenerHoja(HOJA_RCID, COLS_RCID), R = leerTabla(HOJA_RCID, COLS_RCID), i = R.findIndex(r => String(r[0]) === id);
  if (i < 0) h.appendRow([id, correo, new Date()]); else h.getRange(i + 2, 3).setValue(new Date());
}
const rcFecha = (iso) => iso ? Utilities.formatDate(new Date(iso), "America/Santiago", "yyyy-MM-dd") : "2099-12-31";
function rcSync(correo) {
  const key = PropertiesService.getScriptProperties().getProperty("RC_SECRET"); if (!key) return { error: "sin_rc" };
  const id = rcIdDe(correo); rcRecordar(id, correo);
  const res = UrlFetchApp.fetch("https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(id), { muteHttpExceptions: true, headers: { Authorization: "Bearer " + key } });
  if (res.getResponseCode() !== 200) return { error: "tienda" };
  const sub = (JSON.parse(res.getContentText()) || {}).subscriber || {}, ent = sub.entitlements || {}, out = {};
  // Pro: la fecha de vencimiento la pone la tienda (si se cancela, simplemente no se renueva)
  const p = proDe(correo);
  if (ent[RC_PRO] && p.origen !== "cortesia") {
    const hasta = rcFecha(ent[RC_PRO].expires_date), tienda = /^rc_promo|^promo/.test(String(ent[RC_PRO].product_identifier || "")) ? "promo" : "tienda";
    if (hasta !== p.hasta || p.origen !== tienda) guardarPro(correo, { hasta, origen: tienda });
  }
  // revisiones extra: cada transacción suma 1 crédito, una sola vez
  const compras = ((sub.non_subscriptions || {})[RC_REV] || []);
  if (compras.length) {
    const hc = obtenerHoja(HOJA_CP, COLS_CP), ya = {}; leerTabla(HOJA_CP, COLS_CP).forEach(r => ya[String(r[0])] = 1);
    const nuevas = compras.filter(c => c.id && !ya[String(c.id)]);
    if (nuevas.length) { nuevas.forEach(c => hc.appendRow([String(c.id), correo, RC_REV, new Date(c.purchase_date || Date.now()), c.store || ""])); const q = proDe(correo); guardarPro(correo, { creditos: (q.creditos || 0) + nuevas.length }); }
  }
  // plan Entrenador: extiende la vigencia del perfil ligado a esta cuenta
  if (ent[RC_KINE]) {
    const K = leerKines(), i = K.findIndex(k => normCorreo(k.cuenta) === correo);
    if (i >= 0) {
      const vence = rcFecha(ent[RC_KINE].expires_date), h = obtenerHoja(HOJA_KINE, COLS_KINE), fila = i + 2;
      if (String(K[i].vence || "") !== vence) h.getRange(fila, CAMPOS_KINE.indexOf("vence") + 1).setValue(vence);
      if (String(K[i].plan || "") !== "Entrenador") h.getRange(fila, CAMPOS_KINE.indexOf("plan") + 1).setValue("Entrenador");
      out.kineVence = vence;
    }
  }
  return out;
}
function rcWebhook(e) {
  const tok = PropertiesService.getScriptProperties().getProperty("RC_WEBHOOK");
  if (!tok || String(e.parameter.rc) !== tok) return json({ ok: false });
  let ev = {}; try { ev = (JSON.parse(e.postData.contents) || {}).event || {}; } catch (x) {}
  const ids = [ev.app_user_id, ev.original_app_user_id].concat(ev.aliases || [], ev.transferred_to || [], ev.transferred_from || []).filter(Boolean).map(String);
  const mapa = {}; leerTabla(HOJA_RCID, COLS_RCID).forEach(r => mapa[String(r[0])] = normCorreo(r[1]));
  const correos = [...new Set(ids.map(i => mapa[i]).filter(Boolean))]; if (!correos.length) return json({ ok: true });
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { correos.forEach(c => rcSync(c)); } finally { lock.releaseLock(); }
  return json({ ok: true });
}
// al eliminar la cuenta también se borran sus datos en RevenueCat (la suscripción se cancela en la tienda)
function rcBorrar(correo) {
  const key = PropertiesService.getScriptProperties().getProperty("RC_SECRET"), id = rcIdDe(correo);
  try { if (key) UrlFetchApp.fetch("https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(id), { method: "delete", muteHttpExceptions: true, headers: { Authorization: "Bearer " + key } }); } catch (x) {}
  const h = obtenerHoja(HOJA_RCID, COLS_RCID), R = leerTabla(HOJA_RCID, COLS_RCID);
  for (let i = R.length - 1; i >= 0; i--) if (String(R[i][0]) === id) h.deleteRow(i + 2);
}
const mesTxt = () => hoyTxt().slice(0, 7);
function proApi(body) {
  const u = usuarioDe(body.token); if (!u) return json({ ok: false, error: "sesion" });
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const t = body.tipo; let p = proDe(u.email), tienda = null;
    if (t === "rc_sync") { tienda = rcSync(u.email); if (tienda.error && tienda.error !== "sin_rc") return json({ ok: false, error: tienda.error }); p = proDe(u.email); }
    const disponibles = (p) => p.creditos + (esPro(p) && p.mesUsado !== mesTxt() ? 1 : 0);
    if (t === "rev_crear") {
      const k = leerKines().find(x => String(x.id) === String(body.kine) && (x.activo === true || x.activo === "TRUE"));
      if (!k) return json({ ok: false, error: "kine" });
      if (disponibles(p) < 1) return json({ ok: false, error: "sin_creditos" });
      if (esPro(p) && p.mesUsado !== mesTxt()) guardarPro(u.email, { mesUsado: mesTxt() }); else guardarPro(u.email, { creditos: p.creditos - 1 });
      const id = "R" + Utilities.formatDate(new Date(), "America/Santiago", "MMdd") + aleatorio(2).toUpperCase();
      const perf = leerPerfiles(obtenerHoja(HOJA_AP, COLS_AP)).find(x => x.correo === u.email);
      obtenerHoja(HOJA_RV, COLS_RV).appendRow([id, new Date(), u.email, (perf && perf.alias) || String(u.nombre || "").split(" ")[0], k.id, k.nombre, corto(body.ejercicio, 80), corto(body.nota, 400), "pendiente", "", "", "", "", false]);
      p = proDe(u.email);
    }
    if (t === "rev_confirmar") {
      const h = obtenerHoja(HOJA_RV, COLS_RV), R = leerTabla(HOJA_RV, COLS_RV), i = R.findIndex(r => String(r[0]) === String(body.id) && String(r[2]).toLowerCase() === u.email);
      if (i >= 0) h.getRange(i + 2, 12).setValue(body.ok ? "recibida" : "reclamo");
    }
    let resumen = null;
    if (t === "premio_unirse") {
      if (!esPro(p)) return json({ ok: false, error: "no_pro" });
      const d = leerTabla(HOJA_DP, COLS_DP).find(r => String(r[0]) === String(body.id)); if (!d) return json({ ok: false, error: "premio" });
      const perf = leerPerfiles(obtenerHoja(HOJA_AP, COLS_AP)).find(x => x.correo === u.email);
      if (d[7] === "uni" && norm(perf && perf.uni) !== norm(d[8])) return json({ ok: false, error: "ambito_uni" });
      if (d[7] === "gym" && norm(perf && perf.gimnasio) !== norm(d[8])) return json({ ok: false, error: "ambito_gym" });
      if (!leerTabla(HOJA_IP, COLS_IP).some(r => String(r[0]) === String(body.id) && String(r[1]).toLowerCase() === u.email)) obtenerHoja(HOJA_IP, COLS_IP).appendRow([body.id, u.email, new Date()]);
    }
    const fch = (v) => v instanceof Date ? Utilities.formatDate(v, "America/Santiago", "yyyy-MM-dd") : String(v || "");
    const kn = {}; leerKines().forEach(k => kn[String(k.id)] = soloNumeros(k.telefono));
    const revisiones = leerTabla(HOJA_RV, COLS_RV).filter(r => String(r[2]).toLowerCase() === u.email).map(r => ({ id: r[0], fecha: fch(r[1]), kine: r[5], kineId: String(r[4]), telefono: kn[String(r[4])] || "", ejercicio: r[6], estado: r[8], respuesta: r[9], confirmacion: r[11] })).reverse().slice(0, 20);
    const P = leerPerfiles(obtenerHoja(HOJA_AP, COLS_AP)), porCorreo = (e) => P.find(x => x.correo === e), IP = leerTabla(HOJA_IP, COLS_IP), hace14 = Utilities.formatDate(new Date(Date.now() - 14 * 864e5), "America/Santiago", "yyyy-MM-dd");
    const premios = leerTabla(HOJA_DP, COLS_DP).filter(r => (r[12] === true || r[12] === "TRUE") && fch(r[6]) >= hace14).map(r => {
      const ini = fch(r[5]), fin = fch(r[6]), ins = IP.filter(x => String(x[0]) === String(r[0])).map(x => String(x[1]).toLowerCase());
      const rk = ins.map(porCorreo).filter(Boolean).map(o => ({ alias: o.alias, uni: o.uni, yo: o.correo === u.email, valor: valorDesafio(o.resumen, r[2], String(r[3]), ini, fin) })).sort((a, b) => b.valor - a.valor);
      const yo = rk.findIndex(x => x.yo);
      return { id: r[0], titulo: r[1], tipo: r[2], ejN: r[4], inicio: ini, fin, ambito: r[7], ambitoV: r[8], premio: r[9], auspiciador: r[10], bases: r[11], inscritos: ins.length, unido: ins.indexOf(u.email) >= 0, top: rk.slice(0, 10).map((x, i) => Object.assign({ pos: i + 1 }, x)), miPos: yo >= 0 ? yo + 1 : 0, miValor: yo >= 0 ? rk[yo].valor : 0 };
    });
    return json({ ok: true, pro: esPro(p), hasta: p.hasta, origen: p.origen, creditos: disponibles(p), precios: precios(), revisiones, premios,
      rcId: rcIdDe(u.email), tienda: !!PropertiesService.getScriptProperties().getProperty("RC_SECRET"), kineVence: tienda && tienda.kineVence || "" });
  } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- portal del kinesiólogo
// Entra con su teléfono y la clave que le das en el panel. Ve sus revisiones, las marca y ve cuánto lleva en el mes.
function kinePortal(body) {
  const cache = CacheService.getScriptCache(), tel = soloNumeros(body.telefono), kf = "kp_" + tel, fallos = Number(cache.get(kf) || 0);
  if (fallos >= 6) return json({ ok: false, error: "bloqueado" });
  const h = obtenerHoja(HOJA_KINE, COLS_KINE), K = leerKines(), i = K.findIndex(k => soloNumeros(k.telefono) === tel && tel.length >= 8);
  const k = K[i];
  if (!k || !k.claveHash || !claveOk(String(body.clave || ""), k.claveHash)) { cache.put(kf, String(fallos + 1), 900); return json({ ok: false, error: "clave" }); }
  return portalDe(h, K, i, body);
}
function portalDe(h, K, i, body) {
  const k = K[i], fila = i + 2, a = body.accion, pr = precios(), hv = obtenerHoja(HOJA_RV, COLS_RV);
  if (a === "revisar") {
    const R = leerTabla(HOJA_RV, COLS_RV), j = R.findIndex(r => String(r[0]) === String(body.id) && String(r[4]) === String(k.id));
    if (j < 0) return json({ ok: false, error: "revision" });
    if (String(body.respuesta || "").trim().length < 20) return json({ ok: false, error: "respuesta_corta" });
    hv.getRange(j + 2, 9, 1, 5).setValues([["revisada", corto(body.respuesta, 2000), new Date(), R[j][11] || "", mesTxt()]]);
    // el usuario ve la respuesta también en su chat con el entrenador, si lo tiene
    try { const ch = buscarChatKine(String(R[j][2]).toLowerCase(), k); if (ch) { escribirMensaje(ch, normCorreo(k.cuenta), "Respondí tu revisión de técnica de " + corto(R[j][6], 80) + ". La ves en Entrenar → Revisión de técnica.", "sistema", null); } } catch (e) {}
  }
  if (a === "foto") {
    const f = fotoOk(body.foto); if (body.foto && !f) return json({ ok: false, error: "foto" });
    h.getRange(fila, CAMPOS_KINE.indexOf("foto") + 1).setValue(f);
  }
  if (a === "suscribir") {
    const tok = PropertiesService.getScriptProperties().getProperty("MP_ACCESS_TOKEN"); if (!tok) return json({ ok: false, error: "sin_mp" });
    const correo = normCorreo(body.correo); if (!/@/.test(correo)) return json({ ok: false, error: "correo" });
    // el primer cobro parte cuando terminan los meses gratis (o mañana si ya vencieron)
    const ini = k.vence && String(k.vence) > hoyTxt() ? new Date(String(k.vence) + "T12:00:00-03:00") : new Date(Date.now() + 864e5);
    const fin = new Date(ini.getTime() + 5 * 365 * 864e5);
    const res = UrlFetchApp.fetch("https://api.mercadopago.com/preapproval", { method: "post", contentType: "application/json", muteHttpExceptions: true, headers: { Authorization: "Bearer " + tok },
      payload: JSON.stringify({ reason: "Gains & Grades · Plan entrenador", external_reference: String(k.id), payer_email: correo, back_url: "https://tszenit.cl/Gains-grades/kine/portal/", status: "pending",
        auto_recurring: { frequency: 1, frequency_type: "months", start_date: ini.toISOString(), end_date: fin.toISOString(), transaction_amount: pr.kineMes, currency_id: "CLP" } }) });
    const j = JSON.parse(res.getContentText() || "{}");
    if (!j.init_point) return json({ ok: false, error: "mp", detalle: corto(j.message || res.getResponseCode(), 200) });
    h.getRange(fila, CAMPOS_KINE.indexOf("correo") + 1).setValue(correo);
    h.getRange(fila, CAMPOS_KINE.indexOf("mpId") + 1, 1, 2).setValues([[j.id, j.status || "pending"]]);
    return json({ ok: true, url: j.init_point });
  }
  if (a === "revisar_pago") revisarSuscripciones(k.id);
  const fch = (v) => v instanceof Date ? Utilities.formatDate(v, "America/Santiago", "yyyy-MM-dd") : String(v || "");
  const mias = leerTabla(HOJA_RV, COLS_RV).filter(r => String(r[4]) === String(k.id));
  const mes = mesTxt(), cuenta = (m) => mias.filter(r => r[12] === m && r[8] === "revisada" && r[11] !== "reclamo").length;
  const k2 = leerKines()[i];
  return json({ ok: true, kine: { nombre: k2.nombre, plan: k2.plan, vence: k2.vence, mpEstado: k2.mpEstado, correo: k2.correo, foto: fotoOk(k2.foto) }, precios: pr,
    revisiones: mias.map(r => ({ id: r[0], fecha: fch(r[1]), alias: r[3], ejercicio: r[6], nota: r[7], estado: r[8], respuesta: r[9], confirmacion: r[11], mes: r[12], pagada: r[13] === true || r[13] === "TRUE" })).reverse().slice(0, 60),
    mes: { mes, revisadas: cuenta(mes), monto: cuenta(mes) * pr.pagoKine } });
}
// Revisa en Mercado Pago las suscripciones de los kines y deja "Vence" al día. Corre sola si instalas el activador diario.
function revisarSuscripciones(soloId) {
  const tok = PropertiesService.getScriptProperties().getProperty("MP_ACCESS_TOKEN"); if (!tok) return 0;
  const h = obtenerHoja(HOJA_KINE, COLS_KINE), K = leerKines(); let n = 0;
  K.forEach((k, i) => {
    if (soloId && String(k.id) !== String(soloId)) return;
    if (!k.mpId) return;
    const res = UrlFetchApp.fetch("https://api.mercadopago.com/preapproval/search?external_reference=" + encodeURIComponent(k.id), { muteHttpExceptions: true, headers: { Authorization: "Bearer " + tok } });
    const L = (JSON.parse(res.getContentText() || "{}").results || []).sort((a, b) => String(b.last_modified).localeCompare(String(a.last_modified)));
    const s = L.find(x => x.status === "authorized") || L[0]; if (!s) return;
    const fila = i + 2; h.getRange(fila, CAMPOS_KINE.indexOf("mpId") + 1, 1, 2).setValues([[s.id, s.status]]);
    if (s.status === "authorized") {
      const prox = s.next_payment_date ? Utilities.formatDate(new Date(s.next_payment_date), "America/Santiago", "yyyy-MM-dd") : "";
      if (prox && (!k.vence || prox > String(k.vence))) h.getRange(fila, CAMPOS_KINE.indexOf("vence") + 1).setValue(prox);
      h.getRange(fila, CAMPOS_KINE.indexOf("plan") + 1).setValue("Mensual con tarjeta");
    }
    n++;
  });
  return n;
}
// Ejecuta una vez desde el editor para que la revisión de pagos corra sola cada día.
function instalarRevisionDiaria() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "revisarSuscripciones").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("revisarSuscripciones").timeBased().everyDays(1).atHour(6).create();
}

// ---------------------------------------------------------------- amigos
// Nadie ve el correo de otro: entre usuarios solo circulan el código (6 letras), el alias y la universidad.
// "Cerca de ti" es opcional, guarda la ubicación redondeada (~1 km) y muestra solo distancias aproximadas.
const ALFA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function amigosApi(body) {
  const u = usuarioDe(body.token); if (!u) return json({ ok: false, error: "sesion" });
  const lock = LockService.getScriptLock(); lock.waitLock(15000); _ganados = null;
  try {
    const hp = obtenerHoja(HOJA_AP, COLS_AP), P = leerPerfiles(hp);
    let yo = P.find(x => x.correo === u.email);
    if (!yo) {
      let c; do { c = ""; for (let i = 0; i < 6; i++) c += ALFA[Math.floor(Math.random() * ALFA.length)]; } while (P.some(x => x.codigo === c));
      yo = { correo: u.email, codigo: c, alias: corto(String(u.nombre || "").split(" ")[0] || "Atleta", 24), uni: "", gimnasio: "", visible: false, lat: "", lng: "", ubicFecha: "", menor: false, resumen: {}, fila: hp.getLastRow() + 1 };
      P.push(yo); guardarPerfil(hp, yo);
    }
    const t = body.tipo, porCodigo = (c) => { const v = String(c || "").trim(); return P.find(x => x.codigo === v.toUpperCase()) || (v.replace(/^@/, "") ? P.find(x => x.usuario && x.usuario === v.replace(/^@/, "").toLowerCase()) : null); };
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
    // nombre de usuario único en toda la app (pepe ≠ pepe123), foto, contacto y destacado
    const libre = (u2) => !P.some(x => x.correo !== u.email && x.usuario === u2);
    const sugerir = (b) => { const base = b.replace(/[^a-z0-9._]/g, "").slice(0, 16) || "atleta", L = []; for (let n = 1; L.length < 3 && n < 999; n++) { const c = base + (n < 10 ? n : n * 7 % 1000); if (libre(c) && L.indexOf(c) < 0) L.push(c); } return L; };
    if (t === "usuario_libre") { const v = String(body.usuario || "").trim().toLowerCase().replace(/^@/, ""), e = errorUsuario(v); return json({ ok: true, libre: !e && libre(v), error: e, sugerencias: sugerir(v) }); }
    if (t === "usuario") {
      if (body.usuario !== undefined) {
        const v = String(body.usuario || "").trim().toLowerCase().replace(/^@/, ""), e = errorUsuario(v);
        if (e) return err(e);
        if (!libre(v)) return json({ ok: false, error: "usuario_ocupado", sugerencias: sugerir(v) });
        yo.usuario = v;
      }
      if (body.foto !== undefined) { const f = String(body.foto || ""); if (f && (!/^data:image\/(jpeg|png|webp);base64,/.test(f) || f.length > 48000)) return err("foto"); yo.foto = f; }
      if (body.whatsapp !== undefined) yo.whatsapp = soloNumeros(body.whatsapp).slice(0, 15);
      if (body.instagram !== undefined) yo.instagram = corto(String(body.instagram || "").trim().replace(/^@/, "").replace(/[^a-zA-Z0-9._]/g, ""), 30);
      if (body.alias !== undefined) yo.alias = corto(String(body.alias || "").replace(/[<>]/g, "").trim(), 24) || yo.alias;
      guardarPerfil(hp, yo);
    }
    if (t === "perfil_ver") {
      const o = porCodigo(body.codigo); if (!o || bloqueo(u.email, o.correo)) return err("codigo");
      const esAmigo = amigos(u.email).indexOf(o.correo) >= 0 || o.correo === u.email;
      const rutinas = leerRP().filter(x => x.correo === o.correo && x.activa).map(x => rpPub(x, P));
      return json({ ok: true, perfil: Object.assign(pubCompleto(o, A, P), { rutinas }, esAmigo ? { whatsapp: o.whatsapp, instagram: o.instagram, gimnasio: o.gimnasio, esAmigo: true } : { esAmigo: false }) });
    }
    // rutinas públicas: cualquiera las ve y las copia; solo el autor las publica o las quita
    if (t === "rut_publicar") {
      const R = body.rutina || {}, txt = JSON.stringify({ nombre: corto(R.nombre, 40), sc: R.sc, ejs: R.ejs || [], ejPropios: R.ejPropios || [] });
      if (!(R.ejs || []).length) return err("rutina_vacia"); if (txt.length > 45000) return err("grande");
      const h = obtenerHoja(HOJA_RP, COLS_RP), L = leerRP(), id = String(body.id || ""), i = L.findIndex(x => x.id === id && x.correo === u.email);
      const fila = [i >= 0 ? id : "p" + Date.now().toString(36) + aleatorio(3), u.email, corto(R.nombre, 40), corto(body.descripcion, 280), txt, i >= 0 ? L[i].copias : 0, i >= 0 ? L[i].creada : new Date(), new Date(), true, (R.ejs || []).length, corto(body.musculos, 120)];
      if (i >= 0) h.getRange(L[i].fila, 1, 1, fila.length).setValues([fila]); else h.appendRow(fila);
      return json({ ok: true, id: fila[0], mias: leerRP().filter(x => x.correo === u.email && x.activa).map(x => rpPub(x, P)) });
    }
    if (t === "rut_despublicar") { const L = leerRP(), x = L.find(y => y.id === String(body.id) && y.correo === u.email); if (x) obtenerHoja(HOJA_RP, COLS_RP).getRange(x.fila, 9).setValue(false); return json({ ok: true, mias: leerRP().filter(y => y.correo === u.email && y.activa).map(y => rpPub(y, P)) }); }
    if (t === "rut_explorar") {
      const q = norm(body.q), L = leerRP().filter(x => x.activa && !bloqueo(u.email, x.correo) && (!q || norm(x.nombre + " " + x.descripcion + " " + x.musculos).indexOf(q) >= 0));
      L.sort(body.orden === "nuevas" ? (a, b) => String(b.creada).localeCompare(String(a.creada)) : (a, b) => b.copias - a.copias);
      return json({ ok: true, rutinas: L.slice(0, 40).map(x => rpPub(x, P)), mias: leerRP().filter(x => x.correo === u.email && x.activa).map(x => rpPub(x, P)) });
    }
    if (t === "rut_copiar") {
      const x = leerRP().find(y => y.id === String(body.id) && y.activa); if (!x) return err("rutina");
      if (x.correo !== u.email) obtenerHoja(HOJA_RP, COLS_RP).getRange(x.fila, 6).setValue(x.copias + 1);
      let rut = null; try { rut = JSON.parse(x.json); } catch (e) {} return json({ ok: true, rutina: rut });
    }
    // entrenar juntos: invitación con día, hora y lugar (sin chat)
    if (t === "plan_crear") {
      const mis = amigos(u.email), inv = (body.invitados || []).map(c => porCodigo(c)).filter(o => o && mis.indexOf(o.correo) >= 0).map(o => o.correo);
      if (!inv.length) return err("sin_amigos"); const f = String(body.fecha || ""); if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(f)) return err("fecha");
      obtenerHoja(HOJA_EJ, COLS_EJ).appendRow(["e" + Date.now().toString(36) + aleatorio(3), u.email, inv.join(","), f, corto(body.lugar, 80), corto(body.nota, 200), "{}", new Date()]);
    }
    if (t === "plan_responder" || t === "plan_cancelar") {
      const h = obtenerHoja(HOJA_EJ, COLS_EJ), L = leerTabla(HOJA_EJ, COLS_EJ), i = L.findIndex(r => String(r[0]) === String(body.id));
      if (i >= 0 && t === "plan_cancelar" && String(L[i][1]) === u.email) h.deleteRow(i + 2);
      if (i >= 0 && t === "plan_responder" && String(L[i][2]).split(",").indexOf(u.email) >= 0) { let R = {}; try { R = JSON.parse(L[i][6] || "{}"); } catch (e) {} R[u.email] = !!body.si; h.getRange(i + 2, 7).setValue(JSON.stringify(R)); }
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
        .map(({ o, d }) => ({ codigo: o.codigo, alias: o.alias, usuario: o.usuario, foto: o.foto, uni: o.uni, dist: d < 1.5 ? "a menos de 2 km" : d < 3.5 ? "a unos 3 km" : d < 7 ? "a unos 5 km" : d < 15 ? "a unos 10 km" : "a unos 20 km",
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
    const pub = (o) => pubCompleto(o, A2, P);
    const misA = A2.filter(x => x.estado === "aceptada" && (x.de === u.email || x.para === u.email)).map(x => x.de === u.email ? x.para : x.de).filter(o => !bl(u.email, o));
    const lista = misA.map(porCorreo).filter(Boolean).map(o => Object.assign(pub(o), { gimnasio: o.gimnasio, whatsapp: o.whatsapp, instagram: o.instagram, semana: Number((o.resumen || {}).semana) || 0, prs: (o.resumen || {}).prs || {} }));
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
    const ahora = Utilities.formatDate(new Date(Date.now() - 3 * 3600e3), "America/Santiago", "yyyy-MM-dd'T'HH:mm");
    const planes = leerTabla(HOJA_EJ, COLS_EJ).filter(r => (String(r[1]) === u.email || String(r[2]).split(",").indexOf(u.email) >= 0) && String(r[3]) >= ahora).map(r => {
      let R = {}; try { R = JSON.parse(r[6] || "{}"); } catch (e) {} const gente = [String(r[1])].concat(String(r[2]).split(",")).map(porCorreo).filter(Boolean);
      return { id: r[0], fecha: String(r[3]), lugar: r[4], nota: r[5], soyCreador: String(r[1]) === u.email, creador: (porCorreo(String(r[1])) || {}).alias || "", miRespuesta: R[u.email], gente: gente.map(o => ({ alias: o.alias, usuario: o.usuario, foto: o.foto, va: o.correo === String(r[1]) ? true : R[o.correo] })) };
    }).sort((a, b) => a.fecha.localeCompare(b.fecha));
    return json({ ok: true, planes, yo: Object.assign(pub(yo), { visible: !!yo.visible, menor: !!yo.menor, whatsapp: yo.whatsapp, instagram: yo.instagram }), amigos: lista, recibidas, enviadas, desafios, rutinas });
  } finally { lock.releaseLock(); }
}
const RESERVADOS = ["admin", "soporte", "gainsgrades", "gains", "grades", "kine", "kines", "tszenit", "oficial", "pro", "ayuda", "moderador"];
function errorUsuario(v) {
  if (!/^[a-z0-9._]{3,20}$/.test(v)) return "usuario_formato";
  if (/^[._]|[._]$|\.\./.test(v)) return "usuario_formato";
  if (RESERVADOS.indexOf(v.replace(/[._0-9]/g, "")) >= 0) return "usuario_reservado";
  return "";
}
// lo público de un perfil: nombre de usuario, foto, cantidad de amigos, racha, destacado y desafíos ganados
function pubCompleto(o, A, P) {
  const n = A.filter(x => x.estado === "aceptada" && (x.de === o.correo || x.para === o.correo)).length, r = o.resumen || {};
  return { codigo: o.codigo, alias: o.alias, usuario: o.usuario, foto: o.foto, uni: o.uni, nAmigos: n, racha: Number(r.racha) || 0, destacado: corto(r.destacado, 60), ganados: desafiosGanados(o, P) };
}
let _ganados = null;
function desafiosGanados(o, P) {
  if (!_ganados) { _ganados = {}; const hoy = hoyTxt(), fch = (v) => v instanceof Date ? Utilities.formatDate(v, "America/Santiago", "yyyy-MM-dd") : String(v);
    const porCorreo = {}; P.forEach(x => porCorreo[x.correo] = x);
    const gana = (emails, tipo, ej, ini, fin) => { let best = null, v0 = 0; emails.forEach(e => { const x = porCorreo[e]; if (!x) return; const v = valorDesafio(x.resumen, tipo, ej, ini, fin); if (v > v0) { v0 = v; best = e; } }); if (best) _ganados[best] = (_ganados[best] || 0) + 1; };
    leerTabla(HOJA_DES, COLS_DES).forEach(r => { if (fch(r[7]) < hoy) gana(String(r[8]).split(","), r[2], String(r[3]), fch(r[6]), fch(r[7])); });
    const IP = leerTabla(HOJA_IP, COLS_IP); leerTabla(HOJA_DP, COLS_DP).forEach(r => { if (fch(r[6]) < hoy) gana(IP.filter(x => String(x[0]) === String(r[0])).map(x => String(x[1]).toLowerCase()), r[2], String(r[3]), fch(r[5]), fch(r[6])); });
  }
  return _ganados[o.correo] || 0;
}
function leerRP() {
  const h = obtenerHoja(HOJA_RP, COLS_RP), n = h.getLastRow() - 1; if (n < 1) return [];
  return h.getRange(2, 1, n, COLS_RP.length).getValues().map((r, i) => ({ id: String(r[0]), correo: String(r[1]).toLowerCase(), nombre: String(r[2]), descripcion: String(r[3]), json: String(r[4]), copias: Number(r[5]) || 0, creada: r[6] instanceof Date ? r[6].toISOString() : String(r[6]), activa: r[8] === true || r[8] === "TRUE", ejercicios: Number(r[9]) || 0, musculos: String(r[10] || ""), fila: i + 2 })).filter(x => x.id);
}
function rpPub(x, P) { const o = P.find(y => y.correo === x.correo) || {}; return { id: x.id, nombre: x.nombre, descripcion: x.descripcion, copias: x.copias, ejercicios: x.ejercicios, musculos: x.musculos, autor: { codigo: o.codigo, alias: o.alias, usuario: o.usuario, foto: o.foto } }; }
function valorDesafio(res, tipo, ej, ini, fin) {
  const act = (res && res.act) || {}; let v = 0;
  Object.keys(act).forEach(d => { if (d < ini || d > fin) return; const a = act[d] || {};
    if (tipo === "dias") v += 1; else if (tipo === "kg") v += Number(a.kg) || 0; else v = Math.max(v, Number((a.e || {})[ej]) || 0); });
  return Math.round(v * 10) / 10;
}
function leerPerfiles(h) {
  const n = h.getLastRow() - 1; if (n < 1) return [];
  return h.getRange(2, 1, n, COLS_AP.length).getValues().map((r, i) => { let res = {}; try { res = JSON.parse(r[10] || "{}"); } catch (e) {}
    return { correo: String(r[0]).toLowerCase(), codigo: String(r[1]), alias: String(r[2]), uni: String(r[3]), gimnasio: String(r[4]), visible: r[5] === true || r[5] === "TRUE", lat: r[6], lng: r[7], ubicFecha: r[8], menor: r[9] === true || r[9] === "TRUE", resumen: res, fila: i + 2,
      usuario: String(r[12] || ""), foto: String(r[13] || ""), whatsapp: String(r[14] || ""), instagram: String(r[15] || "") }; }).filter(x => x.correo);
}
function guardarPerfil(h, o) {
  let res = JSON.stringify(o.resumen || {}); if (res.length > 45000) res = JSON.stringify({ racha: o.resumen.racha, semana: o.resumen.semana, prs: o.resumen.prs });
  if (o.fila === 2 || h.getRange(1, COLS_AP.length).getValue() === "") h.getRange(1, 1, 1, COLS_AP.length).setValues([COLS_AP]); // columnas nuevas en hojas antiguas
  h.getRange(o.fila, 1, 1, COLS_AP.length).setValues([[o.correo, o.codigo, o.alias, o.uni, o.gimnasio, !!o.visible, o.lat, o.lng, o.ubicFecha || "", !!o.menor, res, new Date(), o.usuario || "", o.foto || "", o.whatsapp || "", o.instagram || ""]]);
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
// tienen fecha de vencimiento: el certificado de alumno regular y las certificaciones internacionales (NSCA, ACSM, NASM, ISSA)
const requiereVigencia = (k) => esEstudiante(k) || /certificaci/i.test(String(k.titulo || ""));
const hoyTxt = () => Utilities.formatDate(new Date(), "America/Santiago", "yyyy-MM-dd");
const soloNumeros = (t) => String(t || "").replace(/\D/g, "");
const corto = (t, n) => String(t || "").slice(0, n);
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ---------------------------------------------------------------- chat dentro de la app
// Mismo servidor para web, Android y iPhone: los mensajes viven en la planilla y la app los pide cada pocos segundos.
// Entre usuarios: solo amigos (nadie ve el correo de otro). Con entrenadores: el usuario manda una solicitud, el entrenador
// la acepta o la rechaza y puede mandar ofertas (servicio + precio) que el usuario acepta o no.
const esNo = (v) => v === false || v === "FALSE" || v === "No" || v === "no";
const verChat = (email) => { const c = CacheService.getScriptCache(), k = "chv_" + email; let v = c.get(k); if (!v) { v = String(Date.now()); c.put(k, v, 21600); } return v; };
const tocarChat = (emails) => { const c = CacheService.getScriptCache(), v = String(Date.now()); emails.forEach(e => e && c.put("chv_" + e, v, 21600)); };
function ligarCuenta(i, email) {
  obtenerHoja(HOJA_KINE, COLS_KINE).getRange(i + 2, CAMPOS_KINE.indexOf("cuenta") + 1).setValue(email);
  const id = String(leerKines()[i].id), hc = obtenerHoja(HOJA_CH, COLS_CH), C = leerChats().filter(x => x.tipo === "entrenador" && x.kine === id && !x.b);
  C.forEach(x => hc.getRange(x.fila, 4).setValue(email)); if (C.length) tocarChat([email]);
}
function leerChats() {
  return leerTabla(HOJA_CH, COLS_CH).map((r, i) => ({ id: String(r[0]), tipo: String(r[1]), a: String(r[2]).toLowerCase(), b: String(r[3]).toLowerCase(), kine: String(r[4] || ""), estado: String(r[5] || ""),
    creada: r[6], ultimo: r[7] instanceof Date ? r[7].getTime() : Number(r[7]) || 0, texto: String(r[8] || ""), de: String(r[9] || "").toLowerCase(),
    leidoA: Number(r[10]) || 0, leidoB: Number(r[11]) || 0, fila: i + 2 }));
}
function buscarChatKine(email, k) { const c = normCorreo(k.cuenta); if (!c) return null; return leerChats().find(x => x.tipo === "entrenador" && x.a === email && x.kine === String(k.id)) || null; }
function escribirMensaje(ch, de, texto, tipo, datos) {
  const ahora = Date.now(), id = "m" + ahora.toString(36) + aleatorio(3);
  obtenerHoja(HOJA_MSG, COLS_MSG).appendRow([id, ch.id, de, corto(texto, tipo === "solicitud" ? 3000 : 1000), ahora, tipo || "texto", datos ? JSON.stringify(datos) : ""]);
  const hc = obtenerHoja(HOJA_CH, COLS_CH), resumen = tipo === "oferta" ? "💼 Oferta: " + corto(datos && datos.servicio, 60) : tipo === "video" ? "🎥 Video" : tipo === "foto" ? "📷 Foto" : corto(texto, 120);
  hc.getRange(ch.fila, 8, 1, 3).setValues([[ahora, resumen, de]]);
  if (de === ch.a) hc.getRange(ch.fila, 11).setValue(ahora); else if (de === ch.b) hc.getRange(ch.fila, 12).setValue(ahora);
  tocarChat([ch.a, ch.b]);
  return id;
}
// carpeta privada (solo tú la ves en tu Drive) con las fotos y videos de los chats, en partes
function carpetaChat() {
  const props = PropertiesService.getScriptProperties();
  try { const id = props.getProperty("CARPETA_CHAT"); if (id) return DriveApp.getFolderById(id); } catch (e) {}
  const c = DriveApp.createFolder("Gains & Grades · Archivos del chat"); props.setProperty("CARPETA_CHAT", c.getId()); return c;
}
function borrarChatsDe(email) {
  const C = leerChats().filter(x => x.a === email || x.b === email); if (!C.length) return;
  const ids = {}; C.forEach(x => ids[x.id] = 1);
  const hm = obtenerHoja(HOJA_MSG, COLS_MSG), n = hm.getLastRow() - 1;
  if (n > 0) hm.getRange(2, 1, n, 7).getValues().forEach(r => { if (!ids[String(r[1])] || (r[5] !== "video" && r[5] !== "foto")) return;
    try { const d = JSON.parse(r[6] || "{}"), dir = carpetaChat(); for (let i = 0; i < (d.partes || 0); i++) { const f = dir.getFilesByName(d.up + "_" + i); while (f.hasNext()) f.next().setTrashed(true); } } catch (e) {} });
  if (n > 0) { const v = hm.getRange(2, 2, n, 1).getValues(); for (let i = v.length - 1; i >= 0; i--) if (ids[String(v[i][0])]) hm.deleteRow(i + 2); }
  const hc = obtenerHoja(HOJA_CH, COLS_CH); C.map(x => x.fila).sort((a, b) => b - a).forEach(f => hc.deleteRow(f));
}
function chatApi(body) {
  const u = usuarioDe(body.token); if (!u) return json({ ok: false, error: "sesion" });
  const a = body.accion, err = (e) => json({ ok: false, error: e });
  // consulta liviana: si nada cambió desde la última vez, no se lee la planilla
  if (a === "bandeja" && body.ver && String(body.ver) === verChat(u.email)) return json({ ok: true, igual: true, ver: String(body.ver) });
  const K = leerKines(), miKine = K.find(x => normCorreo(x.cuenta) === u.email) || null;
  const P = leerPerfiles(obtenerHoja(HOJA_AP, COLS_AP)), perf = (e) => P.find(x => x.correo === e) || null;
  const quien = (ch) => {
    const soyA = ch.a === u.email, otro = soyA ? ch.b : ch.a;
    if (ch.tipo === "entrenador") {
      if (soyA) { const k = K.find(x => String(x.id) === ch.kine) || {}; return { nombre: k.nombre || "Entrenador", foto: fotoOk(k.foto), sub: k.titulo || "Entrenador", kine: ch.kine, rol: "usuario" }; }
      const o = perf(otro), cta = o ? null : cuentaDe(otro); return { nombre: (o && o.alias) || (cta && String(cta.nombre || "").split(" ")[0]) || "Usuario", foto: (o && o.foto) || "", sub: (o && o.uni) || "Usuario de Gains & Grades", codigo: o && o.codigo, rol: "entrenador" };
    }
    const o = perf(otro); return { nombre: (o && o.alias) || "Amigo", foto: (o && o.foto) || "", sub: o && o.usuario ? "@" + o.usuario : (o && o.uni) || "", codigo: o && o.codigo, rol: "amigo" };
  };
  const vista = (ch) => { const soyA = ch.a === u.email, leido = soyA ? ch.leidoA : ch.leidoB;
    return { id: ch.id, tipo: ch.tipo, estado: ch.estado, con: quien(ch), ultimo: ch.ultimo, texto: ch.texto, mio: ch.de === u.email, nuevo: ch.ultimo > leido && ch.de !== u.email }; };
  const mios = () => leerChats().filter(x => x.a === u.email || x.b === u.email || (miKine && x.tipo === "entrenador" && !x.b && x.kine === String(miKine.id)));
  const bandeja = () => { const L = mios().sort((x, y) => y.ultimo - x.ultimo).map(vista);
    return json({ ok: true, ver: verChat(u.email), chats: L, noLeidos: L.filter(x => x.nuevo).length, solicitudes: L.filter(x => x.tipo === "entrenador" && x.estado === "solicitud" && x.con.rol === "entrenador").length, entrenador: !!miKine }); };
  if (a === "bandeja") return bandeja();
  if (a === "subir" || a === "bajar") {
    const ch = mios().find(x => x.id === String(body.id)); if (!ch) return err("chat");
    if (a === "bajar") {
      const up = String(body.up || ""), n = Number(body.n) || 0;
      const m = leerTabla(HOJA_MSG, COLS_MSG).find(r => String(r[1]) === ch.id && (String(r[5]) === "video" || String(r[5]) === "foto") && String(r[6]).indexOf('"' + up + '"') >= 0);
      if (!m) return err("archivo");
      const f = carpetaChat().getFilesByName(up + "_" + n); if (!f.hasNext()) return err("archivo");
      return json({ ok: true, b64: Utilities.base64Encode(f.next().getBlob().getBytes()) });
    }
    if (a === "subir") {
      if (ch.estado === "rechazada" || ch.estado === "cerrada") return err("cerrada");
      const up = String(body.up || ""), n = Number(body.n), total = Number(body.total), tipo = String(body.mime || "");
      if (!/^u[a-z0-9]{8,24}$/.test(up) || !(n >= 0) || !(total >= 1) || total > 26 || n >= total) return err("datos");
      if (!/^(image\/(jpeg|png|webp)|video\/(mp4|quicktime|webm|3gpp|x-m4v))$/.test(tipo)) return err("formato");
      const bytes = Utilities.base64Decode(String(body.b64 || "")); if (!bytes.length || bytes.length > 2.2 * 1024 * 1024) return err("grande");
      const dir = carpetaChat(), viejo = dir.getFilesByName(up + "_" + n); while (viejo.hasNext()) viejo.next().setTrashed(true);
      dir.createFile(Utilities.newBlob(bytes, "application/octet-stream", up + "_" + n));
      const cache = CacheService.getScriptCache(), kc = "up_" + up, hechas = JSON.parse(cache.get(kc) || "[]");
      if (hechas.indexOf(n) < 0) hechas.push(n); cache.put(kc, JSON.stringify(hechas), 21600);
      if (hechas.length < total) return json({ ok: true, parte: n, faltan: total - hechas.length });
      const esVideo = tipo.indexOf("video") === 0;
      const id = escribirMensaje(ch, u.email, corto(body.texto, 300) || (esVideo ? "🎥 Video" : "📷 Foto"), esVideo ? "video" : "foto",
        { up, partes: total, mime: tipo, peso: Number(body.peso) || 0, dur: Number(body.dur) || 0, ancho: Number(body.ancho) || 0, alto: Number(body.alto) || 0 });
      cache.remove(kc);
      return json({ ok: true, id, listo: true });
    }
    return err("accion");
  }
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const hc = obtenerHoja(HOJA_CH, COLS_CH);
    if (a === "abrir") {
      const C = mios();
      if (body.kine) {
        const k = K.find(x => String(x.id) === String(body.kine) && (x.activo === true || x.activo === "TRUE" || x.activo === "Sí"));
        if (!k) return err("kine"); const cuenta = normCorreo(k.cuenta);
        if (cuenta === u.email) return err("yo");
        // revisión de técnica pagada: el chat queda abierto de inmediato para mandar el video
        let rv = null;
        if (body.revision) { rv = leerTabla(HOJA_RV, COLS_RV).find(r => String(r[0]) === String(body.revision) && String(r[2]).toLowerCase() === u.email && String(r[4]) === String(k.id)); if (!rv) return err("revision"); }
        let ch = C.find(x => x.tipo === "entrenador" && x.a === u.email && x.kine === String(k.id));
        if (ch && rv) {
          if (ch.estado !== "aceptada") { hc.getRange(ch.fila, 6).setValue("aceptada"); ch.estado = "aceptada"; }
          if (!leerTabla(HOJA_MSG, COLS_MSG).some(r => String(r[1]) === ch.id && String(r[5]) === "sistema" && String(r[3]).indexOf("#" + rv[0]) >= 0))
            escribirMensaje(ch, u.email, "Revisión de técnica #" + rv[0] + " · " + rv[6] + ". Manda tu video acá 🎥", "sistema", { revision: String(rv[0]) });
          return json({ ok: true, id: ch.id, chat: vista(leerChats().find(x => x.id === ch.id)) });
        }
        if (ch && ch.estado !== "rechazada" && ch.estado !== "cerrada") return json({ ok: true, id: ch.id, chat: vista(ch) });
        if (!rv && esNo(k.disponible)) return err("sin_chat");
        const texto = corto(String(body.texto || "").trim(), 3000) || "Hola, me gustaría entrenar contigo.";
        if (ch) { hc.getRange(ch.fila, 6).setValue(rv ? "aceptada" : "solicitud"); ch.estado = rv ? "aceptada" : "solicitud"; }
        else { const id = "c" + Date.now().toString(36) + aleatorio(3); hc.appendRow([id, "entrenador", u.email, cuenta, k.id, rv ? "aceptada" : "solicitud", new Date(), Date.now(), "", "", 0, 0]); ch = leerChats().find(x => x.id === id); }
        if (rv) escribirMensaje(ch, u.email, "Revisión de técnica #" + rv[0] + " · " + rv[6] + ". Manda tu video acá 🎥", "sistema", { revision: String(rv[0]) });
        else escribirMensaje(ch, u.email, texto, "solicitud", { servicio: corto(body.servicio, 80) });
        return json({ ok: true, id: ch.id, chat: vista(leerChats().find(x => x.id === ch.id)) });
      }
      const o = P.find(x => x.codigo === String(body.con || "").toUpperCase()); if (!o) return err("codigo");
      if (o.correo === u.email) return err("yo");
      const A = leerTabla(HOJA_AMI, COLS_AMI).map(r => ({ de: String(r[0]).toLowerCase(), para: String(r[1]).toLowerCase(), estado: r[2] }));
      const par = (x) => (x.de === u.email && x.para === o.correo) || (x.de === o.correo && x.para === u.email);
      if (A.some(x => par(x) && x.estado === "bloqueado")) return err("bloqueado");
      if (!A.some(x => par(x) && x.estado === "aceptada")) return err("no_amigo");
      let ch = C.find(x => x.tipo === "amigo" && (x.a === o.correo || x.b === o.correo));
      if (!ch) { const id = "c" + Date.now().toString(36) + aleatorio(3); hc.appendRow([id, "amigo", u.email, o.correo, "", "activa", new Date(), Date.now(), "", "", 0, 0]); ch = leerChats().find(x => x.id === id); }
      return json({ ok: true, id: ch.id, chat: vista(ch) });
    }
    const ch = mios().find(x => x.id === String(body.id)); if (!ch) return err("chat");
    if (!ch.b && ch.a !== u.email) { hc.getRange(ch.fila, 4).setValue(u.email); ch.b = u.email; }
    const soyA = ch.a === u.email, soyEnt = ch.tipo === "entrenador" && !soyA;
    const marcarLeido = () => { hc.getRange(ch.fila, soyA ? 11 : 12).setValue(Date.now()); };
    if (a === "mensajes") {
      const desde = Number(body.desde) || 0;
      const T = leerTabla(HOJA_MSG, COLS_MSG).filter(r => String(r[1]) === ch.id), dat = (r) => { try { return r[6] ? JSON.parse(r[6]) : null; } catch (e) { return null; } };
      const M = T.filter(r => Number(r[4]) > desde).slice(-200).map(r => ({ id: String(r[0]), mio: String(r[2]).toLowerCase() === u.email, texto: String(r[3]), t: Number(r[4]), tipo: String(r[5] || "texto"), datos: dat(r) }));
      const ofertas = T.filter(r => String(r[5]) === "oferta").map(r => ({ id: String(r[0]), datos: dat(r) }));
      if (ch.ultimo > (soyA ? ch.leidoA : ch.leidoB)) marcarLeido();
      const otroLeido = soyA ? ch.leidoB : ch.leidoA;
      return json({ ok: true, chat: vista(ch), mensajes: M, ofertas, otroLeido });
    }
    // freno contra spam: 40 mensajes por minuto por cuenta
    const cache = CacheService.getScriptCache(), kf = "chs_" + u.email, nf = Number(cache.get(kf) || 0);
    if (nf >= 40) return err("espera"); cache.put(kf, String(nf + 1), 60);
    if (ch.tipo === "amigo") {
      const A = leerTabla(HOJA_AMI, COLS_AMI).map(r => ({ de: String(r[0]).toLowerCase(), para: String(r[1]).toLowerCase(), estado: r[2] })), otro = soyA ? ch.b : ch.a;
      if (A.some(x => x.estado === "bloqueado" && ((x.de === u.email && x.para === otro) || (x.de === otro && x.para === u.email)))) return err("bloqueado");
    }
    if (a === "enviar") {
      const t = String(body.texto || "").trim(); if (!t) return err("vacio");
      if (ch.estado === "rechazada" || ch.estado === "cerrada") return err("cerrada");
      if (soyEnt && ch.estado === "solicitud") { hc.getRange(ch.fila, 6).setValue("aceptada"); ch.estado = "aceptada"; }
      const id = escribirMensaje(ch, u.email, t, "texto", null);
      return json({ ok: true, id, t: Date.now() });
    }
    if (a === "responder" && soyEnt) {
      const si = body.aceptar === true; hc.getRange(ch.fila, 6).setValue(si ? "aceptada" : "rechazada"); ch.estado = si ? "aceptada" : "rechazada";
      escribirMensaje(ch, u.email, si ? "Aceptó tu solicitud. ¡Conversemos!" : "Por ahora no puede tomar tu solicitud. Puedes escribirle a otro entrenador.", "sistema", null);
      return json({ ok: true, estado: ch.estado });
    }
    if (a === "oferta" && soyEnt) {
      const servicio = corto(String(body.servicio || "").trim(), 80), precio = corto(String(body.precio || "").trim(), 40);
      if (!servicio) return err("datos");
      if (ch.estado === "rechazada" || ch.estado === "cerrada") return err("cerrada");
      if (ch.estado === "solicitud") { hc.getRange(ch.fila, 6).setValue("aceptada"); ch.estado = "aceptada"; }
      const id = escribirMensaje(ch, u.email, corto(body.detalle, 400), "oferta", { servicio, precio, detalle: corto(body.detalle, 400), estado: "pendiente" });
      return json({ ok: true, id });
    }
    if (a === "oferta_resp" && !soyEnt && ch.tipo === "entrenador") {
      const hm = obtenerHoja(HOJA_MSG, COLS_MSG), n = hm.getLastRow() - 1, v = n > 0 ? hm.getRange(2, 1, n, 7).getValues() : [];
      const i = v.findIndex(r => String(r[0]) === String(body.msg) && String(r[1]) === ch.id && String(r[5]) === "oferta"); if (i < 0) return err("oferta");
      let d = {}; try { d = JSON.parse(v[i][6] || "{}"); } catch (e) {}
      if (d.estado !== "pendiente") return err("respondida");
      d.estado = body.aceptar === true ? "aceptada" : "rechazada"; hm.getRange(i + 2, 7).setValue(JSON.stringify(d));
      escribirMensaje(ch, u.email, (body.aceptar === true ? "✅ Acepté tu oferta: " : "No tomaré la oferta: ") + d.servicio + (d.precio ? " (" + d.precio + ")" : ""), "sistema", null);
      return json({ ok: true, estado: d.estado });
    }
    if (a === "cerrar") { hc.getRange(ch.fila, 6).setValue("cerrada"); escribirMensaje(ch, u.email, "Cerró la conversación.", "sistema", null); return json({ ok: true }); }
    return err("accion");
  } finally { lock.releaseLock(); }
}
// Modo entrenador dentro de la app: lo mismo que el portal, pero entrando con la cuenta ligada (sin teléfono ni clave)
function entPanel(body) {
  const u = usuarioDe(body.token); if (!u) return json({ ok: false, error: "sesion" });
  const h = obtenerHoja(HOJA_KINE, COLS_KINE), K = leerKines(), i = K.findIndex(x => normCorreo(x.cuenta) === u.email);
  if (i < 0) return json({ ok: false, error: "no_entrenador" });
  if (body.accion === "disponible") { h.getRange(i + 2, CAMPOS_KINE.indexOf("disponible") + 1).setValue(body.on === true ? "Sí" : "No"); K[i].disponible = body.on === true ? "Sí" : "No"; tocarChat([u.email]); body = Object.assign({}, body, { accion: "" }); }
  const out = JSON.parse(portalDe(h, K, i, body).getContent());
  if (out.kine) out.kine.disponible = !esNo(leerKines()[i].disponible);
  return json(out);
}
// Liga un perfil de entrenador ya creado a esta cuenta, con el teléfono y la clave del portal
function vincularEntrenador(body) {
  const u = usuarioDe(body.token); if (!u) return json({ ok: false, error: "sesion" });
  const cache = CacheService.getScriptCache(), tel = soloNumeros(body.telefono), kf = "kv_" + tel, fallos = Number(cache.get(kf) || 0);
  if (fallos >= 6) return json({ ok: false, error: "bloqueado" });
  const K = leerKines(), i = K.findIndex(k => soloNumeros(k.telefono) === tel && tel.length >= 8), k = K[i];
  if (!k || !k.claveHash || !claveOk(String(body.clave || ""), k.claveHash)) { cache.put(kf, String(fallos + 1), 900); return json({ ok: false, error: "clave" }); }
  const otra = normCorreo(k.cuenta); if (otra && otra !== u.email) return json({ ok: false, error: "otra_cuenta" });
  ligarCuenta(i, u.email);
  return miEntrenador(body);
}
