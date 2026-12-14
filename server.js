// Cafetería Laplace · servidor sin dependencias (Node 22.5+ por node:sqlite)
// Uso:  ADMIN_TOKEN=tu-clave node server.js   →  http://localhost:3000  ·  panel: /panel.html
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { PRODUCTOS, CATEGORIAS, COMBOS, TIEMPO_PROMEDIO, porId, fotoDe, normalizar, precioUnitario, precioCombo, describir,
  avenaGratis, ahoraCDMX, dentroDeVentana, inicioSemanaUTC } from "./catalogo.js";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PORT = +process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || randomBytes(9).toString("base64url");

/* Base de datos */
const db = new DatabaseSync(process.env.DB_PATH || join(ROOT, "laplace.db"));
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS productos (
  id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, meta TEXT NOT NULL, categoria TEXT NOT NULL,
  precio REAL NOT NULL, emoji TEXT NOT NULL, colores TEXT NOT NULL, disponible INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, modalidad TEXT NOT NULL,
  total REAL NOT NULL, estado TEXT NOT NULL DEFAULT 'nuevo', creado TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS pedido_items (
  pedido_id INTEGER NOT NULL REFERENCES pedidos(id), producto_id INTEGER NOT NULL,
  nombre TEXT NOT NULL, precio REAL NOT NULL, cantidad INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mensajes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, correo TEXT NOT NULL, mensaje TEXT NOT NULL,
  leido INTEGER NOT NULL DEFAULT 0, creado TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS suscripciones (
  correo TEXT PRIMARY KEY, creado TEXT NOT NULL DEFAULT (datetime('now')));
`);
// Migraciones para bases creadas con versiones anteriores
const cols = t => db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name);
const addCol = (t, c, def) => { if (!cols(t).includes(c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
addCol("productos", "imagen", "TEXT");
addCol("pedidos", "token", "TEXT");
addCol("pedido_items", "combo", "TEXT");
addCol("mensajes", "tema", "TEXT");
addCol("mensajes", "fecha", "TEXT");
addCol("mensajes", "personas", "INTEGER");

// El catálogo agrega los productos nuevos; precio y disponibilidad los decide el panel
{
  const EMOJI = { calientes: "☕", frias: "🧊", frappes: "🥤", antojos: "🥐" };
  const catNombre = k => CATEGORIAS.find(c => c.k === k).nombre;
  const ins = db.prepare("INSERT OR IGNORE INTO productos (id,nombre,meta,categoria,precio,emoji,colores,imagen) VALUES (?,?,?,?,?,?,?,?)");
  const upd = db.prepare("UPDATE productos SET nombre = ?, meta = ?, categoria = ?, imagen = ? WHERE id = ?");
  for (const p of PRODUCTOS) {
    ins.run(p.id, p.nombre, p.pres, catNombre(p.cat), p.precio, EMOJI[p.cat], "#f4f2f8,#e9e6f0", fotoDe(p));
    upd.run(p.nombre, p.pres, catNombre(p.cat), fotoDe(p), p.id);
  }
}
const toPublic = r => ({ id: r.id, n: r.nombre, m: r.meta, c: r.categoria, p: r.precio, img: r.imagen, disponible: !!r.disponible });
const ESTADOS = ["nuevo", "preparando", "listo", "entregado", "cancelado"];
const MODOS = ["para llevar", "en el local"];
const TEMAS = { duda: "Una duda", pedido: "Pedido grande", evento: "Evento", sugerencia: "Sugerencia" };

/* Utilidades */
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon",
  ".mp4": "video/mp4", ".vtt": "text/vtt; charset=utf-8" };
// Solo se sirven estos archivos (el servidor vive en una carpeta con otras cosas)
const PUBLICOS = new Set(["/index.html", "/styles.css", "/app.js", "/lapi.js", "/catalogo.js", "/panel.html", "/panel.js"]);
const CARPETAS = /^\/imagenes\/(?:(?:productos|logo|interior|hero|video|novedades|recorrido)\/)?[\w.-]+$/;
const SEC = {
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'"
};
function send(res, code, data, headers = {}) {
  const body = typeof data === "string" || Buffer.isBuffer(data) ? data : JSON.stringify(data);
  res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...SEC, ...headers });
  res.end(body);
}
const fail = (res, code, error) => send(res, code, { error });
async function readJSON(req) {
  let size = 0, chunks = [];
  for await (const c of req) { size += c.length; if (size > 16_384) throw new Error("demasiado grande"); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch { throw new Error("JSON inválido"); }
}
const str = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const isAdmin = req => igual((req.headers.authorization || "").replace(/^Bearer\s+/i, ""), ADMIN_TOKEN);
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Límite sencillo: 10 envíos por minuto por IP
const hits = new Map();
function limited(req) {
  const ip = req.socket.remoteAddress, now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 60_000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 10;
}
setInterval(() => { const now = Date.now(); for (const [ip, a] of hits) if (!a.some(t => now - t < 60_000)) hits.delete(ip); }, 60_000).unref();
const sqlUTC = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ");

/* Rutas de la API */
async function apiRoute(req, res, url) {
  const m = req.method, p = url.pathname;

  if (m === "GET" && p === "/api/menu") {
    const t = ahoraCDMX();
    return send(res, 200, { productos: db.prepare("SELECT * FROM productos ORDER BY id").all().map(toPublic), avenaGratis: avenaGratis(t), hoy: t.fecha });
  }

  if (m === "POST" && p === "/api/pedidos") {
    if (limited(req)) return fail(res, 429, "Demasiados envíos. Espera un minuto e inténtalo de nuevo.");
    const b = await readJSON(req);
    const nombre = str(b.nombre, 60), modalidad = str(b.modalidad, 20);
    if (!nombre) return fail(res, 400, "Escribe tu nombre para continuar.");
    if (!MODOS.includes(modalidad)) return fail(res, 400, "Elige si tu pedido es para llevar o en el local.");
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 30) return fail(res, 400, "Tu pedido está vacío.");
    const get = db.prepare("SELECT * FROM productos WHERE id = ? AND disponible = 1");
    const gratis = avenaGratis();
    const lines = [];
    for (const it of b.items) {
      const cant = Number(it && it.cant);
      if (!Number.isInteger(cant) || cant < 1 || cant > 50) return fail(res, 400, "Revisa las cantidades de tu pedido.");
      if (it.combo !== undefined) {
        const c = Object.hasOwn(COMBOS, it.combo) ? COMBOS[it.combo] : null;
        if (!c) return fail(res, 400, "Ese combo ya no está disponible.");
        if (c.ventana && !dentroDeVentana(c.ventana)) return fail(res, 400, "El 2 × 1 de chai es solo los jueves de 5 a 7 pm.");
        const prods = c.items.map(id => get.get(id));
        if (prods.some(x => !x)) return fail(res, 400, "Uno de los productos del combo ya no está disponible.");
        const nombres = c.pagaUno ? `2 × ${prods[0].nombre}` : prods.map(x => x.nombre).join(" + ");
        lines.push({ id: 0, combo: it.combo, nombre: `Combo ${c.nombre} (${nombres})`, precio: precioCombo(c, id => get.get(id).precio), cant });
        continue;
      }
      const prod = get.get(Number(it.id)), cat = porId(it.id);
      if (!prod || !cat) return fail(res, 400, "Uno de los productos ya no está disponible. Revisa tu pedido.");
      const sel = normalizar(cat, it.sel), det = describir(cat, sel);
      lines.push({ id: prod.id, combo: null, nombre: det ? `${prod.nombre} · ${det}` : prod.nombre, precio: precioUnitario(cat, prod.precio, sel, { avenaGratis: gratis }), cant });
    }
    // El total se calcula aquí, nunca con precios enviados por el navegador
    const total = Math.round(lines.reduce((a, l) => a + l.precio * l.cant, 0) * 100) / 100;
    const token = randomBytes(12).toString("base64url");
    db.exec("BEGIN");
    try {
      const { lastInsertRowid: folio } = db.prepare("INSERT INTO pedidos (nombre, modalidad, total, token) VALUES (?,?,?,?)").run(nombre, modalidad, total, token);
      const ins = db.prepare("INSERT INTO pedido_items (pedido_id, producto_id, nombre, precio, cantidad, combo) VALUES (?,?,?,?,?,?)");
      lines.forEach(l => ins.run(folio, l.id, l.nombre, l.precio, l.cant, l.combo));
      db.exec("COMMIT");
      return send(res, 201, { folio: Number(folio), total, token, estimado: TIEMPO_PROMEDIO });
    } catch (e) { db.exec("ROLLBACK"); throw e; }
  }

  // Estado de un pedido: solo con el token que recibió quien lo hizo
  const sp = p.match(/^\/api\/pedidos\/(\d+)$/);
  if (m === "GET" && sp) {
    const row = db.prepare("SELECT * FROM pedidos WHERE id = ?").get(+sp[1]);
    if (!row || !row.token || !igual(row.token, url.searchParams.get("t") || "")) return fail(res, 404, "No encontramos ese pedido.");
    const items = db.prepare("SELECT nombre, precio, cantidad FROM pedido_items WHERE pedido_id = ?").all(row.id);
    return send(res, 200, { folio: row.id, estado: row.estado, nombre: row.nombre, modalidad: row.modalidad, total: row.total, creado: row.creado, items });
  }

  if (m === "GET" && p === "/api/ranking") {
    const periodo = ["semana", "mes", "siempre"].includes(url.searchParams.get("periodo")) ? url.searchParams.get("periodo") : "semana";
    const desde = periodo === "semana" ? inicioSemanaUTC() : periodo === "mes" ? sqlUTC(Date.now() - 30 * 864e5) : "0000-00-00";
    const rows = db.prepare(`SELECT i.producto_id id, i.combo combo, SUM(i.cantidad) n FROM pedido_items i JOIN pedidos p ON p.id = i.pedido_id
      WHERE p.estado != 'cancelado' AND p.creado >= ? GROUP BY i.producto_id, i.combo`).all(desde);
    const reales = {};
    for (const r of rows) {
      const ids = r.combo && COMBOS[r.combo] ? COMBOS[r.combo].items : [r.id];
      for (const id of ids) if (id) reales[id] = (reales[id] || 0) + r.n;
    }
    const mult = { semana: 1, mes: 4.3, siempre: 26 }[periodo];
    const disp = new Set(db.prepare("SELECT id FROM productos WHERE disponible = 1").all().map(r => r.id));
    const top = PRODUCTOS.filter(x => disp.has(x.id))
      .map(x => ({ id: x.id, pedidos: Math.round(x.base * mult) + (reales[x.id] || 0), tendencia: periodo === "semana" ? x.tend : null }))
      .sort((a, b) => b.pedidos - a.pedidos).slice(0, 10);
    return send(res, 200, { periodo, top, actualizado: new Date().toISOString() });
  }

  if (m === "POST" && p === "/api/mensajes") {
    if (limited(req)) return fail(res, 429, "Demasiados envíos. Espera un minuto e inténtalo de nuevo.");
    const b = await readJSON(req);
    const tema = Object.hasOwn(TEMAS, b.tema) ? b.tema : "duda";
    const nombre = str(b.nombre, 80), correo = str(b.correo, 120), mensaje = str(b.mensaje, 500);
    if (!nombre || !mensaje) return fail(res, 400, "Completa tu nombre y tu mensaje.");
    if (!CORREO.test(correo)) return fail(res, 400, "Revisa tu correo, parece incompleto.");
    if (b.acepta !== true) return fail(res, 400, "Acepta el aviso de privacidad para enviar tu mensaje.");
    let fecha = null, personas = null;
    if (tema === "pedido" || tema === "evento") {
      fecha = str(b.fecha, 10); personas = Number(b.personas);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha < ahoraCDMX().fecha) return fail(res, 400, "Elige una fecha de hoy en adelante.");
      if (!Number.isInteger(personas) || personas < 2 || personas > 300) return fail(res, 400, "¿Para cuántas personas? Escribe un número entre 2 y 300.");
    }
    const { lastInsertRowid: id } = db.prepare("INSERT INTO mensajes (nombre, correo, mensaje, tema, fecha, personas) VALUES (?,?,?,?,?,?)")
      .run(nombre, correo, mensaje, tema, fecha, personas);
    return send(res, 201, { ok: true, folio: "M-" + String(id).padStart(4, "0") });
  }

  if (m === "POST" && p === "/api/suscripciones") {
    if (limited(req)) return fail(res, 429, "Demasiados envíos. Espera un minuto e inténtalo de nuevo.");
    const correo = str((await readJSON(req)).correo, 120).toLowerCase();
    if (!CORREO.test(correo)) return fail(res, 400, "Revisa tu correo, parece incompleto.");
    db.prepare("INSERT OR IGNORE INTO suscripciones (correo) VALUES (?)").run(correo);
    return send(res, 201, { ok: true });
  }

  /* Panel del personal */
  if (p.startsWith("/api/admin/")) {
    if (!isAdmin(req)) return fail(res, 401, "Clave incorrecta.");

    if (m === "GET" && p === "/api/admin/pedidos") {
      const estado = url.searchParams.get("estado");
      const rows = estado && ESTADOS.includes(estado)
        ? db.prepare("SELECT id, nombre, modalidad, total, estado, creado FROM pedidos WHERE estado = ? ORDER BY id DESC LIMIT 200").all(estado)
        : db.prepare("SELECT id, nombre, modalidad, total, estado, creado FROM pedidos WHERE estado NOT IN ('entregado','cancelado') OR creado >= datetime('now','-1 day') ORDER BY id DESC LIMIT 200").all();
      const items = db.prepare("SELECT nombre, precio, cantidad FROM pedido_items WHERE pedido_id = ?");
      const hoy = db.prepare("SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM pedidos WHERE estado != 'cancelado' AND date(creado) = date('now')").get();
      return send(res, 200, { pedidos: rows.map(r => ({ ...r, items: items.all(r.id) })), hoy });
    }
    const pm = p.match(/^\/api\/admin\/pedidos\/(\d+)$/);
    if (m === "PATCH" && pm) {
      const { estado } = await readJSON(req);
      if (!ESTADOS.includes(estado)) return fail(res, 400, "Estado no válido.");
      const r = db.prepare("UPDATE pedidos SET estado = ? WHERE id = ?").run(estado, +pm[1]);
      return r.changes ? send(res, 200, { ok: true }) : fail(res, 404, "Ese pedido no existe.");
    }
    if (m === "GET" && p === "/api/admin/mensajes") {
      const rows = db.prepare("SELECT * FROM mensajes ORDER BY id DESC LIMIT 200").all();
      return send(res, 200, { mensajes: rows.map(r => ({ ...r, tema: TEMAS[r.tema] || null })) });
    }
    const mm = p.match(/^\/api\/admin\/mensajes\/(\d+)$/);
    if (m === "PATCH" && mm) {
      const { leido } = await readJSON(req);
      db.prepare("UPDATE mensajes SET leido = ? WHERE id = ?").run(leido ? 1 : 0, +mm[1]);
      return send(res, 200, { ok: true });
    }
    if (m === "GET" && p === "/api/admin/productos") {
      return send(res, 200, { productos: db.prepare("SELECT * FROM productos ORDER BY categoria, id").all().map(toPublic) });
    }
    const pr = p.match(/^\/api\/admin\/productos\/(\d+)$/);
    if (m === "PATCH" && pr) {
      const b = await readJSON(req);
      const cur = db.prepare("SELECT * FROM productos WHERE id = ?").get(+pr[1]);
      if (!cur) return fail(res, 404, "Ese producto no existe.");
      const precio = b.precio === undefined ? cur.precio : Number(b.precio);
      if (!(precio > 0 && precio < 10_000)) return fail(res, 400, "Precio no válido.");
      const disp = b.disponible === undefined ? cur.disponible : (b.disponible ? 1 : 0);
      db.prepare("UPDATE productos SET precio = ?, disponible = ? WHERE id = ?").run(Math.round(precio * 100) / 100, disp, cur.id);
      return send(res, 200, { ok: true });
    }
  }
  return fail(res, 404, "Ruta no encontrada.");
}

/* Archivos estáticos */
async function staticFile(req, res, url) {
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, "Ruta no válida", { "Content-Type": "text/plain; charset=utf-8" }); }
  if (p === "/") p = "/index.html";
  p = normalize(p).replace(/\\/g, "/");
  const type = TYPES[extname(p).toLowerCase()];
  const ok = PUBLICOS.has(p) || (CARPETAS.test(p) && type);
  if (!ok) return send(res, 404, "No encontrado", { "Content-Type": "text/plain; charset=utf-8" });
  try {
    const data = await readFile(join(ROOT, p));
    const cache = p.startsWith("/imagenes/") ? "public, max-age=86400" : "no-cache";
    // Los videos se piden por partes (Safari no los reproduce sin respuestas 206)
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
    if (r && type.startsWith("video/")) {
      const start = r[1] ? +r[1] : Math.max(0, data.length - +r[2]), end = r[1] && r[2] ? Math.min(+r[2], data.length - 1) : data.length - 1;
      if (start > end || start >= data.length) return send(res, 416, "", { "Content-Range": `bytes */${data.length}` });
      return send(res, 206, data.subarray(start, end + 1), { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${data.length}`, "Accept-Ranges": "bytes", "Cache-Control": cache });
    }
    send(res, 200, data, { "Content-Type": type, "Cache-Control": cache, ...(type.startsWith("video/") ? { "Accept-Ranges": "bytes" } : {}) });
  } catch { send(res, 404, "No encontrado", { "Content-Type": "text/plain; charset=utf-8" }); }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname.startsWith("/api/")) await apiRoute(req, res, url);
    else if (req.method === "GET" || req.method === "HEAD") await staticFile(req, res, url);
    else fail(res, 405, "Método no permitido.");
  } catch (e) {
    const known = e.message === "JSON inválido" || e.message === "demasiado grande";
    if (!known) console.error(e);
    if (!res.headersSent) fail(res, known ? 400 : 500, known ? "No pudimos leer el envío." : "Algo salió mal en el servidor. Inténtalo de nuevo.");
  }
}).listen(PORT, () => {
  console.log(`Cafetería Laplace en http://localhost:${PORT}`);
  console.log(`Panel del personal: http://localhost:${PORT}/panel.html`);
  if (!process.env.ADMIN_TOKEN) console.log(`Clave del panel (temporal, define ADMIN_TOKEN para fijarla): ${ADMIN_TOKEN}`);
});
