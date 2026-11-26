/* Datos: metadatos en localStorage ("mi-armario:v1", con versión de esquema); fotos SIEMPRE en IndexedDB. */
import { uid } from './util.js';

export const KEY = 'mi-armario:v1';
export const SCHEMA = 1;

/* ---- Precarga (datos públicos del repo). Se aplican una vez; si se borran, no reaparecen (meta.sembrados). ---- */
const PRECARGA = [
  { id: 'pre-carhartt-newel', tipo: 'pantalón', marca: 'Carhartt WIP', modelo: 'Newel Pant Corduroy', ref: 'I027232', talla: 'W33',
    color: 'Raven rinsed (negro)', material: 'Pana', ubicacion: '', precio: null, fecha: '', tienda: '', notas: 'Pantalón de pana negra.' },
  { id: 'pre-patagonia-retrox', tipo: 'forro polar', marca: 'Patagonia', modelo: "Men's Classic Retro-X Fleece Jacket", ref: '', talla: 'XL',
    color: 'Negro', material: 'Forro polar', ubicacion: '', precio: 75, fecha: '2026-11-22', tienda: 'Vinted', notas: 'Modelo anterior.' },
];
const TALLAS = () => [
  { id: 'pantalones', nombre: 'Pantalones', valor: 'W33', nota: '', tipos: ['pantalón', 'vaquero'] },
  { id: 'chaquetas', nombre: 'Chaquetas y cazadoras', valor: 'XL', nota: 'Me gusta holgada, para llevar capas debajo.', tipos: ['chaqueta', 'cazadora', 'abrigo', 'chaleco', 'forro polar'] },
  { id: 'calzado', nombre: 'Calzado', valor: '10,5 US', nota: '', tipos: ['calzado'] },
];

export function prendaVacia(o = {}) {
  return { id: uid(), tipo: '', marca: '', modelo: '', ref: '', talla: '', color: '', material: '', ubicacion: '', precio: null, fecha: '',
    tienda: '', notas: '', fotos: [], estado: 'uso', venta: { precio: null, estadoVinted: 'muy bueno', medidas: '', motivo: '', precioFinal: null, fecha: '' },
    creado: Date.now(), ...o };
}
export function deseoVacio(o = {}) {
  return { id: uid(), tipo: '', marca: '', modelo: '', talla: '', color: '', precio: null, enlace: '', tienda: '', notas: '', prioridad: 2, creado: Date.now(), ...o };
}

const str = (v, n = 400) => (typeof v === 'string' ? v.slice(0, n) : v == null ? '' : String(v).slice(0, n));
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
const iso = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
export function limpiaPrenda(p) {
  const b = prendaVacia();
  const v = p.venta && typeof p.venta === 'object' ? p.venta : {};
  return { id: str(p.id, 60) || b.id, tipo: str(p.tipo, 60), marca: str(p.marca, 80), modelo: str(p.modelo, 160), ref: str(p.ref, 60), talla: str(p.talla, 30),
    color: str(p.color, 60), material: str(p.material, 80), ubicacion: str(p.ubicacion, 80), precio: num(p.precio), fecha: iso(p.fecha), tienda: str(p.tienda, 80),
    notas: str(p.notas, 2000), fotos: Array.isArray(p.fotos) ? p.fotos.filter((x) => typeof x === 'string').slice(0, 20) : [],
    estado: ['uso', 'venta', 'vendida'].includes(p.estado) ? p.estado : 'uso',
    venta: { precio: num(v.precio), estadoVinted: str(v.estadoVinted, 40) || 'muy bueno', medidas: str(v.medidas, 600), motivo: str(v.motivo, 400), precioFinal: num(v.precioFinal), fecha: iso(v.fecha) },
    creado: Number.isFinite(p.creado) ? p.creado : Date.now() };
}
export function limpiaDeseo(p) {
  return { id: str(p.id, 60) || uid(), tipo: str(p.tipo, 60), marca: str(p.marca, 80), modelo: str(p.modelo, 160), talla: str(p.talla, 30), color: str(p.color, 60),
    precio: num(p.precio), enlace: str(p.enlace, 600), tienda: str(p.tienda, 80), notas: str(p.notas, 2000),
    prioridad: [1, 2, 3].includes(p.prioridad) ? p.prioridad : 2, creado: Number.isFinite(p.creado) ? p.creado : Date.now() };
}
export function limpiaTalla(t) {
  return { id: str(t.id, 60) || uid(), nombre: str(t.nombre, 60), valor: str(t.valor, 30), nota: str(t.nota, 200), tipos: Array.isArray(t.tipos) ? t.tipos.map((x) => str(x, 40)).slice(0, 30) : [] };
}

export const estado = { schema: SCHEMA, prendas: [], deseos: [], tallas: TALLAS(), sembrados: [] };
export let guardadoOk = true;

export function cargar() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { raw = null; }
  if (raw && typeof raw === 'object') {
    estado.prendas = (raw.prendas || []).map(limpiaPrenda);
    estado.deseos = (raw.deseos || []).map(limpiaDeseo);
    estado.tallas = Array.isArray(raw.tallas) && raw.tallas.length ? raw.tallas.map(limpiaTalla) : TALLAS();
    estado.sembrados = Array.isArray(raw.sembrados) ? raw.sembrados.filter((x) => typeof x === 'string') : [];
  }
  for (const p of PRECARGA) {
    if (estado.sembrados.includes(p.id)) continue;
    estado.sembrados.push(p.id);
    if (!estado.prendas.some((x) => x.id === p.id)) estado.prendas.push(limpiaPrenda({ ...p, creado: Date.now() }));
  }
  guardar();
}
export function guardar() {
  try { localStorage.setItem(KEY, JSON.stringify(estado)); guardadoOk = true; } catch { guardadoOk = false; }
  return guardadoOk;
}

/* ---- IndexedDB: fotos (completas) y miniaturas ---- */
let dbp;
function abre() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const rq = indexedDB.open('mi-armario', 1);
    rq.onupgradeneeded = () => { rq.result.createObjectStore('fotos', { keyPath: 'id' }); rq.result.createObjectStore('minis', { keyPath: 'id' }); };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
  return dbp;
}
const req2p = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (stores, mode, fn) => {
  const db = await abre();
  const t = db.transaction(stores, mode);
  const done = new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  const out = await fn(t);
  await done; return out;
};
const aBuf = (blob) => blob.arrayBuffer();
const urls = { mini: new Map(), full: new Map() };

export async function guardaFoto(id, full, mini) {
  const [bf, bm] = await Promise.all([aBuf(full), aBuf(mini)]);
  await tx(['fotos', 'minis'], 'readwrite', (t) => {
    t.objectStore('fotos').put({ id, buf: bf, type: full.type || 'image/jpeg' });
    t.objectStore('minis').put({ id, buf: bm, type: mini.type || 'image/jpeg' });
  });
  for (const m of [urls.mini, urls.full]) { const u = m.get(id); if (u) URL.revokeObjectURL(u); m.delete(id); }
  urls.mini.set(id, URL.createObjectURL(mini));
}
export async function borraFotos(ids) {
  if (!ids.length) return;
  await tx(['fotos', 'minis'], 'readwrite', (t) => { for (const id of ids) { t.objectStore('fotos').delete(id); t.objectStore('minis').delete(id); } });
  for (const id of ids) for (const m of [urls.mini, urls.full]) { const u = m.get(id); if (u) URL.revokeObjectURL(u); m.delete(id); }
}
export async function precargaMinis() {
  try {
    const rows = await tx(['minis'], 'readonly', (t) => req2p(t.objectStore('minis').getAll()));
    for (const r of rows) urls.mini.set(r.id, URL.createObjectURL(new Blob([r.buf], { type: r.type })));
  } catch { /* sin IndexedDB: se ven marcadores */ }
}
export const urlMini = (id) => urls.mini.get(id) || null;
export async function blobFoto(id, cual = 'fotos') {
  const r = await tx([cual], 'readonly', (t) => req2p(t.objectStore(cual).get(id)));
  return r ? new Blob([r.buf], { type: r.type }) : null;
}
export async function urlFoto(id) {
  if (urls.full.has(id)) return urls.full.get(id);
  const b = await blobFoto(id); if (!b) return null;
  const u = URL.createObjectURL(b); urls.full.set(id, u); return u;
}
export async function todasLasFotos() {
  return tx(['fotos', 'minis'], 'readonly', async (t) => ({ fotos: await req2p(t.objectStore('fotos').getAll()), minis: await req2p(t.objectStore('minis').getAll()) }));
}
export async function vaciaFotos() {
  await tx(['fotos', 'minis'], 'readwrite', (t) => { t.objectStore('fotos').clear(); t.objectStore('minis').clear(); });
  for (const m of [urls.mini, urls.full]) { for (const u of m.values()) URL.revokeObjectURL(u); m.clear(); }
}
export async function guardaFotosCrudas(rows) { // para importar: [{id, buf, type, mini:{buf,type}}]
  await tx(['fotos', 'minis'], 'readwrite', (t) => {
    for (const r of rows) { t.objectStore('fotos').put({ id: r.id, buf: r.buf, type: r.type }); t.objectStore('minis').put({ id: r.id, buf: r.mini.buf, type: r.mini.type }); }
  });
  for (const r of rows) { for (const m of [urls.mini, urls.full]) { const u = m.get(r.id); if (u) URL.revokeObjectURL(u); m.delete(r.id); } }
  await precargaMinis();
}

/* ---- Reducir fotos en el dispositivo ---- */
function cargaImagen(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file); const img = new Image();
    img.onload = () => { res({ img, u }); };
    img.onerror = () => { URL.revokeObjectURL(u); rej(new Error('No se ha podido leer la imagen.')); };
    img.src = u;
  });
}
function aJpeg(img, lado, calidad) {
  const w0 = img.naturalWidth, h0 = img.naturalHeight, k = Math.min(1, lado / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('No se ha podido reducir la foto.'))), 'image/jpeg', calidad));
}
export async function reduceFoto(file) {
  const { img, u } = await cargaImagen(file);
  try { return { full: await aJpeg(img, 1280, 0.8), mini: await aJpeg(img, 360, 0.75) }; } finally { URL.revokeObjectURL(u); }
}
export async function pideAlmacenamiento() { try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch { /* nada */ } return false; }

export function talla(tipo) {
  const t = String(tipo || '').toLowerCase().trim(); if (!t) return null;
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const n = norm(t);
  return estado.tallas.find((x) => x.valor && x.tipos.some((y) => norm(y) === n))
    || estado.tallas.find((x) => x.valor && norm(x.nombre).includes(n.replace(/s$/, ''))) || null;
}
