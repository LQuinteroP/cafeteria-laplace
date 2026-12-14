// Copia solo los archivos públicos del sitio a dist/ (lo que Netlify publica).
// Así server.js, package.json y demás archivos del proyecto no quedan expuestos.
import { cp, mkdir, rm } from "node:fs/promises";

const PUBLICOS = ["index.html", "styles.css", "app.js", "lapi.js", "catalogo.js", "panel.html", "panel.js"];
await rm("dist", { recursive: true, force: true });
await mkdir("dist");
for (const f of PUBLICOS) await cp(f, `dist/${f}`);
await cp("imagenes", "dist/imagenes", { recursive: true });
console.log("dist/ listo:", PUBLICOS.length, "archivos + imagenes/");
