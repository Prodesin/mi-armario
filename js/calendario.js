/* Pestaña Calendario: qué te pones cada día (semana o mes) y cuánto hace que no te pones cada prenda. */
import { h, clear, cap, toast, confirmar, todayISO } from './util.js';
import * as DB from './db.js';
import { estado, isoDe, deIso, prendasDelDia, ultimoUso } from './db.js';
import { $svg, titulo, imgPrenda, collage, abrePanel, cierraPanel, sesionActual, sucia, refrescos, refresca } from './ui.js';
import { selectorCapas, prendasPorIds } from './conjuntos.js';
import { hace } from './reglas.js';

const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const lunesDe = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const suma = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const larga = (iso) => deIso(iso).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

async function abreDia(iso) {
  const e0 = estado.calendario[iso] || { conjunto: '', prendas: [] };
  const d = { conjunto: e0.conjunto, prendas: [...e0.prendas] }; const sel = new Set(d.prendas);
  const vista = h('div', { class: 'cj__vista', 'data-zona': 'vista-dia' });
  const conjSeleccion = () => (d.conjunto ? estado.conjuntos.find((c) => c.id === d.conjunto) : null);
  const pintaVista = () => {
    const c = conjSeleccion(); const ps = prendasPorIds([...(c ? c.prendas : []), ...sel]);
    clear(vista).append(ps.length ? collage(ps, 'collage--grande') : h('p', { class: 'vacio' }, 'Nada apuntado'), c ? h('p', { class: 'cj__nombre' }, c.nombre) : null);
  };
  const guardados = h('div', { class: 'cjgrid cjgrid--mini' }, estado.conjuntos.map((c) => h('button', { type: 'button', class: 'cj cj--btn', 'data-id': c.id, 'aria-pressed': String(d.conjunto === c.id),
    onClick: (ev) => { d.conjunto = d.conjunto === c.id ? '' : c.id; guardados.querySelectorAll('.cj').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === d.conjunto))); sucia(); pintaVista(); } },
    collage(prendasPorIds(c.prendas)), h('div', { class: 'cj__txt' }, h('b', null, c.nombre)))));
  const capas = selectorCapas(sel, () => { sucia(); pintaVista(); });
  const cuerpo = h('div', { class: 'ficha' }, vista,
    estado.conjuntos.length ? h('div', { class: 'sec' }, h('h3', null, 'Tus conjuntos'), guardados) : null,
    h('div', { class: 'sec' }, h('h3', null, 'O elige prendas'), capas));
  const guarda = async () => {
    d.prendas = [...sel];
    if (!d.conjunto && !d.prendas.length) delete estado.calendario[iso]; else estado.calendario[iso] = { conjunto: d.conjunto, prendas: d.prendas };
    DB.guardar(); refresca(); sesionActual().dirty = false; await cierraPanel(true); toast('Apuntado');
  };
  const quita = async () => { delete estado.calendario[iso]; DB.guardar(); refresca(); sesionActual().dirty = false; await cierraPanel(true); toast('Día vaciado'); };
  const s = await abrePanel('dia', cap(larga(iso)), cuerpo, [
    h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'guardar-dia', onClick: guarda }, 'Guardar'),
    h('button', { type: 'button', class: 'btn', onClick: () => cierraPanel() }, 'Cancelar'),
    estado.calendario[iso] ? h('button', { type: 'button', class: 'btn btn--link', 'data-accion': 'quitar-dia', onClick: quita }, 'Vaciar día') : null]);
  if (s) pintaVista();
}

let modo = 'semana', ancla = new Date();
export function tabCalendario() {
  const cont = h('section', { class: 'tab', id: 'tab-calendario', role: 'tabpanel', 'aria-label': 'Calendario', hidden: true });
  const segM = h('div', { class: 'seg', role: 'group', 'aria-label': 'Vista del calendario' }, [['semana', 'Semana'], ['mes', 'Mes']].map(([v, t]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(modo === v), onClick: () => { modo = v; pinta(); } }, t)));
  const tit = h('h2', { class: 'cal__tit', 'data-zona': 'cal-titulo' });
  const nav = h('div', { class: 'cal__nav' },
    h('button', { type: 'button', class: 'btn', 'aria-label': 'Anterior', 'data-accion': 'cal-ant', onClick: () => { ancla = modo === 'semana' ? suma(ancla, -7) : new Date(ancla.getFullYear(), ancla.getMonth() - 1, 1); pinta(); } }, $svg('flecha', 'ico ico--rev')),
    tit,
    h('button', { type: 'button', class: 'btn', 'aria-label': 'Siguiente', 'data-accion': 'cal-sig', onClick: () => { ancla = modo === 'semana' ? suma(ancla, 7) : new Date(ancla.getFullYear(), ancla.getMonth() + 1, 1); pinta(); } }, $svg('flecha')),
    h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'cal-hoy', onClick: () => { ancla = new Date(); pinta(); } }, 'Hoy'));
  const rejilla = h('div', { class: 'cal', 'data-lista': 'calendario' });
  const sinPoner = h('div', { class: 'card sinponer', 'data-zona': 'sin-poner' });

  const celda = (f, fuera = false) => {
    const iso = isoDe(f), ps = prendasPorIds(prendasDelDia(iso)), esHoy = iso === todayISO();
    const e = estado.calendario[iso]; const c = e && e.conjunto ? estado.conjuntos.find((x) => x.id === e.conjunto) : null;
    return h('button', { type: 'button', class: 'dia' + (esHoy ? ' is-hoy' : '') + (fuera ? ' is-fuera' : '') + (ps.length ? ' has-uso' : ''), 'data-fecha': iso, 'aria-label': larga(iso) + (ps.length ? ': ' + (c ? c.nombre : plural0(ps.length)) : ''), onClick: () => abreDia(iso) },
      h('span', { class: 'dia__n' }, modo === 'semana' ? h('small', null, DIAS[(f.getDay() + 6) % 7].slice(0, 3)) : null, String(f.getDate())),
      ps.length ? collage(ps.slice(0, 4), 'collage--mini') : h('span', { class: 'dia__mas', 'aria-hidden': 'true' }, '+'),
      modo === 'semana' && c ? h('span', { class: 'dia__t' }, c.nombre) : null);
  };
  const plural0 = (n) => `${n} ${n === 1 ? 'prenda' : 'prendas'}`;
  function pinta() {
    segM.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === modo)));
    clear(rejilla); rejilla.dataset.modo = modo;
    if (modo === 'semana') {
      const l = lunesDe(ancla); const fin = suma(l, 6);
      tit.textContent = l.getMonth() === fin.getMonth() ? `${l.getDate()}–${fin.getDate()} ${fin.toLocaleDateString('es-ES', { month: 'long' })}` : `${l.getDate()} ${l.toLocaleDateString('es-ES', { month: 'short' })} – ${fin.getDate()} ${fin.toLocaleDateString('es-ES', { month: 'short' })}`;
      for (let i = 0; i < 7; i++) rejilla.append(celda(suma(l, i)));
    } else {
      const p = new Date(ancla.getFullYear(), ancla.getMonth(), 1); tit.textContent = cap(p.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
      rejilla.append(...DIAS.map((n) => h('span', { class: 'cal__cab', 'aria-hidden': 'true' }, n[0].toUpperCase())));
      const ini = lunesDe(p); const n = Math.ceil(((p.getDay() + 6) % 7 + new Date(p.getFullYear(), p.getMonth() + 1, 0).getDate()) / 7) * 7;
      for (let i = 0; i < n; i++) { const f = suma(ini, i); rejilla.append(celda(f, f.getMonth() !== p.getMonth())); }
    }
    // Lo que más tiempo llevas sin ponerte
    const hoyISO = todayISO();
    const L = estado.prendas.filter((p) => p.estado !== 'vendida' && !p.referencia).map((p) => ({ p, u: ultimoUso(p.id, hoyISO) }))
      .sort((a, b) => (a.u || '0000').localeCompare(b.u || '0000')).slice(0, 6);
    clear(sinPoner).append(h('h2', null, 'Sin ponerte desde hace'), L.length ? h('div', { class: 'sinponer__l' }, L.map(({ p, u }) => h('div', { class: 'sp', 'data-id': p.id }, imgPrenda(p), h('b', null, p.marca || cap(p.tipo)), h('small', null, u ? hace(u) : 'sin apuntar')))) : h('p', { class: 'vacio' }, 'Aún no hay prendas.'));
  }
  cont.append(h('div', { class: 'cab' }, h('h1', null, 'Calendario')), segM, nav, rejilla, sinPoner);
  refrescos.push(pinta); return cont;
}
