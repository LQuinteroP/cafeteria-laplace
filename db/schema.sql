-- Cafetería Laplace · esquema de la base (igual al de server.js)
CREATE TABLE IF NOT EXISTS productos (
  id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, meta TEXT NOT NULL, categoria TEXT NOT NULL,
  precio REAL NOT NULL, emoji TEXT NOT NULL, colores TEXT NOT NULL, disponible INTEGER NOT NULL DEFAULT 1, imagen TEXT);
CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, modalidad TEXT NOT NULL,
  total REAL NOT NULL, estado TEXT NOT NULL DEFAULT 'nuevo', creado TEXT NOT NULL DEFAULT (datetime('now')), token TEXT);
CREATE TABLE IF NOT EXISTS pedido_items (
  pedido_id INTEGER NOT NULL REFERENCES pedidos(id), producto_id INTEGER NOT NULL,
  nombre TEXT NOT NULL, precio REAL NOT NULL, cantidad INTEGER NOT NULL, combo TEXT);
CREATE TABLE IF NOT EXISTS mensajes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, correo TEXT NOT NULL, mensaje TEXT NOT NULL,
  leido INTEGER NOT NULL DEFAULT 0, creado TEXT NOT NULL DEFAULT (datetime('now')), tema TEXT, fecha TEXT, personas INTEGER);
CREATE TABLE IF NOT EXISTS suscripciones (
  correo TEXT PRIMARY KEY, creado TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS idx_items_pedido ON pedido_items(pedido_id);
