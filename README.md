# Cafetería Laplace · Café a tu ritmo

Sitio web y sistema de pedidos en línea de **Cafetería Laplace**, una cafetería en Granjas México, CDMX. Permite armar un pedido desde el celular y recogerlo sin hacer fila, ver el menú con precios y disponibilidad en tiempo real, recorrer el local en 360° y platicar con **Lapi**, el asistente del sitio.

**Sitio publicado:** https://cafeteria-laplace.pages.dev
**Panel del personal:** https://cafeteria-laplace.pages.dev/panel.html (pide clave)

---

## Créditos del proyecto

| | |
|---|---|
| **Institución** | Instituto Politécnico Nacional (IPN) · UPIICSA |
| **Materia** | Diseño de interfaces de usuario |
| **Grupo (secuencia)** | 3NV30 |
| **Semestre** | Tercero |
| **Profesora** | Rocío Bustamante Tranquilino |
| **Fecha** | Diciembre de 2026 |

### Integrantes del equipo

1. Nuñez Rangel Antonio
2. Quintero Pavón Luis Aaron
3. Reséndiz Albarrán Daniel
4. Rodriguez Ramirez Isaac Kebeth
5. Rodriguez Ramirez Ricardo Arturo

---

## Qué incluye

- **Menú completo** con categorías, tamaños, tipos de leche, extras y combos; precios y disponibilidad controlados desde el panel.
- **Pedidos en línea** con folio y seguimiento del estado (nuevo → preparando → listo → entregado).
- **Lo más pedido**: ranking semanal, mensual y de siempre.
- **Elige tu momento**: recomendaciones de mañana, tarde y noche.
- **Recorrido virtual 360°**, video de bienvenida con subtítulos y novedades de temporada.
- **Lapi**, asistente de chat para consultar el menú, el horario y armar pedidos.
- **Escríbenos**: formulario para dudas, pedidos grandes y eventos; suscripción a novedades.
- **Panel del personal** para atender pedidos, leer mensajes y cambiar precios o disponibilidad.
- **Accesibilidad**: lectura en voz alta, ajuste de tamaño de texto, pausa de animaciones, contraste AA y navegación con teclado.

## Tecnologías

- HTML, CSS y JavaScript sin frameworks.
- **Local:** servidor Node.js sin dependencias (`server.js`) con base de datos SQLite (`node:sqlite`).
- **En línea:** Cloudflare Pages, con la API como función (`functions/api/[[path]].js`) y los datos en Cloudflare D1 (SQLite).
- Diseño y prototipo en Figma; tipografías Inter y Norican.

## Cómo correrlo en tu computadora

Requisito: Node.js 22.13 o más nuevo.

```bash
# Windows (PowerShell)
$env:ADMIN_TOKEN="tu-clave"; npm start

# Mac / Linux
ADMIN_TOKEN=tu-clave npm start
```

- Sitio: http://localhost:3000
- Panel del personal: http://localhost:3000/panel.html

Para probarlo igual que en Cloudflare (la primera vez, crea la base local con `npm run db:init:local`):

```bash
npm install
npm run dev
```

## Estructura

```
index.html, styles.css, app.js   Página principal (menú, carrito, pedidos)
lapi.js                          Lapi, el asistente
catalogo.js                      Productos, precios y combos (lo usan página y servidor)
panel.html, panel.js             Panel del personal
server.js                        Servidor local con SQLite
functions/api/[[path]].js        API para Cloudflare Pages (D1)
wrangler.toml, scripts/build.mjs Configuración y compilación para Cloudflare
db/schema.sql, scripts/seed.mjs  Esquema y productos iniciales de la base D1
imagenes/                        Fotos, logotipo y videos
```

## Fotografías e imágenes

- “White Cup” de Alirio García Diseño Gráfico, CC0, vía StockSnap.
- “Cappuccino at Sightglass Coffee” de Jonathan McIntosh, CC BY-SA 4.0, vía Wikimedia Commons.
- “Frappe – coffee milkshake with whipped cream and chocolate” de Ewelina Podrez-Siama, CC BY 2.0, vía Wikimedia Commons.
- “Classic Ham and Cheese Sanwich” de ShmilyDigital, CC BY-SA 4.0, vía Wikimedia Commons.
- Crepa de chocolate de Bigul Malayi, CC0, vía WordPress Photo Directory.
- “Concha (pan dulce mexicano) 03” de ProtoplasmaKid, CC BY-SA 4.0, vía Wikimedia Commons.
- Recorrido virtual 360°: imágenes recreadas con inteligencia artificial a partir de una foto real del local.
- Temporada (Pumpkin Spice, matcha y chai): imágenes con licencia de uso comercial.
- Tipografías Inter y Norican bajo SIL Open Font License.

Los teléfonos, correos y precios que aparecen en el sitio son de muestra; la dirección y el horario corresponden al local.

---

Hecho con calma en CDMX · Proyecto escolar sin fines comerciales.
