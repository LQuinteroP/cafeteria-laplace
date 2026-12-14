// Copia solo los archivos públicos del sitio a dist/ (lo que Cloudflare Pages publica).
// Así server.js, package.json y demás archivos del proyecto no quedan expuestos.
import { cp, mkdir, rm, writeFile } from "node:fs/promises";

const PUBLICOS = ["index.html", "styles.css", "app.js", "lapi.js", "catalogo.js", "panel.html", "panel.js"];
await rm("dist", { recursive: true, force: true });
await mkdir("dist");
for (const f of PUBLICOS) await cp(f, `dist/${f}`);
await cp("imagenes", "dist/imagenes", { recursive: true });

// Mismos encabezados de seguridad que server.js (formato _headers de Cloudflare Pages)
await writeFile("dist/_headers", `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'

/imagenes/*
  Cache-Control: public, max-age=86400
`);
console.log("dist/ listo:", PUBLICOS.length, "archivos + imagenes/ + _headers");
