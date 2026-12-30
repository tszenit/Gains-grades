// Configuración de Gains & Grades. Edita solo lo que está entre comillas.
window.GG_CONFIG = {
  // ID de cliente de Google para «Continuar con Google» (el mismo proyecto de TS Zenit).
  // En Google Cloud > Credenciales, este ID debe tener https://tszenit.cl como «Origen de JavaScript autorizado».
  clientId: "646234191968-dfi7md4dmfiqgrqmksd7i0lh22t2o4mv.apps.googleusercontent.com",
  // URL de la aplicación web de Apps Script que guarda cada registro en una Google Sheet (termina en /exec).
  // Mientras esté vacía, el perfil se guarda solo en el navegador del usuario. Código en apps-script/Registro.gs
  // ID de cliente de Google para iPhone (Google Cloud > Credenciales > Crear ID de cliente > iOS, bundle cl.tszenit.gainsgrades).
  // Mientras esté vacío, en iPhone se entra con correo y contraseña.
  iosClientId: "646234191968-q6cijqoepstamih4nu5gp5odff2acvjt.apps.googleusercontent.com",
  // ID numérico de la app en App Store Connect (Información de la app > Apple ID). Sirve para abrir los códigos de oferta.
  appleId: "",
  // Claves PÚBLICAS de RevenueCat (Project settings > API keys). La de Apple empieza con appl_ y la de Google con goog_.
  // Mientras estén vacías, la app muestra los planes pero el botón de compra dice «Muy pronto».
  rc: { ios: "", android: "" },
  endpoint: "https://script.google.com/macros/s/AKfycbyxFwfTV17afJwuHdMyktGXpknBP9a36jYvAf1n-gNj5rCnJApqQPXCIFsXmI5GICYn/exec"
};
