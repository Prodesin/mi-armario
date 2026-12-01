/* Copia de seguridad: un único JSON con fecha; las fotos van dentro en base64. */
import { estado, SCHEMA, limpiaPrenda, limpiaDeseo, limpiaTalla, limpiaProbador, probadorVacio, todasLasFotos, guardaFotosCrudas, vaciaFotos, guardar, todosProbador, guardaProbadorCrudo, vaciaProbador, limpiaConjunto, limpiaCalendario, limpiaCategorias, limpiaAjustes, todasLimpias, guardaLimpiasCrudas, vaciaLimpias } from './db.js';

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
  const pb = await todosProbador(); const limpias = await todasLimpias();
  const idsP = new Set(estado.prendas.map((p) => p.id)), idsC = new Set(estado.probador.fotos.map((f) => f.id));
  const crudo = (r) => ({ id: r.id, tipo: r.type, datos: aBase64(r.buf) });
  const out = {
    app: 'mi-armario', schema: SCHEMA, exportado: new Date().toISOString(),
    datos: { prendas: estado.prendas, deseos: estado.deseos, tallas: estado.tallas, sembrados: estado.sembrados, probador: estado.probador,
      conjuntos: estado.conjuntos, calendario: estado.calendario, categorias: estado.categorias, ajustes: estado.ajustes }, // la clave de API NUNCA va en la copia
    limpias: limpias.filter((r) => idsP.has(r.id)).map((r) => ({ id: r.id, tipo: r.type, datos: aBase64(r.buf), mini: { tipo: r.mtype, datos: aBase64(r.mbuf) } })),
    cuerpo: pb.cuerpo.filter((r) => idsC.has(r.id)).map(crudo), recortes: pb.recortes.filter((r) => idsP.has(r.id)).map(crudo),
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
  if (j.limpias != null && (!Array.isArray(j.limpias) || !j.limpias.every((f) => isObj(f) && typeof f.id === 'string' && typeof f.datos === 'string' && isObj(f.mini) && typeof f.mini.datos === 'string'))) throw new Error('Las fotos limpias de la copia no son válidas; no se ha importado nada.');
  for (const k of ['cuerpo', 'recortes']) if (j[k] != null && (!Array.isArray(j[k]) || !j[k].every((f) => isObj(f) && typeof f.id === 'string' && typeof f.datos === 'string'))) throw new Error('Los datos del probador de la copia no son válidos; no se ha importado nada.');
  for (const k of ['conjuntos']) if (d[k] != null && (!Array.isArray(d[k]) || !d[k].every(isObj))) throw new Error('Los conjuntos de la copia no son válidos; no se ha importado nada.');
  if (d.calendario != null && !isObj(d.calendario)) throw new Error('El calendario de la copia no es válido; no se ha importado nada.');
  if (d.probador != null && !isObj(d.probador)) throw new Error('Los datos del probador de la copia no son válidos; no se ha importado nada.');
  const prendas = d.prendas.map(limpiaPrenda);
  const ids = new Set((j.fotos || []).map((f) => f.id));
  for (const p of prendas) p.fotos = p.fotos.filter((id) => ids.has(id));
  return {
    prendas, deseos: (d.deseos || []).map(limpiaDeseo), tallas: Array.isArray(d.tallas) ? d.tallas.map(limpiaTalla) : null,
    sembrados: Array.isArray(d.sembrados) ? d.sembrados.filter((x) => typeof x === 'string') : [], fotos: j.fotos || [], fecha: typeof j.exportado === 'string' ? j.exportado : '',
    // Copias antiguas (esquema 1) no traen probador: queda vacío / con las medidas vacías.
    probador: d.probador ? limpiaProbador(d.probador) : null, cuerpo: j.cuerpo || [], recortes: j.recortes || [],
    // Copias v1/v2 no traen nada de esto: quedan vacíos (y al fusionar no se toca lo que ya hay).
    conjuntos: (d.conjuntos || []).map(limpiaConjunto).filter(Boolean), calendario: limpiaCalendario(d.calendario), categorias: limpiaCategorias(d.categorias),
    ajustes: d.ajustes ? limpiaAjustes(d.ajustes) : null, limpias: j.limpias || [],
  };
}

/** modo: 'reemplazar' | 'fusionar'. Devuelve el resumen de lo aplicado. */
const cru = (f) => ({ id: f.id, buf: deBase64(f.datos), type: f.tipo || 'image/png' });
const cruL = (f) => ({ id: f.id, buf: deBase64(f.datos), type: f.tipo || 'image/png', mbuf: deBase64(f.mini.datos), mtype: f.mini.tipo || 'image/png' });
export async function aplicar(c, modo) {
  const idsPl = new Set(c.prendas.map((p) => p.id));
  const filas = c.fotos.map((f) => ({ id: f.id, buf: deBase64(f.datos), type: f.tipo || 'image/jpeg', mini: f.mini ? { buf: deBase64(f.mini.datos), type: f.mini.tipo || 'image/jpeg' } : { buf: deBase64(f.datos), type: f.tipo || 'image/jpeg' } }));
  if (modo === 'reemplazar') {
    await vaciaFotos(); await guardaFotosCrudas(filas);
    estado.prendas = c.prendas; estado.deseos = c.deseos; if (c.tallas) estado.tallas = c.tallas; estado.sembrados = c.sembrados;
    await vaciaProbador(); await vaciaLimpias();
    estado.conjuntos = c.conjuntos; estado.calendario = c.calendario; estado.categorias = c.categorias; if (c.ajustes) estado.ajustes = { ...c.ajustes, servidor: estado.ajustes.servidor || c.ajustes.servidor };
    await guardaLimpiasCrudas(c.limpias.filter((r) => idsPl.has(r.id)).map(cruL));
    const pb = c.probador || probadorVacio();
    const cuerpo = c.cuerpo.filter((f) => pb.fotos.some((x) => x.id === f.id)), idsP = new Set(c.prendas.map((p) => p.id));
    pb.recortes = Object.fromEntries(Object.entries(pb.recortes).filter(([k]) => idsP.has(k) && c.recortes.some((r) => r.id === k)));
    await guardaProbadorCrudo(cuerpo.map(cru), c.recortes.filter((r) => pb.recortes[r.id]).map(cru));
    estado.probador = pb;
  } else {
    const idsP = new Set(estado.prendas.map((p) => p.id)), idsD = new Set(estado.deseos.map((p) => p.id));
    const nuevas = c.prendas.filter((p) => !idsP.has(p.id));
    const ocupadas = new Set(nuevas.flatMap((p) => p.fotos)); const ocupadasP = new Set(nuevas.map((p) => p.id));
    await guardaFotosCrudas(filas.filter((f) => ocupadas.has(f.id)));
    estado.prendas.push(...nuevas); estado.deseos.push(...c.deseos.filter((p) => !idsD.has(p.id)));
    estado.sembrados = [...new Set([...estado.sembrados, ...c.sembrados])];
    // v3: conjuntos y calendario por id/fecha (lo que ya hay no se toca), categorías, fotos limpias de las prendas nuevas.
    const idsCj = new Set(estado.conjuntos.map((x) => x.id));
    estado.conjuntos.push(...c.conjuntos.filter((x) => !idsCj.has(x.id)));
    for (const [k, v] of Object.entries(c.calendario)) if (!estado.calendario[k]) estado.calendario[k] = v;
    estado.categorias = [...new Set([...estado.categorias, ...c.categorias])];
    await guardaLimpiasCrudas(c.limpias.filter((r) => ocupadasP.has(r.id)).map(cruL));
    // Probador: añade lo que falte (fotos, looks, comprobaciones por id; recortes de prendas nuevas). Tus medidas no se tocan.
    const pb = c.probador;
    if (pb) {
      const P = estado.probador, idsF = new Set(P.fotos.map((f) => f.id)), idsL = new Set(P.looks.map((l) => l.id)), idsK = new Set(P.comprobaciones.map((x) => x.id));
      const fnuevas = pb.fotos.filter((f) => !idsF.has(f.id) && c.cuerpo.some((r) => r.id === f.id));
      P.fotos.push(...fnuevas); if (!P.fotoActiva && P.fotos[0]) P.fotoActiva = P.fotos[0].id;
      const okF = new Set(P.fotos.map((f) => f.id));
      P.looks.push(...pb.looks.filter((l) => !idsL.has(l.id) && okF.has(l.foto))); P.comprobaciones.push(...pb.comprobaciones.filter((x) => !idsK.has(x.id)));
      const rn = Object.entries(pb.recortes).filter(([k]) => ocupadasP.has(k) && !P.recortes[k] && c.recortes.some((r) => r.id === k));
      for (const [k, v] of rn) P.recortes[k] = v;
      await guardaProbadorCrudo(c.cuerpo.filter((r) => fnuevas.some((f) => f.id === r.id)).map(cru), c.recortes.filter((r) => rn.some(([k]) => k === r.id)).map(cru));
    }
  }
  guardar();
}
