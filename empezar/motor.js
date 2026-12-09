/*
  Gains & Grades · motor de rutinas
  ---------------------------------------------------------------------------
  Arma un mesociclo de fuerza/hipertrofia a partir de:
  - Hitos de volumen por músculo (MV, MEV, MAV, MRV), frecuencia, reps y RIR de la
    "Tabla guía de entrenamiento de hipertrofia" (modelo de hitos de volumen de
    Israetel, Hoffmann y Smith, Renaissance Periodization).
  - Conteo fraccional de series: una serie cuenta 1 para el músculo principal y 0,5
    para los que trabajan de forma indirecta (Pelland y cols., 2024).
  - Techo por sesión: ~10-11 series fraccionales por músculo y sesión; más allá los
    retornos se aplanan (meta-regresión de volumen por sesión, SportRχiv, preprint).
  - Cercanía al fallo: la hipertrofia mejora acercándose al fallo, la fuerza no tanto
    (Refalo y cols., 2023; Robinson y cols., 2024). Por eso el RIR baja semana a semana.
  - Ejercicios con el músculo estirado: curl femoral sentado > acostado (Maeo y cols., 2021),
    extensión de tríceps sobre la cabeza > en polea baja (Maeo y cols., 2023),
    elevación de talones de pie > sentado (Kinoshita y cols., 2023).
  - Frecuencia de 2 veces por semana o más por músculo (Schoenfeld y cols., 2016).
  - Descanso de 2-3 min en básicos (Schoenfeld y cols., 2016).
  - Semana de pruebas: se mantiene la carga y se baja el volumen; un tercio del volumen
    basta para mantener lo ganado durante semanas (Bickel y cols., 2011).
  - Fase (definición, mantenimiento o volumen): en déficit la recuperación baja y un déficit de
    ~500 kcal/día ya frena la ganancia de masa magra, aunque no la de fuerza (Murphy y Koehler, 2022).
    Por eso en definición el máximo recuperable (MRV) baja ~15% y el volumen sube menos dentro del bloque,
    pero no se recorta bajo lo habitual: más series (~10+/músculo) ayudan a conservar músculo en déficit
    (Roth y cols., 2022) y la carga se mantiene (Helms y cols., 2014). En volumen (superávit) se recupera
    mejor y el volumen puede llegar un ~10% más arriba dentro del MAV.
  - Salud: 2+ días de fuerza para todos los grupos y 150-300 min de actividad aeróbica
    moderada a la semana (OMS, 2020).
*/
(function () {
  "use strict";

  // ------------------------------------------------------------------ hitos de volumen
  // Rangos de la tabla; donde la tabla da un rango para MV (0-6) se usa el punto medio.
  const M = {
    cuadriceps: { n: "Cuádriceps", mv: 6, mev: [8, 12], mav: [12, 18], mrv: 20, frq: [1.5, 3], reps: [6, 20], rir: [1, 3], g: 1 },
    isquios:    { n: "Isquiotibiales", mv: 4, mev: [6, 10], mav: [10, 16], mrv: 20, frq: [2, 3], reps: [6, 20], rir: [1, 3], g: 1 },
    gluteos:    { n: "Glúteos", mv: 0, mev: [0, 4], mav: [4, 12], mrv: 16, frq: [2, 3], reps: [6, 20], rir: [1, 3], g: 1 },
    pecho:      { n: "Pectoral", mv: 8, mev: [10, 12], mav: [12, 20], mrv: 22, frq: [2, 4], reps: [4, 20], rir: [1, 3], g: 1 },
    espalda:    { n: "Espalda", mv: 8, mev: [10, 14], mav: [14, 22], mrv: 25, frq: [2, 4], reps: [6, 20], rir: [1, 3], g: 1 },
    deltoides:  { n: "Deltoides", mv: 3, mev: [6, 8], mav: [16, 22], mrv: 26, frq: [2, 6], reps: [8, 20], rir: [0, 2], g: 0 },
    biceps:     { n: "Bíceps", mv: 3, mev: [8, 14], mav: [14, 20], mrv: 26, frq: [2, 6], reps: [8, 15], rir: [0, 2], g: 0 },
    triceps:    { n: "Tríceps", mv: 2, mev: [6, 10], mav: [10, 14], mrv: 18, frq: [2, 4], reps: [8, 20], rir: [0, 2], g: 0 },
    trapecio:   { n: "Trapecio", mv: 0, mev: [1, 12], mav: [12, 20], mrv: 26, frq: [2, 6], reps: [8, 20], rir: [0, 2], g: 0 },
    gemelos:    { n: "Gemelos y sóleo", mv: 3, mev: [8, 12], mav: [12, 16], mrv: 20, frq: [2, 4], reps: [8, 20], rir: [0, 2], g: 0 },
    core:       { n: "Core", mv: 0, mev: [1, 15], mav: [16, 20], mrv: 25, frq: [2, 6], reps: [8, 20], rir: [0, 2], g: 0 }
  };
  // hitos ajustados a la fase: { mv, mev, mav, mrv } con el MRV y el techo del MAV según la recuperación
  const FASE = { definicion: { mrv: .85, rampa: .5, extra: 1 }, mantenimiento: { mrv: 1, rampa: 1, extra: 1 }, volumen: { mrv: 1, rampa: 1, extra: 1.1 } };
  function hitos(k, fase) {
    const L = M[k], f = FASE[fase] || FASE.mantenimiento, mrv = Math.round(L.mrv * f.mrv * 2) / 2;
    return { n: L.n, g: L.g, mv: L.mv, mev: L.mev, mav: [L.mav[0], Math.min(L.mav[1], Math.max(L.mav[0], mrv - 2))], mrv };
  }
  const ORDEN = ["cuadriceps", "isquios", "pecho", "espalda", "gluteos", "deltoides", "triceps", "biceps", "trapecio", "gemelos", "core"];

  // ------------------------------------------------------------------ equipamiento
  const EQUIPOS = [
    ["barra", "Barra olímpica y discos", "🏋️"], ["rack", "Rack o jaula", "🧱"], ["banca", "Banca plana", "🛋️"], ["inclinable", "Banca inclinable", "📐"],
    ["mancuernas", "Mancuernas", "💪"], ["kettlebell", "Pesas rusas", "🔔"], ["polea", "Poleas o crossover", "🎛️"], ["smith", "Máquina Smith", "🧲"],
    ["prensa", "Prensa de piernas", "🦵"], ["hack", "Hack squat o péndulo", "⚙️"], ["extension", "Extensión de cuádriceps", "🦿"], ["femoral", "Curl femoral", "🔩"],
    ["pecdeck", "Pec deck", "🦋"], ["presspecho", "Press de pecho en máquina", "🛠️"], ["jalon", "Jalón al pecho", "⬇️"], ["remomaq", "Remo sentado (polea o máquina)", "🚣"],
    ["dominadas", "Barra de dominadas", "🧗"], ["paralelas", "Paralelas para fondos", "⏸️"], ["gemelosmaq", "Máquina de gemelos", "🦶"], ["hipthrust", "Máquina de hip thrust o glúteo", "🍑"],
    ["abductor", "Abductores", "↔️"], ["bandas", "Bandas elásticas", "🎗️"], ["trx", "TRX o anillas", "🪢"], ["cardio", "Cinta, bici o elíptica", "🚴"]
  ];
  const PRESETS = {
    casa: ["mancuernas", "bandas"],
    calistenia: ["dominadas", "paralelas", "trx", "bandas"],
    u: ["barra", "rack", "banca", "inclinable", "mancuernas", "polea", "jalon", "remomaq", "prensa", "extension", "femoral", "dominadas", "paralelas", "cardio"],
    comercial: EQUIPOS.map(e => e[0]).filter(e => e !== "trx")
  };

  // ------------------------------------------------------------------ ejercicios
  // eq: alternativas de equipo (basta una lista completa); [] = peso corporal.
  // m: aporte por músculo (1 directo, 0.5 indirecto). t: c compuesto, a aislado.
  // n: técnica 1 fácil, 2 media, 3 alta. f: fatiga 1-3. s: trabaja el músculo estirado.
  // ev: molestias que lo desaconsejan. main: básico de fuerza. p: patrón (para variar).
  const E = [
    // cuádriceps
    { id: "sq", n: "Sentadilla con barra", eq: [["barra", "rack"]], m: { cuadriceps: 1, gluteos: .5 }, t: "c", lv: 2, f: 3, s: 1, ev: ["rodilla", "espalda"], main: 1, p: "sentadilla" },
    { id: "sqsm", n: "Sentadilla en Smith", eq: [["smith"]], m: { cuadriceps: 1, gluteos: .5 }, t: "c", lv: 1, f: 2, s: 1, ev: ["rodilla"], p: "sentadilla" },
    { id: "hack", n: "Sentadilla hack", eq: [["hack"]], m: { cuadriceps: 1, gluteos: .5 }, t: "c", lv: 1, f: 2, s: 1, ev: ["rodilla"], p: "sentadilla" },
    { id: "prensa", n: "Prensa de piernas", eq: [["prensa"]], m: { cuadriceps: 1, gluteos: .5 }, t: "c", lv: 1, f: 2, ev: [], p: "prensa" },
    { id: "goblet", n: "Sentadilla goblet", eq: [["mancuernas"], ["kettlebell"]], m: { cuadriceps: 1, gluteos: .5 }, t: "c", lv: 1, f: 1, s: 1, ev: ["rodilla"], p: "sentadilla" },
    { id: "bulg", n: "Sentadilla búlgara", eq: [["mancuernas"], []], m: { cuadriceps: 1, gluteos: .5 }, t: "c", lv: 2, f: 2, s: 1, ev: ["rodilla"], p: "unilateral" },
    { id: "zanc", n: "Zancadas caminando", eq: [["mancuernas"], []], m: { cuadriceps: 1, gluteos: .5 }, t: "c", lv: 1, f: 2, ev: ["rodilla"], p: "unilateral" },
    { id: "step", n: "Subida al cajón (step-up)", eq: [["mancuernas"], []], m: { cuadriceps: 1, gluteos: .5 }, t: "c", lv: 1, f: 1, ev: [], p: "unilateral" },
    { id: "ext", n: "Extensión de cuádriceps", eq: [["extension"]], m: { cuadriceps: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: ["rodilla"], p: "extension" },
    { id: "sissy", n: "Sentadilla sissy asistida", eq: [[]], m: { cuadriceps: 1 }, t: "a", lv: 2, f: 1, s: 1, ev: ["rodilla"], p: "extension" },
    { id: "sqbw", n: "Sentadilla con pausa (peso corporal)", eq: [[]], m: { cuadriceps: 1, gluteos: .5 }, t: "c", lv: 1, f: 1, ev: [], p: "sentadilla" },
    // isquios
    { id: "rdl", n: "Peso muerto rumano con barra", eq: [["barra"]], m: { isquios: 1, gluteos: .5, trapecio: .5 }, t: "c", lv: 2, f: 3, s: 1, ev: ["espalda"], p: "bisagra" },
    { id: "dl", n: "Peso muerto convencional", eq: [["barra"]], m: { isquios: 1, gluteos: .5, espalda: .5, trapecio: .5 }, t: "c", lv: 3, f: 3, ev: ["espalda"], main: 1, p: "bisagra", fuerza: 1 },
    { id: "rdlm", n: "Peso muerto rumano con mancuernas", eq: [["mancuernas"], ["kettlebell"]], m: { isquios: 1, gluteos: .5 }, t: "c", lv: 1, f: 2, s: 1, ev: ["espalda"], p: "bisagra" },
    { id: "curls", n: "Curl femoral sentado", eq: [["femoral"]], m: { isquios: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: [], p: "curl" },
    { id: "nordic", n: "Curl nórdico asistido", eq: [[]], m: { isquios: 1 }, t: "a", lv: 3, f: 2, s: 1, ev: ["rodilla"], p: "curl" },
    { id: "curlsl", n: "Curl femoral deslizante en el suelo", eq: [[]], m: { isquios: 1, gluteos: .5 }, t: "a", lv: 1, f: 1, ev: [], p: "curl" },
    { id: "curlb", n: "Curl femoral con banda", eq: [["bandas"]], m: { isquios: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "curl" },
    { id: "swing", n: "Swing con pesa rusa", eq: [["kettlebell"]], m: { gluteos: 1, isquios: .5 }, t: "c", lv: 2, f: 2, ev: ["espalda"], p: "potencia" },
    // glúteos
    { id: "ht", n: "Hip thrust con barra", eq: [["barra", "banca"]], m: { gluteos: 1, isquios: .5 }, t: "c", lv: 1, f: 2, ev: [], p: "hipthrust" },
    { id: "htm", n: "Hip thrust en máquina", eq: [["hipthrust"]], m: { gluteos: 1, isquios: .5 }, t: "c", lv: 1, f: 1, ev: [], p: "hipthrust" },
    { id: "htd", n: "Hip thrust con mancuerna", eq: [["mancuernas"]], m: { gluteos: 1, isquios: .5 }, t: "c", lv: 1, f: 1, ev: [], p: "hipthrust" },
    { id: "puente", n: "Puente de glúteo a una pierna", eq: [[]], m: { gluteos: 1, isquios: .5 }, t: "a", lv: 1, f: 1, ev: [], p: "hipthrust" },
    { id: "abd", n: "Abducción de cadera en máquina", eq: [["abductor"]], m: { gluteos: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "abduccion" },
    { id: "abdb", n: "Abducción con banda", eq: [["bandas"]], m: { gluteos: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "abduccion" },
    // pecho
    { id: "bp", n: "Press banca con barra", eq: [["barra", "banca"]], m: { pecho: 1, triceps: .5 }, t: "c", lv: 2, f: 2, ev: ["hombro"], main: 1, p: "press-h" },
    { id: "dbi", n: "Press inclinado con mancuernas", eq: [["mancuernas", "inclinable"]], m: { pecho: 1, triceps: .5 }, t: "c", lv: 1, f: 2, s: 1, ev: [], p: "press-i" },
    { id: "dbp", n: "Press plano con mancuernas", eq: [["mancuernas", "banca"], ["mancuernas", "inclinable"]], m: { pecho: 1, triceps: .5 }, t: "c", lv: 1, f: 2, s: 1, ev: [], p: "press-h" },
    { id: "smi", n: "Press inclinado en Smith", eq: [["smith", "inclinable"]], m: { pecho: 1, triceps: .5 }, t: "c", lv: 1, f: 2, ev: ["hombro"], p: "press-i" },
    { id: "pmaq", n: "Press de pecho en máquina", eq: [["presspecho"]], m: { pecho: 1, triceps: .5 }, t: "c", lv: 1, f: 1, ev: [], p: "press-h" },
    { id: "fondos", n: "Fondos en paralelas", eq: [["paralelas"]], m: { pecho: 1, triceps: .5 }, t: "c", lv: 2, f: 2, s: 1, ev: ["hombro"], p: "fondos" },
    { id: "flex", n: "Flexiones", eq: [[]], m: { pecho: 1, triceps: .5 }, t: "c", lv: 1, f: 1, ev: ["muneca"], p: "press-h" },
    { id: "flexd", n: "Flexiones con déficit", eq: [[]], m: { pecho: 1, triceps: .5 }, t: "c", lv: 2, f: 1, s: 1, ev: ["muneca", "hombro"], p: "press-i" },
    { id: "pecdeck", n: "Aperturas en pec deck", eq: [["pecdeck"]], m: { pecho: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: [], p: "apertura" },
    { id: "cruce", n: "Cruce de poleas", eq: [["polea"]], m: { pecho: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: [], p: "apertura" },
    { id: "aperd", n: "Aperturas con mancuernas", eq: [["mancuernas", "banca"], ["mancuernas", "inclinable"]], m: { pecho: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: ["hombro"], p: "apertura" },
    { id: "cruceb", n: "Aperturas con banda", eq: [["bandas"]], m: { pecho: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "apertura" },
    // espalda
    { id: "dom", n: "Dominadas", eq: [["dominadas"]], m: { espalda: 1, biceps: .5 }, t: "c", lv: 2, f: 2, s: 1, ev: ["hombro"], p: "vertical" },
    { id: "domb", n: "Dominadas asistidas con banda", eq: [["dominadas", "bandas"]], m: { espalda: 1, biceps: .5 }, t: "c", lv: 1, f: 1, s: 1, ev: [], p: "vertical" },
    { id: "jalon", n: "Jalón al pecho", eq: [["jalon"], ["polea"]], m: { espalda: 1, biceps: .5 }, t: "c", lv: 1, f: 1, s: 1, ev: [], p: "vertical" },
    { id: "remob", n: "Remo con barra", eq: [["barra"]], m: { espalda: 1, biceps: .5, trapecio: .5, deltoides: .5 }, t: "c", lv: 2, f: 3, ev: ["espalda"], p: "horizontal" },
    { id: "remod", n: "Remo con mancuerna a una mano", eq: [["mancuernas"]], m: { espalda: 1, biceps: .5, deltoides: .5 }, t: "c", lv: 1, f: 1, s: 1, ev: [], p: "horizontal" },
    { id: "remos", n: "Remo sentado en polea", eq: [["remomaq"], ["polea"]], m: { espalda: 1, biceps: .5, trapecio: .5, deltoides: .5 }, t: "c", lv: 1, f: 1, s: 1, ev: [], p: "horizontal" },
    { id: "remoi", n: "Remo invertido", eq: [["trx"], ["barra", "rack"], ["smith"]], m: { espalda: 1, biceps: .5, deltoides: .5 }, t: "c", lv: 1, f: 1, ev: [], p: "horizontal" },
    { id: "pullover", n: "Pullover en polea alta", eq: [["polea"]], m: { espalda: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: ["hombro"], p: "pullover" },
    { id: "remobn", n: "Remo con banda", eq: [["bandas"]], m: { espalda: 1, biceps: .5, deltoides: .5 }, t: "c", lv: 1, f: 1, ev: [], p: "horizontal" },
    { id: "remomo", n: "Remo con mochila cargada", eq: [[]], m: { espalda: 1, biceps: .5 }, t: "c", lv: 1, f: 1, ev: [], p: "horizontal" },
    // deltoides
    { id: "ohp", n: "Press militar con barra", eq: [["barra", "rack"]], m: { deltoides: 1, triceps: .5 }, t: "c", lv: 2, f: 2, ev: ["hombro", "espalda"], main: 1, p: "press-v" },
    { id: "ohpd", n: "Press de hombros con mancuernas", eq: [["mancuernas"]], m: { deltoides: 1, triceps: .5 }, t: "c", lv: 1, f: 2, ev: ["hombro"], p: "press-v" },
    { id: "ohps", n: "Press de hombros en Smith", eq: [["smith"]], m: { deltoides: 1, triceps: .5 }, t: "c", lv: 1, f: 1, ev: ["hombro"], p: "press-v" },
    { id: "pike", n: "Flexiones pica", eq: [[]], m: { deltoides: 1, triceps: .5 }, t: "c", lv: 2, f: 1, ev: ["hombro", "muneca"], p: "press-v" },
    { id: "lat", n: "Elevaciones laterales con mancuernas", eq: [["mancuernas"]], m: { deltoides: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "lateral" },
    { id: "latp", n: "Elevación lateral en polea", eq: [["polea"]], m: { deltoides: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: [], p: "lateral" },
    { id: "latb", n: "Elevaciones laterales con banda", eq: [["bandas"]], m: { deltoides: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "lateral" },
    { id: "rdelt", n: "Pájaros en pec deck (deltoides posterior)", eq: [["pecdeck"]], m: { deltoides: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "posterior" },
    { id: "face", n: "Face pull", eq: [["polea"], ["bandas"]], m: { deltoides: 1, trapecio: .5 }, t: "a", lv: 1, f: 1, ev: [], p: "posterior" },
    { id: "rdeltd", n: "Pájaros con mancuernas", eq: [["mancuernas"]], m: { deltoides: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "posterior" },
    { id: "ytrx", n: "Y en TRX o anillas", eq: [["trx"]], m: { deltoides: 1, trapecio: .5 }, t: "a", lv: 1, f: 1, ev: [], p: "posterior" },
    // bíceps
    { id: "curlbar", n: "Curl con barra", eq: [["barra"]], m: { biceps: 1 }, t: "a", lv: 1, f: 1, ev: ["muneca"], p: "curl-b" },
    { id: "curlinc", n: "Curl inclinado con mancuernas", eq: [["mancuernas", "inclinable"]], m: { biceps: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: ["hombro"], p: "curl-b" },
    { id: "martillo", n: "Curl martillo", eq: [["mancuernas"]], m: { biceps: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "martillo" },
    { id: "bayes", n: "Curl bayesiano en polea", eq: [["polea"]], m: { biceps: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: [], p: "curl-b" },
    { id: "curlbn", n: "Curl con banda", eq: [["bandas"]], m: { biceps: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "curl-b" },
    { id: "chin", n: "Dominadas supinas", eq: [["dominadas"]], m: { espalda: 1, biceps: .5 }, t: "c", lv: 2, f: 2, s: 1, ev: ["muneca"], p: "vertical" },
    { id: "curltrx", n: "Curl de bíceps en TRX", eq: [["trx"]], m: { biceps: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "curl-b" },
    // tríceps
    { id: "ohtc", n: "Extensión de tríceps sobre la cabeza en polea", eq: [["polea"]], m: { triceps: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: ["hombro"], p: "overhead" },
    { id: "ohtd", n: "Extensión sobre la cabeza con mancuerna", eq: [["mancuernas"]], m: { triceps: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: ["hombro"], p: "overhead" },
    { id: "frances", n: "Press francés con barra", eq: [["barra", "banca"]], m: { triceps: 1 }, t: "a", lv: 2, f: 1, s: 1, ev: ["codo"], p: "frances" },
    { id: "push", n: "Extensión de tríceps en polea", eq: [["polea"]], m: { triceps: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "pushdown" },
    { id: "diam", n: "Flexiones diamante", eq: [[]], m: { triceps: 1, pecho: .5 }, t: "c", lv: 2, f: 1, ev: ["muneca", "codo"], p: "pushdown" },
    { id: "extbn", n: "Extensión de tríceps con banda", eq: [["bandas"]], m: { triceps: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: [], p: "overhead" },
    { id: "fondbanco", n: "Fondos en banco", eq: [[]], m: { triceps: 1, pecho: .5 }, t: "c", lv: 1, f: 1, ev: ["hombro"], p: "pushdown" },
    // trapecio
    { id: "encd", n: "Encogimientos con mancuernas", eq: [["mancuernas"]], m: { trapecio: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "encogimiento" },
    { id: "encb", n: "Encogimientos con barra", eq: [["barra"]], m: { trapecio: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "encogimiento" },
    { id: "farmer", n: "Paseo del granjero", eq: [["mancuernas"], ["kettlebell"]], m: { trapecio: 1, core: .5 }, t: "c", lv: 1, f: 2, ev: [], p: "carga" },
    // gemelos
    { id: "gemm", n: "Elevación de talones de pie en máquina", eq: [["gemelosmaq"], ["smith"]], m: { gemelos: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: [], p: "gemelo" },
    { id: "gemp", n: "Elevación de talones en prensa", eq: [["prensa"]], m: { gemelos: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: [], p: "gemelo" },
    { id: "gemd", n: "Elevación de talones a una pierna", eq: [["mancuernas"], []], m: { gemelos: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: [], p: "gemelo" },
    // core
    { id: "rueda", n: "Rueda abdominal", eq: [[]], m: { core: 1 }, t: "a", lv: 2, f: 1, ev: ["espalda"], p: "antiext" },
    { id: "crunchp", n: "Crunch en polea", eq: [["polea"]], m: { core: 1 }, t: "a", lv: 1, f: 1, s: 1, ev: [], p: "flexion" },
    { id: "colgado", n: "Elevación de piernas colgado", eq: [["dominadas"]], m: { core: 1 }, t: "a", lv: 2, f: 1, ev: [], p: "flexion" },
    { id: "plancha", n: "Plancha", eq: [[]], m: { core: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "antiext", seg: 1 },
    { id: "deadbug", n: "Dead bug", eq: [[]], m: { core: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "antiext" },
    { id: "pallof", n: "Pallof press", eq: [["polea"], ["bandas"]], m: { core: 1 }, t: "a", lv: 1, f: 1, ev: [], p: "antirot" }
  ];
  const BY = Object.fromEntries(E.map(e => [e.id, e]));
  const POTENCIA = [
    { n: "Saltos al cajón o verticales", series: 3, reps: [3, 5], nota: "Máxima intención, descanso completo" },
    { n: "Lanzamiento o swing explosivo", series: 3, reps: [5, 5], nota: "Solo si la técnica es limpia" }
  ];

  // ------------------------------------------------------------------ utilidades
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const disponible = (ex, eq) => ex.eq.some(alt => alt.every(k => eq.includes(k)));
  const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  const PATRON = { 1: [2], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
  const TODOS = ORDEN.slice();
  // qué patrones usa cada tipo de sesión para un músculo compartido
  const HINT = { "Tirón": { deltoides: ["posterior"] }, "Empuje": { deltoides: ["press-v", "lateral"] }, "Torso": {} };
  const SPLITS = {
    1: [["Cuerpo completo", TODOS]],
    2: [["Cuerpo completo A", TODOS], ["Cuerpo completo B", TODOS]],
    3: [["Cuerpo completo A", TODOS], ["Cuerpo completo B", TODOS], ["Cuerpo completo C", TODOS]],
    4: [["Torso A", ["pecho", "espalda", "deltoides", "triceps", "biceps", "trapecio"]], ["Pierna A", ["cuadriceps", "isquios", "gluteos", "gemelos", "core"]],
        ["Torso B", ["espalda", "pecho", "deltoides", "biceps", "triceps", "trapecio"]], ["Pierna B", ["isquios", "cuadriceps", "gluteos", "gemelos", "core"]]],
    5: [["Torso", ["pecho", "espalda", "deltoides", "triceps", "biceps"]], ["Pierna A", ["cuadriceps", "isquios", "gluteos", "gemelos", "core"]],
        ["Empuje", ["pecho", "deltoides", "triceps"]], ["Tirón", ["espalda", "biceps", "trapecio", "deltoides"]], ["Pierna B", ["isquios", "cuadriceps", "gluteos", "gemelos", "core"]]],
    6: [["Empuje A", ["pecho", "deltoides", "triceps"]], ["Tirón A", ["espalda", "biceps", "trapecio", "deltoides"]], ["Pierna A", ["cuadriceps", "isquios", "gluteos", "gemelos", "core"]],
        ["Empuje B", ["pecho", "deltoides", "triceps"]], ["Tirón B", ["espalda", "biceps", "trapecio", "deltoides"]], ["Pierna B", ["isquios", "cuadriceps", "gluteos", "gemelos", "core"]]]
  };

  // ------------------------------------------------------------------ objetivos de volumen
  // nivel: casual | constante | serio | competitivo ; exp: 0..3 ; objetivo: definir|fuerza|masa|atletico|salud
  function objetivos(p) {
    const lerp = (a, b, k) => a + (b - a) * k;
    let nivel = p.nivel || "constante";
    if (p.objetivo === "salud" && (nivel === "serio" || nivel === "competitivo")) nivel = "constante";
    const out = {};
    for (const k of ORDEN) {
      const L = M[k]; let s, e;
      const indirecto = ["gluteos", "trapecio", "core"].includes(k);   // ya reciben mucho trabajo indirecto
      if (nivel === "casual") { s = e = Math.max(L.mv, L.mev[0] * .75); }
      else if (indirecto) { s = L.mev[0] + (L.mev[1] - L.mev[0]) * (nivel === "competitivo" ? .5 : .25); e = nivel === "competitivo" ? L.mav[0] : L.mev[1] * (nivel === "serio" ? .8 : .6); }
      else if (nivel === "constante") { s = L.mev[0]; e = L.mev[1]; }
      else if (nivel === "serio") { s = L.mev[1]; e = lerp(L.mav[0], L.mav[1], .5); }
      else { s = L.mav[0]; e = L.mav[1]; }
      // experiencia: quien empieza crece con poco volumen y se recupera peor del daño muscular
      const exp = Number(p.exp || 0);
      const tope = exp === 0 ? L.mev[0] : exp === 1 ? L.mev[1] : exp === 2 ? lerp(L.mav[0], L.mav[1], .5) : L.mrv - 2;
      s = Math.min(s, tope); e = Math.min(e, tope);
      // prioridades: más volumen a lo que el usuario quiere desarrollar
      if ((p.prioridad || []).includes(k)) { s = Math.min(s + 2, L.mrv - 3); e = Math.min(e + 3, L.mrv - 2); }
      else if ((p.prioridad || []).length && !L.g && nivel !== "casual") { e = Math.min(e, Math.max(s, L.mav[0])); }
      if (p.objetivo === "definir") e = Math.min(e, L.mev[1] + 2);           // mantener músculo en déficit
      // fase: en déficit sube menos dentro del bloque y nunca pasa el MRV reducido; en superávit puede subir un poco más
      const F = FASE[p.fase] || FASE.mantenimiento, H = hitos(k, p.fase);
      if (nivel !== "casual") e = s + (e - s) * F.rampa;
      if (F.extra > 1 && nivel !== "casual" && exp >= 1) e = Math.min(e * F.extra, H.mav[1]);
      s = Math.min(s, H.mrv - 3); e = Math.min(e, H.mrv - 2);
      if (p.objetivo === "atletico") { s *= .9; e *= .9; }                    // deja espacio a potencia y condición
      if (p.objetivo === "salud") { s = Math.min(s, L.mev[0]); e = Math.min(e, L.mev[1]); }
      out[k] = { s: Math.round(s * 2) / 2, e: Math.round(Math.max(s, e) * 2) / 2 };
    }
    return out;
  }

  // ------------------------------------------------------------------ reps, RIR y descanso
  function prescribe(ex, musc, p, slot) {
    const L = M[musc], nivel = p.nivel || "constante", fuerza = p.objetivo === "fuerza";
    let reps;
    if (ex.seg) reps = [30, 45];
    else if (fuerza && ex.main && slot === 0) reps = nivel === "competitivo" ? [2, 5] : [3, 6];
    else if (ex.t === "c") reps = L.g ? [6, 10] : [8, 12];
    else reps = ["deltoides", "gemelos", "core", "trapecio"].includes(musc) ? [12, 20] : [10, 15];
    if (nivel === "casual" && !ex.seg) reps = [Math.max(reps[0], 8), Math.max(reps[1], 12)];
    const principal = fuerza && ex.main && slot === 0;
    if (!ex.seg && !principal) reps = [clamp(reps[0], L.reps[0], L.reps[1]), clamp(reps[1], L.reps[0], L.reps[1])];
    const descanso = fuerza && ex.main && slot === 0 ? [3, 4] : ex.t === "c" ? (nivel === "casual" ? [1.5, 2] : [2, 3]) : [1, 2];
    return { reps, descanso };
  }
  // RIR por semana del mesociclo (1..4 progresión, 5 descarga).
  // Aislados y máquinas: al fallo (RIR 0). Riesgo bajo y poca fatiga sistémica; la
  // hipertrofia mejora cuanto más cerca del fallo (Robinson y cols., 2024).
  // Compuestos con peso libre: RIR 1-3. El fallo ahí casi no suma músculo y sí fatiga,
  // técnica peor y más riesgo (Refalo y cols., 2023 y 2024).
  const MAQ = ["prensa", "hack", "smith", "presspecho", "jalon", "remomaq", "hipthrust", "polea", "pecdeck", "extension", "femoral", "gemelosmaq", "abductor"];
  const SIN_FALLO = ["nordic", "sissy", "rueda", "frances", "colgado", "farmer", "plancha", "swing", "dl"];
  function tipoRIR(ex) {
    if (SIN_FALLO.includes(ex.id) || ex.seg) return "tecnico";
    if (ex.t === "a") return "aislado";
    if (ex.eq.every(alt => alt.some(k => MAQ.includes(k)))) return "maquina";
    return "libre";
  }
  function rirSemana(ex, musc, p, k) {
    const exp = Number(p.exp || 0), nivel = p.nivel || "constante", tipo = tipoRIR(ex);
    const fuerza = p.objetivo === "fuerza" && ex.main;
    const T = {
      libre:   { prog: [3, 2, 2, 1], desc: 4 },
      maquina: { prog: [2, 1, 1, 0], desc: 3 },
      aislado: { prog: [0, 0, 0, 0], desc: 3 },
      tecnico: { prog: [2, 2, 1, 1], desc: 3 }
    }[tipo];
    if (k === 5) return [T.desc, T.desc];
    let r = T.prog[Math.min(k, 4) - 1];
    if (nivel === "casual") r = tipo === "aislado" ? 1 : Math.max(r, 2);
    else if (exp === 0 && tipo !== "aislado") r = Math.max(r, 2);   // quien empieza: técnica primero
    if (fuerza) r = Math.max(r, 1);                                  // fuerza: el fallo no agrega
    return [r, r];
  }
  function rirExamen(ex) { const t = tipoRIR(ex); return t === "aislado" || t === "maquina" ? [1, 1] : [3, 3]; }

  // ------------------------------------------------------------------ elegir ejercicio
  function elegir(musc, p, eq, usadosSemana, usadosSesion, idx, sesion) {
    const exp = Number(p.exp || 0), mol = p.molestias || [], nivel = p.nivel || "constante";
    const maxLv = exp === 0 ? 1 : exp === 1 ? 2 : 3;
    const solo = sesion.hint && sesion.hint[musc];
    const fuera = p.excluir || [], pref = p.preferir || [];
    let cands = E.filter(e => e.m[musc] === 1 && disponible(e, eq) && !e.ev.some(x => mol.includes(x)) && !usadosSesion.has(e.id) && !fuera.includes(e.id) && (!solo || solo.includes(e.p) || pref.includes(e.id)));
    if (!cands.length) return null;
    const score = (e) => {
      let s = 0;
      if (e.lv > maxLv) s -= 6;
      if (idx === 0 && e.t === "c") s += 4;
      if (idx > 0 && e.t === "a") s += 2;
      if (idx > 0 && usadosSesion.size && [...usadosSesion].some(id => BY[id].p === e.p)) s -= 3;
      if (e.s) s += 2;
      if (usadosSemana.has(e.id)) s -= e.t === "c" ? 2 : .5;          // variedad entre sesiones de la semana
      if (e.id === "dl" && usadosSemana.has("dl")) s -= 20;           // peso muerto pesado: una vez por semana
      if (nivel === "casual" || exp <= 1) s -= (e.f - 1) * 1.5 + (e.lv - 1);
      if (p.objetivo === "fuerza" && e.main && idx === 0) s += nivel === "competitivo" || nivel === "serio" ? 9 : 4;
      if (e.eq.every(a => a.length === 0)) s -= eq.length ? 1 : 0;  // si hay equipo, preferirlo al peso corporal
      if (e.eq.every(a => a.includes("bandas"))) s -= .5;            // las bandas cargan poco en el estiramiento
      if (e.fuerza && p.objetivo !== "fuerza") s -= 3;
      if (e.id === "domb" && exp >= 2) s -= 3;                         // asistidas: solo para quien aún no hace dominadas
      if ((p.evitar || []).includes(e.id)) s -= 6;                     // bloque nuevo: rota los ejercicios del bloque anterior
      if (pref.includes(e.id)) s += usadosSemana.has(e.id) ? 1 : 12;                                 // reemplazo que eligió el usuario
      s += ((sesion.i * 7 + e.id.length) % 5) * 0.01;               // desempate estable
      return s;
    };
    return cands.sort((a, b) => score(b) - score(a))[0];
  }

  // ------------------------------------------------------------------ generar
  function generar(p) {
    const eq = p.equipo && p.equipo.length ? p.equipo : (PRESETS[p.lugar] || []);
    const dias = clamp(Number(p.dias || 3), 1, 6);
    const minutos = Number(p.min || 45);
    const obj = objetivos(p);
    // capacidad semanal según el tiempo: si no cabe todo, baja proporcionalmente lo no prioritario (nunca bajo MV)
    {
      const tSet = p.nivel === "casual" ? 2.4 : p.objetivo === "fuerza" ? 3.1 : 2.75;
      const cap = Number(p.dias || 3) * Math.max(0, minutos - 6 - (p.objetivo === "atletico" ? 8 : 0)) / tSet;
      const peso = (k) => ["biceps", "triceps", "gluteos", "trapecio"].includes(k) ? .55 : 1;
      const prioK = ORDEN.filter(k => (p.prioridad || []).includes(k)), resto = ORDEN.filter(k => !prioK.includes(k));
      const nec = (ks) => ks.reduce((a, k) => a + obj[k].s * peso(k), 0);
      const total = nec(ORDEN);
      if (total > cap) {
        const f = clamp((cap - nec(prioK)) / Math.max(1, nec(resto)), .35, 1);
        resto.forEach(k => { obj[k].s = Math.max(M[k].mv, Math.round(obj[k].s * f * 2) / 2); obj[k].e = Math.max(obj[k].s, Math.round(obj[k].e * f * 2) / 2); });
      }
    }
    const split = SPLITS[dias];
    const nCon = {}; ORDEN.forEach(m => nCon[m] = split.filter(s => s[1].includes(m)).length);
    const capSes = (p.nivel === "casual" ? 6 : 10);
    const usadosSemana = new Set(), sesiones = [];
    const prio = p.prioridad || [];

    split.forEach(([nombre, muscs], si) => {
      // prioridades primero; luego grandes; luego pequeños (Simão y cols., 2012: el orden importa)
      const orden = muscs.slice().sort((a, b) => (prio.includes(b) - prio.includes(a)) || (M[b].g - M[a].g) || ORDEN.indexOf(a) - ORDEN.indexOf(b));
      const acc = {}; ORDEN.forEach(m => acc[m] = 0);
      const usadosSesion = new Set(), ejs = [];
      for (const m of orden) {
        const meta = Math.min(capSes, obj[m].s / Math.max(1, nCon[m]));
        let falta = meta - acc[m];
        if (falta < 1.5 && !(acc[m] === 0 && meta >= 1)) continue;
        if (falta < 1) continue;
        const nEx = falta <= (M[m].g ? 4.5 : 6) ? 1 : falta <= 9 ? 2 : 3;
        for (let i = 0; i < nEx; i++) {
          const ex = elegir(m, p, eq, usadosSemana, usadosSesion, ejs.filter(x => x.m === m).length, { i: si, hint: HINT[nombre.split(" ")[0]] });
          if (!ex) break;
          const gemelo = ejs.find(x => x.m === m && BY[x.id].p === ex.p);
          if (gemelo) { const extra = Math.min(5 - gemelo.series, Math.round(falta)); if (extra > 0) { gemelo.series += extra; gemelo.base = gemelo.series; for (const [mm, v] of Object.entries(BY[gemelo.id].m)) acc[mm] += v * extra; } break; }
          let series = clamp(Math.ceil(falta / (nEx - i)), 2, p.nivel === "casual" ? 3 : 4);
          if (i === 0 && ex.t === "c" && M[m].g && p.nivel !== "casual") series = Math.max(series, 3);
          const pr = prescribe(ex, m, p, ejs.length);
          ejs.push({ id: ex.id, n: ex.n, m, series, base: series, reps: pr.reps, descanso: pr.descanso, t: ex.t, main: !!ex.main, seg: !!ex.seg, s: !!ex.s });
          usadosSesion.add(ex.id); usadosSemana.add(ex.id);
          for (const [mm, v] of Object.entries(ex.m)) acc[mm] += v * series;
          falta = meta - acc[m];
          if (falta < 1.5) break;
        }
      }
      // compuestos primero dentro de la sesión
      ejs.sort((a, b) => (b.t === "c") - (a.t === "c") || (prio.includes(b.m) - prio.includes(a.m)));
      sesiones.push({ nombre, ejs });
    });

    // ajustar al tiempo disponible: recorta primero aislados de músculos no prioritarios
    const tSerie = (e) => 0.75 + (e.descanso[0] + e.descanso[1]) / 2;
    const tiempo = (s) => 6 + s.ejs.reduce((a, e) => a + e.series * tSerie(e), 0) + (p.objetivo === "atletico" ? 8 : 0);
    let recortado = false;
    const volM = (m) => sesiones.reduce((a, ss) => a + ss.ejs.reduce((b, e) => b + (BY[e.id].m[m] || 0) * e.series, 0), 0);
    for (const s of sesiones) {
      let guard = 60;
      while (tiempo(s) > minutos && guard--) {
        recortado = true;
        // valor de cada ejercicio: lo menos valioso se recorta primero
        const minC = p.nivel === "casual" ? 2 : 3;
        const valor = (e) => (prio.includes(e.m) ? 5 : 0) + (M[e.m].g ? 2 : 0) + (e.t === "c" ? 1 : 0)
          - (["trapecio", "core", "gemelos"].includes(e.m) ? 1 : 0) - (s.ejs.filter(y => y.m === e.m).indexOf(e) > 0 ? .5 : 0)
          + (volM(e.m) - 1 < Math.max(M[e.m].mv, obj[e.m].s * .6) ? 8 : 0);   // nunca bajo el volumen de mantención
        const minS = (e) => e.t === "c" && M[e.m].g ? minC : 2;
        const unico = (e) => !["trapecio", "core", "gluteos"].includes(e.m) && s.ejs.filter(y => y.m === e.m).length === 1;
        const lista = s.ejs.slice().sort((a, b) => valor(a) - valor(b) || b.series - a.series);
        const x = lista.find(e => e.series > minS(e)) && lista.find(e => !unico(e) || e.series > minS(e));
        if (!x) break;
        if (x.series > minS(x)) x.series--;
        else if (!unico(x)) s.ejs.splice(s.ejs.indexOf(x), 1);
        else break;
      }
      // si aún no cabe, superseries de aislados (bíceps/tríceps, etc.): ahorran descanso sin perder estímulo (Iversen y cols., 2021)
      if (tiempo(s) > minutos) { s.ejs.filter(e => e.t === "a").forEach(e => e.ss = true); }
      s.min = Math.round(tiempo(s) - (s.ejs.filter(e => e.ss).reduce((a, e) => a + e.series * (e.descanso[0] + e.descanso[1]) / 4, 0)));
    }

    // volumen fraccional resultante por músculo
    const vol = {}; ORDEN.forEach(m => vol[m] = 0);
    sesiones.forEach(s => s.ejs.forEach(e => { for (const [mm, v] of Object.entries(BY[e.id].m)) vol[mm] += v * e.series; }));

    // semana tipo
    const idx = PATRON[dias];
    const extra = p.objetivo === "salud" ? "Caminata rápida 30-40 min" : p.objetivo === "definir" ? "Caminata o bici 30-45 min" : p.objetivo === "atletico" ? "Intervalos: 8 × 30 s fuerte, 90 s suave" : "Descanso o caminata suave";
    const semana = DIAS.map((d, i) => { const k = idx.indexOf(i); return k >= 0 ? { d, sesion: k } : { d, sesion: -1, extra }; });
    if (p.objetivo === "atletico") sesiones.forEach(s => s.potencia = POTENCIA);

    return {
      version: 2, dias, minutos, eq, obj, vol, sesiones, semana, recortado,
      nivel: p.nivel || "constante", objetivo: p.objetivo, prioridad: prio,
      meso: p.nivel === "casual" ? 6 : 5
    };
  }

  // series y RIR de una semana del mesociclo (k = 1..5) o de una semana de pruebas
  function semanaDe(plan, p, k, examen) {
    const n = plan.meso;
    return plan.sesiones.map(s => ({
      nombre: s.nombre, min: examen ? Math.max(15, Math.round(s.min * .6 / 5) * 5) : s.min, potencia: s.potencia,
      ejs: s.ejs.map(e => {
        const o = plan.obj[e.m], ratio = o.s ? clamp(o.e / o.s, 1, 1.6) : 1;
        let series = e.series;
        if (k >= 2 && k <= 4 && n === 5) series = Math.round(e.series * (1 + (ratio - 1) * (k - 1) / 3));
        if (k === 5 && n === 5) series = Math.max(1, Math.ceil(e.series / 2));
        let rir = rirSemana(BY[e.id], e.m, p, n === 5 ? k : Math.min(k, 4));
        if (examen) { series = Math.max(1, Math.round(series * .5)); rir = rirExamen(BY[e.id]); }
        return Object.assign({}, e, { series, rir, tipoRIR: tipoRIR(BY[e.id]) });
      })
    }));
  }

  const REFS = [
    ["Hitos de volumen MV, MEV, MAV y MRV por músculo", "Israetel, Hoffmann y Smith · Renaissance Periodization"],
    ["Conteo fraccional: el trabajo indirecto cuenta media serie", "Pelland y cols., 2024 · SportRχiv"],
    ["Más cerca del fallo, más hipertrofia; la fuerza no depende tanto de eso", "Refalo y cols., 2023 · Robinson y cols., 2024 · Sports Medicine"],
    ["Al fallo en aislados y máquinas; a 1-3 RIR en compuestos libres", "Refalo y cols., 2024 · J Sports Sci"],
    ["Peso estimado (e1RM) con repeticiones en reserva", "Epley ajustada por RIR · Helms y cols., 2016"],
    ["Curl femoral sentado: más hipertrofia que acostado", "Maeo y cols., 2021 · Med Sci Sports Exerc"],
    ["Extensión de tríceps sobre la cabeza: más hipertrofia", "Maeo y cols., 2023 · Eur J Sport Sci"],
    ["Gemelos: elevación de pie mejor que sentado", "Kinoshita y cols., 2023 · Frontiers in Physiology"],
    ["Entrenar cada músculo 2 veces por semana o más", "Schoenfeld, Ogborn y Krieger, 2016 · Sports Medicine"],
    ["Descansos más largos en ejercicios básicos", "Schoenfeld y cols., 2016 · J Strength Cond Res"],
    ["En déficit: la masa magra crece menos (se frena con ~500 kcal/día de déficit); la fuerza no", "Murphy y Koehler, 2022 · Scand J Med Sci Sports"],
    ["En déficit: más series por músculo ayudan a conservar masa magra", "Roth y cols., 2022 · Eur J Appl Physiol"],
    ["Bajar 0,5-1% del peso por semana y mantener la carga en definición", "Helms y cols., 2014 · J Int Soc Sports Nutr"],
    ["Subir 0,25-0,5% del peso por semana en volumen", "Iraki y cols., 2019 · Sports"],
    ["Mantener lo ganado con mucho menos volumen", "Bickel, Cross y Bamman, 2011 · Med Sci Sports Exerc"],
    ["Superseries para ahorrar tiempo", "Iversen y cols., 2021 · Sports Medicine"],
    ["Actividad física para la salud: 150-300 min y 2 días de fuerza", "OMS, 2020"]
  ];

  // incremento de carga sugerido según el implemento
  function incremento(id, kg) {
    const ex = BY[id]; if (!ex) return 2.5;
    const eq = ex.eq.find(alt => alt.length) || [];
    if (eq.includes("prensa") || eq.includes("hack")) return 5;
    if (eq.includes("barra") || eq.includes("smith")) return kg >= 60 ? 5 : 2.5;
    if (eq.includes("mancuernas") || eq.includes("kettlebell")) return 2;
    return Math.max(1, Math.round(kg * .05 * 2) / 2);
  }
  const e1rm = (kg, reps, rir) => kg > 0 ? kg * (1 + ((reps || 0) + (rir || 0)) / 30) : 0;

  window.GGMotor = { hitos, FASE, M, ORDEN, EQUIPOS, PRESETS, E, BY, generar, semanaDe, REFS, tipoRIR, incremento, e1rm };
})();
