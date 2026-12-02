/* Buscar una prenda por nombre en la web (vía el servidor casero) y elegir un resultado. Se abre como hoja a pantalla completa. */
import { h, clear, eur, toast, norm } from './util.js';
import { estado } from './db.js';
import { $svg, titulo, imgPrenda, ocupado } from './ui.js';
import { busca, descargaImagen, imagenUrl, ErrorWeb, disponible } from './web.js';
import { procesaFoto } from './limpia.js';
import { buscaParecidas } from './buscar.js';

const SIN_TAILSCALE = 'Conecta Tailscale para buscar en la web';
const precioTxt = (r) => (r.precio == null ? '' : r.moneda && r.moneda !== 'EUR' ? `${String(r.precio).replace('.', ',')} ${r.moneda}` : eur(r.precio));

/**
 * opciones: { consulta, paraPrenda, alElegir(resultado, procesado), alFoto(archivo, base) }
 * Sin `paraPrenda`, al elegir se cierra la hoja y se llama a alElegir (que abre la ficha nueva).
 * `alFoto` (opcional) habilita «Añadir con foto» cuando no hay resultados.
 */
export function abreBusquedaWeb({ consulta = '', paraPrenda = false, alElegir, alFoto } = {}) {
  document.querySelector('.hoja--web')?.remove();
  const entrada = h('input', { class: 'input', type: 'search', id: 'q-web', placeholder: 'Jersey cachemira hombre Uniqlo', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'none', 'aria-label': 'Nombre de la prenda', value: consulta });
  const estadoEl = h('p', { class: 'hint hoja__estado', role: 'status', 'data-zona': 'estado-web' });
  const busquedaEl = h('p', { class: 'webbusca', 'data-zona': 'buscando', hidden: true });
  const lista = h('div', { class: 'webres', 'data-lista': 'web' });
  const vacio = h('div', { class: 'webvacio', 'data-zona': 'sin-resultados', hidden: true });
  const paso = h('div', { class: 'webpaso', 'data-zona': 'paso-foto', hidden: true });
  const parecidas = h('div', { class: 'webparecidas' });
  const bBuscar = h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'buscar-web', onClick: () => lanza() }, $svg('lupa'), 'Buscar');
  let n = 0;

  const cierra = () => { hoja.remove(); document.removeEventListener('keydown', esc); };
  const esc = (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open], .ocupado')) cierra(); };
  const mensaje = (t, error = false) => { clear(estadoEl); estadoEl.textContent = t; estadoEl.classList.toggle('is-error', error); };
  const buscando = (t) => { clear(estadoEl); estadoEl.classList.remove('is-error'); estadoEl.append(h('span', { class: 'rueda rueda--mini', 'aria-hidden': 'true' }), h('span', null, t)); };

  /** Descarga la foto elegida, la limpia y entrega el resultado (con la foto y el color escogidos) a la ficha. */
  async function elige(r, imagen = r.imagen, color = r.color) {
    if (!imagen) { // ficha «Sin verificar» sin foto: se rellena con lo que hay y la foto la pone Jorge
      if (paraPrenda) { mensaje('Esta opción no trae foto. Elige otra o haz tú la foto.', true); return; }
      cierra(); await alElegir({ ...r, imagen: '', color: color || r.color || '' }, null); return;
    }
    const fin = ocupado('Descargando y limpiando la foto…');
    try {
      const blob = await descargaImagen(imagen);
      const proc = await procesaFoto(blob, { permitirIA: true });
      fin(); cierra(); await alElegir({ ...r, imagen, color: color || r.color || '' }, proc);
    } catch (e) { fin(); mensaje(e instanceof ErrorWeb && e.sinServidor ? SIN_TAILSCALE : (e.message || 'No he podido preparar la foto.'), true); toast(estadoEl.textContent, true); }
  }
  /** Si hay varias fotos o colores se puede cambiar la foto antes de guardar; con una sola se elige directamente. */
  function toca(r) {
    const fotos = [...new Set([r.imagen, ...(r.imagenes || [])].filter(Boolean))];
    if (!fotos.length || (fotos.length < 2 && (r.colores || []).length < 2)) return elige(r);
    muestraPaso(r, fotos);
  }
  function muestraPaso(r, fotos) {
    let sel = r.imagen, color = r.color || '';
    const grande = h('img', { class: 'webpaso__img', src: imagenUrl(sel), alt: r.titulo, decoding: 'async', referrerpolicy: 'no-referrer' });
    const nombreColor = h('b', null, color);
    const marca = () => { paso.querySelectorAll('[data-foto]').forEach((b) => b.classList.toggle('is-sel', b.dataset.foto === sel)); paso.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('is-sel', b.dataset.color === color)); };
    const pon = (img, col) => { sel = img; if (col != null) color = col; grande.src = imagenUrl(sel); nombreColor.textContent = color; marca(); };
    const colores = (r.colores || []).filter((x) => x.imagen);
    const soloNombre = (r.colores || []).filter((x) => !x.imagen && x.nombre);
    clear(paso).append(
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'volver-resultados', onClick: () => { paso.hidden = true; lista.hidden = false; } }, 'Volver')),
      h('div', { class: 'pimg webpaso__marco' }, grande),
      h('p', { class: 'webpaso__t' }, h('b', null, r.marca || ''), ' ', r.nombre || r.titulo),
      colores.length > 1 ? h('div', { class: 'webpaso__sec' }, h('p', { class: 'hint' }, 'Color: ', nombreColor),
        h('div', { class: 'scrollx webpaso__fila', 'data-zona': 'colores' }, colores.map((x) => h('button', { type: 'button', class: 'webmini', 'data-color': x.nombre, 'aria-label': x.nombre, title: x.nombre, onClick: () => pon(x.imagen, x.nombre) }, h('img', { src: imagenUrl(x.imagen), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }))))) : null,
      !colores.length && soloNombre.length > 1 ? h('div', { class: 'webpaso__sec' }, h('p', { class: 'hint' }, 'Color: ', nombreColor),
        h('div', { class: 'scrollx webpaso__fila', 'data-zona': 'colores' }, soloNombre.map((x) => h('button', { type: 'button', class: 'chip webchip', 'data-color': x.nombre, onClick: () => pon(sel, x.nombre) }, x.nombre)))) : null,
      fotos.length > 1 ? h('div', { class: 'webpaso__sec' }, h('p', { class: 'hint' }, 'Fotos'),
        h('div', { class: 'scrollx webpaso__fila', 'data-zona': 'fotos' }, fotos.map((f, i) => h('button', { type: 'button', class: 'webmini', 'data-foto': f, 'aria-label': `Foto ${i + 1}`, onClick: () => pon(f) }, h('img', { src: imagenUrl(f), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }))))) : null,
      h('button', { type: 'button', class: 'btn btn--primary btn--block', 'data-accion': 'usar-foto', onClick: () => elige(r, sel, color) }, 'Usar esta foto'));
    marca(); lista.hidden = true; paso.hidden = false; paso.scrollIntoView?.({ block: 'start' });
  }

  const sinVerificar = (r) => r.confianza === 'baja';
  const tarjeta = (r) => h('button', { type: 'button', class: 'webcard', 'data-accion': 'elegir-resultado', 'data-url': r.url, 'data-oficial': r.oficial ? '1' : '0', 'data-confianza': sinVerificar(r) ? 'baja' : 'alta', onClick: () => toca(r) },
    h('span', { class: 'pimg webcard__img' },
      r.imagen ? h('img', { src: imagenUrl(r.imagen), alt: r.titulo, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' }) : h('span', { class: 'webcard__nofoto', 'aria-hidden': 'true' }, $svg('camara'), 'Sin foto'),
      sinVerificar(r) ? h('span', { class: 'chip chip--warn webcard__of', 'data-chip': 'sin-verificar' }, 'Sin verificar') : r.oficial ? h('span', { class: 'chip chip--ok webcard__of' }, 'Web oficial') : null),
    h('span', { class: 'webcard__t' }, r.marca ? h('b', null, r.marca) : null, ' ', r.nombre || r.titulo),
    h('span', { class: 'webcard__s' }, [r.color, r.referencia].filter(Boolean).join(' · ')),
    h('span', { class: 'webcard__f' }, precioTxt(r) ? h('span', { class: 'chip chip--accent' }, precioTxt(r)) : null, r.oficial ? null : h('span', { class: 'chip' }, r.tienda)));

  /** Sin resultados: una línea clara, la consulta corregida, «Añadir con foto» y enlace a la web de la marca. */
  function sinResultados(q, j, error = '') {
    clear(vacio);
    const sug = j && j.consulta_normalizada && norm(j.consulta_normalizada) !== norm(q) ? j.consulta_normalizada : '';
    const fb = j && j.fallback && j.fallback.mensaje;   // p. ej. «No he podido leer la web de Levi's. Añade con foto.»
    vacio.append(h('p', { class: 'webvacio__t' }, error || fb || `No he encontrado «${q}». Prueba con marca y modelo.`),
      !error && fb ? h('p', { class: 'hint' }, `Prueba con marca y modelo si quieres buscar otra vez.`) : null,
      sug ? h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'probar-sugerida', onClick: () => { entrada.value = sug; lanza(); } }, `Probar: ${sug}`) : null);
    const acciones = h('div', { class: 'webvacio__a' });
    if (alFoto && !paraPrenda) {
      const input = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-hidden': 'true', 'data-accion': 'foto-input-web' });
      input.addEventListener('change', () => { const f = input.files[0]; input.value = ''; if (f) { cierra(); alFoto(f, { marca: (j && j.interpretado && j.interpretado.marca) || '' }); } });
      acciones.append(h('label', { class: 'btn btn--primary', 'data-accion': 'anadir-con-foto' }, $svg('camara'), 'Añadir con foto', input));
    }
    const mw = j && j.marca_web;
    if (mw && /^https:\/\//.test(mw.url || '')) acciones.append(h('a', { class: 'btn', 'data-accion': 'web-marca', href: mw.url, target: '_blank', rel: 'noopener noreferrer' }, `Buscar en la web de ${mw.nombre}`));
    vacio.append(acciones); vacio.hidden = false;
  }

  async function lanza() {
    const q = entrada.value.trim(); if (q.length < 3) { mensaje('Escribe al menos 3 letras.'); return; }
    const mio = ++n; clear(lista); lista.hidden = false; paso.hidden = true; vacio.hidden = true; busquedaEl.hidden = true; bBuscar.disabled = true; buscando('Buscando…');
    try {
      const j = await busca(q); if (mio !== n) return;
      const corregida = j.consulta_normalizada && norm(j.consulta_normalizada) !== norm(q);
      if (corregida || j.corregida) { clear(busquedaEl).append('Buscando: ', h('b', null, j.consulta_normalizada || q)); busquedaEl.hidden = false; }
      if (!j.resultados.length) { mensaje(''); sinResultados(q, j); return; }
      const todasSin = j.resultados.every(sinVerificar);
      mensaje(todasSin ? `No he podido leer la tienda: ${j.resultados.length === 1 ? 'una opción sin verificar' : j.resultados.length + ' opciones sin verificar'}` : `${j.resultados.length} ${j.resultados.length === 1 ? 'opción' : 'opciones'}${j.fuente ? ' · ' + j.fuente : ''}`);
      lista.append(...j.resultados.map(tarjeta));
    } catch (e) {
      if (mio !== n) return;
      const sin = e instanceof ErrorWeb && e.sinServidor;
      mensaje(sin ? SIN_TAILSCALE : e.message, true); sinResultados(q, null, sin ? SIN_TAILSCALE : e.message);
    } finally { if (mio === n) bBuscar.disabled = false; }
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
      parecidas, busquedaEl, estadoEl, lista, paso, vacio));
  document.body.append(hoja); document.addEventListener('keydown', esc);
  disponible().then((ok) => { if (!ok && !lista.children.length && !estadoEl.textContent) { mensaje(SIN_TAILSCALE, true); } });
  if (consulta) setTimeout(lanza, 30); else setTimeout(() => entrada.focus(), 50);
}
