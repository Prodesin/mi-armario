/* Mi armario v3 — arranque, rail de navegación y pestañas. Sin dependencias: JS de navegador (módulos). */
import { h } from './util.js';
import * as DB from './db.js';
import { toast } from './util.js';
import { $svg, panel, refrescos, refresca, nav, cierraPanel } from './ui.js';
import { listasSugerencias } from './ficha.js';
import { tabArmario } from './armario.js';
import { tabConjuntos } from './conjuntos.js';
import { tabCalendario } from './calendario.js';
import { tabMas } from './mas.js';

const TABS = [['armario', 'Armario', 'camiseta'], ['conjuntos', 'Conjuntos', 'conjuntos'], ['calendario', 'Calendario', 'calendario'], ['mas', 'Más', 'mas']];
let tabActual = 'armario'; const sec = {};

const tabbar = h('nav', { class: 'tabbar', role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': 'Secciones' },
  TABS.map(([id, nombre, ico]) => h('button', { type: 'button', role: 'tab', id: 'tabbtn-' + id, 'data-tab': id, 'aria-controls': 'tab-' + id, 'aria-selected': 'false', 'aria-label': nombre, onClick: () => cambiaTab(id) }, $svg(ico), h('span', null, nombre))));
async function cambiaTab(id) {
  if (id !== tabActual && !(await cierraPanel())) return;
  tabActual = id;
  for (const [t] of TABS) { sec[t].hidden = t !== id; const b = tabbar.querySelector(`[data-tab="${t}"]`); b.setAttribute('aria-selected', String(t === id)); b.tabIndex = t === id ? 0 : -1; }
  window.scrollTo(0, 0);
}
nav.ir = cambiaTab; nav.tab = () => tabActual;
tabbar.addEventListener('keydown', (e) => {
  const i = TABS.findIndex(([t]) => t === tabActual); const n = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!n) return;
  e.preventDefault(); const t = TABS[(i + n + TABS.length) % TABS.length][0]; cambiaTab(t).then(() => document.getElementById('tabbtn-' + t).focus());
});

async function arranque() {
  DB.cargar();
  await DB.precargaMinis();
  await DB.precargaLimpias();
  sec.armario = tabArmario(); sec.conjuntos = tabConjuntos(); sec.calendario = tabCalendario(); sec.mas = tabMas();
  const areas = h('main', { class: 'areas' }, sec.armario, sec.conjuntos, sec.calendario, sec.mas);
  document.getElementById('app').append(areas, tabbar, panel);
  listasSugerencias(); refrescos.push(listasSugerencias);
  refresca(); cambiaTab('armario');
  DB.pideAlmacenamiento();
  if (!DB.guardadoOk) toast('Ojo: no puedo guardar datos en este navegador.', true);
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) navigator.serviceWorker.register('./sw.js').catch(() => {});
}
arranque();

/* Lado del rail: si la safe area grande queda a la izquierda (cámara de ese lado al girar), el rail va a la izquierda. */
const probe = document.createElement('div');
probe.setAttribute('aria-hidden', 'true');
probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px)';
document.body.appendChild(probe);
function syncRailSide() {
  const cs = getComputedStyle(probe);
  document.documentElement.dataset.rail = (parseFloat(cs.paddingLeft) || 0) > (parseFloat(cs.paddingRight) || 0) ? 'left' : 'right';
}
syncRailSide();
window.addEventListener('resize', syncRailSide);
window.addEventListener('orientationchange', syncRailSide);
