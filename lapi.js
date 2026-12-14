// Lapi · asistente de Cafetería Laplace
// Funciona con reglas sencillas (sin servicios externos): entiende palabras clave, arma el pedido
// paso a paso, lo envía al mismo servidor que la página y avisa cuando está listo.
export function iniciarLapi(ctx) {
  const { C, $, $$, esc, dinero, folioTxt, icono, avisar, escuchar } = ctx;
  const raiz = $("#lapi"), panel = $("#lapiPanel"), conv = $("#lapiConv"), form = $("#lapiForm"), inp = $("#lapiInput"), btnEnviar = $("#lapiEnviar"), lanz = $("#lapiLanzador");
  const AV = `<svg class="lapi-av" aria-hidden="true"><use href="#lapi-av"/></svg>`;
  let abierto = false, iniciado = false, grupo = null, cola = Promise.resolve();
  let paso = null;            // "mas" | "modalidad" | "nombre" | "revisar"
  let ultimaDuda = "";
  const dormir = ms => new Promise(r => setTimeout(r, ms));
  // En el celular el chat ocupa la pantalla: al llevarte a otra parte, se cierra
  const ir = h => { ctx.irA(h); if (innerWidth < 600) setTimeout(cerrar, 500); };
  const irRecorrido = n => { ctx.irAlRecorrido(n); if (innerWidth < 600) setTimeout(cerrar, 500); };
  const hora = () => new Date().toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });

  /* Pintar mensajes */
  const bajar = () => { conv.scrollTop = conv.scrollHeight; };
  function cerrarGrupo() { grupo = null; }
  function nuevoGrupo() {
    grupo = document.createElement("div");
    grupo.className = "chat-grupo";
    grupo.innerHTML = AV;
    conv.append(grupo);
    return grupo;
  }
  function yo(texto) {
    cerrarGrupo();
    const p = document.createElement("p");
    p.className = "msg msg--yo"; p.textContent = texto;
    conv.append(p); bajar();
  }
  function pintarParte(parte) {
    if (typeof parte === "string" || parte.html) {
      const p = document.createElement("p");
      p.className = "msg msg--lapi";
      if (typeof parte === "string") p.textContent = parte; else p.innerHTML = parte.html;
      (grupo || nuevoGrupo()).append(p);
    } else if (parte.tarjeta) {
      const d = document.createElement("div");
      d.innerHTML = parte.tarjeta;
      const el = d.firstElementChild;
      (grupo || nuevoGrupo()).append(el);
      parte.alPintar?.(el);
    } else if (parte.chips) {
      cerrarGrupo();
      const c = document.createElement("div");
      c.className = "chips-chat"; c.setAttribute("role", "group"); c.setAttribute("aria-label", "Respuestas rápidas");
      parte.chips.forEach(ch => {
        const b = document.createElement(ch.href ? "a" : "button");
        if (ch.href) { b.href = ch.href; if (/^https?:/.test(ch.href)) { b.target = "_blank"; b.rel = "noopener"; } }
        else b.type = "button";
        b.innerHTML = esc(ch.t) + (ch.icono ? icono(ch.icono) : "");
        b.addEventListener("click", e => {
          if (!ch.href) e.preventDefault();
          if (ch.unaVez !== false) $$("button", c).forEach(x => x.disabled = true);
          if (!ch.callado) yo(ch.dice || ch.t);
          ch.fn?.();
        });
        c.append(b);
      });
      conv.append(c);
    } else if (parte.productos) {
      cerrarGrupo();
      const c = document.createElement("div");
      c.className = "carrusel-chat"; c.setAttribute("role", "list"); c.setAttribute("aria-label", "Productos");
      c.innerHTML = parte.productos.map(id => {
        const p = C.porId(id);
        return `<article class="carta" role="listitem"><img src="${C.fotoDe(p)}" alt="" width="140" height="92" loading="lazy"><div><b>${esc(p.nombre)}</b><small>${esc(p.cat === "antojos" ? p.corto : p.pres)}</small>
          <p><span>${dinero(ctx.precioBase(id))} MXN</span><button type="button" data-id="${id}" aria-label="Agregar ${esc(p.nombre)}">${icono("i-mas")}</button></p></div></article>`;
      }).join("");
      c.addEventListener("click", e => { const b = e.target.closest("[data-id]"); if (b) agregarDesdeChat(+b.dataset.id); });
      conv.append(c);
    }
    bajar();
  }
  // Lapi "escribe" antes de cada mensaje
  function decir(...partes) {
    cola = cola.then(async () => {
      for (const parte of partes) {
        if (!ctx.reducido() && (typeof parte === "string" || parte.html || parte.tarjeta)) {
          const t = document.createElement("p");
          t.className = "msg msg--lapi escribiendo"; t.setAttribute("aria-hidden", "true"); t.innerHTML = "<i></i><i></i><i></i>";
          (grupo || nuevoGrupo()).append(t); bajar();
          await dormir(Math.min(1100, 380 + (typeof parte === "string" ? parte.length * 9 : 420)));
          t.remove();
        }
        pintarParte(parte);
      }
    });
    return cola;
  }

  /* Datos útiles */
  const topIds = (n = 8) => [...C.PRODUCTOS].filter(p => ctx.disponible(p.id)).sort((a, b) => b.base - a.base).slice(0, n).map(p => p.id);
  const resumenPedido = () => ctx.lineas().map(l => { const i = ctx.infoLinea(l); return `${l.cant} × ${i.nombre}`; }).join(", ");
  const CHIPS_INICIO = () => ({ chips: [
    { t: "Ver el menú", fn: verMenu }, { t: "Hacer un pedido", fn: hacerPedido },
    { t: "Horario y ubicación", fn: horarioUbicacion }, { t: "Recorrido 360°", fn: recorrido }] });

  /* Flujos */
  function bienvenida() {
    const h = document.createElement("p"); h.className = "chat-hora"; h.textContent = "Hoy · " + hora(); conv.append(h);
    decir("¡Hola! Soy Lapi, el asistente de Cafetería Laplace.", "Te ayudo a ver el menú, hacer tu pedido o conocer el local. ¿Qué necesitas?", CHIPS_INICIO());
  }
  function volverAlInicio() { paso = null; decir("¿En qué más te ayudo?", CHIPS_INICIO()); }
  function verMenu() {
    decir("Esto es lo que tenemos hoy. Desliza para ver todo:", { productos: topIds(8) },
      { chips: [{ t: "Hacer un pedido", fn: hacerPedido }, { t: "Ver todo el menú", fn: () => { ir("#/menu"); decir("Te abrí el menú completo. Ahí eliges tamaño, leche y extras."); } }, { t: "Volver al inicio", fn: volverAlInicio }] });
  }
  function hacerPedido() {
    const n = ctx.cuenta();
    if (n) {
      paso = "mas";
      return decir(`Llevas ${n} ${n === 1 ? "producto" : "productos"} en tu pedido: ${resumenPedido()}.`, "¿Agregas algo más o lo cerramos?",
        { chips: [{ t: "Es todo", fn: esTodo }, { t: "Agregar algo más", fn: () => decir("Toca + en lo que se te antoje:", { productos: topIds(8) }) }] });
    }
    paso = "mas";
    decir("¡Va! ¿Qué se te antoja? Toca + para agregarlo o escríbeme, por ejemplo: “un capuchino”.", { productos: topIds(8) });
  }
  function agregarDesdeChat(id, cant = 1, eco = true) {
    const p = C.porId(id);
    if (!ctx.agregar({ id, cant }, { aviso: false })) return decir(`El ${p.nombre} se agotó por hoy. ¿Te late otro?`, { productos: topIds(6).filter(x => x !== id) });
    if (eco) yo(`${cant > 1 ? cant + " × " : ""}${p.nombre}`);
    paso = "mas";
    const sel = C.seleccionInicial(p), unit = C.precioUnitario(p, ctx.precioBase(id), sel), det = C.describir(p, sel);
    decir(`Listo, agregué ${cant} × ${p.nombre}${det ? " (" + det + ")" : ""}: ${dinero(unit * cant)}.`, "¿Algo más?",
      { chips: [{ t: "Es todo", fn: esTodo }, { t: "Agregar algo más", fn: () => decir("Toca + en lo que quieras:", { productos: topIds(8).filter(x => x !== id) }) },
        { t: "Cambiar tamaño o leche", fn: () => { ir(`#/menu/${ctx.slugDe(p)}/${id}`); decir("Te abrí el producto: elige tamaño, leche y extras, y guárdalo con “Agregar al pedido”. Si ya no quieres el de la versión normal, quítalo en “Mi pedido”."); } }] });
  }
  function esTodo() {
    if (!ctx.cuenta()) return hacerPedido();
    paso = "modalidad";
    decir("¿Para llevar o aquí?", { chips: [{ t: "Para llevar", fn: () => elegirModalidad("para llevar") }, { t: "Aquí en el local", fn: () => elegirModalidad("en el local") }] });
  }
  function elegirModalidad(m) {
    ctx.prefs.modalidad = m; ctx.guardarPrefs();
    paso = "nombre";
    const n = ctx.prefs.nombre;
    decir("¿A nombre de quién?", ...(n ? [{ chips: [{ t: n, fn: () => recibirNombre(n, true) }, { t: "Otro nombre", fn: () => { decir("Escríbelo abajo, por favor."); inp.focus(); } }] }] : []));
    if (!n) setTimeout(() => inp.focus({ preventScroll: true }), 400);
    inp.placeholder = "Escribe tu nombre…";
  }
  function recibirNombre(txt, yaDicho = false) {
    const nombre = txt.replace(/^\s*(me llamo|mi nombre es|soy|a nombre de|es para|para)\s+/i, "").replace(/[^\p{L}\p{M}\s.'-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!nombre) return decir("¿Me lo escribes otra vez? Solo necesito tu nombre.");
    ctx.prefs.nombre = nombre; ctx.guardarPrefs();
    inp.placeholder = "Escribe tu mensaje…";
    paso = "revisar";
    decir(`Listo, ${nombre.split(" ")[0]}. Revisa tu pedido:`, tarjetaRevisar());
  }
  function tarjetaRevisar() {
    const ls = ctx.lineas(), m = ctx.prefs.modalidad === "en el local" ? "En el local" : "Para llevar";
    const filas = ls.map(l => { const i = ctx.infoLinea(l); return `<p class="fila"><span>${l.cant} × ${esc(i.nombre)}</span><b>${dinero(i.unit * l.cant)}</b></p>`; }).join("");
    return { tarjeta: `<div class="tarjeta-chat"><h4>Revisa tu pedido</h4>${filas}<p class="fila"><span>Modalidad</span><b>${m}</b></p><p class="fila"><span>A nombre de</span><b>${esc(ctx.prefs.nombre)}</b></p>
      <p class="fila total"><span>Total</span><b>${dinero(ctx.total())} MXN</b></p><button class="btn btn-morado" type="button" data-confirmar>Confirmar pedido</button><button class="btn btn-borde-morado" type="button" data-cambiar>Cambiar algo</button></div>`,
      alPintar: el => {
        $("[data-confirmar]", el).addEventListener("click", e => { $$("button", el).forEach(b => b.disabled = true); yo("Confirmar pedido"); confirmar(); });
        $("[data-cambiar]", el).addEventListener("click", () => { $$("button", el).forEach(b => b.disabled = true); yo("Cambiar algo"); cambiarAlgo(); });
      } };
  }
  async function confirmar() {
    if (!ctx.cuenta()) { paso = null; return decir("Tu pedido está vacío. ¿Armamos uno?", { chips: [{ t: "Hacer un pedido", fn: hacerPedido }] }); }
    try {
      await cola;
      const p = await ctx.enviarPedido({ nombre: ctx.prefs.nombre, modalidad: ctx.prefs.modalidad || "para llevar" });
      paso = null;
      decir({ tarjeta: `<div class="tarjeta-ok"><span class="check">${icono("i-check")}</span><h4>¡Pedido recibido!</h4><small>FOLIO</small><b class="folio">${folioTxt(p.folio)}</b>
        <p>Recógelo en la barra en unos ${p.estimado} minutos. Te aviso aquí mismo cuando esté listo.</p></div>` },
        { chips: [{ t: "Ver recorrido 360°", fn: () => { irRecorrido(2); decir("Te llevé a la barra del recorrido: ahí recoges tu pedido."); } }, { t: "Ver mi pedido", fn: ctx.abrirConfirmacion, callado: true }, { t: "Volver al inicio", fn: volverAlInicio }] });
    } catch (e) {
      decir(`Uy, no pude enviar tu pedido: ${e.message}`, { chips: [{ t: "Intentar de nuevo", fn: confirmar }, { t: "Abrir mi pedido", fn: ctx.abrirCarrito, callado: true }] });
    }
  }
  function cambiarAlgo() {
    paso = "mas";
    ctx.abrirCarrito();
    decir("Claro. Abrí “Mi pedido” para que cambies cantidades o quites algo. Cuando termines, confírmalo ahí o dime “es todo”.", { chips: [{ t: "Es todo", fn: esTodo }, { t: "Agregar algo más", fn: () => decir("Toca + en lo que quieras:", { productos: topIds(8) }) }] });
  }
  function horarioUbicacion() {
    const e = C.estadoLocal(), t = C.ahoraCDMX();
    const hoy = e.abierto ? `Hoy abrimos hasta las ${e.cierra}.` : `Ahora estamos cerrados; ${e.detalle.toLowerCase()}.`;
    const filas = [["Lunes a viernes", "7:00 – 20:00", [1, 2, 3, 4, 5]], ["Sábado", "Cerrado", [6]], ["Domingo", "Cerrado", [0]]]
      .map(([d, h, dias]) => `<p class="fila"><span>${dias.includes(t.dia) ? "<b>" + d + "</b>" : d}</span><b>${h}</b></p>`).join("");
    decir(`Estamos en Canela 616, esquina con 3er Andador Canela, en Granjas México. ${hoy}`,
      { tarjeta: `<div class="tarjeta-chat"><p class="estado-mini${e.abierto ? "" : " cerrado"}"><span class="punto"></span>${e.titulo} <small>· ${esc(e.detalle.toLowerCase())}</small></p>${filas}
        <a class="btn btn-morado" href="${C.MAPS_URL}" target="_blank" rel="noopener">Abrir en Maps ${icono("i-diag")}</a></div>` },
      { chips: [{ t: "Hacer un pedido", fn: hacerPedido }, { t: "Volver al inicio", fn: volverAlInicio }] });
  }
  function recorrido() {
    decir("Recorre la cafetería por dentro antes de venir:",
      { tarjeta: `<div class="tarjeta-chat rec"><img src="imagenes/recorrido/panorama.jpg" alt="Interior de la cafetería" width="300" height="120" loading="lazy"><div><h4>Recorrido virtual 360°</h4><small>5 paradas · 2 min · sin descargar nada</small>
        <button class="btn btn-morado" type="button" data-abrir-rec>Abrir recorrido</button></div></div>`,
        alPintar: el => $("[data-abrir-rec]", el).addEventListener("click", () => { irRecorrido(0); }) },
      { chips: [{ t: "Ver el menú", fn: verMenu }, { t: "Volver al inicio", fn: volverAlInicio }] });
  }
  function planB(texto) {
    ultimaDuda = texto;
    decir("Esa todavía no me la sé.", "Puedo pasarte con alguien del equipo, o elige una opción:",
      { chips: [{ t: "Hablar con una persona", fn: hablarConPersona }, { t: "Ver el menú", fn: verMenu }, { t: "Horario y ubicación", fn: horarioUbicacion }] });
  }
  function hablarConPersona() {
    ctx.abrirContacto({ tema: "duda", mensaje: ultimaDuda });
    decir("Te llevé al formulario con tu pregunta. Alguien del equipo te responde en menos de 24 h.", { chips: [{ t: "Volver al inicio", fn: volverAlInicio }] });
    if (innerWidth < 600) setTimeout(cerrar, 900);
  }

  /* Entender lo que escriben */
  const ALIAS = C.PRODUCTOS.flatMap(p => (p.alias || [C.plano(p.nombre)]).map(a => [C.plano(a), p.id])).sort((a, b) => b[0].length - a[0].length);
  const NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };
  function producto(t) {
    const s = " " + t + " ";
    for (const [a, id] of ALIAS) if (s.includes(" " + a + " ") || s.includes(" " + a + "s ") || s.includes(" " + a + "es ")) return { id, alias: a };
    return null;
  }
  function cantidad(t, alias) {
    const m = t.match(new RegExp("(\\d{1,2}|un|una|uno|dos|tres|cuatro|cinco|seis)\\s+(?:\\w+\\s+)?" + alias.split(" ")[0]));
    if (!m) return 1;
    return Math.max(1, Math.min(20, NUM[m[1]] || +m[1] || 1));
  }
  const R = (...p) => new RegExp("(^|\\s)(" + p.join("|") + ")(?=\\s|$)");
  const INTENCIONES = [
    ["estado", R("mi pedido", "estado", "folio", "ya esta", "esta listo", "cuanto falta", "como va")],
    ["gracias", R("gracias", "muchas gracias", "te agradezco", "chido", "perfecto")],
    ["adios", R("adios", "bye", "hasta luego", "nos vemos")],
    ["persona", R("persona", "humano", "alguien", "encargado", "encargada", "gerente", "hablar con", "telefono", "whatsapp", "correo", "llamar")],
    ["cancelar", R("cancelar", "cancela", "cambiar mi pedido", "modificar")],
    ["carrito", R("carrito", "ver pedido", "ver mi pedido", "bolsa")],
    ["precio", R("cuanto cuesta", "cuanto sale", "cuanto vale", "cuanto es", "precio", "precios", "costo", "cuesta")],
    ["pedir", R("pedir", "ordenar", "orden", "quiero", "quisiera", "me das", "dame", "me da", "comprar", "hacer un pedido", "pido", "se me antoja", "antoja")],
    ["menu", R("menu", "carta", "que tienen", "que venden", "que hay", "productos", "bebidas", "opciones", "recomiendas", "recomendacion", "sugerencia")],
    ["horario", R("horario", "horarios", "hora", "abren", "cierran", "abierto", "abiertos", "cerrado", "abre", "cierra", "domingo", "sabado", "fin de semana")],
    ["ubicacion", R("donde", "ubicacion", "direccion", "llegar", "como llego", "mapa", "maps", "ubicados", "estacionamiento", "estacionar")],
    ["recorrido", R("recorrido", "360", "por dentro", "tour", "conocer el local", "fotos", "como es el lugar", "virtual")],
    ["leche", R("leche", "avena", "vegetal", "deslactosada", "lactosa", "almendra", "soya", "coco")],
    ["azucar", R("azucar", "endulzante", "splenda", "stevia", "diabetico", "diabetica")],
    ["pago", R("pago", "pagar", "pagos", "tarjeta", "efectivo", "transferencia")],
    ["factura", R("factura", "facturar", "rfc")],
    ["mascota", R("perro", "perrito", "perrita", "gato", "mascota", "mascotas", "pet friendly")],
    ["evento", R("evento", "eventos", "terraza", "reservar", "reservacion", "apartar", "cumpleanos", "fiesta", "grupo", "oficina", "pedido grande")],
    ["wifi", R("wifi", "wi fi", "internet", "enchufe", "enchufes", "trabajar", "laptop", "estudiar")],
    ["tiempo", R("cuanto tarda", "cuanto tardan", "tiempo", "demora", "tardan", "rapido")],
    ["promo", R("promo", "promocion", "promociones", "descuento", "descuentos", "oferta", "ofertas", "2x1", "2 x 1", "jueves", "combo", "combos")],
    ["artivive", R("artivive", "realidad aumentada", "pizarron", "ra")],
    ["temporada", R("temporada", "otono", "dia de muertos", "pumpkin", "calabaza")],
    ["alergia", R("alergia", "alergias", "alergico", "alergica", "gluten", "nuez", "cacahuate", "celiaco")],
    ["vegano", R("vegano", "vegana", "vegetariano", "vegetariana")],
    ["saludo", R("hola", "buenas", "buenos dias", "buenas tardes", "buenas noches", "que tal", "hey", "ola")],
    ["inicio", R("inicio", "volver", "empezar", "ayuda", "opciones")]
  ];
  const intencion = t => (INTENCIONES.find(([, re]) => re.test(t)) || [null])[0];

  function responder(texto) {
    const t = C.plano(texto);
    if (!t) return;
    if (paso === "nombre" && !intencion(t) && !producto(t) && t.split(" ").length <= 5) return recibirNombre(texto, true);
    if (paso === "modalidad") {
      if (/llevar/.test(t)) return elegirModalidad("para llevar");
      if (/(aqui|local|quedo|mesa|comer)/.test(t)) return elegirModalidad("en el local");
    }
    if (paso === "mas" && /^(no|nop|nada|nada mas|es todo|eso es todo|listo|ya|ya es todo|asi esta bien|seria todo)( gracias)?$/.test(t)) return esTodo();
    if (paso === "revisar" && /^(si|confirmar|confirmo|dale|va|ok|okay|confirmar pedido)$/.test(t)) return confirmar();
    const prod = producto(t), i = intencion(t);
    if (prod && (i === "pedir" || i === null || i === "menu" || i === "temporada")) {
      const p = C.porId(prod.id);
      if (i === "pedir" || /^(\d+|un|una|dos|tres)\s/.test(t)) return agregarDesdeChat(prod.id, cantidad(t, prod.alias), false);
      if (i === "temporada" && !/(latte|frio|frappe|caliente)/.test(t)) { /* sigue abajo con temporada */ }
      else return infoProducto(p);
    }
    if (prod && i === "precio") return infoProducto(C.porId(prod.id));
    switch (i) {
      case "saludo": return decir("¡Hola! ¿Qué se te antoja hoy?", CHIPS_INICIO());
      case "gracias": return decir("¡Con gusto! ¿Te ayudo con algo más?", CHIPS_INICIO());
      case "adios": return decir("¡Gracias por pasar! Aquí estoy si necesitas algo.");
      case "inicio": return volverAlInicio();
      case "pedir": return hacerPedido();
      case "menu": return verMenu();
      case "precio": return decir("Los precios van de $30 a $72. ¿De qué producto quieres saber? También puedes ver el menú:", { productos: topIds(8) });
      case "horario": case "ubicacion": return horarioUbicacion();
      case "recorrido": return recorrido();
      case "estado": return estadoPedido();
      case "carrito": ctx.abrirCarrito(); return decir("Abrí “Mi pedido”. Ahí puedes cambiar cantidades o confirmarlo.");
      case "cancelar": return decir("Si aún no empezamos a prepararlo, sí se puede. Avísanos en la barra con tu folio o escríbenos y lo ajustamos.", { chips: [{ t: "Hablar con una persona", fn: hablarConPersona }, { t: "Ver mi pedido", fn: ctx.abrirConfirmacion, callado: true }] });
      case "persona": ultimaDuda = ultimaDuda || texto; return hablarConPersona();
      case "leche": return decir(ctx.prefs && C.avenaGratis() ? "Tenemos leche entera, deslactosada y de avena. La de avena no cuesta extra hasta el 15 de diciembre." : "Tenemos leche entera, deslactosada y de avena (la de avena cuesta $8 extra).", "La eliges al abrir cada bebida en el menú.", { chips: [{ t: "Ver el menú", fn: verMenu }] });
      case "azucar": return decir("Cualquier bebida te la preparamos sin azúcar, sin costo. Márcalo en “Extras” al elegirla en el menú.", { chips: [{ t: "Ver el menú", fn: verMenu }] });
      case "pago": return decir("Pagas al recoger, en efectivo o con tarjeta. No pedimos datos de pago en línea.");
      case "factura": return decir("Sí. Pídela en la barra con tu folio el mismo día de tu compra.");
      case "mascota": return decir("Sí, tu perro es bienvenido en la terraza.");
      case "evento": ultimaDuda = texto; return decir("¡Claro! Para eventos o pedidos grandes escríbenos con la fecha y cuántas personas serán. Respondemos en menos de 24 h.", { chips: [{ t: "Ir al formulario", fn: () => { ctx.abrirContacto({ tema: /evento|terraza|cumple|fiesta|reserv/.test(t) ? "evento" : "pedido", mensaje: texto }); if (innerWidth < 600) cerrar(); } }, { t: "Ver el menú", fn: verMenu }] });
      case "wifi": return decir("Junto al ventanal hay enchufes y buena luz para trabajar. Pregunta en la barra por el wifi.", { chips: [{ t: "Ver el ventanal", fn: () => irRecorrido(1) }] });
      case "tiempo": return decir(`En promedio, unos ${C.TIEMPO_PROMEDIO} minutos desde que confirmas. Te aviso aquí cuando esté listo.`);
      case "promo": return decir(`Esto tenemos ahora: jueves de chai 2 × 1 de 5 a 7 pm, leche de avena ${C.avenaGratis() ? "sin costo hasta el 15 de diciembre" : "en todas las bebidas"} y combos según la hora del día desde ${dinero(ctx.comboPrecio("manana"))}.`, { chips: [{ t: "Ver combos", fn: () => ir("#momentos"), callado: false }, { t: "Hacer un pedido", fn: hacerPedido }] });
      case "artivive": return decir("Abre la app Artivive y apunta tu cámara al pizarrón de la entrada: el menú se anima con música. Es gratis.", { chips: [{ t: "Cómo funciona", fn: ctx.abrirArtivive, callado: true }, { t: "Ver el menú", fn: verMenu }] });
      case "temporada": return decir("Pumpkin Spice está de vuelta: calabaza, canela y espresso de la casa. Lo tienes caliente, frío o en frappé:", { productos: [17, 10, 22] });
      case "alergia": return decir("Nuestros productos pueden contener leche, gluten, soya y frutos secos. Si tienes una alergia, avísanos en la barra antes de que preparemos tu pedido.");
      case "vegano": return decir("Cualquier bebida puede ir con leche de avena. Para comer, pregunta en la barra qué hay sin ingredientes de origen animal ese día.");
    }
    if (prod) return infoProducto(C.porId(prod.id));
    planB(texto);
  }
  function infoProducto(p) {
    const o = C.opcionesDe(p), b = ctx.precioBase(p.id);
    if (!ctx.disponible(p.id)) return decir(`El ${p.nombre} se agotó por hoy. ¿Te late otro?`, { productos: topIds(6).filter(x => x !== p.id) });
    const tams = o.tamanos ? ` En chico cuesta ${dinero(b + o.tamanos[0].d)} y en grande ${dinero(b + o.tamanos[2].d)}.` : "";
    decir(`${p.nombre}: ${p.desc}`, `Cuesta ${dinero(b)} (${p.pres}).${tams}`,
      { chips: [{ t: "Agregar uno", fn: () => agregarDesdeChat(p.id), callado: true }, { t: "Elegir tamaño y leche", fn: () => { ir(`#/menu/${ctx.slugDe(p)}/${p.id}`); decir("Te abrí el producto en el menú."); } }, { t: "Ver el menú", fn: verMenu }] });
  }
  function estadoPedido() {
    const p = ctx.pedido();
    if (!p) return decir("Aún no tienes un pedido en curso. ¿Armamos uno?", { chips: [{ t: "Hacer un pedido", fn: hacerPedido }] });
    const txt = { nuevo: "ya llegó a la barra y está en la fila", preparando: "lo estamos preparando", listo: "¡ya está listo! Pasa a la barra", entregado: "ya lo entregamos", cancelado: "se canceló" }[p.estado] || "va en camino";
    decir(`Tu pedido ${folioTxt(p.folio)} ${txt}.`, { chips: [{ t: "Ver mi pedido", fn: ctx.abrirConfirmacion, callado: true }] });
  }

  /* Abrir y cerrar */
  function abrir(pregunta) {
    if (!abierto) {
      abierto = true; panel.hidden = false; raiz.classList.add("abierto"); quitarAviso();
      lanz.setAttribute("aria-expanded", "true"); lanz.setAttribute("aria-label", "Cerrar chat con Lapi");
      document.documentElement.classList.add("lapi-abierto");
      if (!iniciado) { iniciado = true; bienvenida(); }
    }
    if (pregunta) cola.then(() => procesar(pregunta));
    setTimeout(() => inp.focus({ preventScroll: true }), 60);
  }
  function cerrar() {
    if (!abierto) return;
    abierto = false; panel.hidden = true; raiz.classList.remove("abierto");
    lanz.setAttribute("aria-expanded", "false"); lanz.removeAttribute("aria-label");
    document.documentElement.classList.remove("lapi-abierto");
    lanz.focus({ preventScroll: true });
  }
  lanz.addEventListener("click", () => abierto ? cerrar() : abrir());
  $("#lapiCerrar").addEventListener("click", cerrar);
  panel.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); cerrar(); } });
  inp.addEventListener("input", () => { btnEnviar.disabled = !inp.value.trim(); });
  function procesar(texto) { yo(texto); responder(texto); }
  form.addEventListener("submit", e => {
    e.preventDefault();
    const v = inp.value.trim(); if (!v) return;
    inp.value = ""; btnEnviar.disabled = true;
    cola.then(() => procesar(v));
  });

  /* Aviso del lanzador */
  let avisoMostrado = false;
  function mostrarAviso(titulo = "¿Te ayudo a pedir?", sub = "Responde en segundos") {
    if (abierto) return;
    $("#lapiLanzTit").textContent = titulo; $("#lapiLanzSub").textContent = sub;
    $("#lapiBadge").hidden = false; raiz.classList.add("aviso-on");
  }
  function quitarAviso() {
    $("#lapiLanzTit").textContent = "Pregúntale a Lapi"; $("#lapiLanzSub").textContent = "Menú, pedidos y horario";
    $("#lapiBadge").hidden = true; raiz.classList.remove("aviso-on");
  }
  try { avisoMostrado = sessionStorage.getItem("laplace-lapi-aviso") === "1"; } catch {}
  const programarAviso = () => {
    if (avisoMostrado || iniciado) return;
    avisoMostrado = true; try { sessionStorage.setItem("laplace-lapi-aviso", "1"); } catch {}
    mostrarAviso();
  };
  setTimeout(programarAviso, 25000);
  const menuSec = document.getElementById("menu");
  if (menuSec) new IntersectionObserver(([en], io) => { if (en.isIntersecting) { setTimeout(programarAviso, 2500); io.disconnect(); } }, { threshold: .4 }).observe(menuSec);

  /* Avisos del pedido dentro del chat */
  escuchar("pedido-estado", ({ ahora, pedido }) => {
    if (!iniciado) return;
    if (ahora === "preparando") decir(`Ya estamos preparando tu pedido ${folioTxt(pedido.folio)}.`);
    if (ahora === "listo") { decir(`¡Listo, ${pedido.nombre.split(" ")[0]}! Tu pedido ${folioTxt(pedido.folio)} te espera en la barra.`); if (!abierto) mostrarAviso("¡Tu pedido está listo!", "Pasa a la barra con tu folio"); }
  });

  return { abrir, cerrar };
}
