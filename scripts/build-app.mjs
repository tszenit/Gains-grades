// Copia la app web a www/ para empaquetarla con Capacitor (Android e iOS).
// La app abre directo en empezar/ (onboarding + inicio); la landing queda solo en la web.
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const www = join(raiz, "www");
rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });

const copiar = ["empezar", "kine", "img", "fonts", "config.js", "favicon.svg", "privacidad.html", "terminos.html"];
for (const p of copiar) {
  const de = join(raiz, p);
  if (existsSync(de)) cpSync(de, join(www, p), { recursive: true });
}
writeFileSync(join(www, "index.html"), `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0d0e11"><meta http-equiv="refresh" content="0;url=empezar/index.html"><title>Gains &amp; Grades</title><style>html,body{margin:0;background:#0d0e11}</style></head><body><script>location.replace("empezar/index.html")</script></body></html>`);
console.log("www/ listo:", copiar.filter(p => existsSync(join(raiz, p))).join(", "));
