/* IA opcional con la clave PROPIA de la persona (se guarda solo en este dispositivo, nunca en el repo ni en un servidor propio).
 * Proveedores: Claude (Haiku) y Gemini (Flash). Se llama directamente desde el navegador, igual que Mi plato. */
import { estado, claveIA } from './db.js';

export const PROVEEDORES = [
  { id: 'anthropic', nombre: 'Claude (Anthropic)', defecto: 'claude-haiku-5-5', claveUrl: 'https://console.anthropic.com/settings/keys' },
  { id: 'gemini', nombre: 'Gemini (Google)', defecto: 'gemini-3.5-flash-lite', claveUrl: 'https://aistudio.google.com/apikey' },
];
export const provInfo = (id) => PROVEEDORES.find((p) => p.id === id) || PROVEEDORES[0];
export class ErrorIA extends Error {}
const TIMEOUT = 30000;

export const iaActiva = () => !!(estado.ajustes.ia.usar && claveIA(estado.ajustes.ia.proveedor));
export const modeloActual = (prov = estado.ajustes.ia.proveedor) => estado.ajustes.ia.modelos[prov] || provInfo(prov).defecto;
export const aQuien = () => provInfo(estado.ajustes.ia.proveedor).nombre;

function mensajeHttp(status, cuerpo, prov) {
  const mala = status === 401 || status === 403 || (status === 400 && /API key not valid|API_KEY_INVALID|invalid api key/i.test(cuerpo));
  if (mala) return prov === 'gemini' ? 'La clave de Gemini no es válida.' : 'La clave no es válida o no tiene permiso.';
  if (status === 429) return 'Sin cuota o demasiadas peticiones: prueba más tarde.';
  if (status === 503 || status === 529) return 'El servicio está saturado: inténtalo en un momento.';
  if (status === 404 || (status === 400 && /model/i.test(cuerpo))) return 'El modelo no existe o no está disponible: elige otro en Más.';
  if (status >= 500) return 'El proveedor tiene problemas ahora mismo.';
  return `El proveedor ha respondido con un error (${status}).`;
}
async function http(url, init, prov) {
  if (navigator.onLine === false) throw new ErrorIA('Sin conexión.');
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), TIMEOUT);
  try {
    const res = await fetch(url, { ...init, signal: ctl.signal }); const txt = await res.text();
    if (!res.ok) throw new ErrorIA(mensajeHttp(res.status, txt, prov));
    try { return JSON.parse(txt); } catch { throw new ErrorIA('No he entendido la respuesta del proveedor.'); }
  } catch (e) {
    if (e instanceof ErrorIA) throw e;
    if (e && e.name === 'AbortError') throw new ErrorIA('Ha tardado más de 30 segundos.');
    throw new ErrorIA('No se ha podido conectar con el proveedor.');
  } finally { clearTimeout(t); }
}
const b64 = (d) => d.replace(/^data:[^;]+;base64,/, '');

export async function llamar({ proveedor, clave, modelo }, sistema, usuario, imagenes = []) {
  if (!clave) throw new ErrorIA('Falta la clave de API (Más → Inteligencia artificial).');
  modelo = modelo || provInfo(proveedor).defecto;
  if (proveedor === 'anthropic') {
    const content = imagenes.map((d) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64(d) } }));
    content.push({ type: 'text', text: usuario });
    const r = await http('https://api.anthropic.com/v1/messages', { method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': clave, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: modelo, max_tokens: 1500, system: sistema, messages: [{ role: 'user', content }] }) }, proveedor);
    return (r.content || []).filter((x) => x.type === 'text').map((x) => x.text).join('');
  }
  const parts = imagenes.map((d) => ({ inline_data: { mime_type: 'image/jpeg', data: b64(d) } })); parts.push({ text: usuario });
  const r = await http(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`, { method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': clave },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json' } }) }, proveedor);
  return ((r.candidates && r.candidates[0] && r.candidates[0].content && r.candidates[0].content.parts) || []).map((x) => x.text || '').join('');
}
const cfgActual = () => ({ proveedor: estado.ajustes.ia.proveedor, clave: claveIA(estado.ajustes.ia.proveedor), modelo: modeloActual() });

export async function cargarModelos(proveedor, clave) {
  if (!clave) throw new ErrorIA('Escribe primero la clave de API.');
  if (proveedor === 'anthropic') {
    const r = await http('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': clave, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } }, proveedor);
    return (r.data || []).map((m) => String(m.id));
  }
  const r = await http('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': clave } }, proveedor);
  return (r.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => String(m.name).replace(/^models\//, ''));
}
export async function probar() {
  const t = await llamar(cfgActual(), 'Responde únicamente con un JSON.', 'Responde solo con este JSON: {"ok":true}');
  if (!/ok/i.test(t)) throw new ErrorIA('El proveedor ha respondido, pero algo raro: revisa el modelo.');
}

/** Extrae el primer objeto JSON de un texto (por si el modelo añade comillas o texto). */
export function extraeJson(t) {
  const s = String(t || '').replace(/```(?:json)?/g, '');
  const i = s.indexOf('{'), j = s.lastIndexOf('}');
  if (i < 0 || j < i) throw new ErrorIA('La IA no ha devuelto datos válidos.');
  try { return JSON.parse(s.slice(i, j + 1)); } catch { throw new ErrorIA('La IA no ha devuelto datos válidos.'); }
}
const txt = (v, n = 80) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const ESTACIONES = ['primavera', 'verano', 'otoño', 'invierno'];

/** Valida la respuesta de categorización. Devuelve { tipo, categoria, colores, temporada, material, estilo }. */
export function validaCategoria(j, categorias) {
  const cat = categorias.find((c) => c.toLowerCase() === txt(j.categoria).toLowerCase()) || '';
  const temp = (Array.isArray(j.temporada) ? j.temporada : []).map((x) => txt(x, 20).toLowerCase()).filter((x) => ESTACIONES.includes(x));
  const colores = (Array.isArray(j.colores) ? j.colores : typeof j.color === 'string' ? [j.color] : []).map((x) => txt(x, 30).toLowerCase()).filter(Boolean).slice(0, 3);
  return { tipo: txt(j.tipo, 40).toLowerCase(), categoria: cat, colores, temporada: [...new Set(temp)], material: txt(j.material, 60), estilo: txt(j.estilo, 40).toLowerCase() };
}
/** Categoriza una prenda a partir de su miniatura (data URL JPEG) y, si hay, el texto conocido. */
export async function categoriza(miniDataUrl, texto, categorias) {
  const sistema = 'Eres un estilista. Describes prendas de ropa en español de España. Respondes SOLO con un JSON válido, sin texto fuera de él.';
  const usuario = `Mira la foto de la prenda${texto ? ` (dato conocido: «${texto}»)` : ''}. Devuelve exactamente este JSON:
{"tipo":"pantalón|vaquero|camisa|camiseta|jersey|sudadera|forro polar|chaqueta|cazadora|abrigo|chaleco|calzado|accesorio|otro","categoria":"${categorias.join('|')}","colores":["color principal en español","segundo color si lo hay"],"temporada":["primavera|verano|otoño|invierno" (las que valgan)],"material":"material más probable o vacío","estilo":"casual|deportivo|elegante|urbano|técnico|clásico"}`;
  return validaCategoria(extraeJson(await llamar(cfgActual(), sistema, usuario, [miniDataUrl])), categorias);
}
/** Pide conjuntos a la IA con SOLO metadatos (sin fotos). prendas: [{id,tipo,categoria,color,temporada,material,estilo}] */
export async function proponConjuntos(ocasion, prendas, hoyTxt, n = 3) {
  const sistema = 'Eres un estilista personal. Armas conjuntos SOLO con las prendas de la lista. Respondes SOLO con un JSON válido, en español de España.';
  const usuario = `Ocasión: ${ocasion}. Fecha: ${hoyTxt}. Propón ${n} conjuntos distintos y coherentes (colores que combinen, temporada adecuada, mejor una prenda de arriba, una de abajo y calzado si hay; abrigo si hace frío).
Prendas (usa SOLO estos ids):
${prendas.map((p) => JSON.stringify(p)).join('\n')}
JSON: {"conjuntos":[{"nombre":"nombre corto","prendas":["id","id"],"motivo":"una frase"}]}`;
  const j = extraeJson(await llamar(cfgActual(), sistema, usuario));
  return validaConjuntos(j, new Set(prendas.map((p) => p.id)));
}
/** Descarta lo que no sea una lista de ids existentes. */
export function validaConjuntos(j, ids) {
  const out = [];
  for (const c of Array.isArray(j && j.conjuntos) ? j.conjuntos : []) {
    if (!c || !Array.isArray(c.prendas)) continue;
    const ps = [...new Set(c.prendas.filter((x) => typeof x === 'string' && ids.has(x)))];
    if (ps.length >= 2 && ps.length === c.prendas.filter((x) => typeof x === 'string').length) out.push({ nombre: txt(c.nombre, 60) || 'Conjunto', prendas: ps.slice(0, 8), motivo: txt(c.motivo, 140) });
  }
  return out.slice(0, 6);
}
