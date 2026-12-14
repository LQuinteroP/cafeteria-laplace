// Cafetería Laplace · catálogo compartido (lo usan el sitio y el servidor)
// Los precios base viven en la base de datos (el panel del personal puede cambiarlos);
// aquí están los productos, sus opciones y las reglas para calcular el precio.

export const TIEMPO_PROMEDIO = 6;            // minutos, de tu pedido a tu taza
export const AVENA_GRATIS_HASTA = "2026-12-15";
export const DIRECCION = "Canela 616, esq. 3er Andador Canela, Granjas México, Iztacalco, 08400 CDMX";
export const MAPS_URL = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Canela 616, Granjas México, Iztacalco, 08400 Ciudad de México");

export const FOTOS = {
  americano: "imagenes/productos/americano.jpg",
  capuchino: "imagenes/productos/capuchino.jpg",
  frappe: "imagenes/productos/frappe.jpg",
  sandwich: "imagenes/productos/sandwich.jpg",
  crepa: "imagenes/productos/crepa.jpg",
  pan: "imagenes/productos/pan-dulce.jpg",
  matcha: "imagenes/productos/matcha.jpg",
  pumpkin: "imagenes/productos/pumpkin-spice.jpg",
  chai: "imagenes/productos/chai.jpg"
};

export const CATEGORIAS = [
  { k: "calientes", slug: "bebidas-calientes", nombre: "Bebidas calientes", acento: "al vapor.",
    intro: "Espresso de la casa y leche vaporizada al momento. Elige tamaño, leche y extras.",
    resumen: "Americano, capuchino, chai y café de la casa, preparados al momento.",
    foto: "imagenes/productos/capuchino.jpg", sabores: ["Café", "Chai", "Matcha"] },
  { k: "frias", slug: "bebidas-frias", nombre: "Bebidas frías", acento: "con hielo.",
    intro: "Preparadas al momento con hielo filtrado. Elige tamaño, leche y extras.",
    resumen: "Matcha, chai y café con hielo.", foto: "imagenes/novedades/matcha.jpg", sabores: ["Matcha", "Chai", "Café"] },
  { k: "frappes", slug: "frappes", nombre: "Frappés", acento: "bien fríos.",
    intro: "Licuados con hielo y coronados con crema batida. Elige tamaño, leche y extras.",
    resumen: "Oreo, caramelo, chocolate y más.", foto: "imagenes/productos/frappe.jpg", sabores: ["Chocolate", "Caramelo", "Matcha"] },
  { k: "antojos", slug: "antojos", nombre: "Antojos", acento: "para acompañar.",
    intro: "Crepas, sándwiches y pan del día. Todo se prepara al momento.",
    resumen: "Crepas, sándwiches y pan del día.", foto: "imagenes/productos/crepa.jpg",
    sabores: ["Dulce", "Salado", "Pan"], momentos: ["Desayuno", "Merienda", "Para compartir"] },
  { k: "pumpkin", slug: "pumpkin-spice", nombre: "Pumpkin Spice", acento: "de temporada.", temporada: true,
    intro: "Calabaza, canela y espresso de la casa. Caliente, frío o en frappé, solo este otoño.",
    resumen: "Frío, caliente o frappé.", foto: "imagenes/novedades/pumpkin-spice.jpg", sabores: ["Caliente", "Frío", "Frappé"] }
];

export const TAMANOS = {
  caliente:  [{ k: "chico", n: "Chico", ml: 237, d: -5 }, { k: "mediano", n: "Mediano", ml: 355, d: 0 }, { k: "grande", n: "Grande", ml: 473, d: 7 }],
  fria:      [{ k: "chico", n: "Chico", ml: 355, d: -6 }, { k: "mediano", n: "Mediano", ml: 473, d: 0 }, { k: "grande", n: "Grande", ml: 591, d: 6 }],
  frappe:    [{ k: "chico", n: "Chico", ml: 355, d: -5 }, { k: "mediano", n: "Mediano", ml: 473, d: 0 }, { k: "grande", n: "Grande", ml: 591, d: 6 }],
  temporada: [{ k: "chico", n: "Chico", ml: 355, d: -5 }, { k: "mediano", n: "Mediano", ml: 473, d: 0 }, { k: "grande", n: "Grande", ml: 591, d: 7 }]
};
export const LECHES = [
  { k: "entera", n: "Entera", d: 0 },
  { k: "deslactosada", n: "Deslactosada", d: 0 },
  { k: "avena", n: "Avena", d: 8, promo: true }
];
export const PORCIONES = [
  { k: "sencilla", n: "Sencilla", det: "1 pieza", d: 0 },
  { k: "doble", n: "Doble", det: "2 piezas", d: 40 },
  { k: "mesa", n: "Para la mesa", det: "4 piezas", d: 120 }
];
export const RELLENOS = [
  { k: "chocolate", n: "Chocolate", d: 0 },
  { k: "cajeta", n: "Cajeta", d: 0 },
  { k: "avellana", n: "Avellana", d: 6 }
];
export const EXTRAS = {
  espresso: { n: "Shot extra de espresso", d: 12 },
  vainilla: { n: "Jarabe de vainilla", d: 8 },
  matcha:   { n: "Shot de matcha extra", d: 12 },
  crema:    { n: "Crema batida extra", d: 8 },
  cremaPS:  { n: "Crema batida", d: 8 },
  chispas:  { n: "Chispas de chocolate", d: 6 },
  fresas:   { n: "Fresas frescas", d: 10 },
  helado:   { n: "Bola de helado de vainilla", d: 15 }
};

// base = pedidos de muestra de la semana (el ranking les suma los pedidos reales)
// tend = cambio de lugar respecto a la semana pasada (dato de muestra)
const P = (id, nombre, cat, precio, o) => ({ id, nombre, cat, precio, ...o });
export const PRODUCTOS = [
  P(2, "Capuchino", "calientes", 45, { pres: "355 ml", corto: "Espuma sedosa", foto: "capuchino", tam: "caliente", leche: true, extras: ["espresso", "vainilla"],
    desc: "Espresso doble, leche vaporizada y espuma sedosa. Con arte latte, siempre.", kcal: 120, cafeina: "Cafeína alta", rating: 4.8, base: 318, tend: "▲ 1",
    sabor: ["Café"], insignia: "Más pedido", destacado: "El favorito de la mañana", alias: ["capuchino", "cappuccino", "capu"] }),
  P(1, "Café americano", "calientes", 35, { pres: "355 ml", corto: "Con agua caliente", foto: "americano", tam: "caliente", leche: false, extras: ["espresso", "vainilla"],
    desc: "Espresso de la casa alargado con agua caliente. Ligero y aromático.", kcal: 10, cafeina: "Cafeína alta", rating: 4.6, base: 231, tend: "—",
    sabor: ["Café"], alias: ["americano", "cafe americano", "cafe negro", "cafe solo"] }),
  P(7, "Latte de vainilla", "calientes", 48, { pres: "355 ml", corto: "Suave y dulce", foto: "capuchino", tam: "caliente", leche: true, extras: ["espresso"],
    desc: "Espresso, leche vaporizada y jarabe de vainilla de la casa.", kcal: 190, cafeina: "Cafeína media", rating: 4.7, base: 151, tend: "▲ 1",
    sabor: ["Café"], alias: ["latte de vainilla", "vainilla latte", "latte vainilla", "latte"] }),
  P(8, "Chai latte", "calientes", 50, { pres: "355 ml", corto: "Especiado", foto: "chai", tam: "caliente", leche: true, extras: ["vainilla", "espresso"],
    desc: "Té chai con canela y cardamomo, y leche espumada. Especiado y reconfortante.", kcal: 160, cafeina: "Cafeína baja", rating: 4.8, base: 205, tend: "▲ 2",
    sabor: ["Chai"], alias: ["chai latte", "chai caliente", "chai"] }),
  P(9, "Matcha latte", "calientes", 52, { pres: "355 ml", corto: "Ceremonial", foto: "matcha", tam: "caliente", leche: true, extras: ["matcha", "vainilla"],
    desc: "Matcha ceremonial batido a mano con leche vaporizada.", kcal: 130, cafeina: "Cafeína media", rating: 4.7, base: 126, tend: "—",
    sabor: ["Matcha"], alias: ["matcha latte", "matcha caliente"] }),
  P(10, "Pumpkin Spice latte", "calientes", 65, { pres: "473 ml", corto: "De temporada", foto: "pumpkin", tam: "temporada", leche: true, extras: ["cremaPS", "espresso"],
    desc: "Espresso, puré de calabaza, canela y nuez moscada. Con crema batida.", kcal: 290, cafeina: "Cafeína media", rating: 4.9, base: 128, tend: "▲ 1",
    sabor: ["Café", "Caliente"], ps: true, insignia: "Temporada", destacado: "De temporada · Otoño 2026", alias: ["pumpkin spice latte", "pumpkin latte", "pumpkin caliente", "calabaza caliente"] }),
  P(11, "Chocolate caliente", "calientes", 42, { pres: "355 ml", corto: "De Tabasco", foto: "capuchino", tam: "caliente", leche: true, extras: ["vainilla", "crema"],
    desc: "Chocolate de Tabasco batido con leche caliente. Espeso y reconfortante.", kcal: 260, cafeina: "Sin cafeína", rating: 4.7, base: 96, tend: "—",
    sabor: ["Chocolate"], alias: ["chocolate caliente", "chocolate"] }),
  P(12, "Espresso doble", "calientes", 38, { pres: "60 ml", corto: "Corto e intenso", foto: "americano", leche: false, extras: ["vainilla"],
    desc: "Dos shots de espresso de la casa. Corto, intenso y con crema.", kcal: 5, cafeina: "Cafeína alta", rating: 4.6, base: 74, tend: "—",
    sabor: ["Café"], alias: ["espresso", "expreso", "espresso doble"] }),

  P(13, "Matcha frío", "frias", 58, { pres: "473 ml", corto: "Ligero y herbal", foto: "matcha", tam: "fria", leche: true, extras: ["matcha", "vainilla"],
    desc: "Matcha batido a mano, leche fría y hielo. Ligero, cremoso y con un toque herbal.", kcal: 140, cafeina: "Cafeína media", rating: 4.9, base: 254, tend: "Nuevo",
    sabor: ["Matcha"], insignia: "Más pedido", destacado: "El más pedido de la tarde", alias: ["matcha frio", "matcha con hielo", "matcha helado", "matcha"] }),
  P(14, "Chai frío", "frias", 54, { pres: "473 ml", corto: "Especiado", foto: "chai", tam: "fria", leche: true, extras: ["vainilla", "espresso"],
    desc: "Chai especiado con leche fría y hielo.", kcal: 170, cafeina: "Cafeína baja", rating: 4.7, base: 112, tend: "—",
    sabor: ["Chai"], alias: ["chai frio", "chai helado", "chai con hielo"] }),
  P(15, "Americano frío", "frias", 42, { pres: "473 ml", corto: "Cold brew", foto: "americano", tam: "fria", leche: false, extras: ["vainilla"],
    desc: "Café de extracción en frío, servido con hielo. Suave y sin amargor.", kcal: 15, cafeina: "Cafeína alta", rating: 4.6, base: 88, tend: "—",
    sabor: ["Café"], alias: ["americano frio", "cold brew", "cafe frio", "americano helado"] }),
  P(16, "Latte frío de vainilla", "frias", 52, { pres: "473 ml", corto: "Con leche fría", foto: "capuchino", tam: "fria", leche: true, extras: ["espresso"],
    desc: "Espresso, leche fría, hielo y jarabe de vainilla.", kcal: 200, cafeina: "Cafeína media", rating: 4.7, base: 105, tend: "—",
    sabor: ["Café"], alias: ["latte frio de vainilla", "latte frio", "vainilla frio"] }),
  P(17, "Pumpkin Spice frío", "frias", 65, { pres: "473 ml", corto: "Con hielo", foto: "pumpkin", tam: "fria", leche: true, extras: ["cremaPS", "espresso"],
    desc: "Espresso, puré de calabaza y especias con leche fría y hielo.", kcal: 250, cafeina: "Cafeína media", rating: 4.9, base: 412, tend: "▲ 3",
    sabor: ["Café", "Frío"], ps: true, insignia: "Temporada", alias: ["pumpkin spice frio", "pumpkin frio", "calabaza fria", "pumpkin spice", "pumpkin", "calabaza"] }),
  P(18, "Matcha latte frío", "frias", 58, { pres: "473 ml", corto: "Con avena", foto: "matcha", tam: "fria", leche: true, lecheDefault: "avena", extras: ["matcha", "vainilla"],
    desc: "Matcha con leche de avena fría y hielo.", kcal: 150, cafeina: "Cafeína media", rating: 4.8, base: 92, tend: "—",
    sabor: ["Matcha"], alias: ["matcha latte frio", "matcha con avena"] }),

  P(3, "Frappé de chocolate", "frappes", 60, { pres: "473 ml", corto: "Chocolate semiamargo", foto: "frappe", tam: "frappe", leche: true, extras: ["crema", "chispas"],
    desc: "Chocolate semiamargo, leche, hielo y crema batida con jarabe de chocolate.", kcal: 380, cafeina: "Cafeína baja", rating: 4.7, base: 287, tend: "▼ 1",
    sabor: ["Chocolate"], insignia: "Top 3", destacado: "Top 3 de la semana", alias: ["frappe de chocolate", "frappe chocolate", "frappe de choco", "frappe"] }),
  P(19, "Frappé Oreo", "frappes", 62, { pres: "473 ml", corto: "Galleta y crema", foto: "frappe", tam: "frappe", leche: true, extras: ["crema", "chispas"],
    desc: "Galleta Oreo licuada con leche y hielo, con crema batida.", kcal: 420, cafeina: "Sin cafeína", rating: 4.7, base: 176, tend: "▼ 1",
    sabor: ["Chocolate"], alias: ["frappe oreo", "oreo"] }),
  P(20, "Frappé de caramelo", "frappes", 60, { pres: "473 ml", corto: "Caramelo salado", foto: "frappe", tam: "frappe", leche: true, extras: ["crema", "chispas"],
    desc: "Café, caramelo salado, leche y hielo, con crema batida.", kcal: 390, cafeina: "Cafeína media", rating: 4.6, base: 98, tend: "—",
    sabor: ["Caramelo"], alias: ["frappe de caramelo", "frappe caramelo", "caramelo"] }),
  P(21, "Matcha frappé", "frappes", 64, { pres: "473 ml", corto: "Matcha + vainilla", foto: "matcha", tam: "frappe", leche: true, extras: ["crema", "chispas"],
    desc: "Matcha con vainilla, leche y hielo, licuado y con crema batida.", kcal: 340, cafeina: "Cafeína media", rating: 4.7, base: 84, tend: "—",
    sabor: ["Matcha"], alias: ["matcha frappe", "frappe de matcha"] }),
  P(22, "Pumpkin Spice frappé", "frappes", 72, { pres: "473 ml", corto: "Con crema", foto: "pumpkin", tam: "frappe", leche: true, extras: ["crema", "chispas"],
    desc: "Puré de calabaza, canela y espresso licuados con hielo. Con crema batida.", kcal: 430, cafeina: "Cafeína media", rating: 4.8, base: 118, tend: "—",
    sabor: ["Frappé"], ps: true, insignia: "Temporada", alias: ["pumpkin spice frappe", "pumpkin frappe", "frappe de calabaza"] }),

  P(5, "Crepa de chocolate", "antojos", 50, { pres: "1 pieza", corto: "Con fresas", foto: "crepa", porcion: true, relleno: true, extras: ["fresas", "helado"],
    desc: "Crepa delgada rellena de chocolate, con fresas frescas y azúcar glass.", kcal: 420, cafeina: "Lista en 6 min", rating: 4.8, base: 164, tend: "—",
    sabor: ["Dulce"], momento: ["Merienda", "Para compartir"], destacado: "Recién hecha al momento", alias: ["crepa de chocolate", "crepa", "crepas"] }),
  P(4, "Sándwich de jamón", "antojos", 55, { pres: "Jamón y queso", corto: "Jamón y queso", foto: "sandwich", extras: [],
    desc: "Pan tostado con jamón y queso derretido. Sencillo y bien hecho.", kcal: 380, cafeina: "Listo en 5 min", rating: 4.6, base: 102, tend: "—",
    sabor: ["Salado"], momento: ["Desayuno"], alias: ["sandwich de jamon", "sandwich", "sandwiches", "jamon"] }),
  P(6, "Pan dulce", "antojos", 30, { pres: "Pan del día", corto: "Pan del día", foto: "pan", extras: [],
    desc: "Concha y pan dulce del día, horneado temprano.", kcal: 300, cafeina: "Del día", rating: 4.7, base: 139, tend: "▼ 2",
    sabor: ["Pan", "Dulce"], momento: ["Desayuno", "Merienda"], alias: ["pan dulce", "concha", "pan"] }),
  P(23, "Crepa de cajeta", "antojos", 50, { pres: "Con nuez", corto: "Con nuez", foto: "crepa", porcion: true, extras: ["fresas", "helado"],
    desc: "Crepa delgada con cajeta y nuez picada.", kcal: 410, cafeina: "Lista en 6 min", rating: 4.7, base: 70, tend: "—",
    sabor: ["Dulce"], momento: ["Merienda", "Para compartir"], alias: ["crepa de cajeta", "cajeta"] }),
  P(24, "Galletas de avena", "antojos", 34, { pres: "Paquete de 3", corto: "Paquete de 3", foto: "pan", extras: [],
    desc: "Tres galletas de avena horneadas en casa.", kcal: 330, cafeina: "Para llevar", rating: 4.5, base: 61, tend: "—",
    sabor: ["Dulce", "Pan"], momento: ["Merienda", "Para compartir"], alias: ["galletas de avena", "galletas", "galleta"] })
];
// Todas las bebidas se pueden pedir sin azúcar; el sándwich no lleva.
for (const p of PRODUCTOS) p.sinAzucar = p.cat !== "antojos" || p.id === 4;

const POR_ID = new Map(PRODUCTOS.map(p => [p.id, p]));
export const porId = id => POR_ID.get(+id);
export const fotoDe = p => FOTOS[p.foto] || FOTOS.capuchino;
export const categoria = k => CATEGORIAS.find(c => c.k === k || c.slug === k);
export const productosDe = k => k === "pumpkin" ? PRODUCTOS.filter(p => p.ps) : PRODUCTOS.filter(p => p.cat === k);

export const COMBOS = {
  manana:  { nombre: "Americano + Pan dulce", items: [1, 6], precio: 59 },
  tarde:   { nombre: "Frappé + Crepa", items: [3, 5], precio: 99 },
  noche:   { nombre: "Chai + Crepa", items: [8, 5], precio: 89 },
  chai2x1: { nombre: "Jueves de chai 2 × 1", items: [8, 8], pagaUno: true, ventana: { dia: 4, desde: 17 * 60, hasta: 19 * 60 } }
};
export const precioCombo = (c, precioDe) => c.pagaUno ? precioDe(c.items[0]) : c.precio;

export const MOMENTOS = {
  manana: { horas: "07:00 — 12:00", acento: "despertar.", productos: [1, 2, 6], combo: "manana" },
  tarde:  { horas: "12:00 — 18:00", acento: "refrescarte.", productos: [13, 3, 17], combo: "tarde" },
  noche:  { horas: "18:00 — 20:00", acento: "quedarte un rato.", productos: [8, 5, 4], combo: "noche" }
};

/* Opciones y precio */
export function opcionesDe(p) {
  return {
    tamanos: p.tam ? TAMANOS[p.tam] : null,
    leches: p.leche ? LECHES : null,
    porciones: p.porcion ? PORCIONES : null,
    rellenos: p.relleno ? RELLENOS : null,
    extras: (p.extras || []).map(k => ({ k, ...EXTRAS[k] })),
    sinAzucar: !!p.sinAzucar && p.cat !== "antojos"
  };
}
export function seleccionInicial(p) {
  const o = opcionesDe(p), s = { extras: [] };
  if (o.tamanos) s.tam = "mediano";
  if (o.leches) s.leche = p.lecheDefault || "entera";
  if (o.porciones) s.porcion = "sencilla";
  if (o.rellenos) s.relleno = "chocolate";
  return s;
}
// Deja solo opciones válidas para ese producto (lo que no sirve se ignora)
export function normalizar(p, sel) {
  const o = opcionesDe(p), base = seleccionInicial(p), s = sel && typeof sel === "object" ? sel : {}, r = {};
  const pick = (lista, v, def) => lista.some(x => x.k === v) ? v : def;
  if (o.tamanos) r.tam = pick(o.tamanos, s.tam, base.tam);
  if (o.leches) r.leche = pick(o.leches, s.leche, base.leche);
  if (o.porciones) r.porcion = pick(o.porciones, s.porcion, base.porcion);
  if (o.rellenos) r.relleno = pick(o.rellenos, s.relleno, base.relleno);
  r.extras = [...new Set(Array.isArray(s.extras) ? s.extras : [])].filter(k => (p.extras || []).includes(k)).sort();
  if (o.sinAzucar && s.sinAzucar === true) r.sinAzucar = true;
  return r;
}
export function precioUnitario(p, base, sel, { avenaGratis = true } = {}) {
  const o = opcionesDe(p);
  let t = +base;
  if (sel.tam && o.tamanos) t += o.tamanos.find(x => x.k === sel.tam)?.d || 0;
  if (sel.leche) { const l = LECHES.find(x => x.k === sel.leche); if (l && !(l.promo && avenaGratis)) t += l.d; }
  if (sel.porcion) t += PORCIONES.find(x => x.k === sel.porcion)?.d || 0;
  if (sel.relleno) t += RELLENOS.find(x => x.k === sel.relleno)?.d || 0;
  for (const e of sel.extras || []) t += EXTRAS[e]?.d || 0;
  return Math.max(0, Math.round(t * 100) / 100);
}
export function describir(p, sel) {
  const o = opcionesDe(p), r = [];
  if (sel.tam && o.tamanos) { const t = o.tamanos.find(x => x.k === sel.tam); r.push(`${t.n} ${t.ml} ml`); }
  if (sel.porcion) { const x = PORCIONES.find(v => v.k === sel.porcion); r.push(`${x.n} (${x.det})`); }
  if (sel.relleno) r.push("Relleno de " + RELLENOS.find(v => v.k === sel.relleno).n.toLowerCase());
  if (sel.leche) r.push(LECHES.find(v => v.k === sel.leche).n);
  for (const e of sel.extras || []) r.push(EXTRAS[e].n);
  if (sel.sinAzucar) r.push("Sin azúcar");
  return r.join(" · ");
}

/* Hora de la Ciudad de México (el horario del local manda, no el de tu dispositivo) */
const FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" });
const DIA_N = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
export function ahoraCDMX(d = new Date()) {
  const p = Object.fromEntries(FMT.formatToParts(d).map(x => [x.type, x.value]));
  return { fecha: `${p.year}-${p.month}-${p.day}`, dia: DIA_N[p.weekday], min: (+p.hour % 24) * 60 + +p.minute };
}
export const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const HORARIO = { 0: null, 1: [420, 1200], 2: [420, 1200], 3: [420, 1200], 4: [420, 1200], 5: [420, 1200], 6: null };
export const hhmm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
export const avenaGratis = (t = ahoraCDMX()) => t.fecha <= AVENA_GRATIS_HASTA;
export function estadoLocal(t = ahoraCDMX()) {
  const h = HORARIO[t.dia];
  if (h && t.min >= h[0] && t.min < h[1]) return { abierto: true, cierra: hhmm(h[1]), titulo: "Abierto ahora", detalle: "Cierra a las " + hhmm(h[1]) };
  for (let i = 0; i < 8; i++) {
    const d = (t.dia + i) % 7, hh = HORARIO[d];
    if (!hh || (i === 0 && t.min >= hh[0])) continue;
    const cuando = i === 0 ? "hoy" : i === 1 ? "mañana" : "el " + DIAS[d];
    return { abierto: false, abre: hhmm(hh[0]), cuando, titulo: "Cerrado ahora", detalle: `Abre ${cuando} a las ${hhmm(hh[0])}` };
  }
  return { abierto: false, titulo: "Cerrado ahora", detalle: "" };
}
export function momentoActual(t = ahoraCDMX()) { return t.min < 720 ? "manana" : t.min < 1080 ? "tarde" : "noche"; }
export const dentroDeVentana = (v, t = ahoraCDMX()) => t.dia === v.dia && t.min >= v.desde && t.min < v.hasta;
// Lunes 7:00 (CDMX, UTC−6) más reciente, en formato de SQLite (UTC)
export function inicioSemanaUTC(t = ahoraCDMX()) {
  let atras = (t.dia + 6) % 7;
  if (atras === 0 && t.min < 420) atras = 7;
  const d = new Date(t.fecha + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - atras);
  return d.toISOString().slice(0, 10) + " 13:00:00";
}

// Texto sin acentos ni mayúsculas, para buscar
export const plano = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ×+ ]/g, " ").replace(/\s+/g, " ").trim();
