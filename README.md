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

## App (Capacitor)

La misma web empaquetada como app para Android e iOS.

- `npm install` y `npm run build:app`: copia la app a `www/`.
- `npx cap sync`: actualiza los proyectos `android/` e `ios/`.
- **APK de Android:** GitHub Actions lo compila solo en cada cambio (pestaña Actions > "App Android" > Artifacts).
- **iOS:** requiere compilar en un Mac con Xcode o con xtool.
- Íconos y splash: `resources/` y `npx @capacitor/assets generate --assetPath resources`.

## Panel de creador y kinesiólogos

- `kine/`: formulario para que kinesiólogos postulen.
- `creador/`: panel privado. La clave se guarda en el Apps Script como propiedad `CLAVE_ADMIN`; nunca en este repositorio.


## Integraciones del teléfono (app nativa)

- **Calendario** (pestaña Semestre): agrega los entrenos de la semana (repetidos por 16 semanas) y las pruebas al calendario del teléfono. En Android queda en Google Calendar; en iPhone en Calendario (o Google si está agregado). En la web descarga un `.ics`. Plugin: `@capacitor/calendar`.
- **Salud** (Perfil): guarda cada entreno como *Entrenamiento de fuerza* con duración y calorías estimadas (~5 kcal/min). iPhone: Apple Salud (HealthKit, suma a los anillos del Apple Watch). Android: Health Connect.
- **Widget de inicio**: próximo entreno, racha y prueba de la semana. iPhone: extensión `GGWidget` (WidgetKit). Android: `GGWidgetProvider`.
- Código nativo propio: `GGNativoPlugin` (`ios/App/App/GGNativoPlugin.swift` y `android/.../GGNativoPlugin.kt`). La app y el widget comparten datos por el App Group `group.<bundle id>`.
- iOS en GitHub Actions: el `.ipa` sale con firma ad hoc que lleva los permisos (Salud y App Group); xtool los lee y firma con tu Apple ID al instalar.
