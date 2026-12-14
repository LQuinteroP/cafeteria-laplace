// Cafetería Laplace · API para Netlify (Functions + Netlify Blobs).
// Es la misma API que server.js, pero guarda los datos en Netlify Blobs en lugar de SQLite.
// La clave del panel se define en Netlify como variable de entorno ADMIN_TOKEN.
import { getStore } from "@netlify/blobs";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { PRODUCTOS, CATEGORIAS, COMBOS, TIEMPO_PROMEDIO, porId, fotoDe, normalizar, precioUnitario, precioCombo, describir,
  avenaGratis, ahoraCDMX, dentroDeVentana, inicioSemanaUTC } from "../../catalogo.js";

export const config = { path: "/api/*" };

const ESTADOS = ["nuevo", "preparando", "listo", "entregado", "cancelado"];
const MODOS = ["para llevar", "en el local"];
const TEMAS = { duda: "Una duda", pedido: "Pedido grande", evento: "Evento", sugerencia: "Sugerencia" };
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EMOJI = { calientes: "☕", frias: "🧊", frappes: "🥤", antojos: "🥐" };
const catNombre = k => CATEGORIAS.find(c => c.k === k).nombre;

const db = () => getStore({ name: "laplace", consistency: "strong" });
const sqlUTC = ms => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
const str = (v, max) => typeof v === "string" ? v.trim().slice(0, max) : "";
const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const pad = n => String(n).padStart(8, "0");

const json = (code, data) => new Response(JSON.stringify(data), { status: code, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
const fail = (code, error) => json(code, { error });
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

// Contador atómico (escritura condicional con ETag) para folios
async function siguiente(store, nombre) {
  const key = "seq/" + nombre;
  for (let intento = 0; intento < 8; intento++) {
    const cur = await store.getWithMetadata(key, { type: "json" });
    const n = (cur?.data ?? 0) + 1;
    const r = cur ? await store.setJSON(key, n, { onlyIfMatch: cur.etag }) : await store.setJSON(key, n, { onlyIfNew: true });
    if (r?.modified !== false) return n;
  }
  throw new Error("No se pudo asignar folio");
}

// Productos = catálogo + lo que el panel cambió (precio y disponibilidad)
async function productos(store) {
  const cambios = (await store.get("productos", { type: "json" })) || {};
  return PRODUCTOS.map(p => {
    const c = cambios[p.id] || {};
    return { id: p.id, nombre: p.nombre, meta: p.pres, categoria: catNombre(p.cat), precio: c.precio ?? p.precio, emoji: EMOJI[p.cat],
      imagen: fotoDe(p), disponible: c.disponible ?? true };
  });
}
const toPublic = r => ({ id: r.id, n: r.nombre, m: r.meta, c: r.categoria, p: r.precio, img: r.imagen, disponible: !!r.disponible });

async function listar(store, prefijo, limite = 200) {
  const { blobs } = await store.list({ prefix: prefijo });
  const claves = blobs.map(b => b.key).sort().reverse().slice(0, limite);
  return (await Promise.all(claves.map(k => store.get(k, { type: "json" })))).filter(Boolean);
}

async function ruta(req, context) {
  const url = new URL(req.url), m = req.method, p = url.pathname.replace(/\/+$/, "");
  const store = db();
  const ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || "?";

  if (m === "GET" && p === "/api/menu") {
    const t = ahoraCDMX();
    return json(200, { productos: (await productos(store)).map(toPublic), avenaGratis: avenaGratis(t), hoy: t.fecha });
  }

  if (m === "POST" && p === "/api/pedidos") {
    if (limitado(ip)) return fail(429, "Demasiados envíos. Espera un minuto e inténtalo de nuevo.");
    const b = await leerJSON(req);
    const nombre = str(b.nombre, 60), modalidad = str(b.modalidad, 20);
    if (!nombre) return fail(400, "Escribe tu nombre para continuar.");
    if (!MODOS.includes(modalidad)) return fail(400, "Elige si tu pedido es para llevar o en el local.");
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 30) return fail(400, "Tu pedido está vacío.");
    const prods = new Map((await productos(store)).filter(x => x.disponible).map(x => [x.id, x]));
    const get = id => prods.get(Number(id));
    const gratis = avenaGratis();
    const lines = [];
    for (const it of b.items) {
      const cant = Number(it && it.cant);
      if (!Number.isInteger(cant) || cant < 1 || cant > 50) return fail(400, "Revisa las cantidades de tu pedido.");
      if (it.combo !== undefined) {
        const c = Object.hasOwn(COMBOS, it.combo) ? COMBOS[it.combo] : null;
        if (!c) return fail(400, "Ese combo ya no está disponible.");
        if (c.ventana && !dentroDeVentana(c.ventana)) return fail(400, "El 2 × 1 de chai es solo los jueves de 5 a 7 pm.");
        const ps = c.items.map(get);
        if (ps.some(x => !x)) return fail(400, "Uno de los productos del combo ya no está disponible.");
        const nombres = c.pagaUno ? `2 × ${ps[0].nombre}` : ps.map(x => x.nombre).join(" + ");
        lines.push({ id: 0, combo: it.combo, nombre: `Combo ${c.nombre} (${nombres})`, precio: precioCombo(c, id => get(id).precio), cantidad: cant });
        continue;
      }
      const prod = get(it.id), cat = porId(it.id);
      if (!prod || !cat) return fail(400, "Uno de los productos ya no está disponible. Revisa tu pedido.");
      const sel = normalizar(cat, it.sel), det = describir(cat, sel);
      lines.push({ id: prod.id, combo: null, nombre: det ? `${prod.nombre} · ${det}` : prod.nombre, precio: precioUnitario(cat, prod.precio, sel, { avenaGratis: gratis }), cantidad: cant });
    }
    // El total se calcula aquí, nunca con precios enviados por el navegador
    const total = Math.round(lines.reduce((a, l) => a + l.precio * l.cantidad, 0) * 100) / 100;
    const token = randomBytes(12).toString("base64url");
    const folio = await siguiente(store, "pedidos");
    await store.setJSON("p/" + pad(folio), { id: folio, nombre, modalidad, total, token, estado: "nuevo", creado: sqlUTC(Date.now()), items: lines });
    return json(201, { folio, total, token, estimado: TIEMPO_PROMEDIO });
  }

  // Estado de un pedido: solo con el token que recibió quien lo hizo
  const sp = p.match(/^\/api\/pedidos\/(\d+)$/);
  if (m === "GET" && sp) {
    const row = await store.get("p/" + pad(+sp[1]), { type: "json" });
    if (!row || !row.token || !igual(row.token, url.searchParams.get("t") || "")) return fail(404, "No encontramos ese pedido.");
    const items = row.items.map(({ nombre, precio, cantidad }) => ({ nombre, precio, cantidad }));
    return json(200, { folio: row.id, estado: row.estado, nombre: row.nombre, modalidad: row.modalidad, total: row.total, creado: row.creado, items });
  }

  if (m === "GET" && p === "/api/ranking") {
    const periodo = ["semana", "mes", "siempre"].includes(url.searchParams.get("periodo")) ? url.searchParams.get("periodo") : "semana";
    const desde = periodo === "semana" ? inicioSemanaUTC() : periodo === "mes" ? sqlUTC(Date.now() - 30 * 864e5) : "0000-00-00";
    const reales = {};
    for (const ped of await listar(store, "p/", 2000)) {
      if (ped.estado === "cancelado" || ped.creado < desde) continue;
      for (const i of ped.items) {
        const ids = i.combo && COMBOS[i.combo] ? COMBOS[i.combo].items : [i.id];
        for (const id of ids) if (id) reales[id] = (reales[id] || 0) + i.cantidad;
      }
    }
    const mult = { semana: 1, mes: 4.3, siempre: 26 }[periodo];
    const disp = new Set((await productos(store)).filter(x => x.disponible).map(x => x.id));
    const top = PRODUCTOS.filter(x => disp.has(x.id))
      .map(x => ({ id: x.id, pedidos: Math.round(x.base * mult) + (reales[x.id] || 0), tendencia: periodo === "semana" ? x.tend : null }))
      .sort((a, b) => b.pedidos - a.pedidos).slice(0, 10);
    return json(200, { periodo, top, actualizado: new Date().toISOString() });
  }

  if (m === "POST" && p === "/api/mensajes") {
    if (limitado(ip)) return fail(429, "Demasiados envíos. Espera un minuto e inténtalo de nuevo.");
    const b = await leerJSON(req);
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
    const id = await siguiente(store, "mensajes");
    await store.setJSON("m/" + pad(id), { id, nombre, correo, mensaje, tema, fecha, personas, leido: 0, creado: sqlUTC(Date.now()) });
    return json(201, { ok: true, folio: "M-" + String(id).padStart(4, "0") });
  }

  if (m === "POST" && p === "/api/suscripciones") {
    if (limitado(ip)) return fail(429, "Demasiados envíos. Espera un minuto e inténtalo de nuevo.");
    const correo = str((await leerJSON(req)).correo, 120).toLowerCase();
    if (!CORREO.test(correo)) return fail(400, "Revisa tu correo, parece incompleto.");
    await store.setJSON("s/" + correo, { correo, creado: sqlUTC(Date.now()) }, { onlyIfNew: true });
    return json(201, { ok: true });
  }

  /* Panel del personal */
  if (p.startsWith("/api/admin/")) {
    const ADMIN = process.env.ADMIN_TOKEN;
    const dado = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!ADMIN || !igual(dado, ADMIN)) return fail(401, "Clave incorrecta.");

    if (m === "GET" && p === "/api/admin/pedidos") {
      const estado = url.searchParams.get("estado"), ayer = sqlUTC(Date.now() - 864e5), hoyF = sqlUTC(Date.now()).slice(0, 10);
      const todos = await listar(store, "p/", 2000);
      const filas = (estado && ESTADOS.includes(estado) ? todos.filter(r => r.estado === estado)
        : todos.filter(r => !["entregado", "cancelado"].includes(r.estado) || r.creado >= ayer)).slice(0, 200);
      const deHoy = todos.filter(r => r.estado !== "cancelado" && r.creado.slice(0, 10) === hoyF);
      return json(200, {
        pedidos: filas.map(({ id, nombre, modalidad, total, estado, creado, items }) => ({ id, nombre, modalidad, total, estado, creado, items: items.map(({ nombre, precio, cantidad }) => ({ nombre, precio, cantidad })) })),
        hoy: { n: deHoy.length, t: deHoy.reduce((a, r) => a + r.total, 0) }
      });
    }
    const pm = p.match(/^\/api\/admin\/pedidos\/(\d+)$/);
    if (m === "PATCH" && pm) {
      const { estado } = await leerJSON(req);
      if (!ESTADOS.includes(estado)) return fail(400, "Estado no válido.");
      const key = "p/" + pad(+pm[1]), row = await store.get(key, { type: "json" });
      if (!row) return fail(404, "Ese pedido no existe.");
      await store.setJSON(key, { ...row, estado });
      return json(200, { ok: true });
    }
    if (m === "GET" && p === "/api/admin/mensajes") {
      const rows = await listar(store, "m/", 200);
      return json(200, { mensajes: rows.map(r => ({ ...r, tema: TEMAS[r.tema] || null })) });
    }
    const mm = p.match(/^\/api\/admin\/mensajes\/(\d+)$/);
    if (m === "PATCH" && mm) {
      const { leido } = await leerJSON(req);
      const key = "m/" + pad(+mm[1]), row = await store.get(key, { type: "json" });
      if (row) await store.setJSON(key, { ...row, leido: leido ? 1 : 0 });
      return json(200, { ok: true });
    }
    if (m === "GET" && p === "/api/admin/productos") {
      const ps = (await productos(store)).sort((a, b) => a.categoria.localeCompare(b.categoria) || a.id - b.id);
      return json(200, { productos: ps.map(toPublic) });
    }
    const pr = p.match(/^\/api\/admin\/productos\/(\d+)$/);
    if (m === "PATCH" && pr) {
      const b = await leerJSON(req);
      const cur = (await productos(store)).find(x => x.id === +pr[1]);
      if (!cur) return fail(404, "Ese producto no existe.");
      const precio = b.precio === undefined ? cur.precio : Number(b.precio);
      if (!(precio > 0 && precio < 10_000)) return fail(400, "Precio no válido.");
      const disponible = b.disponible === undefined ? cur.disponible : !!b.disponible;
      const cambios = (await store.get("productos", { type: "json" })) || {};
      cambios[cur.id] = { precio: Math.round(precio * 100) / 100, disponible };
      await store.setJSON("productos", cambios);
      return json(200, { ok: true });
    }
  }
  return fail(404, "Ruta no encontrada.");
}

export default async (req, context) => {
  try { return await ruta(req, context); }
  catch (e) {
    const conocido = e.message === "JSON inválido" || e.message === "demasiado grande";
    if (!conocido) console.error(e);
    return fail(conocido ? 400 : 500, conocido ? "No pudimos leer el envío." : "Algo salió mal en el servidor. Inténtalo de nuevo.");
  }
};
