/* Ficha de prenda (panel): foto grande limpia, datos agrupados en secciones plegables, y el alta por foto o por búsqueda web. */
import { h, clear, cap, eur, fecha, parseNum, todayISO, uniq, toast, confirmar, copiar } from './util.js';
import { TIPOS } from './iconos.js';
import * as DB from './db.js';
import { estado, prendaVacia } from './db.js';
import { $svg, titulo, campo, selector, segmento, chips, abrePanel, cierraPanel, sesionActual, sucia, plegable, refresca, ocupado } from './ui.js';
import { CATEGORIAS, infiereTipo, infiereTemporada, categoriaDe, ESTACIONES, hace } from './reglas.js';
import { procesaFoto, miniDePng, aDataUrl } from './limpia.js';
import { editaRecorte } from './recorte.js';
import { generaVinted, ESTADOS_VINTED } from './vinted.js';
import { iaActiva, categoriza, aQuien, ErrorIA } from './ia.js';

const MARCAS_SUG = ['Momotaro', 'Carhartt WIP', 'Patagonia', 'orSlow'];
const UBIC_SUG = ['Armario dormitorio', 'Cajón', 'Trastero'];
export const listaCategorias = () => [...CATEGORIAS, ...estado.categorias, 'Otros'];
const idFoto = () => 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---- Listas de sugerencias (datalist) ---- */
const DL = {};
export function listasSugerencias() {
  const P = estado.prendas;
  const carga = { 'dl-tipo': uniq([...TIPOS, ...P.map((p) => p.tipo)]), 'dl-marca': uniq([...MARCAS_SUG, ...P.map((p) => p.marca)]), 'dl-ubic': uniq([...UBIC_SUG, ...P.map((p) => p.ubicacion)]),
    'dl-color': uniq(P.map((p) => p.color)), 'dl-tienda': uniq([...P.map((p) => p.tienda), 'Vinted']) };
  for (const [id, vals] of Object.entries(carga)) {
    if (!DL[id]) { DL[id] = h('datalist', { id }); document.body.append(DL[id]); }
    clear(DL[id]).append(...vals.map((v) => h('option', { value: v })));
  }
}

/** Alta por foto: limpia el fondo, detecta el color y abre la ficha con todo rellenado para revisar. */
export async function nuevaDesdeFoto(file, base = {}) {
  const fin = ocupado('Limpiando la foto…');
  let r;
  try { r = await procesaFoto(file, { permitirIA: true }); } catch { fin(); toast('No he podido leer esa foto.', true); return; }
  fin();
  return abreConResultado(r, base);
}
/** Alta desde un resultado de la web: ya se ha descargado y procesado la foto. */
export function nuevaDesdeWeb(res, proc) {
  const nombre = res.nombre || res.titulo || '';
  const base = { marca: res.marca || '', modelo: nombre, ref: res.referencia || '', material: res.material || '', precio: res.precio, tienda: res.tienda || '', fuente: res.url || '',
    color: '', fecha: '' };
  if (!proc) return abreSinFoto(base, res);   // ficha «Sin verificar» sin foto: la foto la añade Jorge
  return abreConResultado(proc, base, res);
}
function abreSinFoto(base, web) {
  const d = prendaVacia({ ...base, fotos: [] });
  const inf = infiereTipo([d.tipo, d.marca, d.modelo, web && web.titulo, d.material].join(' '));
  if (inf) { d.tipo = d.tipo || inf.tipo; d.categoria = inf.categoria; }
  d.temporada = infiereTemporada([d.tipo, d.modelo, d.material, web && web.titulo].join(' '));
  if (web && web.color) d.color = web.color;
  return abrePrenda(d, { nuevo: true, pend: { nuevas: new Map(), recorte: undefined }, sucia: true, auto: true, web });
}
function abreConResultado(r, base, web) {
  const id = idFoto(); const d = prendaVacia({ ...base, fotos: [id] });
  const inf = infiereTipo([d.tipo, d.marca, d.modelo, web && web.titulo, d.material].join(' '));
  if (inf) { d.tipo = d.tipo || inf.tipo; d.categoria = inf.categoria; }
  d.temporada = infiereTemporada([d.tipo, d.modelo, d.material, web && web.titulo].join(' '));
  if (r.color) { d.color = r.color.colores.join(' y '); d.tono = r.color.hex; }
  if (web && web.color && !norm0(d.color).includes(norm0(web.color))) d.color = d.color ? `${d.color} (${web.color})` : web.color;
  if (r.recorte) d.limpia = 'auto';
  const pend = { nuevas: new Map([[id, { full: r.full, mini: r.mini, url: URL.createObjectURL(r.full) }]]), recorte: r.recorte ? { ...r.recorte, url: URL.createObjectURL(r.recorte.full) } : undefined, modo: r.modo };
  return abrePrenda(d, { nuevo: true, pend, sucia: true, auto: true, web });
}
const norm0 = (s) => String(s || '').toLowerCase();

/* ======================= Ficha ======================= */
export async function abrePrenda(prenda, op = {}) {
  const orig = prenda; const existe = estado.prendas.some((p) => p.id === orig.id);
  const d = JSON.parse(JSON.stringify(orig)); d.venta = { ...prendaVacia().venta, ...d.venta };
  d.temporada = d.temporada || [];
  const pend = op.pend || { nuevas: new Map(), recorte: undefined };
  const refs = {}; const urls = [];
  let catTocada = !!d.categoria, tempTocada = d.temporada.length > 0, tallaTocada = !!d.talla;

  const regenera = () => { if (!refs.vt) return; const r = generaVinted(d); refs.vTitulo.value = r.titulo; refs.vDesc.value = r.descripcion; };
  const enlaza = (k, attrs = {}, sub, al) => {
    const el = h('input', { class: 'input', type: 'text', autocomplete: 'off', autocapitalize: attrs.cap || 'sentences', ...attrs });
    el.value = (sub ? d[sub][k] : d[k]) ?? '';
    el.addEventListener('input', () => { (sub ? d[sub] : d)[k] = el.value; sucia(); regenera(); if (k === 'talla') tallaTocada = true; al && al(); });
    refs[(sub || '') + k] = el; return el;
  };
  const enlazaNum = (k, sub) => {
    const el = h('input', { class: 'input', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00' });
    const o = sub ? d[sub] : d; el.value = o[k] == null ? '' : String(o[k]).replace('.', ',');
    el.addEventListener('input', () => { o[k] = parseNum(el.value); sucia(); }); return el;
  };
  const enlazaFecha = (k, sub) => { const el = h('input', { class: 'input', type: 'date' }); const o = sub ? d[sub] : d; el.value = o[k] || ''; el.addEventListener('input', () => { o[k] = el.value; sucia(); }); return el; };
  const enlazaTexto = (k, sub, rows = 3) => { const el = h('textarea', { class: 'area', rows }); const o = sub ? d[sub] : d; el.value = o[k] || ''; el.addEventListener('input', () => { o[k] = el.value; sucia(); regenera(); }); return el; };

  /* ---- Foto grande ---- */
  const imgBox = h('div', { class: 'pimg pimg--grande', 'data-zona': 'foto' });
  const info = h('p', { class: 'hint ficha__info', role: 'status' });
  const hayRecorte = () => (pend.recorte ? true : pend.recorte === null ? false : !!DB.urlLimpiaMini(d.id));
  const nuevaUrl = (id) => (pend.nuevas.has(id) ? pend.nuevas.get(id).url : null);
  async function pintaImagen() {
    let src = null, cut = false;
    if (d.limpia !== 'original' && hayRecorte()) { src = pend.recorte ? pend.recorte.url : ((await DB.urlLimpia(d.id)) || DB.urlLimpiaMini(d.id)); cut = !!src; }
    if (!src && d.fotos[0]) src = nuevaUrl(d.fotos[0]) || (await DB.urlFoto(d.fotos[0])) || DB.urlMini(d.fotos[0]);
    clear(imgBox); imgBox.classList.toggle('is-cut', cut);
    if (src) { const img = h('img', { src, alt: titulo(d), class: cut ? 'cut' : 'orig', decoding: 'async' }); img.addEventListener('error', () => img.remove()); imgBox.append(img); }
    else imgBox.append(h('div', { class: 'ph__vacio' }, $svg('camara'), h('span', null, 'Sin foto')));
    imgBox.dataset.estado = !d.fotos[0] ? 'sin-foto' : cut ? 'limpia' : 'original';
    actualizaBotones();
  }
  const entrada = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-hidden': 'true', 'data-accion': 'cambiar-foto-input' });
  const entradaExtra = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, 'aria-hidden': 'true', 'data-accion': 'extra-foto-input' });
  const bQuitar = h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'alternar-fondo', onClick: () => alterna() });
  const bRetocar = h('button', { type: 'button', class: 'btn', 'data-accion': 'retocar', onClick: () => retocar() }, $svg('pincel'), 'Retocar');
  const bCambiar = h('button', { type: 'button', class: 'btn', 'data-accion': 'cambiar-foto', onClick: () => entrada.click() }, $svg('camara'), d.fotos.length ? 'Otra foto' : 'Foto');
  const bWeb = h('button', { type: 'button', class: 'btn', 'data-accion': 'buscar-foto-web', onClick: () => buscarFoto() }, $svg('web'), 'Buscar foto');
  const bIA = h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'rellenar-ia', hidden: true, onClick: () => rellenaIA(true) }, $svg('varita'), 'Rellenar con IA');
  function actualizaBotones() {
    const hay = hayRecorte(), foto = !!d.fotos[0];
    bQuitar.hidden = !foto; bRetocar.hidden = !(foto && hay && d.limpia !== 'original');
    clear(bQuitar).append(hay ? (d.limpia === 'original' ? 'Usar foto limpia' : 'Usar original') : 'Quitar fondo');
    bIA.hidden = !(iaActiva() && foto); bWeb.hidden = !!op.web;
    const modos = { 'fondo-liso': 'Fondo liso quitado', mediapipe: 'Fondo quitado', color: 'Fondo quitado por color', ninguno: '' };
    info.textContent = foto && !hay && pend.modo === 'ninguno' ? 'No he podido separar la prenda del fondo. Prueba «Quitar fondo» y retoca con el dedo.' : '';
    void modos;
  }
  async function alterna() {
    if (hayRecorte()) { d.limpia = d.limpia === 'original' ? (pend.recorte && pend.recorte.manual ? 'manual' : 'auto') : 'original'; sucia(); pintaImagen(); return; }
    // No hay recorte: se calcula ahora a partir de la foto original.
    const fin = ocupado('Quitando el fondo…');
    try {
      const b = nuevaUrl(d.fotos[0]) ? pend.nuevas.get(d.fotos[0]).full : await DB.blobFoto(d.fotos[0]);
      const r = await procesaFoto(b, { permitirIA: true });
      if (r.recorte) { pend.recorte = { ...r.recorte, url: URL.createObjectURL(r.recorte.full) }; pend.modo = r.modo; d.limpia = 'auto'; if (!d.color && r.color) { d.color = r.color.colores.join(' y '); refs.color.value = d.color; d.tono = r.color.hex; } sucia(); }
      else { pend.modo = 'ninguno'; toast('No he podido separar la prenda. Prueba a retocarla a mano.', true); }
    } catch { toast('No he podido quitar el fondo.', true); } finally { fin(); }
    pintaImagen();
  }
  async function retocar() {
    const idF = d.fotos[0]; if (!idF) return;
    const fotoBlob = nuevaUrl(idF) ? pend.nuevas.get(idF).full : await DB.blobFoto(idF);
    if (!fotoBlob) { toast('No encuentro la foto original.', true); return; }
    let previo = null;
    if (pend.recorte) previo = { blob: pend.recorte.full, meta: pend.recorte.meta };
    else { const b = await DB.blobLimpia(d.id).catch(() => null) || await DB.blobRecorte(d.id).catch(() => null); const m = d.recMeta || (estado.probador.recortes[d.id] || null); if (b && m) previo = { blob: b, meta: m }; }
    const r = await editaRecorte({ fotoBlob, previo, titulo: 'Retocar la foto' });
    if (!r) return;
    pend.recorte = { full: r.blob, mini: await miniDePng(r.blob), meta: r.meta, url: URL.createObjectURL(r.blob), manual: true };
    d.limpia = 'manual'; sucia(); pintaImagen();
  }
  entrada.addEventListener('change', async () => {
    const f = entrada.files[0]; entrada.value = ''; if (!f) return;
    const fin = ocupado('Limpiando la foto…');
    try {
      const r = await procesaFoto(f, { permitirIA: true });
      const id = idFoto(); pend.nuevas.set(id, { full: r.full, mini: r.mini, url: URL.createObjectURL(r.full) }); urls.push(pend.nuevas.get(id).url);
      d.fotos = [id, ...d.fotos.slice(1).filter(() => true)]; // sustituye la portada
      pend.recorte = r.recorte ? { ...r.recorte, url: URL.createObjectURL(r.recorte.full) } : null; pend.modo = r.modo; d.limpia = r.recorte ? 'auto' : '';
      if (r.color) { d.color = r.color.colores.join(' y '); d.tono = r.color.hex; if (refs.color) refs.color.value = d.color; }
      sucia(); pintaFotosExtra();
    } catch { toast('No he podido leer esa foto.', true); } finally { fin(); }
    pintaImagen();
  });
  entradaExtra.addEventListener('change', async () => {
    const fs = [...entradaExtra.files]; entradaExtra.value = '';
    for (const f of fs) {
      try { const { full, mini } = await DB.reduceFoto(f); const id = idFoto(); const url = URL.createObjectURL(mini); urls.push(url); pend.nuevas.set(id, { full, mini, url }); d.fotos.push(id); sucia(); }
      catch { toast('No he podido leer una de las fotos.', true); }
    }
    pintaFotosExtra(); pintaImagen();
  });
  const extraBox = h('div', { class: 'fotos' });
  function pintaFotosExtra() {
    clear(extraBox);
    d.fotos.forEach((id, i) => {
      const u = nuevaUrl(id) || DB.urlMini(id) || '';
      const img = h('img', { src: u, alt: `Foto ${i + 1}` }); img.addEventListener('error', () => img.remove());
      extraBox.append(h('div', { class: 'foto' }, u ? img : null, i === 0 ? h('span', { class: 'chip chip--accent' }, 'Portada') : null,
        h('div', { class: 'foto__a' },
          i > 0 ? h('button', { type: 'button', 'aria-label': 'Poner de portada', onClick: async () => { await ponPortada(i); } }, '★') : null,
          h('button', { type: 'button', 'aria-label': 'Quitar foto', onClick: async () => { await quitaFoto(i); } }, $svg('cerrar')))));
    });
    extraBox.append(h('button', { type: 'button', class: 'addfoto', onClick: () => entradaExtra.click() }, $svg('camara'), 'Añadir foto'));
  }
  async function ponPortada(i) {
    const id = d.fotos[i]; const b = nuevaUrl(id) ? pend.nuevas.get(id).full : await DB.blobFoto(id); if (!b) return;
    const fin = ocupado('Limpiando la foto…');
    try { const r = await procesaFoto(b, { permitirIA: true }); d.fotos.splice(i, 1); d.fotos.unshift(id); pend.recorte = r.recorte ? { ...r.recorte, url: URL.createObjectURL(r.recorte.full) } : null; d.limpia = r.recorte ? 'auto' : ''; sucia(); }
    catch { toast('No he podido cambiar la portada.', true); } finally { fin(); }
    pintaFotosExtra(); pintaImagen();
  }
  async function quitaFoto(i) {
    const portada = i === 0; d.fotos.splice(i, 1); sucia();
    if (portada) { pend.recorte = null; d.limpia = ''; if (d.fotos[0]) { const id = d.fotos[0]; const b = nuevaUrl(id) ? pend.nuevas.get(id).full : await DB.blobFoto(id); if (b) { const r = await procesaFoto(b, { permitirIA: true }); pend.recorte = r.recorte ? { ...r.recorte, url: URL.createObjectURL(r.recorte.full) } : null; d.limpia = r.recorte ? 'auto' : ''; } } }
    pintaFotosExtra(); pintaImagen();
  }

  /* ---- Datos principales ---- */
  const tipoEl = enlaza('tipo', { list: 'dl-tipo', placeholder: 'Pantalón, camisa…', cap: 'none' }, null, () => reglas());
  const marcaEl = enlaza('marca', { list: 'dl-marca', placeholder: 'Carhartt WIP' }, null, () => reglas());
  const modeloEl = enlaza('modelo', { placeholder: 'Nombre del modelo' }, null, () => reglas());
  const colorEl = enlaza('color', { list: 'dl-color', placeholder: 'Negro, azul marino…' });
  const materialEl = enlaza('material', { placeholder: 'Pana, algodón…' }, null, () => reglas());
  const tallaEl = enlaza('talla', { placeholder: 'W33, XL', autocapitalize: 'characters' });
  const catChips = chips(listaCategorias().map((c) => [c, c]), d.categoria || categoriaDe(d), (v) => { d.categoria = v; catTocada = true; sucia(); }, { etiqueta: 'Categoría', clase: 'chips--wrap' });
  const tempChips = chips(ESTACIONES.map((e) => [e, cap(e)]), d.temporada, (v) => { d.temporada = v; tempTocada = true; sucia(); }, { multiple: true, etiqueta: 'Temporada', clase: 'chips--wrap' });
  const swatch = h('span', { class: 'swatch', 'aria-hidden': 'true' });
  const pintaSwatch = () => { swatch.style.background = d.tono || 'transparent'; swatch.hidden = !d.tono; };
  function reglas() { // categoría y temporada por reglas mientras no las toques a mano
    const inf = infiereTipo(d.tipo) || infiereTipo([d.marca, d.modelo, d.material].join(' '));
    if (!catTocada && inf) { d.categoria = inf.categoria; catTocada = false; catChips.pon(inf.categoria); }
    if (!tempTocada) { d.temporada = infiereTemporada([d.tipo, d.modelo, d.material, d.marca].join(' ')); tempChips.pon(d.temporada); }
    sugiereTalla();
  }
  const tallaHint = h('p', { class: 'hint', hidden: true });
  function sugiereTalla() {
    const t = DB.talla(d.tipo);
    if (t && !tallaTocada && !d.talla) { d.talla = t.valor; tallaEl.value = t.valor; regenera(); }
    tallaHint.hidden = !t || d.talla === t.valor; if (t) tallaHint.textContent = `Tu talla habitual de ${t.nombre.toLowerCase()}: ${t.valor}.`;
  }
  async function rellenaIA(manual) {
    if (!iaActiva() || !d.fotos[0]) return;
    const id = d.fotos[0]; const mini = pend.nuevas.has(id) ? pend.nuevas.get(id).mini : await DB.blobFoto(id, 'minis'); if (!mini) return;
    bIA.disabled = true; info.textContent = 'Preguntando a la IA…';
    try {
      const r = await categoriza(await aDataUrl(mini), [d.marca, d.modelo].filter(Boolean).join(' '), listaCategorias());
      if (sesionActual() == null) return;
      const poner = (k, v, el) => { if (v && (manual || !d[k])) { d[k] = v; if (el) el.value = v; } };
      poner('tipo', r.tipo, tipoEl); poner('material', r.material, materialEl); poner('estilo', r.estilo);
      if (r.colores.length && (manual || !d.color || op.auto)) { d.color = r.colores.join(' y '); colorEl.value = d.color; }
      if (r.categoria && (manual || !catTocada)) { d.categoria = r.categoria; catChips.pon(r.categoria); }
      if (r.temporada.length && (manual || !tempTocada)) { d.temporada = r.temporada; tempChips.pon(r.temporada); }
      sucia(); info.textContent = 'Rellenado con IA. Revísalo antes de guardar.'; sugiereTalla();
    } catch (e) { info.textContent = e instanceof ErrorIA ? e.message : 'No he podido usar la IA ahora.'; } finally { bIA.disabled = false; }
  }
  async function buscarFoto() {
    const { abreBusquedaWeb } = await import('./buscaweb.js');
    abreBusquedaWeb({ consulta: [d.marca, d.modelo || d.tipo].filter(Boolean).join(' '), paraPrenda: true, alElegir: async (res, proc) => {
      const id = idFoto(); pend.nuevas.set(id, { full: proc.full, mini: proc.mini, url: URL.createObjectURL(proc.full) });
      d.fotos = [id, ...d.fotos]; // la anterior se queda como foto extra
      pend.recorte = proc.recorte ? { ...proc.recorte, url: URL.createObjectURL(proc.recorte.full) } : null; d.limpia = proc.recorte ? 'auto' : ''; pend.modo = proc.modo;
      const pon = (k, v) => { if (v && !d[k]) { d[k] = String(v); if (refs[k]) refs[k].value = d[k]; } };
      pon('ref', res.referencia); pon('material', res.material); pon('fuente', res.url); pon('tienda', res.tienda);
      if (proc.color && !d.color) { d.color = proc.color.colores.join(' y '); d.tono = proc.color.hex; colorEl.value = d.color; pintaSwatch(); }
      sucia(); pintaFotosExtra(); pintaImagen(); toast('Foto añadida');
    } });
  }

  /* ---- Uso, venta ---- */
  const ultimo = DB.ultimoUso(d.id);
  const usoTxt = h('p', { class: 'uso', 'data-uso': ultimo || '' }, existe ? (ultimo ? [$svg('calendario'), `Te la pusiste ${hace(ultimo)}`] : 'Aún no la has apuntado en el calendario') : '');
  const estadoSeg = segmento([['uso', 'En uso'], ['venta', 'Para vender'], ['vendida', 'Vendida']], d.estado, (v) => {
    d.estado = v; sucia(); muestraVenta();
    if (v === 'vendida') { if (!d.venta.fecha) { d.venta.fecha = todayISO(); refs.vfecha.value = d.venta.fecha; } if (d.venta.precioFinal == null && d.venta.precio != null) { d.venta.precioFinal = d.venta.precio; refs.vfinal.value = String(d.venta.precio).replace('.', ','); } }
  }, 'Estado de la prenda');
  const muestraVenta = () => { refs.vt.hidden = d.estado === 'uso'; refs.vendida.hidden = d.estado !== 'vendida'; regenera(); };
  refs.vfinal = enlazaNum('precioFinal', 'venta'); refs.vfecha = enlazaFecha('fecha', 'venta');
  refs.vTitulo = h('input', { class: 'input', type: 'text', readonly: true, 'aria-label': 'Título para Vinted' });
  refs.vDesc = h('textarea', { class: 'area', readonly: true, 'aria-label': 'Descripción para Vinted' });
  const cp = async (txt, ok) => toast((await copiar(txt)) ? ok : 'No se ha podido copiar. Selecciona el texto y cópialo a mano.', false);
  const compartir = async () => {
    const id = d.fotos[0]; if (!id) { toast('Esta prenda aún no tiene foto.', true); return; }
    try {
      const blob = nuevaUrl(id) ? pend.nuevas.get(id).full : await DB.blobFoto(id);
      const file = new File([blob], 'prenda.jpg', { type: 'image/jpeg' }); const datos = { files: [file], title: generaVinted(d).titulo };
      if (navigator.canShare && !navigator.canShare(datos)) { toast('Tu navegador no deja compartir la foto.', true); return; }
      await navigator.share(datos);
    } catch (e) { if (e && e.name !== 'AbortError') toast('No se ha podido compartir la foto.', true); }
  };
  refs.vt = h('div', { class: 'venta', id: 'sec-vinted' },
    h('div', { class: 'fields2' }, campo('Precio pedido (€)', enlazaNum('precio', 'venta')), campo('Estado', selector(ESTADOS_VINTED, d.venta.estadoVinted, (v) => { d.venta.estadoVinted = v; sucia(); regenera(); }))),
    campo('Medidas (opcional)', enlazaTexto('medidas', 'venta', 2)), campo('Motivo (opcional)', enlaza('motivo', { placeholder: 'Me queda grande' }, 'venta')),
    (refs.vendida = h('div', { class: 'fields2' }, campo('Precio final (€)', refs.vfinal), campo('Fecha de venta', refs.vfecha))),
    h('div', { class: 'vtxt' }, campo('Título', refs.vTitulo),
      h('div', { class: 'row', style: 'margin:8px 0' }, h('button', { type: 'button', class: 'btn btn--soft', onClick: () => cp(refs.vTitulo.value, 'Título copiado') }, $svg('copiar'), 'Copiar título')),
      campo('Descripción', refs.vDesc),
      h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'copiar-descripcion', onClick: () => cp(refs.vDesc.value, 'Descripción copiada') }, $svg('copiar'), 'Copiar descripción'),
        navigator.share ? h('button', { type: 'button', class: 'btn', onClick: compartir }, $svg('camara'), 'Compartir foto') : null)));
  const seccVinted = plegable('Vender en Vinted', [h('div', { class: 'sec' }, estadoSeg), refs.vt], op.irAVender || d.estado !== 'uso', d.estado === 'venta' ? 'Para vender' : d.estado === 'vendida' ? 'Vendida' : '');

  const fuenteLink = d.fuente && /^https?:\/\//i.test(d.fuente) ? h('a', { class: 'btn btn--soft', href: d.fuente, target: '_blank', rel: 'noopener noreferrer' }, 'Ver en la tienda') : null;
  const cuerpo = h('div', { class: 'ficha' },
    imgBox, info,
    h('div', { class: 'ficha__acciones' }, bQuitar, bRetocar, bCambiar, bWeb, bIA),
    entrada, entradaExtra,
    h('div', { class: 'fields2' }, campo('Marca', marcaEl), campo('Modelo', modeloEl)),
    h('div', { class: 'fields2' }, campo('Tipo', tipoEl), campo('Color', h('span', { class: 'colorwrap' }, swatch, colorEl))),
    campo('Categoría', catChips), campo('Temporada', tempChips),
    usoTxt,
    plegable('Detalles', [h('div', { class: 'fields2' }, campo('Referencia', enlaza('ref', { cap: 'characters', placeholder: 'De la etiqueta' })), campo('Talla', tallaEl)), tallaHint,
      campo('Material', materialEl), campo('¿Dónde está guardada?', enlaza('ubicacion', { list: 'dl-ubic', placeholder: 'Armario, cajón…' }))]),
    plegable('Compra', [h('div', { class: 'fields2' }, campo('Precio (€)', enlazaNum('precio')), campo('Fecha', enlazaFecha('fecha'))), campo('Tienda', enlaza('tienda', { list: 'dl-tienda' })),
      fuenteLink ? h('div', { class: 'row', style: 'margin-top:8px' }, fuenteLink) : null]),
    plegable('Notas', campo('Notas', enlazaTexto('notas', null, 3))),
    plegable('Fotos', [extraBox]),
    seccVinted);

  const guardaPrenda = async () => {
    if (!(d.tipo || d.marca || d.modelo).trim()) { toast('Pon al menos el tipo, la marca o el modelo.', true); return; }
    if (d.estado === 'vendida' && !d.venta.fecha) d.venta.fecha = todayISO();
    const quitar = orig.fotos.filter((id) => !d.fotos.includes(id));
    try {
      for (const id of d.fotos) if (pend.nuevas.has(id)) await DB.guardaFoto(id, pend.nuevas.get(id).full, pend.nuevas.get(id).mini);
      if (pend.recorte) { await DB.guardaLimpia(d.id, pend.recorte.full, pend.recorte.mini); if (pend.recorte.meta) d.recMeta = pend.recorte.meta; }
      else if (pend.recorte === null) { await DB.borraLimpias([d.id]); d.limpia = ''; delete d.recMeta; }
      await DB.borraFotos(quitar);
    } catch (e) { toast('No he podido guardar las fotos en el dispositivo.', true); return; }
    const limpia = { ...d, tipo: d.tipo.trim(), marca: d.marca.trim(), modelo: d.modelo.trim(), categoria: d.categoria || categoriaDe(d) };
    if (!limpia.categoria || limpia.categoria === 'Otros') limpia.categoria = d.categoria || '';
    const i = estado.prendas.findIndex((p) => p.id === d.id);
    if (i >= 0) estado.prendas[i] = limpia; else estado.prendas.push(limpia);
    if (op.quitaDeseo) estado.deseos = estado.deseos.filter((w) => w.id !== op.quitaDeseo);
    const ok = DB.guardar(); refresca();
    sesionActual().dirty = false; await cierraPanel(true);
    toast(ok ? 'Prenda guardada' : 'No se ha podido guardar: el almacenamiento del navegador está lleno.', !ok);
  };
  const duplica = async () => {
    if (sesionActual().dirty && !(await confirmar('Duplicar', 'Hay cambios sin guardar. Se duplicará la versión guardada.', 'Duplicar'))) return;
    const o = estado.prendas.find((p) => p.id === d.id); if (!o) return;
    const copia = JSON.parse(JSON.stringify(o)); copia.id = prendaVacia().id; copia.creado = Date.now(); copia.estado = 'uso'; copia.venta = prendaVacia().venta;
    const nf = [];
    for (const id of o.fotos) { const b = await DB.blobFoto(id), m = await DB.blobFoto(id, 'minis'); if (b && m) { const nid = idFoto(); await DB.guardaFoto(nid, b, m); nf.push(nid); } }
    copia.fotos = nf; const lb = await DB.blobLimpia(o.id).catch(() => null);
    if (lb) await DB.guardaLimpia(copia.id, lb, await miniDePng(lb));
    estado.prendas.push(copia); DB.guardar(); refresca(); sesionActual().dirty = false; toast('Copia creada'); abrePrenda(copia);
  };
  const borra = async () => {
    if (!(await confirmar('¿Borrar esta prenda?', `Se borrará «${titulo(orig)}» con sus fotos. No se puede deshacer.`, 'Borrar', true))) return;
    estado.prendas = estado.prendas.filter((p) => p.id !== orig.id); await DB.borraFotos(orig.fotos); await DB.borraLimpias([orig.id]);
    if (estado.probador.recortes[orig.id]) { delete estado.probador.recortes[orig.id]; await DB.borraRecortes([orig.id]); }
    estado.probador.looks.forEach((l) => { l.items = l.items.filter((i) => i.prendaId !== orig.id); });
    estado.conjuntos.forEach((c) => { c.prendas = c.prendas.filter((x) => x !== orig.id); });
    estado.conjuntos = estado.conjuntos.filter((c) => c.prendas.length >= 1);
    for (const e of Object.values(estado.calendario)) e.prendas = e.prendas.filter((x) => x !== orig.id);
    DB.guardar(); refresca(); await cierraPanel(true); toast('Prenda borrada');
  };
  const pie = [
    h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'guardar', onClick: guardaPrenda }, 'Guardar'),
    h('button', { type: 'button', class: 'btn', onClick: () => cierraPanel() }, 'Cancelar'),
    existe ? h('button', { type: 'button', class: 'btn', onClick: duplica }, 'Duplicar') : null,
    existe ? h('button', { type: 'button', class: 'btn btn--link', 'data-accion': 'borrar', onClick: borra }, 'Borrar') : null,
  ];
  const s = await abrePanel('prenda', existe ? titulo(orig) : 'Nueva prenda', cuerpo, pie, { dirty: !!op.sucia, limpia: () => { urls.forEach((u) => URL.revokeObjectURL(u)); for (const v of pend.nuevas.values()) URL.revokeObjectURL(v.url); if (pend.recorte && pend.recorte.url) URL.revokeObjectURL(pend.recorte.url); } });
  if (!s) return;
  pintaImagen(); pintaFotosExtra(); pintaSwatch(); muestraVenta(); sugiereTalla();
  colorEl.addEventListener('input', () => { d.tono = ''; pintaSwatch(); });
  if (op.auto && iaActiva()) rellenaIA(false);
  if (op.irAVender) setTimeout(() => refs.vt.scrollIntoView({ block: 'start' }), 30);
}
export const nuevaPrenda = (o) => abrePrenda(prendaVacia(o), { sucia: false });
