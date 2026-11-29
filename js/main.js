/* Mi armario — arranque, pestañas y panel de ficha. Sin dependencias: JS de navegador (módulos). */
import { h, clear, norm, eur, fecha, parseNum, todayISO, uniq, cap, plural, toast, dialogo, confirmar, copiar } from './util.js';
import { ICO, TIPOS, iconoTipo, iniciales } from './iconos.js';
import * as DB from './db.js';
import { estado, prendaVacia, deseoVacio } from './db.js';
import { coincideTexto, buscaParecidas } from './buscar.js';
import { generaVinted, ESTADOS_VINTED, etiquetaEstado } from './vinted.js';
import { exportar, analizar, aplicar, nombreCopia } from './backup.js';
import { tabProbador } from './probador.js';
import { parseFragmentoMedidas } from './medidas.js';

const ESTADOS = { uso: 'En uso', venta: 'Para vender', vendida: 'Vendida' };
const MARCAS_SUG = ['Momotaro', 'Carhartt WIP', 'Patagonia', 'orSlow'];
const UBIC_SUG = ['Armario dormitorio', 'Cajón', 'Trastero'];
const TABS = [['armario', 'Armario', 'armario'], ['probador', 'Probador', 'persona'], ['lotengo', '¿Lo tengo?', 'lupa'], ['vender', 'Vender', 'etiqueta'], ['quiero', 'Quiero', 'corazon'], ['mas', 'Más', 'mas']];
const APPS = [['Mi entrenador', 'Fuerza, caminata y nutrición', 'https://prodesin.github.io/mi-entrenador/'], ['Mi menú', 'Menús y compra', 'https://prodesin.github.io/mi-menu/'], ['Mi tensión', 'Registro de tensión arterial', 'https://prodesin.github.io/mi-tension/']];

const $svg = (k, cls) => h('span', { class: cls || 'ico', 'aria-hidden': 'true', html: ICO[k] });
const titulo = (p) => [p.marca, p.modelo].filter(Boolean).join(' ') || cap(p.tipo) || 'Prenda sin nombre';
const eurDe = (n) => eur(n);

/* ======================= Miniaturas y marcadores ======================= */
function marcador(p) {
  const ini = iniciales(p.marca);
  return h('div', { class: 'ph', role: 'img', 'aria-label': 'Sin foto' }, h('span', { html: iconoTipo(p.tipo), style: 'display:contents' }), ini ? h('b', null, ini) : null);
}
function miniatura(p, clase = 'tile__img') {
  const box = h('div', { class: clase }, marcador(p));
  const u = p.fotos && p.fotos[0] ? DB.urlMini(p.fotos[0]) : null;
  if (u) {
    const img = h('img', { src: u, alt: titulo(p), loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', () => img.remove());
    box.prepend(img);
    box.querySelector('.ph').style.zIndex = '0'; img.style.zIndex = '1';
  }
  return box;
}
const chipEstado = (p) => (p.estado === 'venta' ? h('span', { class: 'chip chip--warn' }, 'Para vender') : p.estado === 'vendida' ? h('span', { class: 'chip chip--ok' }, 'Vendida') : null);

/* ======================= Estado de la interfaz ======================= */
let tabActual = 'armario';
const refrescos = [];
const refresca = () => { listasSugerencias(); refrescos.forEach((f) => f()); };
const sec = {}; // secciones por pestaña

/* ---- Listas de sugerencias (datalist) ---- */
const DL = {};
function listasSugerencias() {
  const P = estado.prendas;
  const carga = {
    'dl-tipo': uniq([...TIPOS, ...P.map((p) => p.tipo)]),
    'dl-marca': uniq([...MARCAS_SUG, ...P.map((p) => p.marca), ...estado.deseos.map((d) => d.marca)]),
    'dl-ubic': uniq([...UBIC_SUG, ...P.map((p) => p.ubicacion)]),
    'dl-color': uniq(P.map((p) => p.color)),
    'dl-tienda': uniq([...P.map((p) => p.tienda), ...estado.deseos.map((d) => d.tienda), 'Vinted']),
  };
  for (const [id, vals] of Object.entries(carga)) {
    if (!DL[id]) { DL[id] = h('datalist', { id }); document.body.append(DL[id]); }
    clear(DL[id]).append(...vals.map((v) => h('option', { value: v })));
  }
}

/* ======================= Campos de formulario ======================= */
function campo(label, input, cls = '') { return h('label', { class: 'field ' + cls }, h('span', { class: 'field__label' }, label), input); }
function selector(opciones, valor, onChange, attrs = {}) {
  const s = h('select', { class: 'select', ...attrs }, opciones.map(([v, t]) => h('option', { value: v }, t)));
  s.value = valor; if (onChange) s.addEventListener('change', () => onChange(s.value));
  return h('span', { class: 'selwrap' }, s);
}
function segmento(opciones, valor, onChange, etiqueta) {
  const box = h('div', { class: 'seg', role: 'group', 'aria-label': etiqueta });
  const pinta = (v) => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
  for (const [v, t] of opciones) box.append(h('button', { type: 'button', 'data-v': v, onClick: () => { pinta(v); onChange(v); } }, t));
  pinta(valor); box.pinta = pinta; return box;
}

/* ======================= Panel ======================= */
const panel = h('aside', { class: 'panel', id: 'panel', role: 'dialog', 'aria-modal': 'false', 'aria-label': 'Ficha', hidden: true });
let sesion = null; // { dirty, tipo }

async function cierraPanel(forzar = false) {
  if (!sesion) return true;
  if (!forzar && sesion.dirty && !(await confirmar('¿Descartar los cambios?', 'Has modificado la ficha y todavía no la has guardado.', 'Descartar', true))) return false;
  sesion.limpia && sesion.limpia();
  sesion = null; clear(panel); panel.hidden = true; delete document.documentElement.dataset.panel;
  return true;
}
async function abrePanel(tipo, titulo, cuerpo, pie, extra = {}) {
  if (!(await cierraPanel())) return null;
  sesion = { tipo, dirty: !!extra.dirty, limpia: extra.limpia };
  panel.setAttribute('aria-label', titulo);
  clear(panel).append(
    h('div', { class: 'panel__head' }, h('h2', null, titulo), h('button', { type: 'button', class: 'btn', 'aria-label': 'Cerrar', onClick: () => cierraPanel() }, $svg('cerrar'))),
    h('div', { class: 'panel__body' }, cuerpo), h('div', { class: 'panel__foot' }, pie));
  panel.hidden = false; document.documentElement.dataset.panel = tipo;
  panel.querySelector('.panel__body').scrollTop = 0;
  return sesion;
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sesion && !document.querySelector('dialog[open]')) cierraPanel(); });
const sucia = () => { if (sesion) sesion.dirty = true; };

/* ======================= Ficha de prenda ======================= */
async function abrePrenda(prenda, op = {}) {
  const orig = prenda; const existe = estado.prendas.some((p) => p.id === orig.id);
  const d = JSON.parse(JSON.stringify(orig)); d.venta = { ...prendaVacia().venta, ...d.venta };
  const nuevas = new Map(); // id → {full, mini, url}
  const urls = [];
  let tallaTocada = !!d.talla;
  const refs = {};

  const regenera = () => {
    if (!refs.vt) return;
    const r = generaVinted(d); refs.vTitulo.value = r.titulo; refs.vDesc.value = r.descripcion;
  };
  const enlaza = (k, attrs = {}, sub) => {
    const el = h('input', { class: 'input', type: 'text', autocomplete: 'off', autocapitalize: attrs.cap || 'sentences', ...attrs });
    el.value = (sub ? d[sub][k] : d[k]) ?? '';
    el.addEventListener('input', () => { (sub ? d[sub] : d)[k] = el.value; sucia(); regenera(); if (k === 'talla') tallaTocada = true; });
    refs[(sub || '') + k] = el; return el;
  };
  const enlazaNum = (k, sub) => {
    const el = h('input', { class: 'input', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0,00' });
    const o = sub ? d[sub] : d; el.value = o[k] == null ? '' : String(o[k]).replace('.', ',');
    el.addEventListener('input', () => { o[k] = parseNum(el.value); sucia(); }); return el;
  };
  const enlazaFecha = (k, sub) => {
    const el = h('input', { class: 'input', type: 'date' }); const o = sub ? d[sub] : d; el.value = o[k] || '';
    el.addEventListener('input', () => { o[k] = el.value; sucia(); }); return el;
  };
  const enlazaTexto = (k, sub, rows = 3) => {
    const el = h('textarea', { class: 'area', rows }); const o = sub ? d[sub] : d; el.value = o[k] || '';
    el.addEventListener('input', () => { o[k] = el.value; sucia(); regenera(); }); return el;
  };

  /* Fotos */
  const fotosBox = h('div', { class: 'fotos' });
  const entrada = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, 'aria-hidden': 'true' });
  const urlDe = (id) => (nuevas.has(id) ? nuevas.get(id).url : DB.urlMini(id));
  const pintaFotos = () => {
    clear(fotosBox);
    d.fotos.forEach((id, i) => {
      const u = urlDe(id);
      const img = h('img', { src: u || '', alt: `Foto ${i + 1}` }); img.addEventListener('error', () => img.remove());
      fotosBox.append(h('div', { class: 'foto' }, u ? img : null, i === 0 ? h('span', { class: 'chip chip--accent' }, 'Portada') : null,
        h('div', { class: 'foto__a' },
          i > 0 ? h('button', { type: 'button', 'aria-label': 'Poner de portada', title: 'Poner de portada', onClick: () => { d.fotos.splice(i, 1); d.fotos.unshift(id); sucia(); pintaFotos(); refrescaCabecera(); } }, '★') : null,
          h('button', { type: 'button', 'aria-label': 'Quitar foto', title: 'Quitar foto', onClick: () => { d.fotos.splice(i, 1); sucia(); pintaFotos(); } }, $svg('cerrar')))));
    });
    fotosBox.append(h('button', { type: 'button', class: 'addfoto', onClick: () => entrada.click() }, $svg('camara'), d.fotos.length ? 'Añadir otra' : 'Añadir foto'));
  };
  const refrescaCabecera = () => {};
  entrada.addEventListener('change', async () => {
    const files = [...entrada.files]; entrada.value = '';
    for (const f of files) {
      try {
        const { full, mini } = await DB.reduceFoto(f);
        const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        const url = URL.createObjectURL(mini); urls.push(url);
        nuevas.set(id, { full, mini, url }); d.fotos.push(id); sucia();
      } catch (e) { toast('No he podido leer una de las fotos.', true); }
    }
    pintaFotos();
  });

  /* Datos */
  const hint = h('p', { class: 'hint', hidden: true });
  const tipoEl = enlaza('tipo', { list: 'dl-tipo', placeholder: 'Pantalón, camisa…', cap: 'none' });
  const tallaEl = enlaza('talla', { placeholder: 'Ej. W33, XL', autocapitalize: 'characters' });
  const sugiereTalla = () => {
    const t = DB.talla(d.tipo);
    if (t && !tallaTocada && !d.talla) { d.talla = t.valor; tallaEl.value = t.valor; regenera(); }
    hint.hidden = !t; if (t) { clear(hint).append(`Tu talla habitual de ${t.nombre.toLowerCase()}: ${t.valor}.${t.nota ? ' ' + t.nota : ''} `, t.valor !== d.talla ? h('button', { type: 'button', class: 'btn btn--soft', style: 'min-height:44px;padding:4px 12px;font-size:14px', onClick: () => { d.talla = t.valor; tallaEl.value = t.valor; tallaTocada = true; sucia(); regenera(); sugiereTalla(); } }, 'Usar') : ''); }
  };
  tipoEl.addEventListener('input', sugiereTalla); tipoEl.addEventListener('change', sugiereTalla);

  const estadoSeg = segmento([['uso', 'En uso'], ['venta', 'Para vender'], ['vendida', 'Vendida']], d.estado, (v) => {
    d.estado = v; sucia(); muestraVenta();
    if (v === 'vendida') { if (!d.venta.fecha) { d.venta.fecha = todayISO(); refs.vfecha.value = d.venta.fecha; } if (d.venta.precioFinal == null && d.venta.precio != null) { d.venta.precioFinal = d.venta.precio; refs.vfinal.value = String(d.venta.precio).replace('.', ','); } }
  }, 'Estado de la prenda');
  const muestraVenta = () => { refs.vt.hidden = d.estado === 'uso'; refs.vendida.hidden = d.estado !== 'vendida'; regenera(); };

  refs.vfinal = enlazaNum('precioFinal', 'venta'); refs.vfecha = enlazaFecha('fecha', 'venta');
  refs.vTitulo = h('input', { class: 'input', type: 'text', readonly: true, 'aria-label': 'Título para Vinted' });
  refs.vDesc = h('textarea', { class: 'area', readonly: true, 'aria-label': 'Descripción para Vinted' });
  const puedeCompartir = !!navigator.share;
  const compartir = async () => {
    const id = d.fotos[0]; if (!id) { toast('Esta prenda aún no tiene foto.', true); return; }
    try {
      const blob = nuevas.has(id) ? nuevas.get(id).full : await DB.blobFoto(id);
      const file = new File([blob], 'prenda.jpg', { type: 'image/jpeg' });
      const datos = { files: [file], title: generaVinted(d).titulo };
      if (navigator.canShare && !navigator.canShare(datos)) { toast('Tu navegador no deja compartir la foto.', true); return; }
      await navigator.share(datos);
    } catch (e) { if (e && e.name !== 'AbortError') toast('No se ha podido compartir la foto.', true); }
  };
  const cp = async (txt, ok) => toast((await copiar(txt)) ? ok : 'No se ha podido copiar. Selecciona el texto y cópialo a mano.', false);
  refs.vt = h('div', { class: 'sec', id: 'sec-vinted' },
    h('h3', null, 'Venta en Vinted'),
    h('div', { class: 'fields2' },
      campo('Precio pedido (€)', enlazaNum('precio', 'venta')),
      campo('Estado', selector(ESTADOS_VINTED, d.venta.estadoVinted, (v) => { d.venta.estadoVinted = v; sucia(); regenera(); }))),
    campo('Medidas (opcional)', enlazaTexto('medidas', 'venta', 3)),
    campo('Motivo de la venta (opcional)', enlaza('motivo', { placeholder: 'Ej. me queda grande' }, 'venta')),
    (refs.vendida = h('div', { class: 'fields2' }, campo('Precio final (€)', refs.vfinal), campo('Fecha de venta', refs.vfecha))),
    h('div', { class: 'vtxt' },
      h('h3', { style: 'font-size:16px;margin:0 0 2px' }, 'Texto listo para copiar'),
      h('p', { class: 'hint' }, 'Se actualiza solo con los datos de arriba. Pégalo en Vinted tú mismo; la app no se conecta con Vinted.'),
      campo('Título', refs.vTitulo),
      h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { type: 'button', class: 'btn btn--soft', onClick: () => cp(refs.vTitulo.value, 'Título copiado') }, $svg('copiar'), 'Copiar título')),
      campo('Descripción', refs.vDesc),
      h('div', { class: 'row', style: 'margin-top:8px' },
        h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'copiar-descripcion', onClick: () => cp(refs.vDesc.value, 'Descripción copiada') }, $svg('copiar'), 'Copiar descripción'),
        puedeCompartir ? h('button', { type: 'button', class: 'btn', onClick: compartir }, $svg('camara'), 'Compartir foto') : null)));

  const cuerpo = h('div', null,
    h('div', { class: 'sec' }, h('h3', null, 'Fotos'), h('p', { class: 'hint' }, 'La primera es la portada. Se reducen en tu móvil y no salen de él.'), fotosBox, entrada),
    h('div', { class: 'sec' }, h('h3', null, 'Datos'),
      h('div', { class: 'fields2' }, campo('Tipo', tipoEl), campo('Marca', enlaza('marca', { list: 'dl-marca', placeholder: 'Carhartt WIP' }))),
      campo('Modelo', enlaza('modelo', { placeholder: 'Nombre del modelo' })),
      h('div', { class: 'fields2' }, campo('Referencia / SKU', enlaza('ref', { cap: 'characters', placeholder: 'De la etiqueta' })), campo('Talla', tallaEl)),
      hint,
      h('div', { class: 'fields2' }, campo('Color', enlaza('color', { list: 'dl-color' })), campo('Material / tejido', enlaza('material', { placeholder: 'Pana, algodón…' }))),
      campo('¿Dónde está guardada?', enlaza('ubicacion', { list: 'dl-ubic', placeholder: 'Armario dormitorio, cajón…' }))),
    h('div', { class: 'sec' }, h('h3', null, 'Compra'),
      h('div', { class: 'fields2' }, campo('Precio (€)', enlazaNum('precio')), campo('Fecha', enlazaFecha('fecha'))),
      campo('Tienda', enlaza('tienda', { list: 'dl-tienda' })), campo('Notas', enlazaTexto('notas', null, 3))),
    h('div', { class: 'sec' }, h('h3', null, 'Estado'), h('div', { style: 'margin-top:8px' }, estadoSeg)),
    refs.vt);

  const guardaPrenda = async () => {
    if (!(d.tipo || d.marca || d.modelo).trim()) { toast('Pon al menos el tipo, la marca o el modelo.', true); return; }
    if (d.estado === 'vendida' && !d.venta.fecha) d.venta.fecha = todayISO();
    const quitar = orig.fotos.filter((id) => !d.fotos.includes(id));
    try {
      for (const id of d.fotos) if (nuevas.has(id)) await DB.guardaFoto(id, nuevas.get(id).full, nuevas.get(id).mini);
      await DB.borraFotos(quitar);
    } catch (e) { toast('No he podido guardar las fotos en el dispositivo.', true); return; }
    const limpia = { ...d, tipo: d.tipo.trim(), marca: d.marca.trim(), modelo: d.modelo.trim() };
    const i = estado.prendas.findIndex((p) => p.id === d.id);
    if (i >= 0) estado.prendas[i] = limpia; else estado.prendas.push(limpia);
    if (op.quitaDeseo) estado.deseos = estado.deseos.filter((w) => w.id !== op.quitaDeseo);
    const ok = DB.guardar(); refresca();
    sesion.dirty = false; await cierraPanel(true);
    toast(ok ? 'Prenda guardada' : 'No se ha podido guardar: el almacenamiento del navegador está lleno.', !ok);
  };
  const duplica = async () => {
    if (sesion.dirty && !(await confirmar('Duplicar', 'Hay cambios sin guardar. Se duplicará la versión guardada de la prenda.', 'Duplicar'))) return;
    const o = estado.prendas.find((p) => p.id === d.id); if (!o) return;
    const copia = JSON.parse(JSON.stringify(o)); copia.id = prendaVacia().id; copia.creado = Date.now(); copia.estado = 'uso'; copia.venta = prendaVacia().venta;
    const nf = [];
    for (const id of o.fotos) { const b = await DB.blobFoto(id), m = await DB.blobFoto(id, 'minis'); if (b && m) { const nid = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); await DB.guardaFoto(nid, b, m); nf.push(nid); } }
    copia.fotos = nf; estado.prendas.push(copia); DB.guardar(); refresca(); sesion.dirty = false;
    toast('Copia creada'); abrePrenda(copia);
  };
  const borra = async () => {
    if (!(await confirmar('¿Borrar esta prenda?', `Se borrará «${titulo(orig)}» con sus fotos. No se puede deshacer.`, 'Borrar', true))) return;
    estado.prendas = estado.prendas.filter((p) => p.id !== orig.id); await DB.borraFotos(orig.fotos);
    if (estado.probador.recortes[orig.id]) { delete estado.probador.recortes[orig.id]; await DB.borraRecortes([orig.id]); }
    estado.probador.looks.forEach((l) => { l.items = l.items.filter((i) => i.prendaId !== orig.id); });
    DB.guardar(); refresca();
    await cierraPanel(true); toast('Prenda borrada');
  };
  const pie = [
    h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'guardar', onClick: guardaPrenda }, 'Guardar'),
    h('button', { type: 'button', class: 'btn', onClick: () => cierraPanel() }, 'Cancelar'),
    existe ? h('button', { type: 'button', class: 'btn', onClick: duplica }, 'Duplicar') : null,
    existe ? h('button', { type: 'button', class: 'btn btn--link', onClick: borra }, 'Borrar') : null,
  ];
  const s = await abrePanel('prenda', existe ? titulo(orig) : 'Nueva prenda', cuerpo, pie, { dirty: !!op.sucia, limpia: () => urls.forEach((u) => URL.revokeObjectURL(u)) });
  if (!s) return;
  pintaFotos(); muestraVenta(); if (!existe) sugiereTalla(); else sugiereTalla();
  if (op.irAVender) setTimeout(() => refs.vt.scrollIntoView({ block: 'start' }), 30);
}
const nuevaPrenda = (o) => abrePrenda(prendaVacia(o), { sucia: false });

/* ======================= Deseos (ficha) ======================= */
async function abreDeseo(deseo) {
  const existe = estado.deseos.some((w) => w.id === deseo.id);
  const d = JSON.parse(JSON.stringify(deseo));
  const enl = (k, attrs = {}) => { const el = h('input', { class: 'input', type: 'text', autocomplete: 'off', ...attrs }); el.value = d[k] ?? ''; el.addEventListener('input', () => { d[k] = el.value; sucia(); }); return el; };
  const precio = h('input', { class: 'input', type: 'text', inputmode: 'decimal', placeholder: '0,00' }); precio.value = d.precio == null ? '' : String(d.precio).replace('.', ',');
  precio.addEventListener('input', () => { d.precio = parseNum(precio.value); sucia(); });
  const notas = h('textarea', { class: 'area', rows: 3 }); notas.value = d.notas; notas.addEventListener('input', () => { d.notas = notas.value; sucia(); });
  const res = h('div', { style: 'margin-top:10px' });
  const comprueba = () => pintaParecidas(res, [d.tipo, d.marca, d.modelo, d.color].filter(Boolean).join(' '), true);
  const tallaEl = enl('talla', { placeholder: 'Ej. W33' }); const tipoEl = enl('tipo', { list: 'dl-tipo', placeholder: 'Pantalón, forro polar…' });
  tipoEl.addEventListener('input', () => { const t = DB.talla(d.tipo); if (t && !d.talla) { d.talla = t.valor; tallaEl.value = t.valor; } });
  const prio = segmento([[3, 'Alta'], [2, 'Media'], [1, 'Baja']], d.prioridad, (v) => { d.prioridad = Number(v); sucia(); }, 'Prioridad');
  const cuerpo = h('div', null,
    h('div', { class: 'sec' }, h('h3', null, 'Lo que quieres'),
      h('div', { class: 'fields2' }, campo('Tipo', tipoEl), campo('Marca', enl('marca', { list: 'dl-marca' }))),
      campo('Modelo', enl('modelo')),
      h('div', { class: 'fields2' }, campo('Talla', tallaEl), campo('Color', enl('color', { list: 'dl-color' }))),
      h('div', { style: 'margin-top:12px' }, h('button', { type: 'button', class: 'btn btn--soft btn--block', 'data-accion': 'lo-tengo', onClick: comprueba }, $svg('lupa'), '¿Ya tengo algo así?')), res),
    h('div', { class: 'sec' }, h('h3', null, 'Compra'),
      h('div', { class: 'fields2' }, campo('Precio objetivo (€)', precio), campo('Tienda', enl('tienda', { list: 'dl-tienda' }))),
      campo('Enlace', enl('enlace', { type: 'url', inputmode: 'url', placeholder: 'https://…', autocapitalize: 'none' })), campo('Notas', notas)),
    h('div', { class: 'sec' }, h('h3', null, 'Prioridad'), h('div', { style: 'margin-top:8px' }, prio)));
  const guarda = async () => {
    if (!(d.tipo || d.marca || d.modelo).trim()) { toast('Pon al menos el tipo, la marca o el modelo.', true); return; }
    const i = estado.deseos.findIndex((w) => w.id === d.id); if (i >= 0) estado.deseos[i] = d; else estado.deseos.push(d);
    DB.guardar(); refresca(); sesion.dirty = false; await cierraPanel(true); toast('Guardado en Quiero');
  };
  const comprado = async () => {
    const o = { tipo: d.tipo, marca: d.marca, modelo: d.modelo, talla: d.talla, color: d.color, precio: d.precio, tienda: d.tienda, notas: d.notas, fecha: todayISO() };
    sesion.dirty = false; abrePrenda(prendaVacia(o), { quitaDeseo: deseo.id, sucia: true });
  };
  const borra = async () => {
    if (!(await confirmar('¿Quitar de Quiero?', 'Se borrará de tu lista de deseos.', 'Quitar', true))) return;
    estado.deseos = estado.deseos.filter((w) => w.id !== deseo.id); DB.guardar(); refresca(); await cierraPanel(true);
  };
  await abrePanel('deseo', existe ? 'Quiero: ' + titulo(deseo) : 'Nuevo deseo', cuerpo, [
    h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'guardar', onClick: guarda }, 'Guardar'),
    h('button', { type: 'button', class: 'btn', onClick: () => cierraPanel() }, 'Cancelar'),
    existe ? h('button', { type: 'button', class: 'btn btn--soft', onClick: comprado }, 'Lo he comprado') : null,
    existe ? h('button', { type: 'button', class: 'btn btn--link', onClick: borra }, 'Borrar') : null,
  ]);
}

/* ======================= Parecidas (compartido) ======================= */
function pintaParecidas(box, consulta, compacto = false) {
  clear(box);
  if (!norm(consulta)) { box.append(h('p', { class: 'hint' }, 'Escribe lo que piensas comprar, por ejemplo «pantalón pana negro».')); return null; }
  const r = buscaParecidas(estado.prendas, consulta);
  box.append(h('div', { class: 'callout ' + (r.hay ? 'callout--warn' : !r.parecidas.length ? 'callout--ok' : ''), role: 'status', 'data-resultado': r.hay ? 'si' : 'no' }, r.mensaje));
  const lista = [...r.fuertes.map((x) => ({ ...x, fuerte: true })), ...r.parecidas];
  if (lista.length) box.append(h('div', { class: 'list', style: 'margin-top:10px' }, lista.map(({ p, fuerte }) =>
    h('div', { class: 'item' }, h('button', { type: 'button', class: 'item__open', onClick: () => abrePrenda(p) }, miniatura(p, 'thumb'),
      h('span', { class: 'item__main' }, h('span', { class: 'item__t' }, titulo(p)),
        h('span', { class: 'item__s' }, [cap(p.tipo), p.color, p.talla && 'talla ' + p.talla, p.ubicacion].filter(Boolean).join(' · ')),
        h('span', { class: 'item__a', style: 'margin-top:0' }, h('span', { class: 'chip ' + (fuerte ? 'chip--warn' : '') }, fuerte ? 'Muy parecida' : 'Parecida'), chipEstado(p))))))));
  return r;
}

/* ======================= Pestaña: Armario ======================= */
const fa = { q: '', estado: 'todas', tipo: '', marca: '', color: '', talla: '', ubic: '', orden: 'fecha' };
function tabArmario() {
  const cont = h('section', { class: 'tab', id: 'tab-armario', role: 'tabpanel', 'aria-label': 'Armario' });
  const h1 = h('h1', null, 'Mi armario'); const sub = h('p', { class: 'sub' });
  const buscar = h('input', { class: 'input', type: 'search', placeholder: 'Buscar marca, modelo, color…', enterkeyhint: 'search', autocomplete: 'off', 'aria-label': 'Buscar en el armario', value: fa.q });
  buscar.addEventListener('input', () => { fa.q = buscar.value; pinta(); });
  const btnFiltros = h('button', { type: 'button', class: 'btn', 'aria-expanded': 'false', onClick: () => { fil.hidden = !fil.hidden; btnFiltros.setAttribute('aria-expanded', String(!fil.hidden)); } }, $svg('filtro'), 'Filtros', h('span', { class: 'badge', hidden: true }));
  const segEstado = segmento([['todas', 'Todas'], ['uso', 'En uso'], ['venta', 'Para vender'], ['vendida', 'Vendidas']], fa.estado, (v) => { fa.estado = v; pinta(); }, 'Estado');
  const sels = {};
  const mk = (k, label) => { const s = h('select', { class: 'select', 'aria-label': label }); s.addEventListener('change', () => { fa[k] = s.value; pinta(); }); sels[k] = s; return h('div', { class: 'field' }, h('span', { class: 'field__label' }, label), h('span', { class: 'selwrap' }, s)); };
  const ordenSel = selector([['fecha', 'Fecha de compra'], ['marca', 'Marca'], ['tipo', 'Tipo'], ['precio', 'Precio']], fa.orden, (v) => { fa.orden = v; pinta(); }, { 'aria-label': 'Ordenar por' });
  const fil = h('div', { hidden: true }, h('div', { class: 'filtros' }, mk('tipo', 'Tipo'), mk('marca', 'Marca'), mk('color', 'Color'), mk('talla', 'Talla'), mk('ubic', 'Ubicación'),
    h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Ordenar por'), ordenSel)),
    h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { type: 'button', class: 'btn btn--soft', onClick: () => { Object.assign(fa, { q: '', tipo: '', marca: '', color: '', talla: '', ubic: '', estado: 'todas' }); buscar.value = ''; segEstado.pinta('todas'); pinta(); } }, 'Quitar filtros')));
  const grid = h('div', { class: 'grid', 'data-lista': 'armario' });
  const vacio = h('p', { class: 'vacio' });
  const campos = { tipo: (p) => p.tipo, marca: (p) => p.marca, color: (p) => p.color, talla: (p) => p.talla, ubic: (p) => p.ubicacion };
  function opciones() {
    for (const [k, f] of Object.entries(campos)) {
      const vals = uniq(estado.prendas.map(f)); if (fa[k] && !vals.some((v) => norm(v) === norm(fa[k]))) fa[k] = '';
      const s = sels[k]; clear(s).append(h('option', { value: '' }, 'Todos'), ...vals.map((v) => h('option', { value: v }, v))); s.value = fa[k];
    }
  }
  function pinta() {
    opciones();
    const q = fa.q;
    let L = estado.prendas.filter((p) => (fa.estado === 'todas' || p.estado === fa.estado) && coincideTexto(p, q)
      && Object.entries(campos).every(([k, f]) => !fa[k] || norm(f(p)) === norm(fa[k])));
    const cmp = { fecha: (a, b) => (b.fecha || '').localeCompare(a.fecha || '') || b.creado - a.creado, marca: (a, b) => (a.marca || '~').localeCompare(b.marca || '~', 'es') || (a.modelo || '').localeCompare(b.modelo || '', 'es'),
      tipo: (a, b) => (a.tipo || '~').localeCompare(b.tipo || '~', 'es') || (a.marca || '').localeCompare(b.marca || '', 'es'), precio: (a, b) => (b.precio ?? -1) - (a.precio ?? -1) }[fa.orden];
    L = [...L].sort(cmp);
    const act = ['tipo', 'marca', 'color', 'talla', 'ubic'].filter((k) => fa[k]).length;
    const bd = btnFiltros.querySelector('.badge'); bd.hidden = !act; bd.textContent = act;
    const total = estado.prendas.filter((p) => p.estado !== 'vendida').length, vender = estado.prendas.filter((p) => p.estado === 'venta').length;
    sub.textContent = estado.prendas.length ? `${plural(total, 'prenda', 'prendas')} en el armario${vender ? ` · ${vender} para vender` : ''}` : 'Aún no hay nada apuntado.';
    clear(grid).append(...L.map(tarjeta));
    vacio.hidden = L.length > 0;
    vacio.textContent = estado.prendas.length ? 'No hay prendas con esos filtros.' : 'Todavía no tienes prendas. Toca «Añadir prenda» para empezar.';
  }
  const tarjeta = (p) => {
    const img = miniatura(p); if (p.estado !== 'uso') img.append(h('span', { class: 'tile__badge' }, chipEstado(p)));
    return h('button', { type: 'button', class: 'tile', 'data-id': p.id, onClick: () => abrePrenda(p) }, img,
      h('span', { class: 'tile__body' }, h('span', { class: 'tile__t' }, p.marca || cap(p.tipo) || 'Prenda'),
        h('span', { class: 'tile__m' }, [p.modelo, p.marca && p.tipo ? '' : ''].filter(Boolean).join(' ') || cap(p.tipo)),
        h('span', { class: 'tile__f' }, p.talla ? h('span', { class: 'chip chip--accent' }, p.talla) : null, p.ubicacion ? h('span', { class: 'chip' }, p.ubicacion) : null)));
  };
  cont.append(h1, sub,
    h('button', { type: 'button', class: 'quicksearch', 'data-accion': 'ir-lotengo', onClick: () => cambiaTab('lotengo', true) }, $svg('lupa'), h('span', null, '¿Ya tengo algo así?', h('small', null, 'Compruébalo antes de comprar'))),
    h('div', { class: 'toolbar' }, h('div', { class: 'search' }, $svg('lupa'), buscar), btnFiltros),
    segEstado, fil,
    h('button', { type: 'button', class: 'btn btn--primary btn--block', 'data-accion': 'nueva', onClick: () => nuevaPrenda() }, $svg('mas1'), 'Añadir prenda'),
    grid, vacio);
  refrescos.push(pinta); sec.armario = cont; return cont;
}

/* ======================= Pestaña: ¿Lo tengo? ======================= */
let consultaLT = '';
function tabLoTengo() {
  const cont = h('section', { class: 'tab', id: 'tab-lotengo', role: 'tabpanel', 'aria-label': '¿Lo tengo?', hidden: true });
  const inp = h('input', { class: 'input', type: 'search', id: 'q-lotengo', placeholder: 'Ej. pantalón pana negro Carhartt', enterkeyhint: 'search', autocomplete: 'off', 'aria-label': 'Lo que piensas comprar', style: 'min-height:52px;font-size:17px' });
  const res = h('div', null);
  const pinta = () => { consultaLT = inp.value; pintaParecidas(res, inp.value); };
  inp.addEventListener('input', pinta);
  const ej = ['pantalón pana negro', 'forro polar', 'vaquero azul', 'chaqueta negra'];
  cont.append(h('h1', null, '¿Ya tengo algo así?'), h('p', { class: 'sub' }, 'Escribe lo que piensas comprar y te digo si ya lo tienes.'),
    h('div', { class: 'card' }, h('div', { class: 'search' }, $svg('lupa'), inp),
      h('div', { class: 'chips', style: 'margin-top:10px' }, ej.map((t) => h('button', { type: 'button', onClick: () => { inp.value = t; pinta(); } }, t))),
      h('p', { class: 'hint', style: 'margin-top:10px' }, 'Entiendo sinónimos: pana = corduroy, vaquero = denim = jeans, forro polar = fleece, cazadora = chaqueta…')),
    res);
  cont.poneConsulta = (q) => { inp.value = q; pinta(); };
  refrescos.push(() => { if (inp.value) pinta(); else pintaParecidas(res, ''); }); sec.lotengo = cont; return cont;
}

/* ======================= Pestaña: Vender ======================= */
function tabVender() {
  const cont = h('section', { class: 'tab', id: 'tab-vender', role: 'tabpanel', 'aria-label': 'Vender', hidden: true });
  const resumen = h('div', { class: 'card' }); const listaV = h('div'); const listaS = h('div'); const poner = h('div', { class: 'card' });
  const fila = (p, vendida) => {
    const v = p.venta;
    return h('div', { class: 'item', 'data-id': p.id }, miniatura(p, 'thumb'),
      h('div', { class: 'item__main' },
        h('span', { class: 'item__t' }, titulo(p)),
        h('span', { class: 'item__s' }, [cap(p.tipo), p.talla && 'talla ' + p.talla].filter(Boolean).join(' · ')),
        h('span', { class: 'item__s' }, vendida ? `Vendida por ${eur(v.precioFinal) || '—'}${v.fecha ? ' el ' + fecha(v.fecha) : ''}` : `${v.precio != null ? 'Pedido: ' + eur(v.precio) : 'Sin precio pedido'} · ${etiquetaEstado(v.estadoVinted)}`),
        h('span', { class: 'item__a' },
          h('button', { type: 'button', class: 'btn btn--soft', onClick: () => abrePrenda(p, { irAVender: true }) }, vendida ? 'Ver' : 'Descripción'),
          !vendida ? h('button', { type: 'button', class: 'btn', 'data-accion': 'vendida', onClick: () => marcaVendida(p) }, 'Marcar vendida') : null,
          h('button', { type: 'button', class: 'btn', onClick: async () => { const q = estado.prendas.find((x) => x.id === p.id); q.estado = 'uso'; DB.guardar(); refresca(); toast('Vuelve al armario en uso'); } }, vendida ? 'Volver al armario' : 'Dejar de vender'))));
  };
  const marcaVendida = (p) => { const c = JSON.parse(JSON.stringify(p)); c.estado = 'vendida'; c.venta.fecha = todayISO(); if (c.venta.precioFinal == null) c.venta.precioFinal = c.venta.precio; abrePrenda(c, { sucia: true, irAVender: true }); };
  function pinta() {
    const V = estado.prendas.filter((p) => p.estado === 'venta'), S = estado.prendas.filter((p) => p.estado === 'vendida').sort((a, b) => (b.venta.fecha || '').localeCompare(a.venta.fecha || ''));
    const ganado = S.reduce((s, p) => s + (p.venta.precioFinal || 0), 0), pagado = S.reduce((s, p) => s + (p.precio || 0), 0);
    clear(resumen).append(h('h2', null, 'Lo vendido'), h('div', { class: 'metrics' },
      h('div', { class: 'metric' }, h('div', { class: 'metric__v is-ok' }, eur(ganado) || '0 €'), h('div', { class: 'metric__l' }, 'Ganado en Vinted')),
      h('div', { class: 'metric' }, h('div', { class: 'metric__v' }, String(S.length)), h('div', { class: 'metric__l' }, S.length === 1 ? 'Prenda vendida' : 'Prendas vendidas')),
      h('div', { class: 'metric' }, h('div', { class: 'metric__v' }, String(V.length)), h('div', { class: 'metric__l' }, 'Esperando comprador'))),
      S.length && pagado ? h('p', { class: 'hint' }, `Lo que pagaste por esas prendas: ${eur(pagado)}.`) : null);
    const uso = estado.prendas.filter((p) => p.estado === 'uso');
    const sel = h('select', { class: 'select', 'aria-label': 'Prenda que quieres vender' }, h('option', { value: '' }, 'Elige una prenda…'), ...uso.map((p) => h('option', { value: p.id }, titulo(p) + (p.talla ? ' · ' + p.talla : ''))));
    clear(poner).append(h('h2', null, 'Poner algo a la venta'), h('p', { class: 'hint' }, 'Elige una prenda en uso y te preparo el texto para Vinted.'),
      h('div', { class: 'row', style: 'margin-top:8px' }, h('span', { class: 'selwrap grow' }, sel),
        h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'poner-venta', onClick: () => { const p = estado.prendas.find((x) => x.id === sel.value); if (!p) { toast('Elige primero una prenda.', true); return; } const c = JSON.parse(JSON.stringify(p)); c.estado = 'venta'; abrePrenda(c, { sucia: true, irAVender: true }); } }, 'Vender')));
    clear(listaV).append(h('h2', { style: 'font-size:19px;margin:6px 2px 8px' }, 'Para vender'), V.length ? h('div', { class: 'list' }, V.map((p) => fila(p, false))) : h('p', { class: 'vacio' }, 'No tienes nada puesto a la venta.'));
    clear(listaS).append(S.length ? h('h2', { style: 'font-size:19px;margin:6px 2px 8px' }, 'Vendidas') : '', S.length ? h('div', { class: 'list' }, S.map((p) => fila(p, true))) : '');
  }
  cont.append(h('h1', null, 'Vender en Vinted'), h('p', { class: 'sub' }, 'Descripciones listas para copiar y el resumen de lo que has vendido.'), poner, listaV, listaS, resumen);
  refrescos.push(pinta); sec.vender = cont; return cont;
}

/* ======================= Pestaña: Quiero ======================= */
function tabQuiero() {
  const cont = h('section', { class: 'tab', id: 'tab-quiero', role: 'tabpanel', 'aria-label': 'Quiero', hidden: true });
  const lista = h('div', { class: 'list' }); const vacio = h('p', { class: 'vacio' }, 'Tu lista está vacía. Apunta lo que te gustaría comprar.');
  const PR = { 3: ['Prioridad alta', 'chip--warn'], 2: ['Prioridad media', 'chip--accent'], 1: ['Prioridad baja', ''] };
  function pinta() {
    const L = [...estado.deseos].sort((a, b) => b.prioridad - a.prioridad || b.creado - a.creado);
    clear(lista).append(...L.map((w) => h('div', { class: 'item item--col', 'data-id': w.id },
      h('button', { type: 'button', class: 'item__open', style: 'width:100%', onClick: () => abreDeseo(w) },
        h('span', { class: 'item__main' }, h('span', { class: 'item__t' }, titulo(w)),
          h('span', { class: 'item__s' }, [cap(w.tipo), w.color, w.talla && 'talla ' + w.talla, w.precio != null && 'objetivo ' + eur(w.precio), w.tienda].filter(Boolean).join(' · ')),
          h('span', { class: 'item__a', style: 'margin-top:0' }, h('span', { class: 'chip ' + PR[w.prioridad][1] }, PR[w.prioridad][0])))),
      h('div', { class: 'item__a' },
        h('button', { type: 'button', class: 'btn btn--soft', onClick: () => { cambiaTab('lotengo'); sec.lotengo.poneConsulta([w.tipo, w.marca, w.modelo, w.color].filter(Boolean).join(' ')); } }, '¿Ya tengo algo así?'),
        h('button', { type: 'button', class: 'btn', onClick: () => abrePrenda(prendaVacia({ tipo: w.tipo, marca: w.marca, modelo: w.modelo, talla: w.talla, color: w.color, precio: w.precio, tienda: w.tienda, notas: w.notas, fecha: todayISO() }), { quitaDeseo: w.id, sucia: true }) }, 'Lo he comprado'),
        /^https?:\/\//i.test(w.enlace) ? h('a', { class: 'btn', href: w.enlace, target: '_blank', rel: 'noopener noreferrer' }, 'Ver enlace') : null))));
    vacio.hidden = L.length > 0;
  }
  cont.append(h('h1', null, 'Quiero'), h('p', { class: 'sub' }, 'Tu lista de deseos. Antes de comprar, comprueba si ya tienes algo parecido.'),
    h('button', { type: 'button', class: 'btn btn--primary btn--block', 'data-accion': 'nuevo-deseo', onClick: () => abreDeseo(deseoVacio()) }, $svg('mas1'), 'Añadir a Quiero'), lista, vacio);
  refrescos.push(pinta); sec.quiero = cont; return cont;
}

/* ======================= Pestaña: Más ======================= */
function tabMas() {
  const cont = h('section', { class: 'tab', id: 'tab-mas', role: 'tabpanel', 'aria-label': 'Más', hidden: true });
  const tallas = h('div', { class: 'card' }), stats = h('div', { class: 'card' });
  function pintaTallas() {
    const rows = estado.tallas.map((t) => {
      const val = h('input', { class: 'input', type: 'text', value: t.valor, autocomplete: 'off', 'aria-label': 'Talla de ' + t.nombre });
      const nom = h('input', { class: 'input', type: 'text', value: t.nombre, autocomplete: 'off', 'aria-label': 'Nombre' });
      const nota = h('input', { class: 'input', type: 'text', value: t.nota, placeholder: 'Nota (opcional)', autocomplete: 'off', 'aria-label': 'Nota de ' + t.nombre });
      const cambia = () => { t.nombre = nom.value; t.valor = val.value.trim(); t.nota = nota.value; DB.guardar(); };
      [val, nom, nota].forEach((e) => e.addEventListener('change', cambia));
      return h('div', { class: 'talla' }, campo('Prenda', nom), campo('Talla', val),
        h('button', { type: 'button', class: 'btn btn--link', 'aria-label': 'Quitar ' + t.nombre, onClick: async () => { if (await confirmar('¿Quitar esta talla?', t.nombre, 'Quitar', true)) { estado.tallas = estado.tallas.filter((x) => x !== t); DB.guardar(); pintaTallas(); } } }, $svg('cerrar')),
        h('div', { class: 'talla__nota' }, nota));
    });
    clear(tallas).append(h('h2', null, 'Mis tallas'), h('p', { class: 'hint' }, 'Las uso para sugerirte la talla al apuntar una prenda. Puedes cambiarlas cuando quieras.'), ...rows,
      h('button', { type: 'button', class: 'btn btn--soft', style: 'margin-top:8px', onClick: () => { estado.tallas.push({ id: 't' + Date.now().toString(36), nombre: 'Camisetas', valor: '', nota: '', tipos: [] }); DB.guardar(); pintaTallas(); } }, $svg('mas1'), 'Añadir talla'));
  }
  const barras = (pares, fmt) => { const max = Math.max(1, ...pares.map((x) => x[1])); return h('div', { class: 'bars' }, pares.map(([n, v]) => h('div', { class: 'bar' }, h('span', { class: 'bar__n' }, n), h('span', { class: 'bar__r' }, h('i', { style: `width:${Math.max(3, (v / max) * 100)}%` })), h('span', { class: 'bar__v' }, fmt(v))))); };
  function pintaStats() {
    const P = estado.prendas, enArm = P.filter((p) => p.estado !== 'vendida');
    const cuenta = (L, f) => { const m = new Map(); for (const p of L) { const k = f(p) || 'Sin indicar'; m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')); };
    const gasto = new Map(); for (const p of P) if (p.precio) { const k = p.marca || 'Sin marca'; gasto.set(k, (gasto.get(k) || 0) + p.precio); }
    const total = P.reduce((s, p) => s + (p.precio || 0), 0), ganado = P.filter((p) => p.estado === 'vendida').reduce((s, p) => s + (p.venta.precioFinal || 0), 0);
    clear(stats).append(h('h2', null, 'Estadísticas'),
      h('div', { class: 'metrics' }, h('div', { class: 'metric' }, h('div', { class: 'metric__v' }, String(enArm.length)), h('div', { class: 'metric__l' }, 'Prendas en el armario')),
        h('div', { class: 'metric' }, h('div', { class: 'metric__v' }, eur(total) || '0 €'), h('div', { class: 'metric__l' }, 'Gasto total apuntado')),
        h('div', { class: 'metric' }, h('div', { class: 'metric__v is-ok' }, eur(ganado) || '0 €'), h('div', { class: 'metric__l' }, 'Ganado en Vinted'))),
      enArm.length ? [h('h3', { style: 'font-size:15px;margin-top:12px' }, 'Por tipo'), barras(cuenta(enArm, (p) => cap(p.tipo)), String),
        h('h3', { style: 'font-size:15px;margin-top:14px' }, 'Por marca'), barras(cuenta(enArm, (p) => p.marca), String)] : h('p', { class: 'vacio' }, 'Aquí verás tus números cuando apuntes prendas.'),
      gasto.size ? [h('h3', { style: 'font-size:15px;margin-top:14px' }, 'Gasto por marca'), barras([...gasto].sort((a, b) => b[1] - a[1]), eur)] : null,
      P.some((p) => !p.precio) ? h('p', { class: 'hint', style: 'margin-top:10px' }, 'El gasto solo cuenta las prendas con precio de compra apuntado.') : null);
  }
  /* Copia de seguridad */
  const msg = h('p', { class: 'hint', role: 'status' }); const fin = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, id: 'file-import', 'aria-hidden': 'true' });
  const descarga = async () => {
    try {
      const blob = await exportar(); const name = nombreCopia();
      const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      msg.textContent = `Copia guardada: ${name} (${(blob.size / 1048576).toFixed(1).replace('.', ',')} MB, con las fotos dentro).`;
    } catch (e) { toast('No se ha podido crear la copia.', true); }
  };
  const comparte = async () => {
    try { const blob = await exportar(); const f = new File([blob], nombreCopia(), { type: 'application/json' }); if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); else toast('Tu navegador no deja compartir archivos.', true); }
    catch (e) { if (e && e.name !== 'AbortError') toast('No se ha podido compartir la copia.', true); }
  };
  fin.addEventListener('change', async () => {
    const f = fin.files[0]; fin.value = ''; if (!f) return;
    try {
      const c = analizar(await f.text());
      const ids = new Set(estado.prendas.map((p) => p.id)); const nuevas = c.prendas.filter((p) => !ids.has(p.id)).length;
      const modo = await dialogo({ titulo: 'Importar copia', cuerpo: h('div', null, h('p', null, `La copia${c.fecha ? ' del ' + fecha(c.fecha.slice(0, 10)) : ''} tiene ${plural(c.prendas.length, 'prenda', 'prendas')}, ${plural(c.fotos.length, 'foto', 'fotos')} y ${plural(c.deseos.length, 'deseo', 'deseos')}${c.probador ? `; del probador, ${plural(c.cuerpo.length, 'foto tuya', 'fotos tuyas')} y ${plural(c.probador.looks.length, 'look', 'looks')}` : ''}.`),
        h('p', { class: 'hint' }, `Fusionar añade las ${nuevas} prendas que no tienes. Reemplazar borra lo que hay ahora (${plural(estado.prendas.length, 'prenda', 'prendas')}) y deja solo lo de la copia.`)),
        botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Fusionar', valor: 'fusionar', clase: 'btn--soft' }, { texto: 'Reemplazar', valor: 'reemplazar', clase: 'btn--danger' }] });
      if (!modo) return;
      await cierraPanel(true); await aplicar(c, modo); await DB.precargaMinis(); refresca(); pintaTallas();
      msg.textContent = modo === 'fusionar' ? `Fusionada: ${nuevas} prendas nuevas.` : `Copia importada: ${plural(c.prendas.length, 'prenda', 'prendas')} y ${plural(c.fotos.length, 'foto', 'fotos')}.`; toast('Copia importada');
    } catch (e) { msg.textContent = e.message || 'No se ha podido importar.'; toast(e.message || 'No se ha podido importar.', true); }
  });
  const copia = h('div', { class: 'card' }, h('h2', null, 'Copia de seguridad'),
    h('p', { class: 'hint' }, 'Un único archivo con todas tus prendas y fotos. Guárdalo en iCloud Drive o envíatelo: si cambias de móvil o borras los datos del navegador, podrás recuperarlo todo.'),
    h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'exportar', onClick: descarga }, 'Exportar copia'),
      navigator.canShare ? h('button', { type: 'button', class: 'btn', onClick: comparte }, 'Compartir copia') : null,
      h('button', { type: 'button', class: 'btn', 'data-accion': 'importar', onClick: () => fin.click() }, 'Importar copia')), msg, fin);
  const apps = h('div', { class: 'card' }, h('h2', null, 'Apps hermanas'), APPS.map(([n, s, u]) => h('a', { class: 'link-row', href: u, target: '_blank', rel: 'noopener' }, h('span', null, n, h('small', null, s)), h('i', { 'aria-hidden': 'true' }, '›'))));
  const priv = h('div', { class: 'card' }, h('h2', null, 'Privacidad'),
    h('p', { class: 'hint', style: 'font-size:15px' }, 'Lo que apuntas y tus fotos se guardan solo en este dispositivo. No hay cuentas, servidor, analítica ni rastreadores, y la app funciona sin conexión. Las dos prendas de ejemplo que trae de serie sí forman parte del código público de la app.'),
    h('p', { class: 'hint', style: 'margin-top:8px' }, 'Versión de la app: mi-armario-v2. Las fotos tuyas del probador, los recortes y tus medidas también se quedan solo en el móvil; el recorte de fondo se hace en el propio dispositivo.'));
  cont.append(h('h1', null, 'Más'), h('div', { class: 'mas' }, tallas, stats, copia, apps, priv));
  pintaTallas(); refrescos.push(pintaStats); sec.mas = cont; return cont;
}

/* ======================= Rail y navegación ======================= */
const tabbar = h('nav', { class: 'tabbar', role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': 'Secciones' },
  TABS.map(([id, nombre, ico]) => h('button', { type: 'button', role: 'tab', id: 'tabbtn-' + id, 'data-tab': id, 'aria-controls': 'tab-' + id, 'aria-selected': 'false', 'aria-label': nombre, onClick: () => cambiaTab(id) }, $svg(ico), h('span', null, nombre))));
async function cambiaTab(id, enfoca = false) {
  if (id !== tabActual && !(await cierraPanel())) return;
  tabActual = id;
  for (const [t] of TABS) { sec[t].hidden = t !== id; const b = tabbar.querySelector(`[data-tab="${t}"]`); b.setAttribute('aria-selected', String(t === id)); b.tabIndex = t === id ? 0 : -1; }
  window.scrollTo(0, 0);
  if (id === 'probador' && sec.probador.alMostrar) sec.probador.alMostrar();
  if (enfoca && id === 'lotengo') setTimeout(() => document.getElementById('q-lotengo').focus(), 40);
}
tabbar.addEventListener('keydown', (e) => {
  const i = TABS.findIndex(([t]) => t === tabActual); const n = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!n) return;
  e.preventDefault(); const t = TABS[(i + n + TABS.length) % TABS.length][0]; cambiaTab(t).then(() => document.getElementById('tabbtn-' + t).focus());
});

/* Importación de una sola vez: la app abierta con «#medidas=…». El fragmento no llega al servidor; se borra de la URL siempre. */
const ETQ_MEDIDA = { pecho: 'Pecho', cintura: 'Cintura', abdomen: 'Abdomen', cadera: 'Cadera', cuello: 'Cuello', hombros: 'Hombros (contorno)', altura: 'Altura', peso: 'Peso' };
async function importaMedidasDeUrl() {
  const r = parseFragmentoMedidas(location.hash); if (!r) return;
  history.replaceState(null, '', location.pathname + location.search);
  if (r.error) { toast(r.error + ' No he guardado nada.', true); return; }
  const m = { ...DB.medidasVacias(), ...r.medidas, fecha: r.medidas.fecha || todayISO() };
  const previas = DB.MEDIDAS_CLAVES.some((k) => estado.probador.medidas[k] != null);
  const filas = DB.MEDIDAS_CLAVES.filter((k) => m[k] != null).map((k) => h('li', null, h('span', null, ETQ_MEDIDA[k]), h('b', null, `${String(m[k]).replace('.', ',')} ${k === 'peso' ? 'kg' : 'cm'}`)));
  const ok = await dialogo({ titulo: '¿Guardar estas medidas?', cuerpo: h('div', null,
    h('ul', { class: 'medidas-lista' }, filas), h('p', { class: 'hint' }, `Medidas del ${fecha(m.fecha)}. Se guardan solo en este dispositivo.`),
    previas ? h('p', { class: 'callout' }, 'Ya tienes medidas guardadas: se sustituirán por estas.') : null),
    botones: [{ texto: 'Cancelar', valor: false }, { texto: 'Guardar', valor: true, clase: 'btn--primary' }] });
  if (ok !== true) return;
  estado.probador.medidas = m; DB.guardar(); toast('Medidas guardadas');
}

/* ======================= Arranque ======================= */
async function arranque() {
  DB.cargar();
  await DB.precargaMinis();
  await importaMedidasDeUrl();
  const areas = h('main', { class: 'areas' }, tabArmario(), (sec.probador = tabProbador({ titulo, miniatura, registra: (f) => refrescos.push(f), $svg, refresca })), tabLoTengo(), tabVender(), tabQuiero(), tabMas());
  document.getElementById('app').append(areas, tabbar, panel);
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
