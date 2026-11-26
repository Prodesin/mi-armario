/* Genera título y descripción de Vinted en castellano natural (sin automatizar nada: solo texto para copiar). */
import { norm, cap } from './util.js';

export const ESTADOS_VINTED = [
  ['nuevo con etiquetas', 'Nuevo con etiquetas'], ['como nuevo', 'Como nuevo'], ['muy bueno', 'Muy bueno'], ['bueno', 'Bueno'], ['satisfactorio', 'Satisfactorio'],
];
const FRASE_ESTADO = {
  'nuevo con etiquetas': 'nuevo con etiquetas, sin estrenar',
  'como nuevo': 'como nuevo, usado muy pocas veces y sin marcas de uso',
  'muy bueno': 'muy bueno, con muy poco uso',
  'bueno': 'bueno, con las señales normales de uso',
  'satisfactorio': 'satisfactorio, con señales de uso visibles',
};
export const etiquetaEstado = (v) => (ESTADOS_VINTED.find((e) => e[0] === v) || [, v])[1];

function recorta(s, max) {
  if (s.length <= max) return s;
  const c = s.slice(0, max); const i = c.lastIndexOf(' ');
  return (i > 40 ? c.slice(0, i) : c).replace(/[,\s]+$/, '');
}

export function generaVinted(p) {
  const v = p.venta || {};
  const tipo = (p.tipo || '').trim().toLowerCase();
  const modeloN = ' ' + norm([p.modelo, p.marca].join(' ')) + ' ';
  const tipoEnModelo = tipo && modeloN.includes(' ' + norm(tipo).split(' ')[0]);
  const partes = [p.marca, p.modelo].filter(Boolean).map((s) => s.trim());
  if (tipo && !tipoEnModelo) partes.push(tipo);
  let titulo = partes.join(' ');
  const cola = [p.color ? p.color.trim().toLowerCase() : '', p.talla ? 'talla ' + p.talla.trim() : ''].filter(Boolean).join(', ');
  titulo = cap(recorta([titulo, cola].filter(Boolean).join(', '), 100));

  const l = [];
  const que = [tipo, p.marca, p.modelo ? 'modelo ' + p.modelo : ''].filter(Boolean).join(' ').trim();
  let f1 = 'Vendo ' + (que || 'esta prenda');
  if (p.talla) f1 += `, talla ${p.talla.trim()}`;
  if (p.color) f1 += `, en color ${p.color.trim().toLowerCase()}`;
  l.push(f1 + '.');
  const datos = [];
  if (p.ref) datos.push(`Referencia: ${p.ref.trim()}.`);
  if (p.material) datos.push(`Tejido: ${p.material.trim().toLowerCase()}.`);
  if (datos.length) l.push(datos.join('\n'));
  if (v.estadoVinted) l.push(`Estado: ${FRASE_ESTADO[v.estadoVinted] || etiquetaEstado(v.estadoVinted).toLowerCase()}.`);
  if (v.medidas && v.medidas.trim()) l.push(`Medidas:\n${v.medidas.trim()}`);
  if (v.motivo && v.motivo.trim()) l.push(`Motivo de la venta: ${v.motivo.trim().replace(/^lo vendo (porque )?/i, '')}.`.replace(/\.\.$/, '.'));
  l.push('Si tienes cualquier duda o quieres más fotos, escríbeme sin problema.');
  return { titulo, descripcion: l.join('\n\n') };
}
