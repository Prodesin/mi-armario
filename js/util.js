/* Utilidades: DOM mínimo, texto, formatos. */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
/** Vacía el elemento. Su `append` ignora null/false y aplana listas (para no pintar «null»). */
export const clear = (el) => {
  while (el.firstChild) el.removeChild(el.firstChild);
  el.append = (...k) => Element.prototype.append.apply(el, k.flat(Infinity).filter((x) => x != null && x !== false));
  return el;
};

/** Minúsculas, sin tildes ni signos. */
export function norm(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ]+/g, ' ').trim();
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

const NB = ' ';
export function parseNum(v) {
  if (v == null) return null;
  const s = String(v).replace(/\s/g, '').replace('€', '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}
export function eur(n) {
  if (n == null || n === '') return '';
  const frac = Number.isInteger(n) ? 0 : 2;
  return Number(n).toLocaleString('es-ES', { minimumFractionDigits: frac, maximumFractionDigits: 2 }) + NB + '€';
}
export function fecha(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}
export const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
export const uniq = (arr) => {
  const seen = new Map();
  for (const a of arr) { const t = String(a ?? '').trim(); if (t && !seen.has(norm(t))) seen.set(norm(t), t); }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'es'));
};
export const plural = (n, uno, varios) => `${n}${NB}${n === 1 ? uno : varios}`;

/* Toast y diálogos */
let toastEl, toastT;
export function toast(msg, error = false) {
  if (!toastEl) { toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(toastEl); }
  toastEl.textContent = msg; toastEl.classList.toggle('is-error', error); toastEl.classList.add('is-show');
  clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('is-show'), 2600);
}
/** Diálogo con botones. Devuelve la etiqueta/valor elegido o null. */
export function dialogo({ titulo, cuerpo, botones }) {
  return new Promise((res) => {
    const dlg = h('dialog', { class: 'dialog' });
    let out = null;
    dlg.append(h('h2', null, titulo), h('div', { class: 'dialog__body' }, cuerpo),
      h('div', { class: 'dialog__actions' }, botones.map((b) =>
        h('button', { type: 'button', class: 'btn ' + (b.clase || ''), onClick: () => { out = b.valor; dlg.close(); } }, b.texto))));
    dlg.addEventListener('close', () => { dlg.remove(); res(out); });
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  });
}
export const confirmar = (titulo, texto, ok = 'Aceptar', peligro = false) =>
  dialogo({ titulo, cuerpo: h('p', null, texto), botones: [{ texto: 'Cancelar', valor: false }, { texto: ok, valor: true, clase: peligro ? 'btn--danger' : 'btn--primary' }] }).then((v) => v === true);

export async function copiar(texto) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(texto); return true; } } catch { /* alternativa */ }
  const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0;opacity:0', 'aria-hidden': 'true' });
  ta.value = texto; document.body.append(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, texto.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove(); return ok;
}
