/* Pestaña Armario: resumen visual, filtros y cuadrícula de fotos limpias agrupada por categorías. */
import { h, clear, norm, cap, plural, uniq, toast } from './util.js';
import * as DB from './db.js';
import { estado } from './db.js';
import { coincideTexto } from './buscar.js';
import { $svg, titulo, imgPrenda, chips, anillo, refrescos } from './ui.js';
import { abrePrenda, nuevaDesdeFoto } from './ficha.js';
import { CATEGORIAS, categoriaDe, colorDe, temporadaDe, ESTACIONES } from './reglas.js';
import { abreBusquedaWeb } from './buscaweb.js';
import { nuevaDesdeWeb } from './ficha.js';

export const fa = { q: '', cat: '', color: '', temp: '', marca: '', estado: '' };
const CLASES = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'];

const ordenCats = () => [...CATEGORIAS, ...estado.categorias, 'Otros'];
const activas = () => estado.prendas.filter((p) => !p.referencia);

export function menuAnadir() {
  const dlg = h('dialog', { class: 'dialog sheet', 'aria-label': 'Añadir prenda' });
  const input = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-hidden': 'true', 'data-accion': 'foto-input' });
  input.addEventListener('change', () => { const f = input.files[0]; input.value = ''; dlg.close(); if (f) nuevaDesdeFoto(f); });
  const foto = h('label', { class: 'sheet__op', 'data-accion': 'anadir-foto' }, $svg('camara'), h('span', null, h('b', null, 'Foto'), h('small', null, 'Cámara o fototeca')), input);
  const web = h('button', { type: 'button', class: 'sheet__op', 'data-accion': 'anadir-web', onClick: () => { dlg.close(); abreBusquedaWeb({ alElegir: (r, proc) => nuevaDesdeWeb(r, proc), alFoto: (f, base) => nuevaDesdeFoto(f, base) }); } }, $svg('web'), h('span', null, h('b', null, 'Buscar por nombre'), h('small', null, 'En la web')));
  dlg.append(h('h2', null, 'Añadir prenda'), foto, web, h('button', { type: 'button', class: 'btn btn--block', onClick: () => dlg.close() }, 'Cancelar'));
  dlg.addEventListener('close', () => dlg.remove()); dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  document.body.append(dlg); dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', '');
}

export function tabArmario() {
  const cont = h('section', { class: 'tab', id: 'tab-armario', role: 'tabpanel', 'aria-label': 'Armario' });
  const buscar = h('input', { class: 'input', type: 'search', placeholder: 'Buscar', enterkeyhint: 'search', autocomplete: 'off', 'aria-label': 'Buscar en el armario', value: fa.q });
  buscar.addEventListener('input', () => { fa.q = buscar.value; pinta(); });
  const resumen = h('div', { class: 'card resumen', 'data-zona': 'resumen' });
  const catChips = h('div', { class: 'scrollx', 'data-zona': 'cats' });
  const btnFiltros = h('button', { type: 'button', class: 'btn', 'data-accion': 'filtros', 'aria-expanded': 'false', onClick: () => { fil.hidden = !fil.hidden; btnFiltros.setAttribute('aria-expanded', String(!fil.hidden)); } }, $svg('filtro'), h('span', { class: 'badge', hidden: true }));
  btnFiltros.setAttribute('aria-label', 'Filtros');
  const fil = h('div', { class: 'card filtros2', hidden: true, 'data-zona': 'filtros' });
  const grupos = h('div', { class: 'grupos', 'data-lista': 'armario' });
  const vacio = h('p', { class: 'vacio' });

  const grupo = (cat, L) => h('section', { class: 'grupo', 'data-cat': cat },
    h('h2', { class: 'grupo__t' }, cat, h('small', null, String(L.length))),
    h('div', { class: 'grid' }, L.map((p) => h('button', { type: 'button', class: 'tile', 'data-id': p.id, onClick: () => abrePrenda(p) },
      imgPrenda(p),
      h('span', { class: 'tile__body' }, h('span', { class: 'tile__t' }, p.marca || cap(p.tipo) || 'Prenda'), h('span', { class: 'tile__m' }, p.modelo || cap(p.tipo)))))));

  function pintaResumen(P) {
    const cuenta = new Map(); for (const p of P) { const c = categoriaDe(p); cuenta.set(c, (cuenta.get(c) || 0) + 1); }
    const cats = ordenCats().filter((c) => cuenta.has(c));
    const max = Math.max(1, ...cats.map((c) => cuenta.get(c)));
    const limpias = P.filter((p) => p.limpia !== 'original' && DB.urlLimpiaMini(p.id)).length;
    clear(resumen).append(
      anillo(cats.map((c, i) => [cuenta.get(c), CLASES[i % 6]]), P.length, String(P.length), P.length === 1 ? 'prenda' : 'prendas'),
      h('div', { class: 'resumen__barras' }, cats.map((c, i) => h('div', { class: 'rbar' }, h('span', { class: 'rbar__n' }, h('i', { class: CLASES[i % 6] }), c), h('span', { class: 'rbar__r' }, h('i', { class: CLASES[i % 6], style: `width:${Math.max(6, cuenta.get(c) / max * 100)}%` })), h('b', null, String(cuenta.get(c))))),
        limpias ? h('p', { class: 'resumen__pie hint' }, `${limpias} con foto limpia`) : null));
  }
  function pintaFiltros(P) {
    const colores = uniq(P.map(colorDe)); const marcas = uniq(P.map((p) => p.marca));
    if (fa.color && !colores.includes(fa.color)) fa.color = ''; if (fa.marca && !marcas.some((m) => norm(m) === norm(fa.marca))) fa.marca = '';
    const grp = (t, c) => h('div', { class: 'fgrupo' }, h('h3', null, t), c);
    // Los chips de filtro se pueden desmarcar volviendo a pulsar.
    const unico = (k, ops, etq) => { const box = h('div', { class: 'chips chips--wrap', role: 'group', 'aria-label': etq }); const pinta2 = () => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(fa[k] === b.dataset.v))); for (const [v, t] of ops) box.append(h('button', { type: 'button', 'data-v': v, 'data-filtro': k, onClick: () => { fa[k] = fa[k] === v ? '' : v; pinta2(); pinta(); } }, t)); pinta2(); return box; };
    clear(fil).append(
      grp('Color', colores.length ? unico('color', colores.map((c) => [c, cap(c)]), 'Color') : h('p', { class: 'hint' }, 'Aún sin colores')),
      grp('Temporada', unico('temp', ESTACIONES.map((e) => [e, cap(e)]), 'Temporada')),
      marcas.length ? grp('Marca', unico('marca', marcas.map((m) => [m, m]), 'Marca')) : null,
      grp('Estado', unico('estado', [['venta', 'Para vender'], ['vendida', 'Vendidas']], 'Estado')),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'quitar-filtros', onClick: () => { Object.assign(fa, { q: '', cat: '', color: '', temp: '', marca: '', estado: '' }); buscar.value = ''; pinta(); } }, 'Quitar filtros')));
  }
  function pinta() {
    const P = activas();
    const L = P.filter((p) => (fa.estado ? p.estado === fa.estado : p.estado !== 'vendida') && coincideTexto(p, fa.q)
      && (!fa.cat || categoriaDe(p) === fa.cat) && (!fa.color || colorDe(p) === fa.color) && (!fa.temp || temporadaDe(p).includes(fa.temp)) && (!fa.marca || norm(p.marca) === norm(fa.marca)));
    pintaResumen(P.filter((p) => p.estado !== 'vendida'));
    resumen.hidden = !P.length;
    const presentes = ordenCats().filter((c) => P.some((p) => categoriaDe(p) === c));
    if (fa.cat && !presentes.includes(fa.cat)) fa.cat = '';
    clear(catChips).append(...[['', 'Todo'], ...presentes.map((c) => [c, c])].map(([v, t]) => h('button', { type: 'button', 'data-cat': v, 'aria-pressed': String(fa.cat === v), onClick: () => { fa.cat = v; pinta(); } }, t)));
    pintaFiltros(P);
    const act = ['color', 'temp', 'marca', 'estado'].filter((k) => fa[k]).length;
    const bd = btnFiltros.querySelector('.badge'); bd.hidden = !act; bd.textContent = act;
    const porCat = new Map(); for (const p of L) { const c = categoriaDe(p); if (!porCat.has(c)) porCat.set(c, []); porCat.get(c).push(p); }
    for (const l of porCat.values()) l.sort((a, b) => (a.marca || '~').localeCompare(b.marca || '~', 'es') || (a.modelo || '').localeCompare(b.modelo || '', 'es'));
    clear(grupos).append(...ordenCats().filter((c) => porCat.has(c)).map((c) => grupo(c, porCat.get(c))));
    vacio.hidden = L.length > 0;
    vacio.textContent = P.length ? 'No hay nada con esos filtros.' : 'Tu armario está vacío. Toca + para añadir una prenda.';
  }
  cont.append(
    h('div', { class: 'cab' }, h('h1', null, 'Armario'),
      h('button', { type: 'button', class: 'mas-btn', 'data-accion': 'nueva', 'aria-label': 'Añadir prenda', onClick: menuAnadir }, $svg('mas1'))),
    resumen,
    h('div', { class: 'toolbar' }, h('div', { class: 'search' }, $svg('lupa'), buscar), btnFiltros),
    fil, catChips, grupos, vacio);
  refrescos.push(pinta); return cont;
}
