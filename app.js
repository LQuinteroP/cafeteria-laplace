// Cafetería Laplace · sitio v2
import * as C from "./catalogo.js";
import { iniciarLapi } from "./lapi.js";

// Enlaces de redes: pega aquí los reales (si quedan vacíos, el botón lleva al formulario)
const REDES = { whatsapp: "", instagram: "", facebook: "", tiktok: "" };

/* Utilidades */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dinero = n => "$" + (Math.round(n * 100) / 100).toLocaleString("es-MX", { minimumFractionDigits: Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2, maximumFractionDigits: 2 });
const pad2 = n => String(n).padStart(2, "0");
const folioTxt = n => "#" + String(n).padStart(4, "0");
const minseg = s => `${Math.floor(s / 60)}:${pad2(Math.floor(s % 60))}`;
const reducido = () => document.documentElement.classList.contains("a11y-quieto") || matchMedia("(prefers-reduced-motion: reduce)").matches;
const store = {
  get(k, def) { try { const v = localStorage.getItem("laplace-" + k); return v == null ? def : JSON.parse(v); } catch { return def; } },
  set(k, v) { try { localStorage.setItem("laplace-" + k, JSON.stringify(v)); } catch {} }
};
const bus = new EventTarget();
const emitir = (t, d) => bus.dispatchEvent(new CustomEvent(t, { detail: d }));
const escuchar = (t, fn) => bus.addEventListener(t, e => fn(e.detail));
const esMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const icono = (id, extra = "") => `<svg class="ic"${extra}><use href="#${id}"/></svg>`;

async function api(ruta, cuerpo) {
  let r;
  try { r = await fetch(ruta, cuerpo === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) }); }
  catch { throw new Error("No pudimos conectar con la cafetería. Revisa tu conexión e inténtalo de nuevo."); }
  let datos = {};
  try { datos = await r.json(); } catch {}
  if (!r.ok) throw new Error(datos.error || "Algo salió mal. Inténtalo de nuevo.");
  return datos;
}

/* Menú y precios (el servidor manda; el catálogo es el respaldo) */
const menu = { precios: new Map(C.PRODUCTOS.map(p => [p.id, p.precio])), disponibles: new Set(C.PRODUCTOS.map(p => p.id)), avenaGratis: C.avenaGratis() };
const precioBase = id => menu.precios.get(+id) ?? C.porId(id)?.precio ?? 0;
const disponible = id => menu.disponibles.has(+id);
const comboPrecio = k => C.precioCombo(C.COMBOS[k], precioBase);
const comboAhorro = k => C.COMBOS[k].items.reduce((a, id) => a + precioBase(id), 0) - comboPrecio(k);
const slugDe = p => C.categoria(p.cat).slug;
async function cargarMenu() {
  try {
    const d = await api("/api/menu");
    menu.precios = new Map(d.productos.map(p => [p.id, p.p]));
    menu.disponibles = new Set(d.productos.filter(p => p.disponible).map(p => p.id));
    menu.avenaGratis = !!d.avenaGratis;
    emitir("menu");
  } catch { /* sin servidor: se quedan los precios del catálogo */ }
}

/* Preferencias del cliente */
const prefs = Object.assign({ nombre: "", modalidad: "para llevar" }, store.get("prefs", {}));
const guardarPrefs = () => store.set("prefs", prefs);

/* Pedido */
const carrito = { lineas: store.get("carrito", []).filter(l => l && Number.isInteger(l.cant) && l.cant > 0 && (l.combo ? C.COMBOS[l.combo] : C.porId(l.id))) };
let editar = null;          // { idx, id } cuando se edita una línea desde "Mi pedido"
let pedidoActual = store.get("pedido", null);
if (pedidoActual && (Date.now() - pedidoActual.creado > 4 * 3600e3 || !pedidoActual.token)) pedidoActual = null;

function infoLinea(l) {
  if (l.combo) {
    const c = C.COMBOS[l.combo], ps = c.items.map(C.porId);
    return { nombre: "Combo " + c.nombre, detalle: c.pagaUno ? "2 × " + ps[0].nombre : ps.map(p => p.nombre).join(" + "), foto: C.fotoDe(ps[0]),
      unit: comboPrecio(l.combo), ok: c.items.every(disponible), corto: c.nombre };
  }
  const p = C.porId(l.id), sel = C.normalizar(p, l.sel);
  const tam = sel.tam ? C.opcionesDe(p).tamanos.find(t => t.k === sel.tam).n : (sel.porcion ? C.PORCIONES.find(x => x.k === sel.porcion).n : "");
  return { nombre: p.nombre, detalle: C.describir(p, sel) || p.pres, foto: C.fotoDe(p), unit: C.precioUnitario(p, precioBase(p.id), sel, { avenaGratis: menu.avenaGratis }),
    ok: disponible(p.id), p, sel, corto: [p.nombre, tam].filter(Boolean).join(" · ") };
}
const clave = l => l.combo ? "c:" + l.combo : "p:" + l.id + ":" + JSON.stringify(C.normalizar(C.porId(l.id), l.sel));
const cuenta = () => carrito.lineas.reduce((a, l) => a + l.cant, 0);
const total = () => carrito.lineas.reduce((a, l) => a + infoLinea(l).unit * l.cant, 0);
function guardarCarrito() { store.set("carrito", carrito.lineas); emitir("carrito"); }

function agregar(item, { aviso = true } = {}) {
  let l;
  if (item.combo) {
    const c = C.COMBOS[item.combo];
    if (!c || !c.items.every(disponible)) { avisar({ titulo: "Ese combo no está disponible hoy", icono: "i-cerrar" }); return false; }
    l = { combo: item.combo, cant: item.cant || 1 };
  } else {
    const p = C.porId(item.id);
    if (!p) return false;
    if (!disponible(p.id)) { avisar({ titulo: `${p.nombre} se agotó por hoy`, texto: "Prueba con otro del menú.", icono: "i-cerrar" }); return false; }
    l = { id: p.id, sel: C.normalizar(p, item.sel || C.seleccionInicial(p)), cant: item.cant || 1 };
  }
  const k = clave(l), ya = carrito.lineas.find(x => clave(x) === k);
  if (ya) ya.cant = Math.min(50, ya.cant + l.cant); else carrito.lineas.push(l);
  guardarCarrito();
  $$("[data-contador]").forEach(c => { c.classList.remove("salta"); void c.offsetWidth; c.classList.add("salta"); });
  if (aviso) { const i = infoLinea(l); avisar({ titulo: "Agregado a tu pedido", texto: `${i.corto} · ${dinero(i.unit * l.cant)}`, accion: { txt: "Ver pedido", fn: abrirCarrito } }); }
  return true;
}
function quitarLinea(idx) {
  const [l] = carrito.lineas.splice(idx, 1);
  if (!l) return;
  guardarCarrito();
  const i = infoLinea(l);
  avisar({ titulo: "Se quitó de tu pedido", texto: `${i.corto} · ${dinero(i.unit * l.cant)}`, icono: "i-menos", dur: 6000,
    accion: { txt: "Deshacer", fn: () => { carrito.lineas.splice(Math.min(idx, carrito.lineas.length), 0, l); guardarCarrito(); } } });
}
function cambiarCant(idx, d) {
  const l = carrito.lineas[idx];
  if (!l) return;
  if (l.cant + d < 1) return quitarLinea(idx);
  l.cant = Math.min(50, l.cant + d);
  guardarCarrito();
}
async function enviarPedido({ nombre, modalidad }) {
  const items = carrito.lineas.map(l => l.combo ? { combo: l.combo, cant: l.cant } : { id: l.id, sel: l.sel, cant: l.cant });
  const r = await api("/api/pedidos", { nombre, modalidad, items });
  const resumen = carrito.lineas.map(l => { const i = infoLinea(l); return { txt: `${l.cant} × ${i.nombre}`, monto: i.unit * l.cant, corto: i.p ? i.p.nombre : i.corto }; });
  pedidoActual = { folio: r.folio, token: r.token, total: r.total, nombre, modalidad, estimado: r.estimado || C.TIEMPO_PROMEDIO, estado: "nuevo", creado: Date.now(), resumen };
  store.set("pedido", pedidoActual);
  prefs.nombre = nombre; prefs.modalidad = modalidad; guardarPrefs();
  carrito.lineas = []; guardarCarrito();
  emitir("pedido", pedidoActual);
  vigilarPedido();
  pintarTop5();
  return pedidoActual;
}
let vigia = 0;
function vigilarPedido() {
  clearInterval(vigia);
  if (!pedidoActual || ["entregado", "cancelado"].includes(pedidoActual.estado)) return;
  const revisar = async () => {
    if (!pedidoActual) return clearInterval(vigia);
    try {
      const d = await api(`/api/pedidos/${pedidoActual.folio}?t=${encodeURIComponent(pedidoActual.token)}`);
      if (d.estado !== pedidoActual.estado) {
        const antes = pedidoActual.estado;
        pedidoActual.estado = d.estado; store.set("pedido", pedidoActual);
        emitir("pedido-estado", { antes, ahora: d.estado, pedido: pedidoActual });
      }
      if (["entregado", "cancelado"].includes(d.estado)) clearInterval(vigia);
    } catch (e) { if (/encontramos/.test(e.message)) { clearInterval(vigia); pedidoActual = null; store.set("pedido", null); } }
  };
  revisar();
  vigia = setInterval(revisar, 8000);
}
escuchar("pedido-estado", ({ ahora, pedido }) => {
  if (cajon.open && modoCajon === "confirmado") pintarCajon();
  if (ahora === "listo") avisar({ titulo: `¡Listo, ${pedido.nombre}!`, texto: `Tu pedido ${folioTxt(pedido.folio)} te espera en la barra.`, dur: 12000, accion: { txt: "Ver pedido", fn: abrirConfirmacion } });
  if (ahora === "preparando" && !(cajon.open && modoCajon === "confirmado")) avisar({ titulo: "Estamos preparando tu pedido", texto: `Folio ${folioTxt(pedido.folio)} · listo en unos minutos.`, icono: "i-reloj" });
});

/* Avisos */
// Con una ventana abierta (Mi pedido, búsqueda…) los avisos viven dentro de ella para poder tocarlos
function moverAvisos() {
  const cont = $("#avisos"), destino = [...document.querySelectorAll("dialog[open]")].pop() || document.body;
  if (cont.parentElement !== destino) destino.append(cont);
}
function avisar({ titulo, texto = "", accion, dur = 4500, icono: ic = "i-check" }) {
  moverAvisos();
  const cont = $("#avisos"), el = document.createElement("div");
  el.className = "aviso";
  el.innerHTML = `<span class="aviso-ic">${icono(ic)}</span><p><b>${esc(titulo)}</b>${texto ? `<small>${esc(texto)}</small>` : ""}</p>${accion ? `<button class="acc" type="button">${esc(accion.txt)}</button>` : ""}<span class="tiempo" style="--dur:${dur}ms"></span>`;
  let restante = dur, inicio = 0, t = 0, pausado = true;
  const cerrar = () => { clearTimeout(t); el.classList.add("sale"); setTimeout(() => el.remove(), 260); };
  const correr = () => { if (!pausado) return; pausado = false; inicio = Date.now(); t = setTimeout(cerrar, restante); };
  const pausar = () => { if (pausado) return; pausado = true; clearTimeout(t); restante -= Date.now() - inicio; };
  el.addEventListener("mouseenter", pausar); el.addEventListener("mouseleave", () => { if (!el.contains(document.activeElement)) correr(); });
  el.addEventListener("focusin", pausar); el.addEventListener("focusout", e => { if (!el.contains(e.relatedTarget)) correr(); });
  if (accion) el.querySelector(".acc").addEventListener("click", () => { cerrar(); accion.fn(); });
  cont.append(el);
  while (cont.children.length > 3) cont.firstElementChild.remove();
  correr();
  return cerrar;
}

/* Diálogos */
function abrirDialogo(d) { if (!d.open) d.showModal(); }
$$("dialog").forEach(d => {
  d.addEventListener("close", () => setTimeout(moverAvisos));
  d.addEventListener("click", e => {
    if (e.target.closest("[data-cerrar]")) return d.close();
    if (e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  });
});

/* Contadores del pedido */
function pintarContadores() {
  const n = cuenta();
  $$("[data-contador]").forEach(c => { c.textContent = n; c.hidden = !n; });
  $$("[data-contador-pag]").forEach(c => { c.textContent = n; c.hidden = !n; });
  $$("[data-carrito]").forEach(b => b.setAttribute("aria-label", n ? `Mi pedido, ${n} ${n === 1 ? "producto" : "productos"}` : "Mi pedido"));
}
escuchar("carrito", () => { pintarContadores(); if (cajon.open && modoCajon === "carrito") pintarCajon(); });

/* Mi pedido (cajón) */
const cajon = $("#cajon");
let modoCajon = "carrito";
function abrirCarrito() {
  modoCajon = !cuenta() && pedidoActual && !["entregado", "cancelado"].includes(pedidoActual.estado) ? "confirmado" : "carrito";
  pintarCajon(); abrirDialogo(cajon);
}
function abrirConfirmacion() { if (!pedidoActual) return abrirCarrito(); modoCajon = "confirmado"; pintarCajon(); abrirDialogo(cajon); }
function pintarCajon() {
  const cuerpo = $("#cajonCuerpo"), pie = $("#cajonPie");
  if (modoCajon === "confirmado" && pedidoActual) return pintarConfirmado(cuerpo, pie);
  $("#cajonSobre").textContent = "Tu pedido";
  $("#cajonTitulo").textContent = "Mi pedido";
  const n = cuenta();
  const enCurso = pedidoActual && !["entregado", "cancelado"].includes(pedidoActual.estado)
    ? `<button class="btn-secundario-osc" type="button" data-ver-pedido>Ver tu pedido ${folioTxt(pedidoActual.folio)} en curso</button>` : "";
  if (!n) {
    $("#cajonSub").textContent = "";
    cuerpo.innerHTML = `<div class="vacio"><span class="vacio-ic">${icono("i-bolsa")}</span><h3>Tu pedido está vacío</h3><p>Elige algo del menú y lo preparamos al momento. Sin app ni registro.</p>
      <div class="fila-botones"><a class="btn btn-primario btn-m" href="#/menu" data-cerrar-cajon>Ver el menú</a><button class="btn btn-borde-claro btn-m" type="button" data-ranking>Lo más pedido</button></div></div>${enCurso}`;
    pie.innerHTML = "";
    return;
  }
  $("#cajonSub").textContent = `${n} ${n === 1 ? "producto" : "productos"} · Recoges en barra`;
  const lineas = carrito.lineas.map((l, i) => {
    const x = infoLinea(l);
    return `<article class="linea" data-i="${i}"><img src="${x.foto}" alt="" width="64" height="64" loading="lazy">
      <p class="nom"><b>${esc(x.nombre)}</b><small>${esc(x.detalle)}${x.ok ? "" : " · Se agotó, quítalo para continuar"}</small></p><span class="pr">${dinero(x.unit * l.cant)}</span>
      <div class="acc"><div class="pasador pasador--sm" role="group" aria-label="Cantidad de ${esc(x.nombre)}"><button type="button" data-menos aria-label="Uno menos">${icono("i-menos")}</button><output aria-live="polite">${l.cant}</output><button type="button" data-mas aria-label="Uno más">${icono("i-mas")}</button></div>
      ${l.combo ? `<button class="btn-editar" type="button" data-quitar>Quitar</button>` : `<button class="btn-editar" type="button" data-editar>Editar</button>`}</div></article>`;
  }).join("");
  const ya = new Set(carrito.lineas.filter(l => l.id).map(l => l.id));
  const sug = [6, 5, 24, 4, 23].filter(id => !ya.has(id) && disponible(id)).slice(0, 2);
  const est = C.estadoLocal();
  cuerpo.innerHTML = lineas
    + (sug.length ? `<section class="cajon-seccion"><span class="sobre-sm">¿Algo para acompañar?</span><div class="acompanar">${sug.map(id => { const p = C.porId(id); return `<div class="mini"><img src="${C.fotoDe(p)}" alt="" width="40" height="40" loading="lazy"><p><b>${esc(p.nombre)}</b><small>${dinero(precioBase(id))}</small></p><button class="btn-mas" type="button" data-agregar="${id}" aria-label="Agregar ${esc(p.nombre)}">${icono("i-mas")}</button></div>`; }).join("")}</div></section>` : "")
    + `<section class="cajon-seccion"><span class="sobre-sm" id="modoEt">¿Cómo lo quieres?</span><div class="seg-modo" role="radiogroup" aria-labelledby="modoEt">
        <label><input type="radio" name="modo" value="para llevar" ${prefs.modalidad !== "en el local" ? "checked" : ""}><span>Para llevar</span></label>
        <label><input type="radio" name="modo" value="en el local" ${prefs.modalidad === "en el local" ? "checked" : ""}><span>En el local</span></label></div></section>
      <section class="cajon-seccion"><label class="sobre-sm" for="nombrePedido">¿A nombre de quién?</label><input class="campo-osc" id="nombrePedido" autocomplete="given-name" maxlength="60" placeholder="Tu nombre" value="${esc(prefs.nombre)}"></section>`
    + (est.abierto ? "" : `<p class="nota-cerrado">${icono("i-reloj")}<span>Ahora estamos cerrados (${esc(est.detalle.toLowerCase())}). Puedes dejar tu pedido y lo preparamos en cuanto abramos.</span></p>`)
    + enCurso;
  const sub = total(), avenas = carrito.lineas.some(l => l.sel && l.sel.leche === "avena");
  pie.innerHTML = `<p class="tot"><span>Subtotal</span><span>${dinero(sub)}</span></p>${avenas && menu.avenaGratis ? `<p class="tot"><span>Leche de avena (promo)</span><span>$0</span></p>` : ""}
    <p class="tot tot--grande"><span>Total</span><span>${dinero(sub)} MXN</span></p>
    <button class="btn btn-primario btn-confirmar" type="button" id="btnConfirmar">Confirmar pedido · ${dinero(sub)}</button>
    <p class="error-osc" id="errPedido" role="alert" hidden></p>
    <p class="nota-pie">Pagas al recoger, en efectivo o con tarjeta. Listo en ~${C.TIEMPO_PROMEDIO} min.</p>`;
}
function pintarConfirmado(cuerpo, pie) {
  const p = pedidoActual, f = folioTxt(p.folio), e = p.estado;
  $("#cajonSobre").textContent = "Pedido " + f;
  $("#cajonTitulo").textContent = e === "listo" ? `¡Listo, ${p.nombre}!` : e === "entregado" ? "¡Buen provecho!" : e === "cancelado" ? "Pedido cancelado" : `¡Recibido, ${p.nombre}!`;
  $("#cajonSub").textContent = { listo: "Pasa a la barra con tu folio.", entregado: "Gracias por tu visita.", cancelado: "Si fue un error, pregunta en la barra." }[e] || "Te avisamos aquí cuando esté listo.";
  const orden = ["nuevo", "preparando", "listo", "entregado"], k = orden.indexOf(e);
  const nombres = p.resumen.slice(0, 2).map(r => "tu " + r.corto.toLowerCase());
  const pasos = [["Recibido", `${new Date(p.creado).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" })} · Tu pedido llegó a la barra`],
    ["Preparando", `Estamos preparando ${nombres.join(" y ")}${p.resumen.length > 2 ? " y lo demás" : ""}`], ["Listo para recoger", "Pasa a la barra con tu folio"]];
  cuerpo.innerHTML = `<div class="folio-card"><div><small>Folio</small><b class="folio">${f}</b></div><div class="listo"><small>${e === "listo" ? "Estado" : "Listo en"}</small><b>${e === "listo" ? "¡Ya está!" : e === "cancelado" ? "—" : "~" + p.estimado + " min"}</b></div></div>
    <ol class="linea-tiempo" aria-label="Estado del pedido">${pasos.map(([t, s], i) => { const hecho = k > i || e === "entregado", ahora = k === i && e !== "entregado"; return `<li class="${hecho ? "hecho" : ahora ? "ahora" : ""}"><i>${hecho ? icono("i-check") : ""}</i><p><b>${t}</b><small>${esc(s)}</small></p>${ahora ? '<span class="sr">(estado actual)</span>' : ""}</li>`; }).join("")}</ol>
    <div class="resumen">${p.resumen.map(r => `<p><span>${esc(r.txt)}</span><span>${dinero(r.monto)}</span></p>`).join("")}<p><span>${p.modalidad === "en el local" ? "En el local" : "Para llevar"} · A nombre de ${esc(p.nombre)}</span></p><p class="tot-r"><span>Total a pagar en barra</span><span>${dinero(p.total)} MXN</span></p></div>`;
  pie.innerHTML = `<button class="btn-secundario-osc" type="button" data-seguir>Seguir viendo el menú</button><button class="btn-secundario-osc" type="button" data-llegar>Cómo llegar a la barra</button>`;
}
cajon.addEventListener("click", async e => {
  const t = e.target;
  const linea = t.closest(".linea"), i = linea ? +linea.dataset.i : -1;
  if (t.closest("[data-menos]")) return cambiarCant(i, -1);
  if (t.closest("[data-mas]")) return cambiarCant(i, 1);
  if (t.closest("[data-quitar]")) return quitarLinea(i);
  if (t.closest("[data-editar]")) {
    const l = carrito.lineas[i]; editar = { idx: i, id: l.id };
    detalle = { id: l.id, sel: { ...l.sel }, cant: l.cant };
    cajon.close(); location.hash = `#/menu/${slugDe(C.porId(l.id))}/${l.id}`; return;
  }
  if (t.closest("[data-cerrar-cajon]")) return cajon.close();
  if (t.closest("[data-ver-pedido]")) { modoCajon = "confirmado"; return pintarCajon(); }
  if (t.closest("[data-seguir]")) { cajon.close(); location.hash = "#/menu"; return; }
  if (t.closest("[data-llegar]")) { cajon.close(); irAlRecorrido(2); return; }
  if (t.closest("#btnConfirmar")) {
    const btn = t.closest("#btnConfirmar"), err = $("#errPedido"), campo = $("#nombrePedido");
    const nombre = campo.value.trim(), modalidad = $('input[name="modo"]:checked', cajon)?.value || "para llevar";
    err.hidden = true;
    if (!nombre) { campo.setAttribute("aria-invalid", "true"); err.textContent = "Escribe tu nombre para llamarte en la barra."; err.hidden = false; campo.focus(); return; }
    if (carrito.lineas.some(l => !infoLinea(l).ok)) { err.textContent = "Uno de tus productos se agotó. Quítalo para continuar."; err.hidden = false; return; }
    btn.setAttribute("aria-busy", "true"); btn.textContent = "Enviando tu pedido…";
    try { await enviarPedido({ nombre, modalidad }); modoCajon = "confirmado"; pintarCajon(); $("#cajonTitulo").focus?.(); }
    catch (x) { err.textContent = x.message; err.hidden = false; btn.removeAttribute("aria-busy"); btn.textContent = `Confirmar pedido · ${dinero(total())}`; }
  }
});
cajon.addEventListener("input", e => {
  if (e.target.id === "nombrePedido") { prefs.nombre = e.target.value.trim(); e.target.removeAttribute("aria-invalid"); guardarPrefs(); }
  if (e.target.name === "modo") { prefs.modalidad = e.target.value; guardarPrefs(); }
});
cajon.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "nombrePedido") $("#btnConfirmar")?.click(); });

/* Clics globales */
document.addEventListener("click", e => {
  const t = e.target.closest("[data-agregar],[data-combo],[data-carrito],[data-ranking],[data-artivive],[data-buscar],[data-a11y],[data-escuchar],[data-abrir-lapi],[data-pedir-ahora],[data-copiar-direccion]");
  if (!t) return;
  if (t.matches("[data-agregar]")) return void agregar({ id: +t.dataset.agregar });
  if (t.matches("[data-combo]")) return void agregar({ combo: t.dataset.combo });
  if (t.matches("[data-carrito]")) { e.preventDefault(); return abrirCarrito(); }
  if (t.matches("[data-ranking]")) { if (cajon.open) cajon.close(); return abrirRanking(); }
  if (t.matches("[data-artivive]")) { e.preventDefault(); return abrirDialogo($("#artivive")); }
  if (t.matches("[data-buscar]")) return abrirBusqueda();
  if (t.matches("[data-a11y]")) return alternarA11y(t);
  if (t.matches("[data-escuchar]")) return alternarLecturaSeccion(t);
  if (t.matches("[data-abrir-lapi]")) return lapi?.abrir();
  if (t.matches("[data-pedir-ahora]")) { if (cuenta()) { e.preventDefault(); abrirCarrito(); } return; }
  if (t.matches("[data-copiar-direccion]")) return copiarDireccion();
});

/* Navegación */
function iniciarNav() {
  const nav = $("#nav"), tog = $("#navToggle");
  const cerrarMenu = () => { nav.classList.remove("menu-abierto"); tog.setAttribute("aria-expanded", "false"); tog.setAttribute("aria-label", "Abrir menú de secciones"); };
  tog.addEventListener("click", () => {
    const abierto = nav.classList.toggle("menu-abierto");
    tog.setAttribute("aria-expanded", abierto); tog.setAttribute("aria-label", abierto ? "Cerrar menú de secciones" : "Abrir menú de secciones");
  });
  $$("#navEnlaces a").forEach(a => a.addEventListener("click", cerrarMenu));
  document.addEventListener("keydown", e => { if (e.key === "Escape" && nav.classList.contains("menu-abierto")) { cerrarMenu(); tog.focus(); } });
  document.addEventListener("click", e => { if (!nav.contains(e.target)) cerrarMenu(); });
  // Enlace activo según la sección visible
  const enlaces = new Map($$("#navEnlaces a").map(a => [a.getAttribute("href").slice(1), a]));
  const io = new IntersectionObserver(ents => ents.forEach(en => {
    if (!en.isIntersecting) return;
    enlaces.forEach(a => a.removeAttribute("aria-current"));
    enlaces.get(en.target.id)?.setAttribute("aria-current", "true");
  }), { rootMargin: "-45% 0px -50% 0px" });
  enlaces.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  $$("[data-atajo]").forEach(k => k.textContent = esMac ? "⌘ K" : "Ctrl K");
}

/* Inicio: video de la taza */
function iniciarHero() {
  const v = $("#heroVideo"), b = $("#heroPausa");
  let quiere = !reducido();
  const pintar = () => { const on = !v.paused; b.setAttribute("aria-pressed", String(!on)); b.setAttribute("aria-label", on ? "Pausar animación" : "Reproducir animación"); b.dataset.tip = on ? "Pausar animación" : "Reproducir animación"; b.innerHTML = icono(on ? "i-pausa" : "i-play"); };
  const intentar = () => { if (quiere && !reducido()) v.play().catch(() => {}); };
  b.addEventListener("click", () => { quiere = v.paused; if (quiere) v.play().catch(() => {}); else v.pause(); });
  v.addEventListener("play", pintar); v.addEventListener("pause", pintar);
  new IntersectionObserver(([en]) => { if (en.isIntersecting) intentar(); else v.pause(); }, { threshold: .1 }).observe(v);
  escuchar("quieto", on => { if (on) { quiere = false; v.pause(); } });
  pintar();
}

/* Video de bienvenida */
function iniciarBienvenida() {
  const caja = $("#bv"), v = $("#bvVideo"), rango = $("#bvProgreso"), sub = $("#bvSub"), btnT = $("#bvToggle"), lineas = $$("#bvLineas li");
  let dur = 10;
  const idiomas = ["es", "en", null];
  let idioma = 0;
  const pistas = () => [...v.textTracks];
  function pintarSub() {
    const code = idiomas[idioma], t = pistas().find(x => x.language === code), cue = t && t.activeCues && t.activeCues[0];
    sub.textContent = code && cue ? cue.text : "";
  }
  function aplicarSub() {
    pistas().forEach(t => { t.mode = "hidden"; });
    const code = idiomas[idioma], cc = $("#bvCC");
    $("#bvCCTxt").textContent = code ? code.toUpperCase() : "NO";
    cc.setAttribute("aria-pressed", String(!!code));
    cc.setAttribute("aria-label", code ? `Subtítulos en ${code === "es" ? "español" : "inglés"}. Cambiar idioma` : "Subtítulos desactivados. Activar");
    pintarSub();
  }
  pistas().forEach(t => t.addEventListener("cuechange", pintarSub));
  v.textTracks.addEventListener?.("addtrack", aplicarSub);
  function actualizar() {
    const p = dur ? Math.min(1, v.currentTime / dur) : 0;
    rango.value = Math.round(p * 1000); rango.style.setProperty("--p", p * 100 + "%");
    $("#bvTiempo").textContent = `${minseg(v.currentTime)} / ${minseg(dur)}`;
    rango.setAttribute("aria-valuetext", `${minseg(v.currentTime)} de ${minseg(dur)}`);
    let act = -1;
    lineas.forEach((li, i) => { if (+li.firstElementChild.dataset.t <= v.currentTime + .05) act = i; });
    lineas.forEach((li, i) => li.classList.toggle("activa", i === act && (v.currentTime > 0 || !v.paused)));
  }
  const play = () => v.play().catch(() => {});
  v.addEventListener("loadedmetadata", () => { dur = v.duration || 10; actualizar(); });
  v.addEventListener("timeupdate", actualizar);
  v.addEventListener("play", () => { caja.dataset.estado = "reproduciendo"; btnT.innerHTML = icono("i-pausa"); btnT.setAttribute("aria-label", "Pausar"); });
  v.addEventListener("pause", () => { if (!v.ended) caja.dataset.estado = "pausado"; btnT.innerHTML = icono("i-play"); btnT.setAttribute("aria-label", "Reproducir"); });
  v.addEventListener("ended", () => { caja.dataset.estado = "reposo"; sub.textContent = ""; });
  rango.addEventListener("input", () => { v.currentTime = rango.value / 1000 * dur; actualizar(); });
  $("#bvPlay").addEventListener("click", play);
  btnT.addEventListener("click", () => v.paused ? play() : v.pause());
  v.addEventListener("click", () => v.paused ? play() : v.pause());
  $("#bvCC").addEventListener("click", () => { idioma = (idioma + 1) % idiomas.length; aplicarSub(); });
  $("#bvSonido").addEventListener("click", e => {
    v.muted = !v.muted;
    e.currentTarget.innerHTML = icono(v.muted ? "i-silencio" : "i-sonido");
    e.currentTarget.setAttribute("aria-label", v.muted ? "Activar sonido" : "Silenciar");
  });
  $("#bvPantalla").addEventListener("click", () => {
    if (document.fullscreenElement) return document.exitFullscreen();
    if (caja.requestFullscreen) caja.requestFullscreen().catch(() => {});
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
  });
  const tb = $("#bvTransBtn"), tr = $("#bvTrans");
  tb.addEventListener("click", () => {
    tr.hidden = !tr.hidden;
    tb.setAttribute("aria-expanded", String(!tr.hidden));
    tb.firstElementChild.textContent = tr.hidden ? "Leer transcripción" : "Ocultar transcripción";
  });
  $("#bvLineas").addEventListener("click", e => { const b = e.target.closest("[data-t]"); if (!b) return; v.currentTime = +b.dataset.t; play(); });
  $("#bvTxt").addEventListener("click", () => {
    const txt = "Bienvenido a Laplace · transcripción (0:10)\n\n" + lineas.map(li => `${li.querySelector("time").textContent}  ${li.querySelector("span").textContent}`).join("\n") + "\n";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain;charset=utf-8" }));
    a.download = "laplace-bienvenida-transcripcion.txt"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  escuchar("quieto", on => { if (on) v.pause(); });
  aplicarSub(); actualizar();
}

/* Frase que se ilumina con el scroll */
function iniciarFrase() {
  const el = $("#fraseTxt"), palabras = el.textContent.trim().split(/\s+/);
  el.setAttribute("aria-label", el.textContent.trim());
  el.innerHTML = palabras.map(w => `<span class="p" aria-hidden="true">${esc(w)}</span>`).join(" ");
  const ps = $$(".p", el);
  let pend = false;
  const pintar = () => {
    pend = false;
    if (reducido()) return ps.forEach(p => p.classList.add("on"));
    const r = el.getBoundingClientRect(), vh = innerHeight;
    const prog = Math.max(0, Math.min(1, (vh * .82 - r.top) / (vh * .5)));
    const n = Math.round(prog * ps.length);
    ps.forEach((p, i) => p.classList.toggle("on", i < n));
  };
  addEventListener("scroll", () => { if (!pend) { pend = true; requestAnimationFrame(pintar); } }, { passive: true });
  escuchar("quieto", pintar);
  pintar();
}

/* Novedades (carrusel) */
function iniciarNovedades() {
  const sec = $("#novedades"), pista = $("#novPista"), slides = $$(".nov-slide", pista), indice = $$("#novIndice button"), bPausa = $("#novPausa");
  let i = 0, usuarioPausa = false;
  const razones = new Set();
  const pintarPausa = () => {
    sec.classList.toggle("pausada", razones.size > 0);
    sec.classList.toggle("sin-auto", usuarioPausa || reducido());
    bPausa.setAttribute("aria-pressed", String(usuarioPausa));
    bPausa.setAttribute("aria-label", usuarioPausa ? "Reanudar reproducción automática" : "Pausar reproducción automática");
    bPausa.dataset.tip = usuarioPausa ? "Reanudar" : "Pausar";
    bPausa.innerHTML = icono(usuarioPausa ? "i-play" : "i-pausa");
  };
  function ir(n) {
    i = (n + slides.length) % slides.length;
    pista.style.transform = `translateX(${-slides[i].offsetLeft}px)`;
    slides.forEach((s, k) => { const on = k === i; s.classList.toggle("activa", on); s.inert = !on; s.setAttribute("aria-hidden", String(!on)); });
    indice.forEach((b, k) => { if (k === i) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); const bar = $(".barra i", b); bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = ""; });
    $("#novN").textContent = pad2(i + 1);
  }
  indice.forEach((b, k) => {
    b.addEventListener("click", () => ir(k));
    $(".barra i", b).addEventListener("animationend", () => { if (k === i && !usuarioPausa && !reducido()) ir(i + 1); });
  });
  $("#novPrev").addEventListener("click", () => ir(i - 1));
  $("#novNext").addEventListener("click", () => ir(i + 1));
  bPausa.addEventListener("click", () => { usuarioPausa = !usuarioPausa; pintarPausa(); if (!usuarioPausa) ir(i); });
  const vista = $(".nov-vista", sec);
  vista.addEventListener("pointerenter", () => { razones.add("cursor"); pintarPausa(); });
  vista.addEventListener("pointerleave", () => { razones.delete("cursor"); pintarPausa(); });
  sec.addEventListener("focusin", () => { razones.add("foco"); pintarPausa(); });
  sec.addEventListener("focusout", e => { if (!sec.contains(e.relatedTarget)) { razones.delete("foco"); pintarPausa(); } });
  new IntersectionObserver(([en]) => { if (en.isIntersecting) razones.delete("fuera"); else razones.add("fuera"); pintarPausa(); }, { threshold: .25 }).observe(sec);
  // Clic en la diapositiva que se asoma
  let deslizo = false;
  pista.addEventListener("click", e => {
    if (deslizo) return;
    if (e.target.closest(".nov-slide.activa")) return;
    const k = slides.findIndex(s => { const r = s.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right; });
    if (k >= 0 && k !== i) ir(k);
  });
  // Deslizar con el dedo
  let x0 = null;
  pista.addEventListener("pointerdown", e => { x0 = e.clientX; deslizo = false; });
  pista.addEventListener("pointerup", e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 50) { deslizo = true; ir(i + (dx < 0 ? 1 : -1)); setTimeout(() => deslizo = false, 50); } });
  addEventListener("resize", () => { pista.style.transition = "none"; ir(i); requestAnimationFrame(() => pista.style.transition = ""); });
  // Opciones dentro de las diapositivas
  $$("[data-opciones]", sec).forEach(g => {
    const botones = $$("button", g);
    const elegir = b => botones.forEach(x => { x.setAttribute("aria-checked", String(x === b)); x.tabIndex = x === b ? 0 : -1; });
    botones.forEach(b => b.addEventListener("click", () => elegir(b)));
    g.addEventListener("keydown", e => {
      const k = botones.findIndex(b => b.getAttribute("aria-checked") === "true");
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault(); const nb = botones[(k + d + botones.length) % botones.length]; elegir(nb); nb.focus();
    });
    elegir(botones.find(b => b.getAttribute("aria-checked") === "true") || botones[0]);
  });
  const selDe = b => { const p = C.porId(b.dataset.id), s = C.seleccionInicial(p); if (b.dataset.extra) s.extras = [b.dataset.extra]; return s; };
  const pintarDesde = () => $$(".nov-slide", sec).forEach(s => {
    const d = $("[data-desde]", s); if (!d) return;
    d.textContent = dinero(Math.min(...$$("[data-opciones] button", s).map(b => C.precioUnitario(C.porId(b.dataset.id), precioBase(b.dataset.id), selDe(b), { avenaGratis: menu.avenaGratis }))));
  });
  $$("[data-pedir-opcion]", sec).forEach(b => b.addEventListener("click", () => {
    const op = $('[data-opciones] [aria-checked="true"]', b.closest(".nov-slide"));
    agregar({ id: +op.dataset.id, sel: selDe(op) });
  }));
  $("[data-chai2x1]", sec).addEventListener("click", e => {
    const ven = C.COMBOS.chai2x1.ventana;
    if (C.dentroDeVentana(ven)) {
      if (agregar({ combo: "chai2x1" }, { aviso: false })) avisar({ titulo: "Apartamos tu chai 2 × 1", texto: `Jueves de 5 a 7 pm${prefs.nombre ? " · a nombre de " + prefs.nombre : ""}`, accion: { txt: "Ver pedido", fn: abrirCarrito } });
      return;
    }
    const op = $('[data-opciones] [aria-checked="true"]', e.currentTarget.closest(".nov-slide"));
    avisar({ titulo: "El 2 × 1 es los jueves de 5 a 7 pm", texto: "Hoy puedes pedir tu chai a precio normal.", icono: "i-reloj", dur: 7000,
      accion: { txt: "Pedir chai", fn: () => agregar({ id: +op.dataset.id, sel: selDe(op) }) } });
  });
  escuchar("menu", pintarDesde);
  escuchar("quieto", () => pintarPausa());
  pintarDesde(); pintarPausa(); ir(0);
}

/* Elige tu momento */
function iniciarMomentos() {
  const sec = $("#momentos"), panel = $("#momPanel"), tabs = $$('[role="tab"]', sec);
  function pintar(m, foco) {
    const M = C.MOMENTOS[m], c = C.COMBOS[M.combo];
    sec.dataset.momento = m;
    tabs.forEach(t => { const on = t.dataset.m === m; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; if (on && foco) t.focus(); });
    panel.setAttribute("aria-labelledby", "tab-" + m);
    $("#momHoras").textContent = "Elige tu momento · " + M.horas;
    $("#momAcento").textContent = M.acento;
    panel.innerHTML = M.productos.map(id => {
      const p = C.porId(id), ok = disponible(id);
      return `<article class="mom-card${ok ? "" : " agotado"}"><img src="${C.fotoDe(p)}" alt="" width="88" height="88" loading="lazy"><b>${esc(p.nombre)}</b>
        <div class="fila"><span class="precio">${ok ? dinero(precioBase(id)) : "Agotado"}</span><button class="btn-mas" type="button" data-agregar="${id}" aria-label="Agregar ${esc(p.nombre)}" ${ok ? "" : "disabled"}>${icono("i-mas")}</button></div></article>`;
    }).join("") + `<article class="mom-combo"><span class="sobre-sm">Combo</span><b>${esc(c.nombre)}</b><p><strong>${dinero(comboPrecio(M.combo))}</strong><small>ahorras ${dinero(comboAhorro(M.combo))}</small></p>
      <button class="btn btn-primario" type="button" data-combo="${M.combo}">Agregar combo</button></article>`;
    if (!reducido()) { panel.classList.remove("entra"); void panel.offsetWidth; panel.classList.add("entra"); }
  }
  tabs.forEach(t => t.addEventListener("click", () => pintar(t.dataset.m)));
  $(".mom-tabs", sec).addEventListener("keydown", e => {
    const k = tabs.findIndex(t => t.getAttribute("aria-selected") === "true");
    const d = { ArrowRight: 1, ArrowLeft: -1, Home: -k, End: tabs.length - 1 - k }[e.key];
    if (d === undefined) return;
    e.preventDefault(); pintar(tabs[(k + d + tabs.length) % tabs.length].dataset.m, true);
  });
  escuchar("menu", () => pintar(sec.dataset.momento));
  pintar(C.momentoActual());
}

/* Menú: tarjetas de categoría */
function pintarCategorias() {
  $$("[data-total]").forEach(el => el.textContent = C.PRODUCTOS.length);
  $$(".cat-tarjeta[data-cat]").forEach(a => {
    const cat = C.categoria(a.dataset.cat), ps = C.productosDe(cat.k), min = Math.min(...ps.map(p => precioBase(p.id)));
    $("[data-meta]", a).textContent = `${cat.temporada ? "De temporada" : pad2(ps.length) + " productos"} · desde ${dinero(min)}`;
    a.setAttribute("aria-label", `${cat.nombre}: ${ps.length} productos desde ${dinero(min)}`);
  });
}

/* Lo más pedido */
const tendHTML = t => !t ? "" : `<span class="tend ${t.startsWith("▼") ? "tend--baja" : t === "—" ? "tend--igual" : ""}" aria-label="${t === "—" ? "Sin cambios" : t === "Nuevo" ? "Nuevo" : (t.startsWith("▲") ? "Subió " : "Bajó ") + t.slice(2) + " lugares"}">${t}</span>`;
const respaldoRanking = () => [...C.PRODUCTOS].sort((a, b) => b.base - a.base).slice(0, 10).map(p => ({ id: p.id, pedidos: p.base, tendencia: p.tend }));
async function datosRanking(periodo) {
  try { return (await api("/api/ranking?periodo=" + periodo)).top; }
  catch { return respaldoRanking().map(r => ({ ...r, pedidos: Math.round(r.pedidos * { semana: 1, mes: 4.3, siempre: 26 }[periodo]), tendencia: periodo === "semana" ? r.tendencia : null })); }
}
async function pintarTop5() {
  const top = (await datosRanking("semana")).slice(0, 5), max = top[0]?.pedidos || 1;
  $("#top5Lista").innerHTML = top.map((r, i) => {
    const p = C.porId(r.id);
    return `<li><div class="top-cab"><span class="top-num" aria-hidden="true">${pad2(i + 1)}</span><img src="${C.fotoDe(p)}" alt="" width="64" height="64" loading="lazy"></div>
      <b><span class="sr">Lugar ${i + 1}: </span>${esc(p.nombre)}</b><p class="top-meta"><span>${r.pedidos} pedidos</span>${tendHTML(r.tendencia)}</p>
      <span class="top-barra" aria-hidden="true"><i style="width:${Math.round(r.pedidos / max * 100)}%"></i></span>
      <button class="btn-agregar" type="button" data-agregar="${p.id}" aria-label="Agregar ${esc(p.nombre)}">${icono("i-mas")}Agregar</button></li>`;
  }).join("");
}
const rankingModal = $("#rankingModal");
async function abrirRanking(periodo = "semana") { abrirDialogo(rankingModal); await pintarRanking(periodo); }
async function pintarRanking(periodo) {
  $$("[data-periodo]", rankingModal).forEach(b => { const on = b.dataset.periodo === periodo; b.setAttribute("aria-selected", String(on)); b.tabIndex = on ? 0 : -1; });
  $("#rankTitulo .acento").textContent = { semana: "de la semana.", mes: "del mes.", siempre: "de siempre." }[periodo];
  const lista = $("#rankLista");
  lista.setAttribute("aria-busy", "true");
  const top = await datosRanking(periodo), max = top[0]?.pedidos || 1;
  lista.innerHTML = top.map((r, i) => {
    const p = C.porId(r.id);
    return `<li><span class="rnum" aria-hidden="true">${pad2(i + 1)}</span><img src="${C.fotoDe(p)}" alt="" width="40" height="40" loading="lazy">
      <div class="rnom"><p><span><span class="sr">Lugar ${i + 1}: </span>${esc(p.nombre)}</span>${tendHTML(r.tendencia)}</p><span class="top-barra" aria-hidden="true"><i style="width:${Math.round(r.pedidos / max * 100)}%"></i></span></div>
      <span class="rped">${r.pedidos} pedidos</span><button class="btn-agregar" type="button" data-agregar="${p.id}" aria-label="Agregar ${esc(p.nombre)}">${icono("i-mas")}Agregar</button></li>`;
  }).join("");
  lista.removeAttribute("aria-busy");
  $("#rankAct").textContent = `Actualizado hace un momento · ${periodo === "semana" ? "Se reinicia cada lunes a las 7:00" : periodo === "mes" ? "Últimos 30 días" : "Desde que abrimos"}`;
}
$$("[data-periodo]", rankingModal).forEach(b => b.addEventListener("click", () => pintarRanking(b.dataset.periodo)));
$(".segmentado", rankingModal).addEventListener("keydown", e => {
  const bs = $$("[data-periodo]", rankingModal), k = bs.findIndex(b => b.getAttribute("aria-selected") === "true"), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!d) return; e.preventDefault(); const nb = bs[(k + d + bs.length) % bs.length]; pintarRanking(nb.dataset.periodo); nb.focus();
});

/* Recorrido virtual 360° */
const PARADAS = [
  { clave: "Vista general · Interior", titulo: "Toda la cafetería", texto: "Toca un número para acercarte a esa zona. Con − vuelves a esta vista." },
  { clave: "Parada 01 · Luz natural", titulo: "El ventanal", texto: "La mesa más pedida para trabajar: luz de mañana y enchufes en la pared.", x: 8.6, y: 59.7 },
  { clave: "Parada 02 · Donde pides", titulo: "La barra", texto: "Aquí recoges tu pedido con tu folio. Si pediste en línea, pasa directo.", x: 40.6, y: 62.5 },
  { clave: "Parada 03 · Café al momento", titulo: "Preparación", texto: "Molemos el grano por taza y vaporizamos la leche justo antes de servir.", x: 49.6, y: 44.4 },
  { clave: "Parada 04 · Antojos del día", titulo: "La vitrina", texto: "Pan dulce, crepas y sándwiches del día. Lo que ves es lo que hay hoy.", x: 82, y: 54.2 },
  { clave: "Parada 05 · De temporada", titulo: "Día de Muertos", texto: "La cafetería se decora por temporada: catrinas, papel picado y mucho color.", x: 94.5, y: 48.6 }
];
const recorrido = { ir: () => {} };
// Ir a una sección del inicio (o a una página #/…) aunque ya estemos ahí
function irA(h) {
  if (h.startsWith("#/") || vista === "pagina") { location.hash = h; return; }
  document.getElementById(h.slice(1))?.scrollIntoView({ behavior: reducido() ? "auto" : "smooth", block: "start" });
  history.replaceState(null, "", h);
}
function irAlRecorrido(n = 0) {
  const desde = vista;
  irA("#recorrido");
  setTimeout(() => recorrido.ir(n), desde === "pagina" ? 700 : 450);
}
function iniciarRecorrido() {
  const visor = $("#visor"), lienzo = $("#visorLienzo"), det = $("#visorDetalle"), detImg = $("#visorDetalleImg"), giroBtn = $("#visorGirar");
  const AR = 1536 / 864;
  let W = 0, H = 0, z = 1, x = 0, y = 0, parada = 0, giro = 0, dir = -1;
  const base = () => { const w = Math.max(W, H * AR); return { w, h: w / AR }; };
  function medir() { W = visor.clientWidth; H = visor.clientHeight; }
  function aplicar(anim) {
    const b = base(), w = b.w * z, h = b.h * z;
    x = Math.min(0, Math.max(W - w, x)); y = Math.min(0, Math.max(H - h, y));
    lienzo.classList.toggle("anim", !!anim && !reducido());
    lienzo.style.width = b.w + "px"; lienzo.style.height = b.h + "px";
    lienzo.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${z})`;
    lienzo.style.setProperty("--z", z);
    $$(".punto-rec", lienzo).forEach(p => p.style.scale = String(1 / z));
    $("#visorMenos").disabled = z <= 1.001 && parada === 0;
    $("#visorMas").disabled = z >= 2.999;
  }
  function centrarEn(px, py, nz, anim) { const b = base(); z = nz; x = W / 2 - px / 100 * b.w * z; y = H / 2 - py / 100 * b.h * z; aplicar(anim); }
  function zoomEn(nz, cx = W / 2, cy = H / 2, anim = true) {
    nz = Math.max(1, Math.min(3, nz));
    const ix = (cx - x) / z, iy = (cy - y) / z;
    z = nz; x = cx - ix * z; y = cy - iy * z; aplicar(anim);
  }
  function tarjeta(n) {
    const P = PARADAS[n];
    $("#paradaClave").textContent = P.clave; $("#paradaTitulo").textContent = P.titulo; $("#paradaTexto").textContent = P.texto;
    $("#paradaN").textContent = pad2(n);
    $$(".paradas button").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.parada === n)));
    $$(".punto-rec", lienzo).forEach(b => b.classList.toggle("on", +b.dataset.parada === n));
  }
  function salirDeParada() { parada = 0; tarjeta(0); det.classList.remove("on"); visor.classList.remove("en-parada"); aplicar(false); }
  function ir(n) {
    detenerGiro();
    parada = (n + PARADAS.length) % PARADAS.length;
    tarjeta(parada);
    if (!parada) { det.classList.remove("on"); visor.classList.remove("en-parada"); centrarEn(50, 50, 1, true); return; }
    const P = PARADAS[parada];
    centrarEn(P.x, P.y, 2.2, true);
    detImg.src = `imagenes/recorrido/detalle-0${parada}.jpg`; detImg.alt = P.titulo;
    det.classList.remove("on"); void det.offsetWidth; det.classList.add("on"); visor.classList.add("en-parada");
  }
  recorrido.ir = ir;
  function detenerGiro() { if (!giro) return; cancelAnimationFrame(giro); giro = 0; giroBtn.setAttribute("aria-pressed", "false"); }
  giroBtn.addEventListener("click", () => {
    if (giro) return detenerGiro();
    if (parada) salirDeParada();
    if (z < 1.4) zoomEn(1.5);
    giroBtn.setAttribute("aria-pressed", "true");
    const paso = () => {
      const b = base();
      x += dir * .6;
      if (x <= W - b.w * z) dir = 1; else if (x >= 0) dir = -1;
      aplicar(false); giro = requestAnimationFrame(paso);
    };
    giro = requestAnimationFrame(paso);
  });
  $("#visorMas").addEventListener("click", () => { if (parada) salirDeParada(); zoomEn(z * 1.4); });
  $("#visorMenos").addEventListener("click", () => { if (parada) return ir(0); zoomEn(z / 1.4); });
  $("#visorPantalla").addEventListener("click", () => { if (document.fullscreenElement) document.exitFullscreen(); else visor.requestFullscreen?.().catch(() => {}); });
  document.addEventListener("fullscreenchange", () => { medir(); aplicar(false); });
  $$("[data-parada]").forEach(b => b.addEventListener("click", e => { e.stopPropagation(); ir(+b.dataset.parada); }));
  $("#paradaPrev").addEventListener("click", () => ir(parada - 1));
  $("#paradaNext").addEventListener("click", () => ir(parada + 1));
  let arr = null;
  visor.addEventListener("pointerdown", e => {
    if (e.button !== 0 || e.target.closest("button, .visor-tarjeta, .visor-ctrl")) return;
    arr = { x: e.clientX, y: e.clientY, x0: x, y0: y, mov: false, id: e.pointerId };
  });
  visor.addEventListener("pointermove", e => {
    if (!arr || e.pointerId !== arr.id) return;
    const dx = e.clientX - arr.x, dy = e.clientY - arr.y;
    if (!arr.mov) {
      if (Math.hypot(dx, dy) < 6) return;
      arr.mov = true; detenerGiro(); visor.classList.add("arrastrando");
      try { visor.setPointerCapture(e.pointerId); } catch {}
      if (parada) { salirDeParada(); arr.x0 = x; arr.y0 = y; arr.x = e.clientX; arr.y = e.clientY; return; }
    }
    x = arr.x0 + dx; y = arr.y0 + dy; aplicar(false);
  });
  const fin = () => { arr = null; visor.classList.remove("arrastrando"); };
  visor.addEventListener("pointerup", fin); visor.addEventListener("pointercancel", fin);
  visor.addEventListener("wheel", e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault(); if (parada) salirDeParada();
    const r = visor.getBoundingClientRect();
    zoomEn(z * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX - r.left, e.clientY - r.top, false);
  }, { passive: false });
  visor.addEventListener("keydown", e => {
    if (e.target !== visor) return;
    const mover = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (mover) { e.preventDefault(); detenerGiro(); if (parada) salirDeParada(); x += mover[0]; y += mover[1]; aplicar(true); return; }
    if (e.key === "+" || e.key === "=") { e.preventDefault(); $("#visorMas").click(); }
    if (e.key === "-" || e.key === "_") { e.preventDefault(); $("#visorMenos").click(); }
    if (e.key === "Escape" || e.key === "Home") { if (parada || z > 1) { e.preventDefault(); ir(0); } }
  });
  new ResizeObserver(() => { const z0 = z; medir(); if (!parada && z0 === 1) centrarEn(50, 50, 1, false); else aplicar(false); }).observe(visor);
  medir(); centrarEn(50, 50, 1, false); tarjeta(0);
  // Precarga las fotos de las paradas cuando el recorrido se acerca
  new IntersectionObserver(([en], io) => { if (!en.isIntersecting) return; io.disconnect(); for (let k = 1; k < PARADAS.length; k++) { const im = new Image(); im.decoding = "async"; im.src = `imagenes/recorrido/detalle-0${k}.jpg`; } }, { rootMargin: "800px 0px" }).observe(visor);
  escuchar("quieto", on => { if (on) detenerGiro(); });
}

/* Visítanos */
function pintarEstado() {
  const t = C.ahoraCDMX(), e = C.estadoLocal(t);
  $$("[data-estado-local]").forEach(el => el.classList.toggle("cerrado", !e.abierto));
  $$("[data-estado-titulo]").forEach(el => el.textContent = e.titulo);
  $$("[data-estado-detalle]").forEach(el => el.textContent = e.detalle);
  $$("[data-estado-corto]").forEach(el => el.textContent = e.abierto ? `Abierto ahora · hasta las ${e.cierra}` : `Cerrado ahora · ${e.detalle.replace(/^Abre/, "abre")}`);
  $$("[data-hoy]").forEach(el => el.textContent = "Hoy es " + C.DIAS[t.dia]);
  $$("#horarioLista li").forEach(li => li.classList.toggle("hoy", li.dataset.dias.split(",").includes(String(t.dia))));
}
function iniciarVisitanos() {
  $$("[data-maps]").forEach(a => a.href = C.MAPS_URL);
  $$("[data-direccion]").forEach(p => p.textContent = C.DIRECCION);
  const niveles = [1, 1.25, 1.5, 1.8];
  let n = 0;
  const aplicar = () => { $("#mapaLienzo").style.transform = `scale(${niveles[n]})`; $("#mapaMas").disabled = n === niveles.length - 1; $("#mapaMenos").disabled = n === 0; };
  $("#mapaMas").addEventListener("click", () => { n = Math.min(niveles.length - 1, n + 1); aplicar(); });
  $("#mapaMenos").addEventListener("click", () => { n = Math.max(0, n - 1); aplicar(); });
  aplicar(); pintarEstado(); setInterval(pintarEstado, 60_000);
}
async function copiarDireccion() {
  try { await navigator.clipboard.writeText(C.DIRECCION); }
  catch {
    const ta = Object.assign(document.createElement("textarea"), { value: C.DIRECCION });
    ta.style.cssText = "position:fixed;opacity:0"; document.body.append(ta); ta.select();
    try { document.execCommand("copy"); } catch {}
    ta.remove();
  }
  avisar({ titulo: "Dirección copiada", texto: "Canela 616, esq. 3er Andador Canela, Granjas México", icono: "i-copiar" });
}

/* Escríbenos */
const formulario = $("#formContacto");
function iniciarContacto() {
  const f = formulario, extra = $("#camposExtra"), err = $("#formError");
  const PH = { duda: "¿Tienen opciones sin lactosa para los frappés?", pedido: "Quiero pedir 20 cafés surtidos para una junta. ¿Pueden tenerlos listos a las 9:00?",
    evento: "Queremos apartar la terraza para un cumpleaños el viernes por la tarde.", sugerencia: "Estaría increíble un matcha con fresa para la primavera." };
  const tema = () => f.tema.value;
  function actualizarTema() {
    const t = tema(), req = t === "pedido" || t === "evento";
    extra.hidden = !req;
    $("#extraTxt").textContent = t === "evento" ? "Para eventos necesitamos dos datos más" : "Para pedidos grandes necesitamos dos datos más";
    f.fecha.required = req; f.personas.required = req;
    f.mensaje.placeholder = PH[t];
  }
  f.fecha.min = C.ahoraCDMX().fecha;
  if (prefs.nombre && !f.nombre.value) f.nombre.value = prefs.nombre;
  f.addEventListener("change", e => { if (e.target.name === "tema") actualizarTema(); if (e.target.name === "acepta") e.target.closest(".casilla").classList.remove("error"); });
  f.addEventListener("input", e => { e.target.removeAttribute?.("aria-invalid"); if (e.target.name === "mensaje") $("#msgCuenta").textContent = `${f.mensaje.value.length} / 500`; });
  f.addEventListener("submit", async e => {
    e.preventDefault();
    err.hidden = true;
    const t = tema(), req = t === "pedido" || t === "evento", v = n => f[n].value.trim();
    const errores = [];
    const revisar = (campo, mal, msg) => { campo.setAttribute("aria-invalid", String(mal)); if (mal) errores.push([campo, msg]); };
    revisar(f.nombre, !v("nombre"), "Escribe tu nombre.");
    revisar(f.correo, !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v("correo")), "Revisa tu correo, parece incompleto.");
    if (req) {
      revisar(f.fecha, !v("fecha") || v("fecha") < f.fecha.min, "Elige una fecha de hoy en adelante.");
      revisar(f.personas, !(Number.isInteger(+v("personas")) && +v("personas") >= 2 && +v("personas") <= 300), "¿Para cuántas personas? Escribe un número entre 2 y 300.");
    }
    revisar(f.mensaje, !v("mensaje"), "Cuéntanos tu mensaje.");
    if (!f.acepta.checked) { f.acepta.closest(".casilla").classList.add("error"); errores.push([f.acepta, "Acepta el aviso de privacidad para enviar tu mensaje."]); }
    if (errores.length) { err.textContent = errores[0][1]; err.hidden = false; errores[0][0].focus(); return; }
    const btn = $('[type="submit"]', f);
    btn.disabled = true; btn.setAttribute("aria-busy", "true");
    try {
      const r = await api("/api/mensajes", { tema: t, nombre: v("nombre"), correo: v("correo"), mensaje: v("mensaje"), fecha: req ? v("fecha") : undefined, personas: req ? +v("personas") : undefined, acepta: true });
      $("#envNombre").textContent = `gracias, ${v("nombre").split(/\s+/)[0]}!`;
      $("#envTexto").textContent = `Te respondemos en menos de 24 h a ${v("correo")}. Si es urgente, pregunta en la barra o escríbele a Lapi.`;
      $("#envFolio").textContent = "#" + r.folio;
      if (!prefs.nombre) { prefs.nombre = v("nombre"); guardarPrefs(); }
      f.hidden = true; $("#formEnviado").hidden = false; $("#formEnviado").focus();
    } catch (x) { err.textContent = x.message; err.hidden = false; }
    finally { btn.disabled = false; btn.removeAttribute("aria-busy"); }
  });
  $("#envOtro").addEventListener("click", () => {
    const nombre = f.nombre.value, correo = f.correo.value;
    f.reset(); f.nombre.value = nombre; f.correo.value = correo; actualizarTema(); $("#msgCuenta").textContent = "0 / 500";
    $("#formEnviado").hidden = true; f.hidden = false; f.mensaje.focus();
  });
  actualizarTema();
}
function abrirContacto({ tema = "duda", mensaje = "" } = {}) {
  irA("#contacto");
  setTimeout(() => {
    if (formulario.hidden) $("#envOtro").click();
    const r = $(`input[name="tema"][value="${tema}"]`, formulario); if (r) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }
    if (mensaje) { formulario.mensaje.value = mensaje.slice(0, 500); formulario.mensaje.dispatchEvent(new Event("input", { bubbles: true })); }
    (formulario.nombre.value ? formulario.mensaje : formulario.nombre).focus({ preventScroll: true });
  }, 500);
}

/* Pie: boletín y redes */
function iniciarPie() {
  $("#boletin").addEventListener("submit", async e => {
    e.preventDefault();
    const inp = e.target.correo, v = inp.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { inp.setAttribute("aria-invalid", "true"); inp.focus(); avisar({ titulo: "Revisa tu correo", texto: "Parece incompleto.", icono: "i-cerrar" }); return; }
    try { await api("/api/suscripciones", { correo: v }); inp.value = ""; inp.removeAttribute("aria-invalid"); avisar({ titulo: "¡Listo, ya estás en la lista!", texto: "Te escribimos solo cuando haya algo nuevo." }); }
    catch (x) { avisar({ titulo: "No pudimos suscribirte", texto: x.message, icono: "i-cerrar" }); }
  });
  const NOMBRES = { whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok" };
  $$("[data-social]").forEach(a => {
    const url = REDES[a.dataset.social];
    if (url) { a.href = url; a.target = "_blank"; a.rel = "noopener"; return; }
    a.href = "#contacto";
    a.addEventListener("click", e => {
      e.preventDefault();
      avisar({ titulo: `Nuestro ${NOMBRES[a.dataset.social]} aún no está disponible`, texto: "Escríbenos aquí y te respondemos en menos de 24 h.", icono: "i-chat", accion: { txt: "Escribir", fn: () => abrirContacto() } });
    });
  });
}

/* Búsqueda */
const busqueda = $("#busqueda");
let resultados = [], activo = 0;
function abrirBusqueda(q = "") {
  const inp = $("#busInput");
  inp.value = q; pintarBusqueda(); abrirDialogo(busqueda); inp.focus();
}
function buscar(q) {
  const t = C.plano(q);
  if (!t) return { prods: [...C.PRODUCTOS].sort((a, b) => b.base - a.base).slice(0, 5), cats: [], sugeridos: true };
  const puntaje = p => {
    const n = C.plano(p.nombre), extra = C.plano([...(p.alias || []), C.categoria(p.cat).nombre, ...(p.sabor || []), p.corto].join(" "));
    if (n.startsWith(t)) return 3; if ((" " + n).includes(" " + t)) return 2; if (n.includes(t)) return 1.5; if (extra.includes(t)) return 1; return 0;
  };
  const prods = C.PRODUCTOS.map(p => [p, puntaje(p)]).filter(x => x[1]).sort((a, b) => b[1] - a[1] || b[0].base - a[0].base).map(x => x[0]).slice(0, 8);
  const cats = C.CATEGORIAS.filter(c => C.plano(c.nombre + " " + c.resumen).includes(t));
  return { prods, cats };
}
function marcar(txt, q) {
  const t = C.plano(q), i = t ? C.plano(txt).indexOf(t) : -1;
  return i < 0 ? esc(txt) : esc(txt.slice(0, i)) + "<mark>" + esc(txt.slice(i, i + t.length)) + "</mark>" + esc(txt.slice(i + t.length));
}
function pintarBusqueda() {
  const q = $("#busInput").value, r = buscar(q), lista = $("#busLista");
  resultados = [...r.prods.map(p => ({ tipo: "p", p })), ...r.cats.map(c => ({ tipo: "c", c }))];
  activo = 0;
  $("#busCuenta").textContent = r.sugeridos ? "" : `${resultados.length} ${resultados.length === 1 ? "resultado" : "resultados"}`;
  if (!resultados.length) {
    lista.innerHTML = `<div class="bus-vacio"><b>No encontramos “${esc(q.trim())}”</b><p>Prueba con otra palabra o pregúntale a Lapi: responde en segundos.</p>
      <div class="chips-sug">${["Capuchino", "Frappé", "Matcha"].map(s => `<button type="button" data-sug="${s}">${s}</button>`).join("")}</div>
      <button class="btn btn-morado btn-m" type="button" data-lapi-busca>Preguntar a Lapi</button></div>`;
    $("#busInput").removeAttribute("aria-activedescendant");
    return;
  }
  let html = "", k = 0;
  if (r.prods.length) html += `<p class="sobre-sm bus-grupo" id="busGP">${r.sugeridos ? "Lo más pedido" : "Productos"}</p><div role="group" aria-labelledby="busGP">` + r.prods.map(p => `<button type="button" class="bus-item" role="option" id="bus-${k}" data-k="${k++}" aria-selected="false"><img src="${C.fotoDe(p)}" alt="" width="36" height="36"><span><b>${marcar(p.nombre, q)}</b><small>${esc(C.categoria(p.cat).nombre)}</small></span><span class="pr">${dinero(precioBase(p.id))}</span><kbd>Enter</kbd></button>`).join("") + "</div>";
  if (r.cats.length) html += `<p class="sobre-sm bus-grupo" id="busGC">Categorías</p><div role="group" aria-labelledby="busGC">` + r.cats.map(c => `<button type="button" class="bus-item" role="option" id="bus-${k}" data-k="${k++}" aria-selected="false"><span class="ic-cat">${icono("i-flecha")}</span><span><b>${marcar(c.nombre, q)}</b><small>${pad2(C.productosDe(c.k).length)} productos · ${esc(c.resumen.toLowerCase())}</small></span><span></span><kbd>Enter</kbd></button>`).join("") + "</div>";
  lista.innerHTML = html;
  moverActivo(0);
}
function moverActivo(n) {
  if (!resultados.length) return;
  activo = (n + resultados.length) % resultados.length;
  $$(".bus-item", busqueda).forEach((b, i) => b.setAttribute("aria-selected", String(i === activo)));
  const el = $(`#bus-${activo}`); $("#busInput").setAttribute("aria-activedescendant", el.id); el.scrollIntoView({ block: "nearest" });
}
function abrirResultado(k) {
  const r = resultados[k]; if (!r) return;
  busqueda.close();
  if (r.tipo === "p") { detalle = null; location.hash = `#/menu/${slugDe(r.p)}/${r.p.id}`; }
  else location.hash = `#/menu/${r.c.slug}`;
}
$("#busInput").addEventListener("input", pintarBusqueda);
$("#busInput").addEventListener("keydown", e => {
  if (e.key === "ArrowDown") { e.preventDefault(); moverActivo(activo + 1); }
  if (e.key === "ArrowUp") { e.preventDefault(); moverActivo(activo - 1); }
  if (e.key === "Enter") { e.preventDefault(); if (resultados.length) abrirResultado(activo); else $("[data-lapi-busca]", busqueda)?.click(); }
});
busqueda.addEventListener("click", e => {
  const it = e.target.closest(".bus-item"); if (it) return abrirResultado(+it.dataset.k);
  const s = e.target.closest("[data-sug]"); if (s) { $("#busInput").value = s.dataset.sug; pintarBusqueda(); $("#busInput").focus(); return; }
  if (e.target.closest("[data-lapi-busca]")) { const q = $("#busInput").value.trim(); busqueda.close(); lapi?.abrir(q); }
});
busqueda.addEventListener("mousemove", e => { const it = e.target.closest(".bus-item"); if (it && +it.dataset.k !== activo) moverActivo(+it.dataset.k); });

/* Páginas: menú, categorías, ayuda y legales */
const vistaInicio = $("#vistaInicio"), vistaPagina = $("#vistaPagina");
let vista = "inicio";
const filtros = { sabor: "Todos", leche: null, sinAzucar: false, momento: null, orden: "pedidos" };
let detalle = null;   // { id, sel, cant } del producto abierto en la página de categoría
function pasaFiltros(p) {
  if (filtros.sabor !== "Todos" && !(p.sabor || []).includes(filtros.sabor)) return false;
  if (filtros.momento && !(p.momento || []).includes(filtros.momento)) return false;
  if (filtros.leche && !p.leche) return false;
  if (filtros.sinAzucar && !p.sinAzucar) return false;
  return true;
}
function ordenar(lista) {
  const f = { pedidos: (a, b) => b.base - a.base, menor: (a, b) => precioBase(a.id) - precioBase(b.id), mayor: (a, b) => precioBase(b.id) - precioBase(a.id), nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es") }[filtros.orden];
  return [...lista].sort(f);
}
function barraPagina(atras, migas) {
  const n = cuenta();
  return `<header class="barra-pag"><a class="btn btn-borde-claro btn-s2" href="${atras.href}">${icono("i-flecha")}${esc(atras.txt)}</a><nav class="migas" aria-label="Estás en">${migas}</nav>
    <div class="acciones"><button class="btn-icono" type="button" data-a11y aria-label="Accesibilidad" data-tip="Accesibilidad" data-kbd="Alt + A">${icono("i-a11y")}</button>
    <button class="btn-mipedido" type="button" data-carrito>Mi pedido <span data-contador-pag ${n ? "" : "hidden"}>${n}</span></button></div></header>`;
}
function lateralMenu(actual) {
  const cat = C.categoria(actual);
  const enlace = (href, txt, n, on) => `<a href="${href}" class="${on ? "on" : ""}" ${on ? 'aria-current="page"' : ""}>${esc(txt)} <span>${pad2(n)}</span></a>`;
  const chips = (grupo, lista, valor) => `<div class="chips-filtro" role="group" aria-label="${grupo === "sabor" ? "Sabor" : grupo === "leche" ? "Leche" : "Momento"}">${lista.map(v => `<button type="button" data-filtro="${grupo}" data-valor="${esc(v)}" aria-pressed="${valor === v}">${esc(v)}</button>`).join("")}</div>`;
  const sabores = cat ? cat.sabores : ["Matcha", "Chai", "Café"];
  return `<aside class="pag-lateral"><p class="sobre-sm">Categorías</p><nav class="lista-cats" aria-label="Categorías">${enlace("#/menu", "Todo el menú", C.PRODUCTOS.length, actual === "todo")}${C.CATEGORIAS.map(c => enlace("#/menu/" + c.slug, c.nombre, C.productosDe(c.k).length, actual === c.k)).join("")}</nav>
    <p class="sobre-sm">Filtrar</p><div class="filtro"><p>Sabor</p>${chips("sabor", ["Todos", ...sabores], filtros.sabor)}</div>
    ${cat && cat.momentos ? `<div class="filtro"><p>Momento</p>${chips("momento", cat.momentos, filtros.momento)}</div>` : `<div class="filtro"><p>Leche</p>${chips("leche", ["Entera", "Deslactosada", "Avena"], filtros.leche)}</div>`}
    <label class="fila-switch"><span>Sin azúcar</span><input type="checkbox" role="switch" data-filtro="sinAzucar" ${filtros.sinAzucar ? "checked" : ""}><span class="interruptor"></span></label></aside>`;
}
const selectOrden = () => `<label class="ordenar"><span class="sr">Ordenar</span><select data-orden>${[["pedidos", "Ordenar: Más pedidos"], ["menor", "Precio: menor a mayor"], ["mayor", "Precio: mayor a menor"], ["nombre", "Nombre: A a Z"]].map(([v, t]) => `<option value="${v}" ${filtros.orden === v ? "selected" : ""}>${t}</option>`).join("")}</select>${icono("i-abajo")}</label>`;
function selInicialFiltrada(p) {
  const s = C.seleccionInicial(p);
  if (filtros.leche && p.leche) s.leche = { Entera: "entera", Deslactosada: "deslactosada", Avena: "avena" }[filtros.leche];
  if (filtros.sinAzucar && C.opcionesDe(p).sinAzucar) s.sinAzucar = true;
  return s;
}
function htmlDetalle(p) {
  const o = C.opcionesDe(p), sel = detalle.sel, b = precioBase(p.id), ok = disponible(p.id);
  const unit = C.precioUnitario(p, b, sel, { avenaGratis: menu.avenaGratis });
  const radio = (name, v, on, contenido, extra = "") => `<label><input type="radio" name="${name}" value="${v}" ${on ? "checked" : ""} ${extra}><span>${contenido}</span></label>`;
  return `<article class="prod-detalle" id="detalle" aria-labelledby="pdTitulo">
    <div class="pd-foto"><img src="${C.fotoDe(p)}" alt="${esc(p.nombre)}" width="640" height="640">${p.destacado ? `<span class="insignia-vidrio"><span class="punto punto--brilla"></span>${esc(p.destacado)}</span>` : ""}</div>
    <form class="pd-info" id="pdForm">
      <div class="pd-cab"><h2 id="pdTitulo" tabindex="-1">${esc(p.nombre)}</h2><b>${ok ? dinero(b) : "Agotado"}</b></div>
      <p class="pd-desc">${esc(p.desc)}</p>
      <p class="pd-tags"><span>${esc(p.pres)}</span><span>${p.kcal} kcal</span><span>${esc(p.cafeina)}</span><span>★ ${p.rating} · ${p.base} pedidos</span></p>
      ${o.tamanos ? `<fieldset class="pd-grupo"><legend>Tamaño</legend><div class="op-tam">${o.tamanos.map(t => radio("tam", t.k, sel.tam === t.k, `<b>${t.n}</b><small>${t.ml} ml · ${dinero(b + t.d)}</small>`)).join("")}</div></fieldset>` : ""}
      ${o.porciones ? `<fieldset class="pd-grupo"><legend>Porción</legend><div class="op-tam">${o.porciones.map(t => radio("porcion", t.k, sel.porcion === t.k, `<b>${t.n}</b><small>${t.det} · ${dinero(b + t.d)}</small>`)).join("")}</div></fieldset>` : ""}
      ${o.rellenos ? `<fieldset class="pd-grupo"><legend>Relleno</legend><div class="op-chip">${o.rellenos.map(t => radio("relleno", t.k, sel.relleno === t.k, `${t.n}${t.d ? ` <small>+${dinero(t.d)}</small>` : ""}`)).join("")}</div></fieldset>` : ""}
      ${o.leches ? `<fieldset class="pd-grupo"><legend>Leche</legend><div class="op-chip">${o.leches.map(t => radio("leche", t.k, sel.leche === t.k, `${t.n}${t.promo ? ` <small>${menu.avenaGratis ? "+$0 hasta 15 dic." : "+" + dinero(t.d)}</small>` : ""}`)).join("")}</div></fieldset>` : ""}
      ${o.extras.length || o.sinAzucar ? `<fieldset class="pd-grupo"><legend>Extras</legend><div class="op-extra">${o.extras.map(x => `<label><input type="checkbox" name="extra" value="${x.k}" ${sel.extras.includes(x.k) ? "checked" : ""}><span class="caja">${icono("i-check")}</span>${esc(x.n)}<span class="pr">+${dinero(x.d)}</span></label>`).join("")}${o.sinAzucar ? `<label><input type="checkbox" name="sinAzucar" ${sel.sinAzucar ? "checked" : ""}><span class="caja">${icono("i-check")}</span>Sin azúcar<span class="pr">$0</span></label>` : ""}</div></fieldset>` : ""}
      <div class="pd-pie"><div class="pasador" role="group" aria-label="Cantidad"><button type="button" data-cant="-1" aria-label="Uno menos">${icono("i-menos")}</button><output id="pdCant" aria-live="polite">${detalle.cant}</output><button type="button" data-cant="1" aria-label="Uno más">${icono("i-mas")}</button></div>
        <button class="btn-agregar-grande" type="submit" ${ok ? "" : "disabled"}><span>${!ok ? "Agotado por hoy" : editar && editar.id === p.id ? "Guardar cambios" : "Agregar al pedido"}</span><span id="pdTotal">${dinero(unit * detalle.cant)}</span></button></div>
    </form></article>`;
}
function leerSeleccion(form, p) {
  const fd = new FormData(form);
  return C.normalizar(p, { tam: fd.get("tam"), leche: fd.get("leche"), porcion: fd.get("porcion"), relleno: fd.get("relleno"), extras: fd.getAll("extra"), sinAzucar: fd.get("sinAzucar") === "on" });
}
const filaProd = x => `<div class="prod-fila${disponible(x.id) ? "" : " agotado"}"><img src="${C.fotoDe(x)}" alt="" width="64" height="64" loading="lazy"><button class="ver" type="button" data-ver="${x.id}"><b>${esc(x.nombre)}</b><small>${esc(x.corto)} · ${disponible(x.id) ? dinero(precioBase(x.id)) : "Agotado"}</small></button>
  <button class="btn-mas-borde" type="button" data-agregar="${x.id}" aria-label="Agregar ${esc(x.nombre)}" ${disponible(x.id) ? "" : "disabled"}>${icono("i-mas")}</button></div>`;
const tarjetaProd = x => `<article class="prod-tarjeta${disponible(x.id) ? "" : " agotado"}"><img src="${C.fotoDe(x)}" alt="" width="320" height="240" loading="lazy">${x.insignia ? `<span class="insignia-vidrio"><span class="punto punto--brilla"></span>${esc(x.insignia)}</span>` : ""}
  <div class="cuerpo"><a class="ver" href="#/menu/${slugDe(x)}/${x.id}"><b>${esc(x.nombre)}</b><small>${esc(x.cat === "antojos" ? x.corto : x.pres)} · ${disponible(x.id) ? dinero(precioBase(x.id)) : "Agotado"}</small></a>
  <button class="btn-mas-borde" type="button" data-agregar="${x.id}" aria-label="Agregar ${esc(x.nombre)}" ${disponible(x.id) ? "" : "disabled"}>${icono("i-mas")}</button></div></article>`;
function paginaTodo() {
  const bloques = C.CATEGORIAS.filter(c => !c.temporada).map(c => {
    const lista = ordenar(C.productosDe(c.k).filter(pasaFiltros));
    if (!lista.length) return "";
    return `<section class="cat-bloque" aria-labelledby="cb-${c.k}"><div class="cat-bloque-cab"><h2 id="cb-${c.k}">${esc(c.nombre)} <span>${pad2(lista.length)}</span></h2><a class="btn-texto" href="#/menu/${c.slug}">Ver categoría ${icono("i-flecha")}</a></div><div class="rejilla">${lista.map(tarjetaProd).join("")}</div></section>`;
  }).join("");
  document.title = "Todo el menú · Cafetería Laplace";
  return barraPagina({ href: "#inicio", txt: "Inicio" }, `<a href="#menu">Menú</a><span aria-hidden="true">/</span><b aria-current="page">Todo el menú</b>`)
    + `<div class="pag-grid">${lateralMenu("todo")}<div class="pag-principal"><p class="sobre">Menú completo · ${C.PRODUCTOS.length} productos</p><h1 class="t-64" tabindex="-1">Todo el menú <em class="acento">en un lugar.</em></h1>
      <div class="cab-cat"><p>Calientes, fríos, frappés y antojos. Toca un producto para elegir tamaño, leche y extras.</p>${selectOrden()}</div>
      ${bloques || `<p class="vacio-filtro">No hay productos con estos filtros. <button class="btn-texto" type="button" data-limpiar>Quitar filtros</button></p>`}</div></div>`;
}
function paginaCategoria(cat, idPedido) {
  const todos = C.productosDe(cat.k);
  let id = +idPedido;
  if (!todos.some(p => p.id === id)) id = detalle && todos.some(p => p.id === detalle.id) ? detalle.id : ordenar(todos.filter(pasaFiltros))[0]?.id || todos[0].id;
  const p = C.porId(id);
  if (!detalle || detalle.id !== id) detalle = { id, sel: selInicialFiltrada(p), cant: 1 };
  if (editar && editar.id !== id) editar = null;
  const lista = ordenar(todos.filter(x => x.id !== id && pasaFiltros(x)));
  document.title = `${cat.nombre} · Menú · Cafetería Laplace`;
  return barraPagina({ href: "#/menu", txt: "Todo el menú" }, `<a href="#/menu">Menú</a><span aria-hidden="true">/</span><b aria-current="page">${esc(cat.nombre)}</b>`)
    + `<div class="pag-grid">${lateralMenu(cat.k)}<div class="pag-principal"><p class="sobre">${cat.temporada ? "De temporada" : "Categoría"} · ${pad2(todos.length)} productos</p>
      <h1 class="t-64" tabindex="-1">${esc(cat.nombre)} <em class="acento">${esc(cat.acento)}</em></h1>
      <div class="cab-cat"><p>${esc(cat.intro)}</p>${selectOrden()}</div>${htmlDetalle(p)}
      <div class="mas-cab"><h2>Más en ${esc(cat.nombre)}</h2><small>${lista.length} ${lista.length === 1 ? "producto" : "productos"}</small></div>
      ${lista.length ? `<div class="lista-prods">${lista.map(filaProd).join("")}</div>` : `<p class="vacio-filtro">No hay más productos con estos filtros. <button class="btn-texto" type="button" data-limpiar>Quitar filtros</button></p>`}</div></div>`;
}
function paginaPlantilla(id, titulo, migas) {
  document.title = titulo + " · Cafetería Laplace";
  return barraPagina({ href: "#inicio", txt: "Inicio" }, migas) + $("#tpl-" + id).innerHTML;
}
const PAGINAS_LEGALES = { privacidad: "Aviso de privacidad", terminos: "Términos de uso", creditos: "Créditos de fotos" };
function pintarPagina(partes, { enfocar = true, conservarScroll = false } = {}) {
  const [a, b, c] = partes;
  let html;
  if (a === "menu" && !b) html = paginaTodo();
  else if (a === "menu" && C.categoria(b)) html = paginaCategoria(C.categoria(b), c);
  else if (a === "ayuda") html = paginaPlantilla("ayuda", "Preguntas frecuentes", `<span>Ayuda</span><span aria-hidden="true">/</span><b aria-current="page">Preguntas frecuentes</b>`);
  else if (PAGINAS_LEGALES[a]) html = paginaPlantilla(a, PAGINAS_LEGALES[a], `<span>Legal</span><span aria-hidden="true">/</span><b aria-current="page">${PAGINAS_LEGALES[a]}</b>`);
  else { document.title = "Página no encontrada · Cafetería Laplace"; html = barraPagina({ href: "#inicio", txt: "Inicio" }, `<b>Página no encontrada</b>`) + `<div class="pag-grid"><div></div><div class="pag-principal"><p class="sobre">Error 404</p><h1 class="t-56" tabindex="-1">Esta página <em class="acento">no existe.</em></h1><p class="pag-intro">Quizá el enlace cambió. Vuelve al inicio o revisa el menú.</p><div class="fila-botones" style="margin-top:28px"><a class="btn btn-primario btn-m" href="#inicio">Ir al inicio</a><a class="btn btn-borde-claro btn-m" href="#/menu">Ver el menú</a></div></div></div>`; }
  const y = scrollY;
  vistaPagina.innerHTML = html;
  pintarContadores();
  if (a === "ayuda") iniciarAyuda();
  if (PAGINAS_LEGALES[a]) iniciarLegal();
  if (conservarScroll) return scrollTo(0, y);
  if (a === "menu" && b && c && $("#detalle")) {
    requestAnimationFrame(() => { $("#detalle").scrollIntoView({ block: "start", behavior: reducido() ? "auto" : "smooth" }); if (enfocar) $("#pdTitulo")?.focus({ preventScroll: true }); });
  } else {
    scrollTo(0, 0);
    if (enfocar) $("h1", vistaPagina)?.focus({ preventScroll: true });
  }
}
vistaPagina.addEventListener("click", e => {
  const t = e.target;
  const f = t.closest("[data-filtro]");
  if (f && f.tagName === "BUTTON") {
    const g = f.dataset.filtro, v = f.dataset.valor;
    if (g === "sabor") filtros.sabor = v; else filtros[g] = filtros[g] === v ? null : v;
    if (detalle) { const p = C.porId(detalle.id); if (g === "leche" && filtros.leche && p.leche) detalle.sel.leche = { Entera: "entera", Deslactosada: "deslactosada", Avena: "avena" }[filtros.leche]; }
    pintarPagina(rutaActual(), { enfocar: false, conservarScroll: true });
    vistaPagina.querySelector(`[data-filtro="${g}"][data-valor="${CSS.escape(v)}"]`)?.focus();
    return;
  }
  if (t.closest("[data-limpiar]")) { Object.assign(filtros, { sabor: "Todos", leche: null, sinAzucar: false, momento: null }); return pintarPagina(rutaActual(), { enfocar: false, conservarScroll: true }); }
  const ver = t.closest("[data-ver]");
  if (ver) { const p = C.porId(ver.dataset.ver); detalle = null; editar = null; location.hash = `#/menu/${slugDe(p)}/${p.id}`; return; }
  const cb = t.closest("[data-cant]");
  if (cb && detalle) { detalle.cant = Math.max(1, Math.min(50, detalle.cant + +cb.dataset.cant)); $("#pdCant").textContent = detalle.cant; actualizarTotalDetalle(); return; }
  const ind = t.closest(".indice a");
  if (ind) { e.preventDefault(); const s = vistaPagina.querySelector(ind.getAttribute("href")); s?.scrollIntoView({ behavior: reducido() ? "auto" : "smooth", block: "start" }); s?.querySelector("h2")?.setAttribute("tabindex", "-1"); s?.querySelector("h2")?.focus({ preventScroll: true }); }
});
vistaPagina.addEventListener("change", e => {
  const t = e.target;
  if (t.matches('[data-filtro="sinAzucar"]')) { filtros.sinAzucar = t.checked; if (detalle && C.opcionesDe(C.porId(detalle.id)).sinAzucar) detalle.sel.sinAzucar = t.checked || undefined; pintarPagina(rutaActual(), { enfocar: false, conservarScroll: true }); vistaPagina.querySelector('[data-filtro="sinAzucar"]')?.focus(); return; }
  if (t.matches("[data-orden]")) { filtros.orden = t.value; pintarPagina(rutaActual(), { enfocar: false, conservarScroll: true }); vistaPagina.querySelector("[data-orden]")?.focus(); return; }
  if (t.closest("#pdForm") && detalle) { detalle.sel = leerSeleccion(t.closest("#pdForm"), C.porId(detalle.id)); actualizarTotalDetalle(); }
});
function actualizarTotalDetalle() {
  const p = C.porId(detalle.id);
  $("#pdTotal").textContent = dinero(C.precioUnitario(p, precioBase(p.id), detalle.sel, { avenaGratis: menu.avenaGratis }) * detalle.cant);
}
vistaPagina.addEventListener("submit", e => {
  if (e.target.id !== "pdForm" || !detalle) return;
  e.preventDefault();
  const p = C.porId(detalle.id), sel = leerSeleccion(e.target, p);
  if (editar && editar.id === p.id && carrito.lineas[editar.idx]) {
    carrito.lineas[editar.idx] = { id: p.id, sel, cant: detalle.cant };
    const k = clave(carrito.lineas[editar.idx]), dup = carrito.lineas.findIndex((l, i) => i !== editar.idx && clave(l) === k);
    if (dup >= 0) { carrito.lineas[dup].cant = Math.min(50, carrito.lineas[dup].cant + detalle.cant); carrito.lineas.splice(editar.idx, 1); }
    editar = null; guardarCarrito();
    avisar({ titulo: "Cambios guardados", texto: `${p.nombre} · ${C.describir(p, sel)}` });
    abrirCarrito();
    pintarPagina(rutaActual(), { enfocar: false, conservarScroll: true });
    return;
  }
  agregar({ id: p.id, sel, cant: detalle.cant });
});
function iniciarAyuda() {
  const temas = $$("[data-tema]", vistaPagina).filter(b => b.tagName === "BUTTON"), secciones = $$("#faq section", vistaPagina), inp = $("#faqBuscar");
  const filtrar = () => {
    const tema = temas.find(b => b.classList.contains("on"))?.dataset.tema || "todas", q = C.plano(inp.value);
    let n = 0;
    secciones.forEach(s => {
      let vis = 0;
      $$("details", s).forEach(d => { const ok = (tema === "todas" || s.dataset.tema === tema) && (!q || C.plano(d.textContent).includes(q)); d.hidden = !ok; if (ok) { vis++; if (q) d.open = true; } });
      s.hidden = !vis; n += vis;
    });
    $(".faq-vacio", vistaPagina).hidden = n > 0;
  };
  temas.forEach(b => b.setAttribute("aria-pressed", String(b.classList.contains("on"))));
  temas.forEach(b => b.addEventListener("click", () => { temas.forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); }); filtrar(); }));
  inp.addEventListener("input", filtrar);
}
function iniciarLegal() {
  const enlaces = $$(".indice a", vistaPagina);
  const io = new IntersectionObserver(ents => ents.forEach(en => { if (en.isIntersecting) enlaces.forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#" + en.target.id)); }), { rootMargin: "-30% 0px -60% 0px" });
  $$(".legal section", vistaPagina).forEach(s => io.observe(s));
}

/* Rutas: #/menu, #/menu/categoria, #/ayuda, #/privacidad… ; los demás # son secciones del inicio */
const rutaActual = () => decodeURIComponent(location.hash.slice(2)).split("/").filter(Boolean);
function ruta() {
  const h = location.hash;
  if (h.startsWith("#/")) {
    vista = "pagina";
    vistaInicio.hidden = true; vistaPagina.hidden = false; document.body.classList.add("en-pagina");
    pintarPagina(rutaActual());
    detenerLectura();
    return;
  }
  const id = h.slice(1);
  if (vista === "pagina") {
    vista = "inicio";
    vistaPagina.hidden = true; vistaPagina.innerHTML = ""; vistaInicio.hidden = false; document.body.classList.remove("en-pagina");
    document.title = "Cafetería Laplace · Café a tu ritmo";
    detenerLectura();
    const el = id && document.getElementById(id);
    requestAnimationFrame(() => { if (el) el.scrollIntoView({ block: "start" }); else scrollTo(0, 0); });
  }
}
addEventListener("hashchange", ruta);

/* Accesibilidad */
const AJUSTES_BASE = { vel: 1, tam: 100, quieto: matchMedia("(prefers-reduced-motion: reduce)").matches, contraste: false, subrayar: false, espaciado: false };
let ajustes = { ...AJUSTES_BASE, ...store.get("a11y", {}) };
const panelA11y = $("#a11yPanel");
function aplicarAjustes() {
  const h = document.documentElement, antes = h.classList.contains("a11y-quieto");
  h.style.fontSize = ajustes.tam === 100 ? "" : ajustes.tam + "%";
  ["quieto", "contraste", "subrayar", "espaciado"].forEach(k => h.classList.toggle("a11y-" + k, !!ajustes[k]));
  $$("[data-ajuste]", panelA11y).forEach(el => {
    const k = el.dataset.ajuste;
    if (el.type === "checkbox") el.checked = !!ajustes[k];
    else $$("button", el).forEach(b => { const on = +b.dataset.v === +ajustes[k]; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
  });
  $("#a11yTamTxt").textContent = ajustes.tam + " %";
  $("#lectorVel").textContent = ajustes.vel + "×";
  store.set("a11y", ajustes);
  if (antes !== !!ajustes.quieto) emitir("quieto", !!ajustes.quieto);
}
function alternarA11y(boton) {
  if (panelA11y.matches(":popover-open")) return panelA11y.hidePopover();
  const r = (boton || $("[data-a11y]:not([hidden])")).getBoundingClientRect(), ancho = Math.min(392, innerWidth - 24);
  const visible = r.bottom > 0 && r.top < innerHeight;
  panelA11y.style.top = (visible ? Math.max(12, Math.min(r.bottom + 12, innerHeight - 200)) : 92) + "px";
  panelA11y.style.left = Math.max(12, Math.min(innerWidth - ancho - 12, (visible ? r.right : innerWidth / 2 + 520) - ancho + 24)) + "px";
  $("#a11yLeerSub").textContent = `Títulos y textos en orden · ${Math.max(1, Math.round(bloquesLectura(raizLectura()).reduce((a, b) => a + b.txt.length, 0) / 14.5 / 60))} min`;
  panelA11y.showPopover();
  $("#a11yLeer").focus();
}
panelA11y.addEventListener("click", e => {
  const b = e.target.closest("[data-v]");
  if (b) { const k = b.closest("[data-ajuste]").dataset.ajuste; ajustes[k] = +b.dataset.v; aplicarAjustes(); if (k === "vel" && lector.activo) reiniciarFrase(); }
});
panelA11y.addEventListener("keydown", e => {
  const g = e.target.closest(".segmentado[data-ajuste]"); if (!g) return;
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
  e.preventDefault(); const bs = $$("button", g), k = bs.findIndex(b => b.getAttribute("aria-checked") === "true"), nb = bs[(k + d + bs.length) % bs.length]; nb.click(); nb.focus();
});
panelA11y.addEventListener("change", e => { const k = e.target.dataset.ajuste; if (k && e.target.type === "checkbox") { ajustes[k] = e.target.checked; aplicarAjustes(); } });
$("#a11yReset").addEventListener("click", () => { ajustes = { ...AJUSTES_BASE, quieto: matchMedia("(prefers-reduced-motion: reduce)").matches }; aplicarAjustes(); });
$("#a11yLeer").addEventListener("click", () => { panelA11y.hidePopover(); if (lector.activo) detenerLectura(); else leer(raizLectura()); });
document.addEventListener("keydown", e => {
  if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === "KeyA") { e.preventDefault(); alternarA11y(vista === "pagina" ? $("#vistaPagina [data-a11y]") : $("#nav [data-a11y]")); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); if (busqueda.open) busqueda.close(); else abrirBusqueda(); }
});

/* Lectura en voz alta */
const lector = { activo: false, cola: [], i: 0, total: 0, hecho: 0, pausado: false, turno: 0, boton: null };
const raizLectura = () => vista === "pagina" ? vistaPagina : vistaInicio;
function bloquesLectura(raiz) {
  const visible = el => el.getClientRects().length && !el.closest('[aria-hidden="true"], [inert], .demo, dialog, .lapi, nav, .barra-pag, [hidden]');
  const els = $$("h1, h2, h3, p, summary, .hero-rasgos li, .info-util li", raiz);
  const vistos = [], out = [];
  for (const el of els) {
    if (!visible(el) || vistos.some(v => v.contains(el))) continue;
    const txt = el.innerText.replace(/\s+/g, " ").trim();
    if (txt.length < 2) continue;
    vistos.push(el);
    const partes = typeof Intl.Segmenter === "function" ? [...new Intl.Segmenter("es", { granularity: "sentence" }).segment(txt)].map(s => s.segment.trim()).filter(Boolean) : [txt];
    partes.forEach(t => out.push({ el, txt: t }));
  }
  return out;
}
function vozEs() {
  const vs = speechSynthesis.getVoices();
  return vs.find(v => /^es[-_]MX/i.test(v.lang)) || vs.find(v => /^es[-_](US|419)/i.test(v.lang)) || vs.find(v => /^es/i.test(v.lang));
}
function leer(raiz, boton = null) {
  if (!("speechSynthesis" in window)) return avisar({ titulo: "Tu navegador no puede leer en voz alta", texto: "Prueba con Chrome, Edge o Safari.", icono: "i-cerrar" });
  detenerLectura();
  Object.assign(lector, { activo: true, cola: bloquesLectura(raiz), i: 0, hecho: 0, pausado: false, boton });
  lector.total = lector.cola.reduce((a, b) => a + b.txt.length, 0);
  if (!lector.cola.length) return detenerLectura();
  $("#lector").hidden = false;
  pintarBotonEscuchar();
  setTimeout(hablar, 60);
}
function hablar() {
  if (!lector.activo) return;
  if (lector.i >= lector.cola.length) return detenerLectura();
  const { el, txt } = lector.cola[lector.i], turno = ++lector.turno;
  $$(".leyendo").forEach(x => x !== el && x.classList.remove("leyendo"));
  el.classList.add("leyendo");
  const r = el.getBoundingClientRect();
  if (r.top < 80 || r.bottom > innerHeight - 100) el.scrollIntoView({ block: "center", behavior: reducido() ? "auto" : "smooth" });
  const seccion = el.closest("[data-nombre]")?.dataset.nombre || document.title.split(" · ")[0];
  $("#lectorDonde").textContent = "Leyendo en voz alta · " + seccion;
  $("#lectorFrase").textContent = `“${txt.length > 70 ? txt.slice(0, 68) + "…" : txt}”`;
  const seg = c => c / 14.5 / ajustes.vel;
  $("#lectorBarra").style.width = (lector.hecho / lector.total * 100) + "%";
  $("#lectorTiempo").textContent = `${minseg(seg(lector.hecho))} / ${minseg(seg(lector.total))}`;
  const u = new SpeechSynthesisUtterance(txt);
  u.lang = "es-MX"; u.rate = ajustes.vel;
  const v = vozEs(); if (v) u.voice = v;
  u.onend = () => { if (turno !== lector.turno || !lector.activo) return; lector.hecho += txt.length; lector.i++; hablar(); };
  u.onerror = ev => { if (turno !== lector.turno || ev.error === "interrupted" || ev.error === "canceled") return; lector.i++; hablar(); };
  speechSynthesis.speak(u);
}
function reiniciarFrase() { lector.turno++; speechSynthesis.cancel(); lector.pausado = false; pintarPausaLector(); setTimeout(hablar, 80); }
function detenerLectura() {
  if (!lector.activo) return;
  lector.activo = false; lector.turno++;
  try { speechSynthesis.cancel(); } catch {}
  $$(".leyendo").forEach(x => x.classList.remove("leyendo"));
  $("#lector").hidden = true;
  pintarBotonEscuchar();
}
function pintarPausaLector() { const b = $("#lectorPausa"); b.innerHTML = icono(lector.pausado ? "i-play" : "i-pausa"); b.setAttribute("aria-label", lector.pausado ? "Seguir leyendo" : "Pausar lectura"); }
function pintarBotonEscuchar() {
  $$("[data-escuchar]").forEach(b => {
    const on = lector.activo && lector.boton === b;
    b.innerHTML = on ? `${lector.pausado ? "Seguir lectura" : "Pausar lectura"} ${icono(lector.pausado ? "i-play" : "i-pausa")}` : `Escuchar ${icono("i-sonido")}`;
    b.setAttribute("aria-label", on ? (lector.pausado ? "Seguir lectura" : "Pausar lectura") : "Escuchar esta sección");
  });
}
function alternarLecturaSeccion(b) {
  if (lector.activo && lector.boton === b) return alternarPausaLector();
  leer(document.getElementById(b.dataset.escuchar), b);
}
function alternarPausaLector() {
  if (!lector.activo) return;
  lector.pausado = !lector.pausado;
  if (lector.pausado) speechSynthesis.pause(); else speechSynthesis.resume();
  pintarPausaLector(); pintarBotonEscuchar();
}
$("#lectorPausa").addEventListener("click", alternarPausaLector);
$("#lectorDetener").addEventListener("click", detenerLectura);
$("#lectorVel").addEventListener("click", () => { const vs = [0.75, 1, 1.25, 1.5]; ajustes.vel = vs[(vs.indexOf(+ajustes.vel) + 1) % vs.length]; aplicarAjustes(); if (lector.activo) reiniciarFrase(); });
addEventListener("pagehide", () => { try { speechSynthesis.cancel(); } catch {} });

/* Tooltips con nombre y atajo */
function iniciarTooltips() {
  const tip = $("#tooltip");
  let t = 0, actual = null;
  const mostrar = el => {
    tip.innerHTML = esc(el.dataset.tip) + (el.dataset.kbd ? ` <kbd>${esc(el.dataset.kbd)}</kbd>` : "");
    try { tip.showPopover(); } catch {}
    const r = el.getBoundingClientRect(), tr = tip.getBoundingClientRect();
    let top = r.bottom + 8; if (top + tr.height > innerHeight - 8) top = r.top - tr.height - 8;
    tip.style.top = top + "px"; tip.style.left = Math.max(8, Math.min(innerWidth - tr.width - 8, r.left + r.width / 2 - tr.width / 2)) + "px";
    actual = el;
  };
  const ocultar = () => { clearTimeout(t); actual = null; try { tip.hidePopover(); } catch {} };
  document.addEventListener("pointerover", e => {
    const el = e.target.closest?.("[data-tip]");
    if (!el || el === actual || e.pointerType === "touch") return;
    clearTimeout(t); t = setTimeout(() => mostrar(el), 450);
  });
  document.addEventListener("pointerout", e => { const el = e.target.closest?.("[data-tip]"); if (el && !el.contains(e.relatedTarget)) ocultar(); });
  document.addEventListener("focusin", e => { const el = e.target.closest?.("[data-tip]"); if (el && el.matches(":focus-visible")) mostrar(el); else ocultar(); });
  document.addEventListener("focusout", ocultar);
  document.addEventListener("click", ocultar, true);
  addEventListener("scroll", ocultar, { passive: true });
  document.addEventListener("keydown", e => { if (e.key === "Escape") ocultar(); });
  addEventListener("hashchange", ocultar);
  setInterval(() => { if (actual && (!actual.isConnected || !actual.checkVisibility?.() || !actual.matches(":hover, :focus"))) ocultar(); }, 1000);
}

/* Aparición suave al desplazarse */
function iniciarRevelado() {
  if (!("IntersectionObserver" in window)) return;
  const els = $$(".sec-cabeza, .bv-cabeza, .bv-marco, .nov-cabeza, .bento > *, .info-util, .pasos > li, .cta-barra, .vis-grid > *, .vis-col > *, .con-izq, .formulario, .boletin");
  const io = new IntersectionObserver(ents => ents.forEach(en => { if (en.isIntersecting) { en.target.classList.add("visto"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" });
  els.forEach(el => { const r = el.getBoundingClientRect(); if (r.top < innerHeight) return; el.classList.add("revela"); io.observe(el); });
}

/* Lapi */
let lapi = null;

/* Arranque */
aplicarAjustes();
iniciarNav(); iniciarHero(); iniciarBienvenida(); iniciarFrase(); iniciarNovedades(); iniciarMomentos(); pintarCategorias();
iniciarRecorrido(); iniciarVisitanos(); iniciarContacto(); iniciarPie(); iniciarTooltips();
pintarContadores(); pintarTop5(); ruta(); iniciarRevelado();
escuchar("menu", () => { pintarCategorias(); if (vista === "pagina") pintarPagina(rutaActual(), { enfocar: false, conservarScroll: true }); if (cajon.open) pintarCajon(); });
cargarMenu();
if (pedidoActual) vigilarPedido();
lapi = iniciarLapi({
  C, $, $$, esc, dinero, folioTxt, icono, store, escuchar, avisar, reducido,
  precioBase, disponible, comboPrecio, agregar, infoLinea, cuenta, total, lineas: () => carrito.lineas,
  quitarLinea, enviarPedido, pedido: () => pedidoActual, prefs, guardarPrefs,
  abrirCarrito, abrirConfirmacion, abrirArtivive: () => abrirDialogo($("#artivive")), abrirContacto, irAlRecorrido,
  irA, slugDe
});
