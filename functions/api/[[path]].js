// Cafetería Laplace · API para Cloudflare Pages Functions + D1 (SQLite).
// Es la misma API que server.js; la base es D1 (binding DB) y la clave del panel es el secreto ADMIN_TOKEN.
import { PRODUCTOS, COMBOS, TIEMPO_PROMEDIO, porId, normalizar, precioUnitario, precioCombo, describir,
  avenaGratis, ahoraCDMX, dentroDeVentana, inicioSemanaUTC } from "../../catalogo.js";

const ESTADOS = ["nuevo", "preparando", "listo", "entregado", "cancelado"];
const MODOS = ["para llevar", "en el local"];
const TEMAS = { duda: "Una duda", pedido: "Pedido grande", evento: "Evento", sugerencia: "Sugerencia" };
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const json = (code, data) => new Response(JSON.stringify(data), { status: code, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const fail = (code, error) => json(code, { error });
const str = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
const sqlUTC = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
const toPublic = r => ({ id: r.id, n: r.nombre, m: r.meta, c: r.categoria, p: r.precio, img: r.imagen, disponible: !!r.disponible });
function igual(a, b) { // comparación en tiempo constante
  const x = new TextEncoder().encode(String(a)), y = new TextEncoder().encode(String(b));
  if (x.length !== y.length) return false;
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
function token() { const b = crypto.getRandomValues(new Uint8Array(12)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
async function leerJSON(req) {
  const txt = await req.text();
  if (txt.length > 16_384) throw new Error("demasiado grande");
  try { return JSON.parse(txt || "{}"); } catch { throw new Error("JSON inválido"); }
}
// Límite sencillo por instancia: 10 envíos por minuto por IP
const hits = new Map();
function limitado(ip) {
  const now = Date.now(), arr = (hits.get(ip) || []).filter(t => now - t < 60_000);
  arr.push(now); hits.set(ip, arr);
  return arr.length > 10;
}

async function ruta(request, env) {
  const db = env.DB, url = new URL(request.url), m = request.method, p = url.pathname.replace(/\/+$/, "");
  const ip = request.headers.get("CF-Connecting-IP") || "?";
  const all = async (sql, ...a) => (await db.prepare(sql).bind(...a).all()).results;
  const first = (sql, ...a) => db.prepare(sql).bind(...a).first();

  if (m === "GET" && p === "/api/menu") {
    const t = ahoraCDMX();
    return json(200, { productos: (await all("SELECT * FROM productos ORDER BY id")).map(toPublic), avenaGratis: avenaGratis(t), hoy: t.fecha });
  }

  if (m === "POST" && p === "/api/pedidos") {
    if (limitado(ip)) return fail(429, "Demasiados envíos. Espera un minuto e inténtalo de nuevo.");
    const b = await leerJSON(request);
    const nombre = str(b.nombre, 60), modalidad = str(b.modalidad, 20);
    if (!nombre) return fail(400, "Escribe tu nombre para continuar.");
    if (!MODOS.includes(modalidad)) return fail(400, "Elige si tu pedido es para llevar o en el local.");
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 30) return fail(400, "Tu pedido está vacío.");
    const disp = new Map((await all("SELECT * FROM productos WHERE disponible = 1")).map(r => [r.id, r]));
    const get = id => disp.get(Number(id));
    const gratis = avenaGratis();
    const lines = [];
    for (const it of b.items) {
      const cant = Number(it && it.cant);
      if (!Number.isInteger(cant) || cant < 1 || cant > 50) return fail(400, "Revisa las cantidades de tu pedido.");
      if (it.combo !== undefined) {
        const c = Object.hasOwn(COMBOS, it.combo) ? COMBOS[it.combo] : null;
        if (!c) return fail(400, "Ese combo ya no está disponible.");
        if (c.ventana && !dentroDeVentana(c.ventana)) return fail(400, "El 2 × 1 de chai es solo los jueves de 5 a 7 pm.");
        const prods = c.items.map(get);
        if (prods.some(x => !x)) return fail(400, "Uno de los productos del combo ya no está disponible.");
        const nombres = c.pagaUno ? `2 × ${prods[0].nombre}` : prods.map(x => x.nombre).join(" + ");
        lines.push({ id: 0, combo: it.combo, nombre: `Combo ${c.nombre} (${nombres})`, precio: precioCombo(c, id => get(id).precio), cant });
        continue;
      }
      const prod = get(it.id), cat = porId(it.id);
      if (!prod || !cat) return fail(400, "Uno de los productos ya no está disponible. Revisa tu pedido.");
      const sel = normalizar(cat, it.sel), det = describir(cat, sel);
      lines.push({ id: prod.id, combo: null, nombre: det ? `${prod.nombre} · ${det}` : prod.nombre, precio: precioUnitario(cat, prod.precio, sel, { avenaGratis: gratis }), cant });
    }
    // El total se calcula aquí, nunca con precios enviados por el navegador
    const total = Math.round(lines.reduce((a, l) => a + l.precio * l.cant, 0) * 100) / 100;
    const tk = token();
    const ped = await db.prepare("INSERT INTO pedidos (nombre, modalidad, total, token) VALUES (?,?,?,?) RETURNING id").bind(nombre, modalidad, total, tk).first();
    const folio = ped.id;
    const ins = db.prepare("INSERT INTO pedido_items (pedido_id, producto_id, nombre, precio, cantidad, combo) VALUES (?,?,?,?,?,?)");
    await db.batch(lines.map(l => ins.bind(folio, l.id, l.nombre, l.precio, l.cant, l.combo)));
    return json(201, { folio, total, token: tk, estimado: TIEMPO_PROMEDIO });
  }

  // Estado de un pedido: solo con el token que recibió quien lo hizo
  const sp = p.match(/^\/api\/pedidos\/(\d+)$/);
  if (m === "GET" && sp) {
    const row = await first("SELECT * FROM pedidos WHERE id = ?", +sp[1]);
    if (!row || !row.token || !igual(row.token, url.searchParams.get("t") || "")) return fail(404, "No encontramos ese pedido.");
    const items = await all("SELECT nombre, precio, cantidad FROM pedido_items WHERE pedido_id = ?", row.id);
    return json(200, { folio: row.id, estado: row.estado, nombre: row.nombre, modalidad: row.modalidad, total: row.total, creado: row.creado, items });
  }

  if (m === "GET" && p === "/api/ranking") {
    const periodo = ["semana", "mes", "siempre"].includes(url.searchParams.get("periodo")) ? url.searchParams.get("periodo") : "semana";
    const desde = periodo === "semana" ? inicioSemanaUTC() : periodo === "mes" ? sqlUTC(Date.now() - 30 * 864e5) : "0000-00-00";
    const rows = await all(`SELECT i.producto_id id, i.combo combo, SUM(i.cantidad) n FROM pedido_items i JOIN pedidos p ON p.id = i.pedido_id
      WHERE p.estado != 'cancelado' AND p.creado >= ? GROUP BY i.producto_id, i.combo`, desde);
    const reales = {};
    for (const r of rows) {
      const ids = r.combo && COMBOS[r.combo] ? COMBOS[r.combo].items : [r.id];
      for (const id of ids) if (id) reales[id] = (reales[id] || 0) + r.n;
    }
    const mult = { semana: 1, mes: 4.3, siempre: 26 }[periodo];
    const disp = new Set((await all("SELECT id FROM productos WHERE disponible = 1")).map(r => r.id));
    const top = PRODUCTOS.filter(x => disp.has(x.id))
      .map(x => ({ id: x.id, pedidos: Math.round(x.base * mult) + (reales[x.id] || 0), tendencia: periodo === "semana" ? x.tend : null }))
      .sort((a, b) => b.pedidos - a.pedidos).slice(0, 10);
    return json(200, { periodo, top, actualizado: new Date().toISOString() });
  }

  if (m === "POST" && p === "/api/mensajes") {
    if (limitado(ip)) return fail(429, "Demasiados envíos. Espera un minuto e inténtalo de nuevo.");
    const b = await leerJSON(request);
    const tema = Object.hasOwn(TEMAS, b.tema) ? b.tema : "duda";
    const nombre = str(b.nombre, 80), correo = str(b.correo, 120), mensaje = str(b.mensaje, 500);
    if (!nombre || !mensaje) return fail(400, "Completa tu nombre y tu mensaje.");
    if (!CORREO.test(correo)) return fail(400, "Revisa tu correo, parece incompleto.");
    if (b.acepta !== true) return fail(400, "Acepta el aviso de privacidad para enviar tu mensaje.");
    let fecha = null, personas = null;
    if (tema === "pedido" || tema === "evento") {
      fecha = str(b.fecha, 10); personas = Number(b.personas);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha < ahoraCDMX().fecha) return fail(400, "Elige una fecha de hoy en adelante.");
      if (!Number.isInteger(personas) || personas < 2 || personas > 300) return fail(400, "¿Para cuántas personas? Escribe un número entre 2 y 300.");
    }
    const r = await db.prepare("INSERT INTO mensajes (nombre, correo, mensaje, tema, fecha, personas) VALUES (?,?,?,?,?,?) RETURNING id")
      .bind(nombre, correo, mensaje, tema, fecha, personas).first();
    return json(201, { ok: true, folio: "M-" + String(r.id).padStart(4, "0") });
  }

  if (m === "POST" && p === "/api/suscripciones") {
    if (limitado(ip)) return fail(429, "Demasiados envíos. Espera un minuto e inténtalo de nuevo.");
    const correo = str((await leerJSON(request)).correo, 120).toLowerCase();
    if (!CORREO.test(correo)) return fail(400, "Revisa tu correo, parece incompleto.");
    await db.prepare("INSERT OR IGNORE INTO suscripciones (correo) VALUES (?)").bind(correo).run();
    return json(201, { ok: true });
  }

  /* Panel del personal */
  if (p.startsWith("/api/admin/")) {
    const dado = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!env.ADMIN_TOKEN || !igual(dado, env.ADMIN_TOKEN)) return fail(401, "Clave incorrecta.");

    if (m === "GET" && p === "/api/admin/pedidos") {
      const estado = url.searchParams.get("estado");
      const rows = estado && ESTADOS.includes(estado)
        ? await all("SELECT id, nombre, modalidad, total, estado, creado FROM pedidos WHERE estado = ? ORDER BY id DESC LIMIT 200", estado)
        : await all("SELECT id, nombre, modalidad, total, estado, creado FROM pedidos WHERE estado NOT IN ('entregado','cancelado') OR creado >= datetime('now','-1 day') ORDER BY id DESC LIMIT 200");
      const items = rows.length ? await all(`SELECT pedido_id, nombre, precio, cantidad FROM pedido_items WHERE pedido_id IN (${rows.map(() => "?").join(",")})`, ...rows.map(r => r.id)) : [];
      const hoy = await first("SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM pedidos WHERE estado != 'cancelado' AND date(creado) = date('now')");
      return json(200, { pedidos: rows.map(r => ({ ...r, items: items.filter(i => i.pedido_id === r.id).map(({ nombre, precio, cantidad }) => ({ nombre, precio, cantidad })) })), hoy });
    }
    const pm = p.match(/^\/api\/admin\/pedidos\/(\d+)$/);
    if (m === "PATCH" && pm) {
      const { estado } = await leerJSON(request);
      if (!ESTADOS.includes(estado)) return fail(400, "Estado no válido.");
      const r = await db.prepare("UPDATE pedidos SET estado = ? WHERE id = ?").bind(estado, +pm[1]).run();
      return r.meta.changes ? json(200, { ok: true }) : fail(404, "Ese pedido no existe.");
    }
    if (m === "GET" && p === "/api/admin/mensajes") {
      const rows = await all("SELECT * FROM mensajes ORDER BY id DESC LIMIT 200");
      return json(200, { mensajes: rows.map(r => ({ ...r, tema: TEMAS[r.tema] || null })) });
    }
    const mm = p.match(/^\/api\/admin\/mensajes\/(\d+)$/);
    if (m === "PATCH" && mm) {
      const { leido } = await leerJSON(request);
      await db.prepare("UPDATE mensajes SET leido = ? WHERE id = ?").bind(leido ? 1 : 0, +mm[1]).run();
      return json(200, { ok: true });
    }
    if (m === "GET" && p === "/api/admin/productos") {
      return json(200, { productos: (await all("SELECT * FROM productos ORDER BY categoria, id")).map(toPublic) });
    }
    const pr = p.match(/^\/api\/admin\/productos\/(\d+)$/);
    if (m === "PATCH" && pr) {
      const b = await leerJSON(request);
      const cur = await first("SELECT * FROM productos WHERE id = ?", +pr[1]);
      if (!cur) return fail(404, "Ese producto no existe.");
      const precio = b.precio === undefined ? cur.precio : Number(b.precio);
      if (!(precio > 0 && precio < 10_000)) return fail(400, "Precio no válido.");
      const disp = b.disponible === undefined ? cur.disponible : (b.disponible ? 1 : 0);
      await db.prepare("UPDATE productos SET precio = ?, disponible = ? WHERE id = ?").bind(Math.round(precio * 100) / 100, disp, cur.id).run();
      return json(200, { ok: true });
    }
  }
  return fail(404, "Ruta no encontrada.");
}

export async function onRequest({ request, env }) {
  try { return await ruta(request, env); }
  catch (e) {
    const conocido = e.message === "JSON inválido" || e.message === "demasiado grande";
    if (!conocido) console.error(e);
    return fail(conocido ? 400 : 500, conocido ? "No pudimos leer el envío." : "Algo salió mal en el servidor. Inténtalo de nuevo.");
  }
}
