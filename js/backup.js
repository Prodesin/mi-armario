/* Copia de seguridad: un único JSON con fecha; las fotos van dentro en base64. */
import { estado, SCHEMA, limpiaPrenda, limpiaDeseo, limpiaTalla, todasLasFotos, guardaFotosCrudas, vaciaFotos, guardar } from './db.js';

function aBase64(buf) {
  const u = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
function deBase64(b64) {
  const s = atob(b64); const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u.buffer;
}
export const nombreCopia = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `mi-armario-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`; };

export async function exportar() {
  const { fotos, minis } = await todasLasFotos();
  const mm = new Map(minis.map((m) => [m.id, m]));
  const usadas = new Set(estado.prendas.flatMap((p) => p.fotos));
  const out = {
    app: 'mi-armario', schema: SCHEMA, exportado: new Date().toISOString(),
    datos: { prendas: estado.prendas, deseos: estado.deseos, tallas: estado.tallas, sembrados: estado.sembrados },
    fotos: fotos.filter((f) => usadas.has(f.id)).map((f) => ({ id: f.id, tipo: f.type, datos: aBase64(f.buf), mini: mm.get(f.id) ? { tipo: mm.get(f.id).type, datos: aBase64(mm.get(f.id).buf) } : null })),
  };
  return new Blob([JSON.stringify(out)], { type: 'application/json' });
}

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/** Valida y normaliza. Lanza Error en español si no sirve. */
export function analizar(texto) {
  let j; try { j = JSON.parse(texto); } catch { throw new Error('El archivo no es un JSON válido.'); }
  if (!isObj(j) || j.app !== 'mi-armario' || !isObj(j.datos)) throw new Error('Este archivo no es una copia de Mi armario.');
  if (typeof j.schema === 'number' && j.schema > SCHEMA) throw new Error('La copia es de una versión más reciente de la app. Actualiza Mi armario e inténtalo de nuevo.');
  const d = j.datos;
  if (!Array.isArray(d.prendas) || d.prendas.length > 5000 || !d.prendas.every(isObj)) throw new Error('Las prendas de la copia no son válidas; no se ha importado nada.');
  if (d.deseos != null && (!Array.isArray(d.deseos) || !d.deseos.every(isObj))) throw new Error('La lista «Quiero» de la copia no es válida; no se ha importado nada.');
  if (j.fotos != null && (!Array.isArray(j.fotos) || !j.fotos.every((f) => isObj(f) && typeof f.id === 'string' && typeof f.datos === 'string'))) throw new Error('Las fotos de la copia no son válidas; no se ha importado nada.');
  const prendas = d.prendas.map(limpiaPrenda);
  const ids = new Set((j.fotos || []).map((f) => f.id));
  for (const p of prendas) p.fotos = p.fotos.filter((id) => ids.has(id));
  return {
    prendas, deseos: (d.deseos || []).map(limpiaDeseo), tallas: Array.isArray(d.tallas) ? d.tallas.map(limpiaTalla) : null,
    sembrados: Array.isArray(d.sembrados) ? d.sembrados.filter((x) => typeof x === 'string') : [], fotos: j.fotos || [], fecha: typeof j.exportado === 'string' ? j.exportado : '',
  };
}

/** modo: 'reemplazar' | 'fusionar'. Devuelve el resumen de lo aplicado. */
export async function aplicar(c, modo) {
  const filas = c.fotos.map((f) => ({ id: f.id, buf: deBase64(f.datos), type: f.tipo || 'image/jpeg', mini: f.mini ? { buf: deBase64(f.mini.datos), type: f.mini.tipo || 'image/jpeg' } : { buf: deBase64(f.datos), type: f.tipo || 'image/jpeg' } }));
  if (modo === 'reemplazar') {
    await vaciaFotos(); await guardaFotosCrudas(filas);
    estado.prendas = c.prendas; estado.deseos = c.deseos; if (c.tallas) estado.tallas = c.tallas; estado.sembrados = c.sembrados;
  } else {
    const idsP = new Set(estado.prendas.map((p) => p.id)), idsD = new Set(estado.deseos.map((p) => p.id));
    const nuevas = c.prendas.filter((p) => !idsP.has(p.id));
    const ocupadas = new Set(nuevas.flatMap((p) => p.fotos));
    await guardaFotosCrudas(filas.filter((f) => ocupadas.has(f.id)));
    estado.prendas.push(...nuevas); estado.deseos.push(...c.deseos.filter((p) => !idsD.has(p.id)));
    estado.sembrados = [...new Set([...estado.sembrados, ...c.sembrados])];
  }
  guardar();
}
