/* Pestaña Conjuntos: sugeridos por ocasión (reglas o IA), montar a mano, guardados. */
import { h, clear, cap, plural, toast, confirmar, uid, todayISO } from './util.js';
import * as DB from './db.js';
import { estado, OCASIONES } from './db.js';
import { $svg, titulo, imgPrenda, collage, chips, abrePanel, cierraPanel, sesionActual, sucia, refrescos, refresca, campo, ocupado } from './ui.js';
import { CAPAS, capaDe, sugiere, OCASION, categoriaDe, hace } from './reglas.js';
import { iaActiva, proponConjuntos, aQuien, ErrorIA, modeloActual } from './ia.js';
import { colorDe, temporadaDe } from './reglas.js';

const vestibles = () => estado.prendas.filter((p) => p.estado !== 'vendida' && !p.referencia);
export const prendasPorIds = (ids) => ids.map((id) => estado.prendas.find((p) => p.id === id)).filter(Boolean);

/** Selector por capas: una tira de prendas por cada capa. sel: Set de ids (se modifica). onChange al tocar. */
export function selectorCapas(sel, onChange) {
  const box = h('div', { class: 'capas' });
  const pinta = () => {
    clear(box);
    for (const [capa, nombre] of CAPAS) {
      const L = vestibles().filter((p) => capaDe(p) === capa);
      box.append(h('div', { class: 'capa', 'data-capa': capa }, h('h3', null, nombre, h('small', null, L.length ? '' : ' · nada aún')),
        L.length ? h('div', { class: 'capa__tira' }, L.map((p) => h('button', { type: 'button', class: 'capa__p', 'data-id': p.id, 'aria-pressed': String(sel.has(p.id)), 'aria-label': titulo(p),
          onClick: () => {
            if (sel.has(p.id)) sel.delete(p.id);
            else { if (capa !== 'accesorio') for (const q of L) sel.delete(q.id); sel.add(p.id); }
            pinta(); onChange && onChange();
          } }, imgPrenda(p), h('span', null, p.marca || cap(p.tipo))))) : null));
    }
  };
  pinta(); box.repinta = pinta; return box;
}

/* ---- Editor de un conjunto (panel) ---- */
export async function abreConjunto(conj, op = {}) {
  const existe = estado.conjuntos.some((c) => c.id === conj.id);
  const d = JSON.parse(JSON.stringify(conj)); const sel = new Set(d.prendas);
  const nombre = h('input', { class: 'input', type: 'text', value: d.nombre, 'aria-label': 'Nombre del conjunto', autocomplete: 'off' });
  nombre.addEventListener('input', () => { d.nombre = nombre.value; sucia(); });
  const vista = h('div', { class: 'cj__vista', 'data-zona': 'vista-conjunto' });
  const pintaVista = () => { clear(vista).append(sel.size ? collage(prendasPorIds([...sel]), 'collage--grande') : h('p', { class: 'vacio' }, 'Toca prendas para montarlo')); };
  const capas = selectorCapas(sel, () => { sucia(); pintaVista(); });
  const oc = chips(OCASIONES.map((o) => [o, o]), d.ocasion, (v) => { d.ocasion = d.ocasion === v ? '' : v; sucia(); oc.pon(d.ocasion); }, { etiqueta: 'Ocasión', clase: 'chips--wrap' });
  const cuerpo = h('div', { class: 'ficha' }, vista, campo('Nombre', nombre), campo('Ocasión', oc), capas);
  const guarda = async () => {
    if (sel.size < 1) { toast('Elige alguna prenda.', true); return; }
    d.prendas = [...sel]; d.nombre = d.nombre.trim() || 'Conjunto';
    const i = estado.conjuntos.findIndex((c) => c.id === d.id); if (i >= 0) estado.conjuntos[i] = { ...estado.conjuntos[i], ...d }; else estado.conjuntos.push({ ...d, creado: Date.now() });
    DB.guardar(); refresca(); sesionActual().dirty = false; await cierraPanel(true); toast('Conjunto guardado');
  };
  const borra = async () => {
    if (!(await confirmar('¿Borrar este conjunto?', `Se borrará «${d.nombre}». Las prendas siguen en tu armario.`, 'Borrar', true))) return;
    estado.conjuntos = estado.conjuntos.filter((c) => c.id !== d.id);
    for (const e of Object.values(estado.calendario)) if (e.conjunto === d.id) e.conjunto = '';
    DB.guardar(); refresca(); await cierraPanel(true); toast('Conjunto borrado');
  };
  const hoy = async () => {
    if (sel.size < 1) return; const iso = todayISO(); const e = estado.calendario[iso] || { conjunto: '', prendas: [] };
    if (existe) { e.conjunto = d.id; e.prendas = []; } else { e.conjunto = ''; e.prendas = [...sel]; }
    estado.calendario[iso] = e; DB.guardar(); refresca(); toast('Apuntado para hoy');
  };
  const s = await abrePanel('conjunto', existe ? d.nombre : 'Nuevo conjunto', cuerpo, [
    h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'guardar-conjunto', onClick: guarda }, 'Guardar'),
    h('button', { type: 'button', class: 'btn', onClick: () => cierraPanel() }, 'Cancelar'),
    existe ? h('button', { type: 'button', class: 'btn', 'data-accion': 'hoy', onClick: hoy }, 'Me lo pongo hoy') : null,
    existe ? h('button', { type: 'button', class: 'btn btn--link', 'data-accion': 'borrar-conjunto', onClick: borra }, 'Borrar') : null], { dirty: !!op.sucia });
  if (s) pintaVista();
}
export const nuevoConjunto = (o = {}) => abreConjunto({ id: uid(), nombre: o.nombre || 'Mi conjunto', ocasion: o.ocasion || '', prendas: o.prendas || [], origen: o.origen || 'manual', creado: Date.now() }, { sucia: !!(o.prendas && o.prendas.length) });

/* ---- Pestaña ---- */
let vista = 'sugeridos', semilla = 0;
export function tabConjuntos() {
  const cont = h('section', { class: 'tab', id: 'tab-conjuntos', role: 'tabpanel', 'aria-label': 'Conjuntos', hidden: true });
  const segV = h('div', { class: 'seg', role: 'group', 'aria-label': 'Vista' },
    [['sugeridos', 'Para ti'], ['guardados', 'Guardados']].map(([v, t]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(vista === v), onClick: () => { vista = v; pinta(); } }, t)));
  const ocasiones = chips(OCASIONES.map((o) => [o, o]), estado.ajustes.ocasion, (v) => { estado.ajustes.ocasion = v; DB.guardar(); mostrados = []; pool = []; soloIA = false; iaMsg = ''; pinta(); }, { etiqueta: 'Ocasión', clase: 'scrollx' });
  const lista = h('div', { class: 'cjgrid', 'data-lista': 'conjuntos' });
  const iaBox = h('div', { class: 'iabox' });
  const vacio = h('p', { class: 'vacio' });
  let mostrados = [], pool = [], iaMsg = '', soloIA = false;

  const ultimo = (id) => DB.ultimoUso(id);
  const genera = () => sugiere({ prendas: estado.prendas, ocasion: estado.ajustes.ocasion, ultimoUso: ultimo, hoy: new Date(), evita: mostrados.map((m) => m.prendas), semilla });
  function rellena() {
    if (soloIA) return; // la IA ha propuesto estos; no se mezclan con los de reglas
    if (!pool.length) pool = genera();
    while (mostrados.length < 3 && pool.length) { const c = pool.shift(); if (!mostrados.some((m) => m.prendas.join() === c.prendas.join())) mostrados.push(c); }
  }
  function otra(i) {
    soloIA = false; let c = null;
    while (pool.length && !c) { const x = pool.shift(); if (!mostrados.some((m) => m.prendas.join() === x.prendas.join())) c = x; }
    if (!c) { semilla++; pool = genera().filter((x) => !mostrados.some((m) => m.prendas.join() === x.prendas.join())); c = pool.shift() || null; }
    if (!c) { toast('No tengo más combinaciones con tu ropa.'); return; }
    mostrados[i] = c; pinta();
  }
  function guardar(c) {
    const n = estado.conjuntos.filter((x) => x.ocasion === estado.ajustes.ocasion).length + 1;
    const nuevo = { id: uid(), nombre: c.nombre || `${estado.ajustes.ocasion} ${n}`, ocasion: estado.ajustes.ocasion, prendas: [...c.prendas], origen: c.origen || 'reglas', creado: Date.now() };
    estado.conjuntos.push(nuevo); c.guardadoId = nuevo.id; DB.guardar(); toast('Conjunto guardado'); pinta();
  }
  function hoy(c) {
    const iso = todayISO(); const e = estado.calendario[iso] || { conjunto: '', prendas: [] };
    const g = c.guardadoId && estado.conjuntos.find((x) => x.id === c.guardadoId);
    if (g) { e.conjunto = g.id; e.prendas = []; } else { e.conjunto = ''; e.prendas = [...c.prendas]; }
    estado.calendario[iso] = e; DB.guardar(); refresca(); toast('Apuntado para hoy');
  }
  async function pideIA() {
    const ps = vestibles(); if (ps.length < 2) return;
    const fin = ocupado(`Preguntando a ${aQuien()}…`); iaMsg = '';
    try {
      const meta = ps.map((p) => ({ id: p.id, tipo: p.tipo, categoria: categoriaDe(p), color: colorDe(p) || p.color, temporada: temporadaDe(p), material: p.material, estilo: p.estilo }));
      const r = await proponConjuntos(estado.ajustes.ocasion, meta, new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }), 3);
      if (!r.length) iaMsg = 'La IA no ha propuesto nada válido. Prueba otra vez.';
      else { mostrados = r.map((c) => ({ prendas: c.prendas, nombre: c.nombre, motivo: c.motivo, origen: 'ia' })); pool = []; soloIA = true; }
    } catch (e) { iaMsg = e instanceof ErrorIA ? e.message : 'No he podido usar la IA ahora.'; } finally { fin(); }
    pinta();
  }
  function tarjetaSug(c, i) {
    const ps = prendasPorIds(c.prendas);
    return h('article', { class: 'cj', 'data-sugerencia': String(i) }, collage(ps),
      h('div', { class: 'cj__txt' }, h('b', null, c.nombre || `${estado.ajustes.ocasion} ${i + 1}`), c.motivo ? h('small', null, c.motivo) : null),
      h('div', { class: 'cj__acc' },
        c.guardadoId ? h('span', { class: 'chip chip--ok' }, 'Guardado') : h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'guardar-sug', onClick: () => guardar(c) }, 'Guardar'),
        h('button', { type: 'button', class: 'btn', 'data-accion': 'otra', onClick: () => otra(i) }, 'Otra'),
        h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'hoy-sug', 'aria-label': 'Me lo pongo hoy', onClick: () => hoy(c) }, $svg('calendario'))));
  }
  function tarjetaGuardada(c) {
    const ps = prendasPorIds(c.prendas);
    return h('button', { type: 'button', class: 'cj cj--btn', 'data-id': c.id, onClick: () => abreConjunto(c) }, collage(ps),
      h('div', { class: 'cj__txt' }, h('b', null, c.nombre), h('small', null, [c.ocasion, plural(ps.length, 'prenda', 'prendas')].filter(Boolean).join(' · '))));
  }
  function pinta() {
    segV.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === vista)));
    ocasiones.pon(estado.ajustes.ocasion); ocasiones.hidden = vista !== 'sugeridos';
    clear(iaBox); clear(lista);
    if (vista === 'sugeridos') {
      const hay = vestibles().length >= 2;
      // Una sugerencia caducada (prenda borrada) se descarta.
      const ids = new Set(estado.prendas.map((p) => p.id)); mostrados = mostrados.filter((m) => m.prendas.every((x) => ids.has(x))); pool = pool.filter((m) => m.prendas.every((x) => ids.has(x)));
      if (hay) rellena();
      if (iaActiva() && hay) iaBox.append(h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'pedir-ia', onClick: pideIA }, $svg('varita'), 'Pedir a la IA'),
        h('p', { class: 'hint' }, `Se envía a ${aQuien()}: tipo, color y temporada de tus prendas, sin fotos.`), iaMsg ? h('p', { class: 'hint is-error' }, iaMsg) : null);
      lista.append(...mostrados.map(tarjetaSug));
      vacio.hidden = mostrados.length > 0;
      vacio.textContent = hay ? 'No encuentro combinaciones con tu ropa.' : 'Añade alguna prenda de arriba y de abajo para ver conjuntos.';
    } else {
      lista.append(...[...estado.conjuntos].sort((a, b) => b.creado - a.creado).map(tarjetaGuardada));
      vacio.hidden = estado.conjuntos.length > 0; vacio.textContent = 'Aún no has guardado ningún conjunto.';
    }
  }
  cont.append(h('div', { class: 'cab' }, h('h1', null, 'Conjuntos'),
    h('button', { type: 'button', class: 'mas-btn', 'data-accion': 'montar', 'aria-label': 'Montar un conjunto', onClick: () => nuevoConjunto({ ocasion: estado.ajustes.ocasion }) }, $svg('mas1'))),
    segV, ocasiones, iaBox, lista, vacio);
  refrescos.push(pinta); return cont;
}
void modeloActual; void hace; void OCASION;
