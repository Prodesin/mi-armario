/* Datos: metadatos en localStorage ("mi-armario:v1", con versión de esquema); fotos SIEMPRE en IndexedDB. */
import { uid } from './util.js';

export const KEY = 'mi-armario:v1';
export const SCHEMA = 2; // 2: añade el probador (fotos de cuerpo, recortes, looks, medidas). La clave de localStorage sigue siendo v1: los datos antiguos se leen igual.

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

/* Medidas en plano de una prenda (cm): parte de arriba → sisa (a sisa), largo, hombros, manga; pantalón → cintura, tiro, entrepierna, bajo. */
export const PLANO_CLAVES = ['sisa', 'largo', 'hombros', 'manga', 'cintura', 'tiro', 'entrepierna', 'bajo'];
export const planoVacio = () => Object.fromEntries(PLANO_CLAVES.map((k) => [k, null]));
export const MEDIDAS_CLAVES = ['pecho', 'cintura', 'abdomen', 'cadera', 'cuello', 'hombros', 'altura', 'peso'];
/* Sin datos personales en el código: el perfil de medidas empieza vacío y lo rellena cada persona (a mano o con #medidas=… ). */
export const medidasVacias = () => ({ fecha: '', ...Object.fromEntries(MEDIDAS_CLAVES.map((k) => [k, null])) });
export const CAPAS = ['arriba', 'abajo', 'abrigo', 'calzado'];

export function prendaVacia(o = {}) {
  return { id: uid(), plano: planoVacio(), referencia: false, tipo: '', marca: '', modelo: '', ref: '', talla: '', color: '', material: '', ubicacion: '', precio: null, fecha: '',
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
    creado: Number.isFinite(p.creado) ? p.creado : Date.now(),
    plano: limpiaPlano(p.plano), referencia: p.referencia === true };
}
export function limpiaPlano(o) {
  const r = planoVacio(); if (o && typeof o === 'object') for (const k of PLANO_CLAVES) r[k] = num(o[k]); return r;
}
export function limpiaDeseo(p) {
  return { id: str(p.id, 60) || uid(), tipo: str(p.tipo, 60), marca: str(p.marca, 80), modelo: str(p.modelo, 160), talla: str(p.talla, 30), color: str(p.color, 60),
    precio: num(p.precio), enlace: str(p.enlace, 600), tienda: str(p.tienda, 80), notas: str(p.notas, 2000),
    prioridad: [1, 2, 3].includes(p.prioridad) ? p.prioridad : 2, creado: Number.isFinite(p.creado) ? p.creado : Date.now() };
}
const n01 = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
export function limpiaItem(i) {
  if (!i || typeof i !== 'object' || typeof i.prendaId !== 'string') return null;
  return { prendaId: str(i.prendaId, 60), capa: CAPAS.includes(i.capa) ? i.capa : 'arriba', x: n01(i.x, -1, 2, .5), y: n01(i.y, -1, 2, .5), w: n01(i.w, .02, 3, .3), r: n01(i.r, -7, 7, 0) };
}
export function limpiaLook(l) {
  if (!l || typeof l !== 'object') return null;
  return { id: str(l.id, 60) || uid(), nombre: str(l.nombre, 80) || 'Look', foto: str(l.foto, 60), items: (Array.isArray(l.items) ? l.items : []).map(limpiaItem).filter(Boolean).slice(0, 12), creado: Number.isFinite(l.creado) ? l.creado : Date.now() };
}
const limpiaCal = (c) => (c && typeof c === 'object' && Number.isFinite(c.y0) && Number.isFinite(c.y1) && Math.abs(c.y1 - c.y0) > 0.05 ? { y0: n01(c.y0, 0, 1, 0), y1: n01(c.y1, 0, 1, 1) } : null);
export function limpiaProbador(p) {
  const r = probadorVacio(); if (!p || typeof p !== 'object') return r;
  r.fotos = (Array.isArray(p.fotos) ? p.fotos : []).filter((f) => f && typeof f.id === 'string').slice(0, 30).map((f) => ({ id: str(f.id, 60), nombre: str(f.nombre, 60), cal: limpiaCal(f.cal), creado: Number.isFinite(f.creado) ? f.creado : Date.now() }));
  r.fotoActiva = r.fotos.some((f) => f.id === p.fotoActiva) ? p.fotoActiva : (r.fotos[0] ? r.fotos[0].id : '');
  if (p.recortes && typeof p.recortes === 'object') for (const [k, v] of Object.entries(p.recortes)) if (v && typeof v === 'object') r.recortes[str(k, 60)] = { foto: str(v.foto, 60), v: Number.isFinite(v.v) ? v.v : 0, bx: n01(v.bx, 0, 5000, 0), by: n01(v.by, 0, 5000, 0), bw: n01(v.bw, 1, 5000, 1), bh: n01(v.bh, 1, 5000, 1), W: n01(v.W, 1, 5000, 1), H: n01(v.H, 1, 5000, 1) };
  r.looks = (Array.isArray(p.looks) ? p.looks : []).map(limpiaLook).filter(Boolean).slice(0, 200);
  if (p.borrador && typeof p.borrador === 'object') { const b = limpiaLook({ ...p.borrador, nombre: 'borrador' }); r.borrador = { foto: b.foto, items: b.items, lookId: str(p.borrador.lookId, 60) }; }
  if (p.medidas && typeof p.medidas === 'object') for (const k of Object.keys(r.medidas)) if (k !== 'fecha') { const v = num(p.medidas[k]); if (v != null) r.medidas[k] = v; } else r.medidas.fecha = iso(p.medidas.fecha) || r.medidas.fecha;
  r.comprobaciones = (Array.isArray(p.comprobaciones) ? p.comprobaciones : []).filter((c) => c && typeof c === 'object').slice(0, 200).map((c) => ({
    id: str(c.id, 60) || uid(), fecha: iso(c.fecha), nombre: str(c.nombre, 120), tipo: str(c.tipo, 40), medidas: limpiaPlano(c.medidas), contornoPecho: num(c.contornoPecho), contornoCintura: num(c.contornoCintura),
    veredicto: str(c.veredicto, 60), motivo: str(c.motivo, 300), referencia: str(c.referencia, 120) }));
  return r;
}
export const probadorVacio = () => ({ fotos: [], fotoActiva: '', recortes: {}, looks: [], borrador: null, medidas: medidasVacias(), comprobaciones: [] });
export function limpiaTalla(t) {
  return { id: str(t.id, 60) || uid(), nombre: str(t.nombre, 60), valor: str(t.valor, 30), nota: str(t.nota, 200), tipos: Array.isArray(t.tipos) ? t.tipos.map((x) => str(x, 40)).slice(0, 30) : [] };
}

export const estado = { schema: SCHEMA, prendas: [], deseos: [], tallas: TALLAS(), sembrados: [], probador: probadorVacio() };
export let guardadoOk = true;

export function cargar() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { raw = null; }
  if (raw && typeof raw === 'object') {
    estado.prendas = (raw.prendas || []).map(limpiaPrenda);
    estado.deseos = (raw.deseos || []).map(limpiaDeseo);
    estado.tallas = Array.isArray(raw.tallas) && raw.tallas.length ? raw.tallas.map(limpiaTalla) : TALLAS();
    estado.sembrados = Array.isArray(raw.sembrados) ? raw.sembrados.filter((x) => typeof x === 'string') : [];
    estado.probador = limpiaProbador(raw.probador);
  }
  for (const p of PRECARGA) {
    if (estado.sembrados.includes(p.id)) continue;
    estado.sembrados.push(p.id);
    if (!estado.prendas.some((x) => x.id === p.id)) estado.prendas.push(limpiaPrenda({ ...p, creado: Date.now() }));
  }
  guardar();
}
export function guardar() {
  try { estado.schema = SCHEMA; localStorage.setItem(KEY, JSON.stringify(estado)); guardadoOk = true; } catch { guardadoOk = false; }
  return guardadoOk;
}

/* ---- IndexedDB: fotos (completas) y miniaturas ---- */
let dbp;
function abre() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const rq = indexedDB.open('mi-armario', 2);
    rq.onupgradeneeded = () => {
      const db = rq.result;
      for (const n of ['fotos', 'minis', 'cuerpo', 'recortes']) if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: 'id' }); // v2: cuerpo (fotos tuyas) y recortes (PNG con transparencia)
    };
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

/* ---- Probador: fotos de cuerpo y recortes de prendas (IndexedDB, solo en el dispositivo) ---- */
const bin = async (store, id, blob) => { const buf = await aBuf(blob); await tx([store], 'readwrite', (t) => { t.objectStore(store).put({ id, buf, type: blob.type || 'image/jpeg' }); }); };
const lee = async (store, id) => { const r = await tx([store], 'readonly', (t) => req2p(t.objectStore(store).get(id))); return r ? new Blob([r.buf], { type: r.type }) : null; };
const quita = (store, ids) => (ids.length ? tx([store], 'readwrite', (t) => { for (const id of ids) t.objectStore(store).delete(id); }) : Promise.resolve());
export const guardaCuerpo = (id, blob) => bin('cuerpo', id, blob);
export const blobCuerpo = (id) => lee('cuerpo', id);
export const borraCuerpo = (ids) => quita('cuerpo', ids);
export const guardaRecorteBin = (id, blob) => bin('recortes', id, blob);
export const blobRecorte = (id) => lee('recortes', id);
export const borraRecortes = (ids) => quita('recortes', ids);
export const todosProbador = () => tx(['cuerpo', 'recortes'], 'readonly', async (t) => ({ cuerpo: await req2p(t.objectStore('cuerpo').getAll()), recortes: await req2p(t.objectStore('recortes').getAll()) }));
export const vaciaProbador = () => tx(['cuerpo', 'recortes'], 'readwrite', (t) => { t.objectStore('cuerpo').clear(); t.objectStore('recortes').clear(); });
export const guardaProbadorCrudo = (cuerpo, recortes) => tx(['cuerpo', 'recortes'], 'readwrite', (t) => {
  for (const r of cuerpo) t.objectStore('cuerpo').put({ id: r.id, buf: r.buf, type: r.type });
  for (const r of recortes) t.objectStore('recortes').put({ id: r.id, buf: r.buf, type: r.type });
});
/** Reduce una foto de cuerpo entero a ≈1280 px (JPEG). */
export async function reduceCuerpo(file) {
  const { img, u } = await cargaImagen(file);
  try { return await aJpeg(img, 1280, 0.85); } finally { URL.revokeObjectURL(u); }
}
