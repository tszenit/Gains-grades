# Gains & Grades

App de gimnasio para universitarios en Chile: ramos, pruebas y entrenos en un calendario. Cuando viene una prueba, la rutina se acorta esa semana.

Primero sale la web; la app para iPhone y Android viene después, con la misma cuenta.

## Qué hay aquí

| Archivo | Qué es |
|---|---|
| `index.html` | Landing |
| `empezar/` | Registro con Google y onboarding (modo, universidad, carrera, ramos, pruebas, entrenamiento, plan) |
| `config.js` | ID de cliente de Google y URL del Apps Script |
| `apps-script/Registro.gs` | Guarda cada registro en una Google Sheet (verifica el token de Google) |
| `privacidad.html`, `terminos.html` | Páginas legales |
| `assets/` | Sistema de diseño (Taste Skill, MIT), solo los archivos que usa la página |
| `fonts/` | Schibsted Grotesk autoalojada (OFL) |

## Publicar

GitHub Pages desde `main`, carpeta raíz. Como `tszenit.github.io` usa el dominio `tszenit.cl`, la web queda en `https://tszenit.cl/Gains-grades/`.

## Login con Google

Usa el mismo ID de cliente que TS Zenit. En Google Cloud Console > Credenciales, el ID debe tener `https://tszenit.cl` en «Orígenes de JavaScript autorizados». Si más adelante la app tiene dominio propio, agrega ese origen también.

## Guardar los registros

Mientras `endpoint` en `config.js` esté vacío, cada perfil se guarda solo en el navegador del usuario. Para recibirlos en una planilla, sigue las instrucciones al inicio de `apps-script/Registro.gs` y pega la URL `/exec` en `config.js`.
