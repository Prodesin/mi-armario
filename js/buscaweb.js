/* Buscar una prenda por nombre en la web (vía el servidor casero) y elegir un resultado. Se abre como hoja a pantalla completa. */
import { h, clear, eur, toast, norm } from './util.js';
import { estado } from './db.js';
import { $svg, titulo, imgPrenda, ocupado } from './ui.js';
import { busca, descargaImagen, imagenUrl, ErrorWeb, disponible } from './web.js';
import { procesaFoto } from './limpia.js';
import { buscaParecidas } from './buscar.js';

const SIN_TAILSCALE = 'Conecta Tailscale para buscar en la web';

/**
 * opciones: { consulta, paraPrenda, alElegir(resultado, procesado) }
 * Sin `paraPrenda`, al elegir se cierra la hoja y se llama a alElegir (que abre la ficha nueva).
 */
export function abreBusquedaWeb({ consulta = '', paraPrenda = false, alElegir } = {}) {
  document.querySelector('.hoja--web')?.remove();
  const entrada = h('input', { class: 'input', type: 'search', id: 'q-web', placeholder: 'Carhartt WIP Newel Pant Corduroy Raven', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'none', 'aria-label': 'Nombre de la prenda', value: consulta });
  const estadoEl = h('p', { class: 'hint hoja__estado', role: 'status', 'data-zona': 'estado-web' });
  const lista = h('div', { class: 'webres', 'data-lista': 'web' });
  const parecidas = h('div', { class: 'webparecidas' });
  const bBuscar = h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'buscar-web', onClick: () => lanza() }, $svg('lupa'), 'Buscar');
  let n = 0;

  const cierra = () => { hoja.remove(); document.removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open], .ocupado')) cierra(); };

  async function elige(r) {
    const fin = ocupado('Descargando y limpiando la foto…');
    try {
      const blob = await descargaImagen(r.imagen);
      const proc = await procesaFoto(blob, { permitirIA: true });
      fin(); cierra(); await alElegir(r, proc);
    } catch (e) { fin(); estadoEl.textContent = e instanceof ErrorWeb && e.sinServidor ? SIN_TAILSCALE : (e.message || 'No he podido preparar la foto.'); toast(estadoEl.textContent, true); }
  }
  const tarjeta = (r) => h('button', { type: 'button', class: 'webcard', 'data-accion': 'elegir-resultado', 'data-url': r.url, onClick: () => elige(r) },
    h('span', { class: 'pimg webcard__img' }, h('img', { src: imagenUrl(r.imagen), alt: r.titulo, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' })),
    h('span', { class: 'webcard__t' }, r.marca ? h('b', null, r.marca) : null, ' ', r.nombre || r.titulo),
    h('span', { class: 'webcard__s' }, [r.referencia, r.color, r.material].filter(Boolean).join(' · ')),
    h('span', { class: 'webcard__f' }, r.precio != null ? h('span', { class: 'chip chip--accent' }, r.moneda && r.moneda !== 'EUR' ? `${String(r.precio).replace('.', ',')} ${r.moneda}` : eur(r.precio)) : null, h('span', { class: 'chip' }, r.tienda)));

  async function lanza() {
    const q = entrada.value.trim(); if (q.length < 3) { estadoEl.textContent = 'Escribe al menos 3 letras.'; return; }
    const mio = ++n; clear(lista); bBuscar.disabled = true; estadoEl.textContent = 'Buscando…'; estadoEl.classList.remove('is-error');
    try {
      const j = await busca(q); if (mio !== n) return;
      if (!j.resultados.length) { estadoEl.textContent = 'No he encontrado fichas de producto. Prueba con la marca y el modelo.'; return; }
      estadoEl.textContent = `${j.resultados.length} ${j.resultados.length === 1 ? 'resultado' : 'resultados'} · ${j.fuente}`;
      lista.append(...j.resultados.map(tarjeta));
    } catch (e) { if (mio !== n) return; estadoEl.textContent = e instanceof ErrorWeb && e.sinServidor ? SIN_TAILSCALE : e.message; estadoEl.classList.add('is-error'); }
    finally { bBuscar.disabled = false; }
  }
  /* «¿Ya tengo algo así?»: en la propia búsqueda, antes de elegir nada. */
  function yaTengo() {
    clear(parecidas); const q = entrada.value;
    if (!norm(q)) return;
    const r = buscaParecidas(estado.prendas, q);
    const lis = [...r.fuertes.map((x) => x.p), ...r.parecidas.map((x) => x.p)].slice(0, 6);
    parecidas.append(h('div', { class: 'callout ' + (r.hay ? 'callout--warn' : 'callout--ok'), role: 'status', 'data-resultado': r.hay ? 'si' : 'no' }, r.mensaje),
      lis.length ? h('div', { class: 'webparecidas__l' }, lis.map((p) => h('div', { class: 'tile tile--mini' }, imgPrenda(p), h('span', { class: 'tile__t' }, titulo(p))))) : null);
  }
  entrada.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); entrada.blur(); lanza(); } });

  const hoja = h('div', { class: 'hoja hoja--web', role: 'dialog', 'aria-label': 'Buscar por nombre' },
    h('div', { class: 'hoja__cab' }, h('h2', null, paraPrenda ? 'Buscar foto' : 'Buscar por nombre'),
      h('button', { type: 'button', class: 'btn', 'aria-label': 'Cerrar', 'data-accion': 'cerrar-hoja', onClick: cierra }, $svg('cerrar'))),
    h('div', { class: 'hoja__cuerpo' },
      h('div', { class: 'toolbar' }, h('div', { class: 'search' }, $svg('lupa'), entrada), bBuscar),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'ya-tengo', onClick: yaTengo }, '¿Ya tengo algo así?')),
      parecidas, estadoEl, lista));
  document.body.append(hoja); document.addEventListener('keydown', esc);
  disponible().then((ok) => { if (!ok && !lista.children.length && !estadoEl.textContent) { estadoEl.textContent = SIN_TAILSCALE; estadoEl.classList.add('is-error'); } });
  if (consulta) setTimeout(lanza, 30); else setTimeout(() => entrada.focus(), 50);
}
