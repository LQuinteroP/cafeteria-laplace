// Genera db/seed.sql con los productos de catalogo.js (precio y disponibilidad los decide el panel).
import { writeFile } from "node:fs/promises";
import { PRODUCTOS, CATEGORIAS, fotoDe } from "../catalogo.js";

const EMOJI = { calientes: "☕", frias: "🧊", frappes: "🥤", antojos: "🥐" };
const q = v => `'${String(v).replace(/'/g, "''")}'`;
const catNombre = k => CATEGORIAS.find(c => c.k === k).nombre;
const sql = PRODUCTOS.map(p => [
  `INSERT OR IGNORE INTO productos (id,nombre,meta,categoria,precio,emoji,colores,imagen) VALUES (${p.id},${q(p.nombre)},${q(p.pres)},${q(catNombre(p.cat))},${p.precio},${q(EMOJI[p.cat])},'#f4f2f8,#e9e6f0',${q(fotoDe(p))});`,
  `UPDATE productos SET nombre=${q(p.nombre)}, meta=${q(p.pres)}, categoria=${q(catNombre(p.cat))}, imagen=${q(fotoDe(p))} WHERE id=${p.id};`
].join("\n")).join("\n");
await writeFile("db/seed.sql", sql + "\n");
console.log("db/seed.sql:", PRODUCTOS.length, "productos");
