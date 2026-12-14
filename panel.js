(() => {
const $ = s => document.querySelector(s);
const money = n => "$" + Number(n).toFixed(2);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let token = sessionStorage.getItem("laplace-admin") || "";
let view = "pedidos", known = new Set(), first = true, poll;

async function api(path, opts = {}) {
  const r = await fetch("/api/admin" + path, {...opts, headers: {"Authorization": "Bearer " + token, "Content-Type": "application/json"}});
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { logout("La clave no es correcta o cambió."); throw new Error("401"); }
  if (!r.ok) throw new Error(data.error || "Error del servidor");
  return data;
}
const patch = (path, body) => api(path, {method: "PATCH", body: JSON.stringify(body)});
function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("on"); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("on"), 2200); }
const hora = s => new Date(s.replace(" ", "T") + "Z").toLocaleTimeString("es-MX", {hour: "2-digit", minute: "2-digit"});

/* Pedidos */
const COLS = [["nuevo", "Nuevos"], ["preparando", "Preparando"], ["listo", "Listos para entregar"]];
const NEXT = {nuevo: ["preparando", "Preparar"], preparando: ["listo", "Marcar listo"], listo: ["entregado", "Entregado"]};
async function loadPedidos() {
  const {pedidos, hoy} = await api("/pedidos");
  $("#sn").textContent = hoy.n; $("#st").textContent = money(hoy.t);
  const nuevos = pedidos.filter(p => p.estado === "nuevo").length;
  $("#bp").textContent = nuevos || "";
  document.title = (nuevos ? `(${nuevos}) ` : "") + "Panel Laplace";
  const fresh = pedidos.filter(p => !known.has(p.id));
  if (!first && fresh.length) toast(fresh.length === 1 ? `Nuevo pedido ${folio(fresh[0].id)}` : `${fresh.length} pedidos nuevos`);
  $("#cols").innerHTML = COLS.map(([k, label]) => {
    const list = pedidos.filter(p => p.estado === k);
    return `<div class="col"><h2>${label} <span>${list.length}</span></h2><div class="list">${list.length ? list.map(p => `
      <article class="o${!first && !known.has(p.id) ? " fresh" : ""}">
        <div class="o-h"><b>${folio(p.id)} · ${esc(p.nombre)}</b><small>${hora(p.creado)}</small></div>
        <span class="tag${p.modalidad === "en el local" ? " local" : ""}">${esc(p.modalidad)}</span>
        <ul>${p.items.map(i => `<li><span>${i.cantidad} × ${esc(i.nombre)}</span><span>${money(i.precio * i.cantidad)}</span></li>`).join("")}</ul>
        <div class="o-t"><span>Total</span><span>${money(p.total)}</span></div>
        <div class="acts"><button class="b" data-id="${p.id}" data-e="${NEXT[k][0]}">${NEXT[k][1]}</button>${k === "nuevo" ? `<button class="b r" data-id="${p.id}" data-e="cancelado">Cancelar</button>` : ""}</div>
      </article>`).join("") : `<p class="empty">Sin pedidos.</p>`}</div></div>`;
  }).join("");
  pedidos.forEach(p => known.add(p.id)); first = false;
}
$("#cols").addEventListener("click", async e => {
  const b = e.target.closest("[data-e]"); if (!b) return;
  if (b.dataset.e === "cancelado" && !confirm(`¿Cancelar el pedido ${folio(b.dataset.id)}?`)) return;
  b.disabled = true;
  try { await patch("/pedidos/" + b.dataset.id, {estado: b.dataset.e}); await loadPedidos(); }
  catch (x) { if (x.message !== "401") toast(x.message); b.disabled = false; }
});

const folio = id => "#" + String(id).padStart(4, "0");

/* Mensajes */
async function loadMensajes() {
  const {mensajes} = await api("/mensajes");
  $("#bm").textContent = mensajes.filter(m => !m.leido).length || "";
  $("#msgs").innerHTML = mensajes.length ? mensajes.map(m => `
    <article class="msg${m.leido ? "" : " new"}">
      <div class="o-h"><b>${esc(m.nombre)}</b><small>${new Date(m.creado.replace(" ", "T") + "Z").toLocaleString("es-MX", {dateStyle: "medium", timeStyle: "short"})}</small></div>
      ${m.tema ? `<span class="tag">${esc(m.tema)}</span> ` : ""}<small>#M-${String(m.id).padStart(4, "0")}</small><br><a href="mailto:${encodeURIComponent(m.correo)}">${esc(m.correo)}</a>${m.fecha ? `<p><b>Para el ${new Date(m.fecha + "T12:00:00").toLocaleDateString("es-MX", {weekday: "long", day: "numeric", month: "long"})} · ${m.personas} personas</b></p>` : ""}
      <p>${esc(m.mensaje)}</p>
      <div class="acts"><button class="b g" data-m="${m.id}" data-l="${m.leido ? 0 : 1}">${m.leido ? "Marcar como no leído" : "Marcar como leído"}</button></div>
    </article>`).join("") : `<p class="empty">Aún no hay mensajes.</p>`;
}
$("#msgs").addEventListener("click", async e => {
  const b = e.target.closest("[data-m]"); if (!b) return;
  try { await patch("/mensajes/" + b.dataset.m, {leido: b.dataset.l === "1"}); loadMensajes(); } catch (x) { if (x.message !== "401") toast(x.message); }
});

/* Productos */
async function loadProductos() {
  const {productos} = await api("/productos");
  $("#prods").innerHTML = productos.map(p => `<tr>
    <td class="pn"><img src="/${esc(p.img || "")}" alt="" width="40" height="40">${esc(p.n)}</td><td>${esc(p.c)}</td>
    <td><label><span hidden>Precio de ${esc(p.n)}</span><input type="number" min="1" max="9999" step="0.5" value="${p.p}" data-p="${p.id}"></label></td>
    <td><label class="sw"><input type="checkbox" role="switch" ${p.disponible ? "checked" : ""} data-d="${p.id}" aria-label="${esc(p.n)} disponible"><span></span></label></td></tr>`).join("");
}
$("#prods").addEventListener("change", async e => {
  const t = e.target;
  try {
    if (t.dataset.p) { await patch("/productos/" + t.dataset.p, {precio: +t.value}); toast("Precio actualizado"); }
    if (t.dataset.d) { await patch("/productos/" + t.dataset.d, {disponible: t.checked}); toast(t.checked ? "Producto disponible" : "Producto oculto del menú"); }
  } catch (x) { if (x.message !== "401") { toast(x.message); loadProductos(); } }
});

/* Vistas y sondeo */
const LOAD = {pedidos: loadPedidos, mensajes: loadMensajes, productos: loadProductos};
document.querySelector(".tabs").addEventListener("click", e => {
  const b = e.target.closest("[data-v]"); if (!b) return;
  view = b.dataset.v;
  document.querySelectorAll(".tabs button").forEach(x => x.setAttribute("aria-selected", x === b));
  Object.keys(LOAD).forEach(k => $("#v-" + k).hidden = k !== view);
  LOAD[view]().catch(() => {});
});
async function tick() {
  try {
    await loadPedidos();
    if (view === "mensajes") await loadMensajes(); else api("/mensajes").then(r => $("#bm").textContent = r.mensajes.filter(m => !m.leido).length || "").catch(() => {});
    $("#live").classList.remove("off"); $("#live span").textContent = "En vivo";
  } catch (x) { if (x.message !== "401") { $("#live").classList.add("off"); $("#live span").textContent = "Sin conexión, reintentando…"; } }
}
function start() { $("#login").hidden = true; $("#app").hidden = false; first = true; known.clear(); tick(); clearInterval(poll); poll = setInterval(tick, 5000); }
function logout(msg) {
  clearInterval(poll); token = ""; sessionStorage.removeItem("laplace-admin");
  $("#app").hidden = true; $("#login").hidden = false; $("#lerr").textContent = msg || ""; $("#tk").focus();
}
$("#lf").onsubmit = async e => {
  e.preventDefault(); token = $("#tk").value.trim();
  try { await api("/pedidos"); sessionStorage.setItem("laplace-admin", token); $("#tk").value = ""; start(); } catch (x) { if (x.message !== "401") $("#lerr").textContent = "No se pudo conectar con el servidor."; }
};
$("#out").onclick = () => logout();
if (token) start(); else $("#tk").focus();
})();
