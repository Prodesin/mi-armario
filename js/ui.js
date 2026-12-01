/* Piezas de interfaz compartidas: iconos, panel lateral, chips, imagen «de producto», collage, anillo. */
import { h, clear, cap, confirmar } from './util.js';
import { ICO, iconoTipo, iniciales } from './iconos.js';
import * as DB from './db.js';
import { estado } from './db.js';

export const $svg = (k, cls) => h('span', { class: cls || 'ico', 'aria-hidden': 'true', html: ICO[k] });
export const titulo = (p) => [p.marca, p.modelo].filter(Boolean).join(' ') || cap(p.tipo) || 'Prenda sin nombre';

/* Refrescos: cada pantalla registra cómo repintarse; así plegar/desplegar o guardar no pierde el estado. */
export const refrescos = [];
export const refresca = () => refrescos.forEach((f) => f());
export const nav = { ir: () => {}, tab: () => 'armario' }; // main.js lo rellena

/* ---- Imagen de producto: recorte sobre fondo neutro (o la foto original si se prefiere o no hay recorte) ---- */
function marcador(p) {
  const ini = iniciales(p.marca);
  return h('div', { class: 'ph', role: 'img', 'aria-label': 'Sin foto' }, h('span', { html: iconoTipo(p.tipo), style: 'display:contents' }), ini ? h('b', null, ini) : null);
}
/** grande: usa la foto completa/recorte completo (se carga después); si no, la miniatura. */
export function imgPrenda(p, clase = '', grande = false) {
  const box = h('div', { class: 'pimg ' + clase, 'data-id': p.id }, marcador(p));
  const limpia = p.limpia !== 'original' ? DB.urlLimpiaMini(p.id) : null;
  const foto = p.fotos && p.fotos[0] ? DB.urlMini(p.fotos[0]) : null;
  const pon = (src, cut) => { const img = h('img', { src, alt: titulo(p), class: cut ? 'cut' : 'orig', decoding: 'async', loading: 'lazy' }); img.addEventListener('error', () => { img.remove(); box.classList.remove('has-img', 'is-cut'); }); box.prepend(img); box.classList.add('has-img'); box.classList.toggle('is-cut', !!cut); return img; };
  if (limpia) pon(limpia, true); else if (foto) pon(foto, false);
  if (grande) {
    (async () => {
      const u = limpia ? await DB.urlLimpia(p.id) : (p.fotos[0] ? await DB.urlFoto(p.fotos[0]) : null);
      const im = box.querySelector('img'); if (u && im) im.src = u;
    })().catch(() => {});
  }
  return box;
}
/** Collage limpio de varias prendas (conjunto): recortes juntos sobre un mismo fondo neutro. */
export function collage(prendas, clase = '') {
  const n = prendas.length;
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3;
  const box = h('div', { class: 'collage ' + clase, style: `--cols:${cols}` });
  for (const p of prendas) box.append(imgPrenda(p, 'pimg--flat'));
  return box;
}

/* ---- Campos ---- */
export function campo(label, input, cls = '') { return h('label', { class: 'field ' + cls }, h('span', { class: 'field__label' }, label), input); }
export function selector(opciones, valor, onChange, attrs = {}) {
  const s = h('select', { class: 'select', ...attrs }, opciones.map(([v, t]) => h('option', { value: v }, t)));
  s.value = valor; if (onChange) s.addEventListener('change', () => onChange(s.value));
  return h('span', { class: 'selwrap' }, s);
}
export function segmento(opciones, valor, onChange, etiqueta) {
  const box = h('div', { class: 'seg', role: 'group', 'aria-label': etiqueta });
  const pinta = (v) => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
  for (const [v, t] of opciones) box.append(h('button', { type: 'button', 'data-v': v, onClick: () => { pinta(v); onChange(v); } }, t));
  pinta(valor); box.pinta = pinta; return box;
}
/** Chips seleccionables. multiple: array de valores; si no, un valor ('' = ninguno). */
export function chips(opciones, valor, onChange, { multiple = false, etiqueta = '', clase = '' } = {}) {
  const box = h('div', { class: 'chips ' + clase, role: 'group', 'aria-label': etiqueta });
  let v = multiple ? [...valor] : valor;
  const pinta = () => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(multiple ? v.includes(b.dataset.v) : v === b.dataset.v)));
  for (const [val, txt] of opciones) box.append(h('button', { type: 'button', 'data-v': val, onClick: () => {
    if (multiple) v = v.includes(val) ? v.filter((x) => x !== val) : [...v, val]; else v = val;
    pinta(); onChange(multiple ? [...v] : v);
  } }, txt));
  pinta(); box.pon = (nv) => { v = multiple ? [...nv] : nv; pinta(); }; return box;
}

/* ---- Anillo (SVG): partes = [[valor, clase de color]] ---- */
export function anillo(partes, total, centro, sub = '') {
  const R = 42, C = 2 * Math.PI * R; let off = 0;
  const arcos = partes.filter(([v]) => v > 0).map(([v, c]) => {
    const len = (v / Math.max(1, total)) * C; const el = `<circle class="anillo__arco ${c}" cx="50" cy="50" r="${R}" stroke-dasharray="${Math.max(0, len - 1.5)} ${C}" stroke-dashoffset="${-off}"/>`; off += len; return el;
  }).join('');
  return h('div', { class: 'anillo', role: 'img', 'aria-label': `${centro} ${sub}` },
    h('span', { html: `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="anillo__pista" cx="50" cy="50" r="${R}"/>${arcos}</svg>` }),
    h('div', { class: 'anillo__txt' }, h('b', null, centro), sub ? h('small', null, sub) : null));
}

/* ======================= Panel lateral (ficha, editor…) ======================= */
export const panel = h('aside', { class: 'panel', id: 'panel', role: 'dialog', 'aria-modal': 'false', 'aria-label': 'Ficha', hidden: true });
let sesion = null; // { dirty, tipo }
export const sesionActual = () => sesion;
export async function cierraPanel(forzar = false) {
  if (!sesion) return true;
  if (!forzar && sesion.dirty && !(await confirmar('¿Descartar los cambios?', 'Has modificado algo y todavía no lo has guardado.', 'Descartar', true))) return false;
  sesion.limpia && sesion.limpia();
  sesion = null; clear(panel); panel.hidden = true; delete document.documentElement.dataset.panel;
  return true;
}
export async function abrePanel(tipo, titulo_, cuerpo, pie, extra = {}) {
  if (!(await cierraPanel())) return null;
  sesion = { tipo, dirty: !!extra.dirty, limpia: extra.limpia };
  panel.setAttribute('aria-label', titulo_);
  clear(panel).append(
    h('div', { class: 'panel__head' }, h('h2', null, titulo_), h('button', { type: 'button', class: 'btn', 'aria-label': 'Cerrar', 'data-accion': 'cerrar-panel', onClick: () => cierraPanel() }, $svg('cerrar'))),
    h('div', { class: 'panel__body' }, cuerpo), pie && pie.length ? h('div', { class: 'panel__foot' }, pie) : null);
  panel.hidden = false; document.documentElement.dataset.panel = tipo;
  panel.querySelector('.panel__body').scrollTop = 0;
  return sesion;
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sesion && !document.querySelector('dialog[open], .editor, .hoja, .ocupado')) cierraPanel(); });
export const sucia = () => { if (sesion) sesion.dirty = true; };

/** Sección plegable (pocas cosas a la vista). */
export function plegable(titulo_, cuerpo, abierta = false, resumen = '') {
  const d = h('details', { class: 'plegable' }, h('summary', null, h('span', null, titulo_), resumen ? h('small', null, resumen) : null), h('div', { class: 'plegable__c' }, cuerpo));
  if (abierta) d.open = true; return d;
}
/** Velo de «trabajando…» (la limpieza de fondo puede tardar unos segundos la primera vez). */
export function ocupado(texto) {
  const el = h('div', { class: 'ocupado', role: 'status', 'aria-live': 'polite' }, h('div', { class: 'ocupado__c' }, h('span', { class: 'rueda', 'aria-hidden': 'true' }), h('p', null, texto)));
  document.body.append(el); return () => el.remove();
}

export { estado };
