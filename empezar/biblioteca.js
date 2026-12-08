/*
  Gains & Grades · biblioteca de ejercicios
  Junta los ejercicios del motor con una biblioteca amplia para armar rutinas propias.
  Cada ejercicio: n nombre · m aporte por músculo (1 principal, 0,5 secundario)
  t tipo: c compuesto (multiarticular) · a analítico (monoarticular) · p potencia · k cardio
  imp implemento · u unidad por defecto (reps, seg, min)
*/
(function () {
  "use strict";
  const G = window.GGMotor;

  const MUS = {
    pe: "pecho", es: "espalda", de: "deltoides", bi: "biceps", tr: "triceps", cu: "cuadriceps", is: "isquios",
    gl: "gluteos", ge: "gemelos", tz: "trapecio", co: "core", an: "antebrazo", ad: "aductores", cv: "cardio"
  };
  const NOMBRE = {
    pecho: "Pecho", espalda: "Espalda", deltoides: "Hombros", biceps: "Bíceps", triceps: "Tríceps", cuadriceps: "Cuádriceps",
    isquios: "Isquiotibiales", gluteos: "Glúteos", gemelos: "Gemelos", trapecio: "Trapecio", core: "Core",
    antebrazo: "Antebrazo", aductores: "Aductores", cardio: "Cardio"
  };
  const TIPO = { c: "Compuesto", a: "Analítico", p: "Potencia", k: "Cardio" };
  const IMP = { barra: "Barra", mancuerna: "Mancuernas", maquina: "Máquina", polea: "Polea", smith: "Smith", corporal: "Peso corporal", kettlebell: "Pesa rusa", banda: "Banda", otro: "Otro" };

  // [id, nombre, músculos ("pe tr*": * = secundario), tipo, implemento, unidad]
  const X = [
    // pecho
    ["x_bpinc", "Press inclinado con barra", "pe tr* de*", "c", "barra"],
    ["x_bpdec", "Press declinado con barra", "pe tr*", "c", "barra"],
    ["x_bpcg", "Press banca agarre cerrado", "tr pe*", "c", "barra"],
    ["x_bppausa", "Press banca con pausa", "pe tr*", "c", "barra"],
    ["x_spoto", "Press Spoto", "pe tr*", "c", "barra"],
    ["x_smbp", "Press banca en Smith", "pe tr*", "c", "smith"],
    ["x_dbdec", "Press declinado con mancuernas", "pe tr*", "c", "mancuerna"],
    ["x_dbsq", "Press squeeze con mancuernas", "pe tr*", "c", "mancuerna"],
    ["x_pmaqinc", "Press inclinado en máquina", "pe tr* de*", "c", "maquina"],
    ["x_hammer", "Press de pecho convergente (Hammer)", "pe tr*", "c", "maquina"],
    ["x_crucebajo", "Cruce de poleas de abajo hacia arriba", "pe de*", "a", "polea"],
    ["x_crucealto", "Cruce de poleas de arriba hacia abajo", "pe", "a", "polea"],
    ["x_apinc", "Aperturas inclinadas con mancuernas", "pe", "a", "mancuerna"],
    ["x_appolea", "Aperturas en banco con polea", "pe", "a", "polea"],
    ["x_svend", "Press Svend con disco", "pe", "a", "otro"],
    ["x_flexinc", "Flexiones con manos elevadas", "pe tr*", "c", "corporal"],
    ["x_flexdec", "Flexiones con pies elevados", "pe tr* de*", "c", "corporal"],
    ["x_flexlast", "Flexiones con lastre o banda", "pe tr*", "c", "banda"],
    ["x_fondpecho", "Fondos inclinado adelante (pecho)", "pe tr*", "c", "corporal"],
    ["x_fondasist", "Fondos en máquina asistida", "pe tr*", "c", "maquina"],
    ["x_flexanillas", "Flexiones en anillas", "pe tr* co*", "c", "corporal"],
    ["x_pulloverdb", "Pullover con mancuerna", "pe es*", "a", "mancuerna"],
    // espalda
    ["x_gironda", "Remo Gironda (polea baja, agarre cerrado)", "es bi* tz*", "c", "polea"],
    ["x_pendlay", "Remo Pendlay", "es bi* tz* de*", "c", "barra"],
    ["x_yates", "Remo Yates (agarre supino)", "es bi*", "c", "barra"],
    ["x_remot", "Remo en T", "es bi* tz*", "c", "maquina"],
    ["x_remotapoyo", "Remo en T con apoyo de pecho", "es bi* de*", "c", "maquina"],
    ["x_meadows", "Remo Meadows", "es bi*", "c", "barra"],
    ["x_seal", "Remo sellado (seal row)", "es bi* de*", "c", "barra"],
    ["x_remosm", "Remo en Smith", "es bi*", "c", "smith"],
    ["x_remoincdb", "Remo con mancuernas en banco inclinado", "es bi* de*", "c", "mancuerna"],
    ["x_kroc", "Remo Kroc", "es bi* an*", "c", "mancuerna"],
    ["x_remohammer", "Remo unilateral en máquina convergente", "es bi*", "c", "maquina"],
    ["x_remoalto", "Remo alto en máquina", "es de* tz*", "c", "maquina"],
    ["x_remopolea1", "Remo a una mano en polea", "es bi*", "c", "polea"],
    ["x_jalonsup", "Jalón agarre supino", "es bi*", "c", "polea"],
    ["x_jalonestr", "Jalón agarre estrecho (triángulo)", "es bi*", "c", "polea"],
    ["x_jalonuni", "Jalón unilateral en polea", "es bi*", "c", "polea"],
    ["x_jalonmaq", "Jalón en máquina convergente", "es bi*", "c", "maquina"],
    ["x_domneutra", "Dominadas agarre neutro", "es bi*", "c", "corporal"],
    ["x_domlast", "Dominadas lastradas", "es bi*", "c", "corporal"],
    ["x_domasist", "Dominadas en máquina asistida", "es bi*", "c", "maquina"],
    ["x_domneg", "Dominadas negativas", "es bi*", "c", "corporal"],
    ["x_straight", "Jalón con brazos rectos", "es", "a", "polea"],
    ["x_pullmaq", "Pullover en máquina", "es", "a", "maquina"],
    ["x_rackpull", "Rack pull", "es tz* gl*", "c", "barra"],
    ["x_hiperext", "Hiperextensiones", "gl is* co*", "c", "corporal"],
    ["x_superman", "Superman (lumbar)", "co", "a", "corporal"],
    // hombros
    ["x_ohpsent", "Press militar sentado con barra", "de tr*", "c", "barra"],
    ["x_arnold", "Press Arnold", "de tr*", "c", "mancuerna"],
    ["x_ohpmaq", "Press de hombros en máquina", "de tr*", "c", "maquina"],
    ["x_landmine", "Press landmine", "de pe* tr*", "c", "barra"],
    ["x_pressz", "Press Z (sentado en el suelo)", "de tr* co*", "c", "barra"],
    ["x_hspu", "Flexiones en vertical (handstand push-up)", "de tr*", "c", "corporal"],
    ["x_latmaq", "Elevaciones laterales en máquina", "de", "a", "maquina"],
    ["x_latlean", "Elevación lateral inclinada (lean-away)", "de", "a", "mancuerna"],
    ["x_latcruz", "Elevación lateral en polea por detrás", "de", "a", "polea"],
    ["x_frontal", "Elevación frontal con mancuernas", "de", "a", "mancuerna"],
    ["x_frontdisco", "Elevación frontal con disco", "de", "a", "otro"],
    ["x_frontpolea", "Elevación frontal en polea", "de", "a", "polea"],
    ["x_rdeltpolea", "Pájaros en polea cruzada", "de", "a", "polea"],
    ["x_rdeltinc", "Pájaros apoyado en banco inclinado", "de", "a", "mancuerna"],
    ["x_menton", "Remo al mentón con barra", "de tz*", "c", "barra"],
    ["x_mentonpolea", "Remo al mentón en polea", "de tz*", "c", "polea"],
    ["x_rotext", "Rotación externa en polea", "de", "a", "polea"],
    ["x_rotextdb", "Rotación externa con mancuerna", "de", "a", "mancuerna"],
    ["x_ydb", "Elevación en Y con mancuernas", "de tz*", "a", "mancuerna"],
    // bíceps
    ["x_curlez", "Curl con barra Z", "bi", "a", "barra"],
    ["x_curlalt", "Curl alterno con mancuernas", "bi", "a", "mancuerna"],
    ["x_predbar", "Curl predicador con barra Z", "bi", "a", "barra"],
    ["x_predmaq", "Curl predicador en máquina", "bi", "a", "maquina"],
    ["x_preddb", "Curl predicador con mancuerna", "bi", "a", "mancuerna"],
    ["x_concent", "Curl concentrado", "bi", "a", "mancuerna"],
    ["x_spider", "Curl araña (spider)", "bi", "a", "mancuerna"],
    ["x_curlpolea", "Curl en polea baja", "bi", "a", "polea"],
    ["x_curlcuerda", "Curl martillo con cuerda", "bi an*", "a", "polea"],
    ["x_curlinv", "Curl invertido (agarre prono)", "an bi*", "a", "barra"],
    ["x_drag", "Curl arrastre (drag curl)", "bi", "a", "barra"],
    ["x_zottman", "Curl Zottman", "bi an*", "a", "mancuerna"],
    ["x_curlmaq", "Curl de bíceps en máquina", "bi", "a", "maquina"],
    ["x_curl21", "Curl 21", "bi", "a", "barra"],
    ["x_martcruz", "Curl martillo cruzado", "bi an*", "a", "mancuerna"],
    // tríceps
    ["x_pushcuerda", "Extensión de tríceps con cuerda", "tr", "a", "polea"],
    ["x_pushv", "Extensión de tríceps con barra V", "tr", "a", "polea"],
    ["x_pushuni", "Extensión de tríceps a una mano en polea", "tr", "a", "polea"],
    ["x_kick", "Patada de tríceps con mancuerna", "tr", "a", "mancuerna"],
    ["x_kickpolea", "Patada de tríceps en polea", "tr", "a", "polea"],
    ["x_francesdb", "Press francés con mancuernas", "tr", "a", "mancuerna"],
    ["x_francesinc", "Press francés inclinado con barra Z", "tr", "a", "barra"],
    ["x_jm", "Press JM", "tr pe*", "c", "barra"],
    ["x_tate", "Press Tate", "tr", "a", "mancuerna"],
    ["x_ohtbar", "Extensión sobre la cabeza con barra Z", "tr", "a", "barra"],
    ["x_trimaq", "Extensión de tríceps en máquina", "tr", "a", "maquina"],
    ["x_fondtri", "Fondos en paralelas con torso vertical", "tr pe*", "c", "corporal"],
    ["x_fondmaq", "Fondos en máquina sentado", "tr pe*", "c", "maquina"],
    ["x_skullbw", "Extensión de tríceps en barra con peso corporal", "tr", "a", "corporal"],
    // antebrazo
    ["x_curlmun", "Curl de muñeca", "an", "a", "barra"],
    ["x_extmun", "Extensión de muñeca", "an", "a", "mancuerna"],
    ["x_hang", "Colgarse de la barra (dead hang)", "an es*", "a", "corporal", "seg"],
    ["x_rodillo", "Rodillo de muñeca", "an", "a", "otro"],
    // cuádriceps
    ["x_frontsq", "Sentadilla frontal", "cu gl* co*", "c", "barra"],
    ["x_sqpausa", "Sentadilla con pausa", "cu gl*", "c", "barra"],
    ["x_sqbox", "Sentadilla al cajón", "cu gl*", "c", "barra"],
    ["x_sqzercher", "Sentadilla Zercher", "cu gl* co*", "c", "barra"],
    ["x_sqssb", "Sentadilla con barra de seguridad (SSB)", "cu gl*", "c", "barra"],
    ["x_belt", "Sentadilla con cinturón (belt squat)", "cu gl*", "c", "maquina"],
    ["x_pendulo", "Sentadilla péndulo", "cu gl*", "c", "maquina"],
    ["x_vsq", "Sentadilla V (V-squat)", "cu gl*", "c", "maquina"],
    ["x_prensa1", "Prensa a una pierna", "cu gl*", "c", "maquina"],
    ["x_prensahz", "Prensa horizontal", "cu gl*", "c", "maquina"],
    ["x_bulgsm", "Sentadilla búlgara en Smith", "cu gl*", "c", "smith"],
    ["x_zancrev", "Zancada hacia atrás", "cu gl*", "c", "mancuerna"],
    ["x_zancbar", "Zancadas con barra", "cu gl*", "c", "barra"],
    ["x_zanclat", "Zancada lateral", "cu ad* gl*", "c", "mancuerna"],
    ["x_split", "Sentadilla split estática", "cu gl*", "c", "mancuerna"],
    ["x_cyclist", "Sentadilla ciclista (talones elevados)", "cu", "c", "mancuerna"],
    ["x_pistol", "Sentadilla pistol", "cu gl*", "c", "corporal"],
    ["x_skater", "Sentadilla skater", "cu gl*", "c", "corporal"],
    ["x_sqkb", "Sentadilla con pesa rusa al frente", "cu gl* co*", "c", "kettlebell"],
    ["x_extuni", "Extensión de cuádriceps a una pierna", "cu", "a", "maquina"],
    ["x_spanish", "Sentadilla española con banda", "cu", "a", "banda"],
    ["x_wallsit", "Sentadilla isométrica en pared", "cu", "a", "corporal", "seg"],
    ["x_stepdown", "Step-down", "cu gl*", "c", "corporal"],
    // isquios
    ["x_curlacost", "Curl femoral acostado", "is", "a", "maquina"],
    ["x_curlpie", "Curl femoral de pie a una pierna", "is", "a", "maquina"],
    ["x_curlbal", "Curl femoral con balón suizo", "is gl*", "a", "otro"],
    ["x_curlfpolea", "Curl femoral en polea de pie", "is", "a", "polea"],
    ["x_sldl", "Peso muerto piernas rígidas", "is gl* es*", "c", "barra"],
    ["x_goodmorning", "Buenos días (good morning)", "is gl* es*", "c", "barra"],
    ["x_rdl1", "Peso muerto rumano a una pierna", "is gl*", "c", "mancuerna"],
    ["x_rdlsm", "Peso muerto rumano en Smith", "is gl*", "c", "smith"],
    ["x_ghr", "Glute-ham raise (GHR)", "is gl*", "a", "maquina"],
    ["x_sumo", "Peso muerto sumo", "gl is* cu* ad* tz*", "c", "barra"],
    ["x_trapdl", "Peso muerto con barra hexagonal", "cu is* gl* tz*", "c", "barra"],
    ["x_deficit", "Peso muerto con déficit", "is gl* es* tz*", "c", "barra"],
    ["x_kbdl", "Peso muerto con pesa rusa", "is gl*", "c", "kettlebell"],
    ["x_pullthrough", "Pull-through en polea", "gl is*", "c", "polea"],
    // glúteos
    ["x_htuni", "Hip thrust a una pierna", "gl is*", "c", "corporal"],
    ["x_htsm", "Hip thrust en Smith", "gl is*", "c", "smith"],
    ["x_puentebar", "Puente de glúteo con barra", "gl is*", "c", "barra"],
    ["x_patada", "Patada de glúteo en polea", "gl", "a", "polea"],
    ["x_patadamaq", "Patada de glúteo en máquina", "gl", "a", "maquina"],
    ["x_frog", "Frog pump", "gl", "a", "corporal"],
    ["x_abdpolea", "Abducción de cadera en polea", "gl", "a", "polea"],
    ["x_monster", "Caminata lateral con banda", "gl", "a", "banda"],
    ["x_reverse", "Hiperextensión inversa", "gl is*", "c", "maquina"],
    // aductores
    ["x_aduc", "Aducción de cadera en máquina", "ad", "a", "maquina"],
    ["x_aducpolea", "Aducción en polea", "ad", "a", "polea"],
    ["x_copenhagen", "Plancha Copenhague", "ad co*", "a", "corporal", "seg"],
    // gemelos
    ["x_gemsent", "Elevación de talones sentado", "ge", "a", "maquina"],
    ["x_gemsm", "Elevación de talones en Smith", "ge", "a", "smith"],
    ["x_gemburro", "Elevación de talones tipo burro", "ge", "a", "maquina"],
    ["x_gemesc", "Elevación de talones en escalón", "ge", "a", "corporal"],
    // trapecio
    ["x_encmaq", "Encogimientos en máquina", "tz", "a", "maquina"],
    ["x_encsm", "Encogimientos en Smith", "tz", "a", "smith"],
    ["x_encpolea", "Encogimientos en polea", "tz", "a", "polea"],
    ["x_kelso", "Encogimiento Kelso apoyado en banco", "tz es*", "a", "mancuerna"],
    ["x_suitcase", "Paseo de maleta a una mano", "co tz* an*", "c", "mancuerna"],
    // core
    ["x_crunch", "Crunch abdominal", "co", "a", "corporal"],
    ["x_crunchmaq", "Crunch en máquina", "co", "a", "maquina"],
    ["x_crunchdecl", "Crunch declinado", "co", "a", "corporal"],
    ["x_capitan", "Elevación de rodillas en paralelas", "co", "a", "corporal"],
    ["x_toes", "Pies a la barra (toes to bar)", "co es*", "a", "corporal"],
    ["x_hollow", "Hollow hold", "co", "a", "corporal", "seg"],
    ["x_planlat", "Plancha lateral", "co", "a", "corporal", "seg"],
    ["x_rusos", "Giros rusos", "co", "a", "corporal"],
    ["x_lenador", "Leñador en polea", "co", "a", "polea"],
    ["x_dragon", "Dragon flag", "co", "a", "corporal"],
    ["x_lsit", "L-sit", "co", "a", "corporal", "seg"],
    ["x_bici", "Crunch bicicleta", "co", "a", "corporal"],
    ["x_birddog", "Bird dog", "co", "a", "corporal"],
    ["x_overcarry", "Caminata con carga sobre la cabeza", "co de*", "c", "mancuerna"],
    // potencia
    ["x_clean", "Cargada de potencia (power clean)", "cu* is* gl* tz*", "p", "barra"],
    ["x_hangclean", "Cargada colgante (hang clean)", "tz* gl* is*", "p", "barra"],
    ["x_snatch", "Arranque de potencia (power snatch)", "tz* gl* is* de*", "p", "barra"],
    ["x_jerk", "Envión (split jerk)", "de* tr* cu*", "p", "barra"],
    ["x_pushpress", "Push press", "de tr* cu*", "p", "barra"],
    ["x_highpull", "Tirón alto (high pull)", "tz de*", "p", "barra"],
    ["x_thruster", "Thruster", "cu* de* tr*", "p", "barra"],
    ["x_boxjump", "Salto al cajón", "cu* gl*", "p", "corporal"],
    ["x_broad", "Salto largo", "cu* gl*", "p", "corporal"],
    ["x_cmj", "Salto vertical con contramovimiento", "cu* gl* ge*", "p", "corporal"],
    ["x_sqjump", "Sentadilla con salto", "cu* gl*", "p", "corporal"],
    ["x_bounding", "Saltos alternos (bounding)", "cu* gl* ge*", "p", "corporal"],
    ["x_slam", "Lanzamiento de balón medicinal al suelo", "co* es*", "p", "otro"],
    ["x_chestpass", "Lanzamiento de balón medicinal de pecho", "pe* tr*", "p", "otro"],
    ["x_plyopush", "Flexiones pliométricas", "pe* tr*", "p", "corporal"],
    ["x_kbsnatch", "Arranque con pesa rusa", "gl* is* de*", "p", "kettlebell"],
    ["x_kbclean", "Cargada con pesa rusa", "gl* is*", "p", "kettlebell"],
    // cardio
    ["x_trote", "Trote", "cv", "k", "otro", "min"],
    ["x_cinta", "Caminata inclinada en cinta", "cv", "k", "maquina", "min"],
    ["x_bicicleta", "Bicicleta estática", "cv", "k", "maquina", "min"],
    ["x_eliptica", "Elíptica", "cv", "k", "maquina", "min"],
    ["x_remoerg", "Remoergómetro", "cv", "k", "maquina", "min"],
    ["x_assault", "Bicicleta de aire (assault bike)", "cv", "k", "maquina", "min"],
    ["x_escaladora", "Escaladora", "cv", "k", "maquina", "min"],
    ["x_hiit", "Intervalos HIIT", "cv", "k", "otro", "min"],
    ["x_cuerda", "Saltar la cuerda", "cv ge*", "k", "otro", "min"],
    ["x_natacion", "Natación", "cv", "k", "otro", "min"],
    ["x_sprint", "Sprints", "cv is* gl*", "k", "otro", "seg"],
    ["x_trineo", "Empuje de trineo", "cv cu* gl*", "k", "otro", "seg"],
    ["x_battle", "Cuerdas de batalla", "cv de*", "k", "otro", "seg"],
    ["x_mountain", "Escaladores (mountain climbers)", "cv co*", "k", "corporal", "seg"],
    ["x_burpees", "Burpees", "cv pe* cu*", "k", "corporal"]
  ];

  const parse = (s) => { const o = {}; s.split(" ").forEach(tok => { const sec = tok.endsWith("*"); const k = MUS[tok.replace("*", "")]; if (k) o[k] = sec ? .5 : 1; }); return o; };
  const MAQS = ["prensa", "hack", "extension", "femoral", "pecdeck", "presspecho", "gemelosmaq", "hipthrust", "abductor"];
  function impDe(e) {
    const a = e.eq.find(x => x.length) || [];
    if (a.includes("smith")) return "smith";
    if (a.includes("barra")) return "barra";
    if (a.includes("mancuernas")) return "mancuerna";
    if (a.includes("kettlebell")) return "kettlebell";
    if (a.some(k => ["polea", "jalon", "remomaq"].includes(k))) return "polea";
    if (a.some(k => MAQS.includes(k))) return "maquina";
    if (a.includes("bandas") && !a.includes("dominadas")) return "banda";
    return "corporal";
  }

  const LIB = {};
  G.E.forEach(e => { LIB[e.id] = { id: e.id, n: e.n, m: e.m, t: e.t, imp: impDe(e), u: e.seg ? "seg" : "reps", ev: e.ev || [], app: 1 }; });
  X.forEach(([id, n, m, t, imp, u]) => { LIB[id] = { id, n, m: parse(m), t, imp, u: u || "reps", ev: [] }; });

  const principal = (ex) => { const ks = Object.keys(ex.m); return ks.find(k => ex.m[k] === 1) || ks[0] || "cardio"; };
  const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const libre = (ex) => ["barra", "mancuerna", "kettlebell", "corporal"].includes(ex.imp);

  function todos(propios) { return Object.values(LIB).concat((propios || []).map(p => Object.assign({ ev: [], u: "reps" }, p))); }
  function buscar(lista, q, mus, tipo, imp) {
    const nq = norm(q || "").trim().split(/\s+/).filter(Boolean);
    return lista.filter(e => (!mus || (mus === "cardio" ? e.t === "k" : e.m[mus] === 1)) && (!tipo || e.t === tipo) && (!imp || e.imp === imp)
      && nq.every(w => norm(e.n + " " + NOMBRE[principal(e)] + " " + TIPO[e.t] + " " + IMP[e.imp]).includes(w)))
      .sort((a, b) => a.n.localeCompare(b.n, "es"));
  }

  // incremento sugerido según implemento, también para ejercicios fuera del motor
  const incMotor = G.incremento;
  G.incremento = function (id, kg) {
    if (G.BY[id]) return incMotor(id, kg);
    const ex = LIB[id]; const imp = ex ? ex.imp : "otro";
    if (imp === "barra" || imp === "smith") return kg >= 60 ? 5 : 2.5;
    if (imp === "mancuerna" || imp === "kettlebell") return 2;
    if (imp === "maquina" && kg >= 80) return 5;
    return Math.max(1, Math.round(kg * .05 * 2) / 2);
  };

  window.GGLib = { LIB, X, MUS, NOMBRE, TIPO, IMP, todos, buscar, principal, norm, libre };
})();
