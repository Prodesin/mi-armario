/* Pestaña «Probador»: montaje con tu foto, looks, comparar y «¿Me vale?». Todo en el dispositivo. */
import { h, clear, uid, toast, dialogo, confirmar, plural, fecha, parseNum, todayISO, cap } from './util.js';
import { ICO } from './iconos.js';
import * as DB from './db.js';
import { estado, planoVacio, prendaVacia, deseoVacio } from './db.js';
import { editaRecorte } from './recorte.js';
import { compara, buscaReferencia, grupoDe, capaDe, GRUPOS, tamanoReal, tituloRef, fmt } from './medidas.js';

const CAPAS_UI = [['arriba', 'Arriba', 'camisa, camiseta, jersey…'], ['abajo', 'Abajo', 'pantalón, vaquero'], ['abrigo', 'Abrigo', 'chaqueta, cazadora, chaleco…'], ['calzado', 'Calzado', 'zapatos y botas']];
const RANGO = { abajo: 0, calzado: 1, arriba: 2, abrigo: 3 }; // orden de dibujo por defecto
const DEF = { arriba: { x: .5, y: .36, h: .30, wmax: .62 }, abrigo: { x: .5, y: .38, h: .36, wmax: .8 }, abajo: { x: .5, y: .66, h: .46, wmax: .5 }, calzado: { x: .5, y: .93, h: .09, wmax: .5 } };
const AVISO = 'Es un montaje de fotos para ver combinaciones, no cómo cae la tela.';
const TIPOS_ME_VALE = ['camiseta', 'camisa', 'jersey', 'sudadera', 'chaqueta', 'cazadora', 'abrigo', 'chaleco', 'forro polar', 'pantalón', 'vaquero'];
const MEDIDAS_CUERPO = [['pecho', 'Pecho'], ['cintura', 'Cintura'], ['abdomen', 'Abdomen'], ['cadera', 'Cadera'], ['cuello', 'Cuello'], ['hombros', 'Hombros (contorno)'], ['altura', 'Altura'], ['peso', 'Peso (kg)']];
const CAMPOS = {
  arriba: [['contornoPecho', 'Pecho · contorno de la tabla'], ['sisa', 'Sisa a sisa (en plano)'], ['largo', 'Largo'], ['hombros', 'Hombros (en plano)'], ['manga', 'Manga']],
  pantalon: [['contornoCintura', 'Cintura · contorno de la tabla'], ['cintura', 'Cintura (en plano)'], ['tiro', 'Tiro'], ['entrepierna', 'Entrepierna (largo interior)'], ['bajo', 'Bajo (en plano)']],
};
const camposDe = (tipo) => { const g = grupoDe(tipo); return g === 'pantalon' ? CAMPOS.pantalon : g ? CAMPOS.arriba : []; };
const coma = (n) => (n == null ? '' : String(n).replace('.', ','));

export function tabProbador(ctx) {
  const { titulo, miniatura, registra, $svg } = ctx;
  const P = () => estado.probador;
  const cont = h('section', { class: 'tab', id: 'tab-probador', role: 'tabpanel', 'aria-label': 'Probador', hidden: true });
  let sub = 'montaje';

  /* ---------------- Imágenes en memoria ---------------- */
  const cuerpoBmp = new Map(), cuerpoUrl = new Map(), prendaBmp = new Map();
  async function imgCuerpo(id) {
    if (!id) return null; if (cuerpoBmp.has(id)) return cuerpoBmp.get(id);
    const b = await DB.blobCuerpo(id); if (!b) return null;
    const bmp = await createImageBitmap(b); cuerpoBmp.set(id, bmp); return bmp;
  }
  async function urlCuerpo(id) {
    if (cuerpoUrl.has(id)) return cuerpoUrl.get(id);
    const b = await DB.blobCuerpo(id); if (!b) return ''; const u = URL.createObjectURL(b); cuerpoUrl.set(id, u); return u;
  }
  const recorteDe = (p) => { const r = P().recortes[p.id]; return r && p.fotos.includes(r.foto) ? r : null; };
  async function imgPrenda(p) {
    const rec = recorteDe(p); const clave = rec ? 'r' + rec.v : 'f' + (p.fotos[0] || '');
    const c = prendaBmp.get(p.id); if (c && c.clave === clave) return c;
    const blob = rec ? await DB.blobRecorte(p.id) : p.fotos[0] ? await DB.blobFoto(p.fotos[0]) : null;
    if (!blob) return null;
    const o = { clave, bmp: await createImageBitmap(blob), recorte: !!rec }; prendaBmp.set(p.id, o); return o;
  }
  const prendaPorId = (id) => estado.prendas.find((p) => p.id === id);
  async function cargaItems(items) {
    const m = new Map();
    for (const it of items) { const p = prendaPorId(it.prendaId); if (!p) continue; try { const im = await imgPrenda(p); if (im) m.set(it.prendaId, im); } catch { /* sin imagen */ } }
    return m;
  }

  /* ---------------- Dibujo (compartido por escenario, miniaturas y comparador) ---------------- */
  const geom = (it, im, W, H) => { const dw = it.w * W; return { dw, dh: dw * im.bmp.height / im.bmp.width, cx: it.x * W, cy: it.y * H }; };
  function dibuja(c, cuerpo, items, imgs, o = {}) {
    const x = c.getContext('2d'), W = c.width, H = c.height;
    x.clearRect(0, 0, W, H);
    if (cuerpo) x.drawImage(cuerpo, 0, 0, W, H); else { x.fillStyle = '#d9d9de'; x.fillRect(0, 0, W, H); }
    for (const it of items) {
      const im = imgs.get(it.prendaId); if (!im) continue; const g = geom(it, im, W, H);
      x.save(); x.translate(g.cx, g.cy); x.rotate(it.r); x.drawImage(im.bmp, -g.dw / 2, -g.dh / 2, g.dw, g.dh); x.restore();
    }
    if (o.sel) { // marco y tirador de la prenda elegida
      const it = o.sel, im = imgs.get(it.prendaId);
      if (im) {
        const g = geom(it, im, W, H), k = o.k || 1; x.save(); x.translate(g.cx, g.cy); x.rotate(it.r);
        x.strokeStyle = '#2f7bff'; x.lineWidth = 2 * k; x.setLineDash([8 * k, 6 * k]); x.strokeRect(-g.dw / 2, -g.dh / 2, g.dw, g.dh); x.setLineDash([]);
        x.fillStyle = '#fff'; x.beginPath(); x.arc(g.dw / 2, g.dh / 2, 11 * k, 0, 7); x.fill(); x.stroke(); x.restore();
      }
    }
    if (o.cal) for (const [y, t] of o.cal) {
      x.strokeStyle = '#ff3b6b'; x.fillStyle = '#ff3b6b'; x.lineWidth = 2 * (o.k || 1); x.beginPath(); x.moveTo(0, y * H); x.lineTo(W, y * H); x.stroke();
      x.font = `${14 * (o.k || 1)}px system-ui, sans-serif`; x.fillText(t, 8 * (o.k || 1), y * H - 6 * (o.k || 1));
    }
  }
  async function renderLook(look, ancho) {
    const cuerpo = await imgCuerpo(look.foto); const asp = cuerpo ? cuerpo.height / cuerpo.width : 4 / 3;
    const c = document.createElement('canvas'); c.width = ancho; c.height = Math.round(ancho * asp);
    dibuja(c, cuerpo, look.items, await cargaItems(look.items)); return c;
  }

  /* ---------------- Estado del montaje ---------------- */
  const trabajo = { items: [], lookId: '' };
  { const b = P().borrador; if (b) { trabajo.items = b.items.map((i) => ({ ...i })); trabajo.lookId = b.lookId || ''; if (b.foto && P().fotos.some((f) => f.id === b.foto)) P().fotoActiva = b.foto; } }
  let selId = null, modoCal = 0, calY0 = 0, tmrGuarda;
  const fotoAct = () => P().fotos.find((f) => f.id === P().fotoActiva) || null;
  const persiste = () => { clearTimeout(tmrGuarda); tmrGuarda = setTimeout(() => { P().borrador = { foto: P().fotoActiva, items: trabajo.items, lookId: trabajo.lookId }; DB.guardar(); }, 350); };
  const itemSel = () => trabajo.items.find((i) => i.prendaId === selId) || null;

  /* ---------------- Vista: Montaje ---------------- */
  function vistaMontaje() {
    const raiz = h('div', { class: 'pb' });
    const tira = h('div', { class: 'pb__fotos' });
    const entradaFoto = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, 'aria-hidden': 'true', 'data-input': 'cuerpo' });
    const entradaCam = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, 'aria-hidden': 'true' });
    const lienzo = h('canvas', { class: 'pb__lienzo', tabindex: '0', 'aria-label': 'Tu foto con las prendas. Arrastra para mover; con dos dedos escala y gira.' });
    const escenario = h('div', { class: 'pb__escenario' }, lienzo);
    const pista = h('p', { class: 'pb__pista', role: 'status' });
    const barra = h('div', { class: 'pb__barra' });
    const selector = h('div', { class: 'pb__prendas' });
    const accesos = h('div', { class: 'row' });
    let cuerpo = null, imgs = new Map(), k = 1;

    const redibuja = () => {
      const f = fotoAct(); const sel = itemSel();
      dibuja(lienzo, cuerpo, trabajo.items, imgs, { sel: modoCal ? null : sel, k, cal: f && f.cal && !modoCal ? [[f.cal.y0, 'Cabeza'], [f.cal.y1, 'Pies']] : modoCal === 2 ? [[calY0, 'Cabeza']] : null });
    };
    const ajustaTamano = () => {
      const r = lienzo.getBoundingClientRect(); if (!r.width) return; const dpr = Math.min(2, window.devicePixelRatio || 1);
      const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr); if (lienzo.width !== W || lienzo.height !== H) { lienzo.width = W; lienzo.height = H; } k = dpr; redibuja();
    };
    new ResizeObserver(ajustaTamano).observe(lienzo);
    async function cargaTodo() {
      const f = fotoAct(); cuerpo = f ? await imgCuerpo(f.id) : null;
      escenario.style.setProperty('--asp', cuerpo ? cuerpo.width / cuerpo.height : 0.75);
      imgs = await cargaItems(trabajo.items); ajustaTamano(); pintaBarra(); pintaPista();
    }

    /* Fotos */
    async function anadeFotos(files) {
      for (const file of files) {
        try {
          const blob = await DB.reduceCuerpo(file); const id = 'c' + uid();
          await DB.guardaCuerpo(id, blob); P().fotos.push({ id, nombre: 'Foto ' + (P().fotos.length + 1), cal: null, creado: Date.now() }); P().fotoActiva = id;
        } catch { toast('No he podido leer una de las fotos.', true); }
      }
      DB.guardar(); await pintaFotos(); await cargaTodo(); persiste();
    }
    entradaFoto.addEventListener('change', () => { const f = [...entradaFoto.files]; entradaFoto.value = ''; if (f.length) anadeFotos(f); });
    entradaCam.addEventListener('change', () => { const f = [...entradaCam.files]; entradaCam.value = ''; if (f.length) anadeFotos(f); });
    async function borraFoto(f) {
      const usan = P().looks.filter((l) => l.foto === f.id).length;
      if (!(await confirmar('¿Borrar esta foto?', `Se borrará «${f.nombre}» de tu móvil${usan ? ` y también ${plural(usan, 'look que la usa', 'looks que la usan')}` : ''}. No se puede deshacer.`, 'Borrar', true))) return;
      P().looks = P().looks.filter((l) => l.foto !== f.id); P().fotos = P().fotos.filter((x) => x.id !== f.id);
      await DB.borraCuerpo([f.id]); cuerpoBmp.delete(f.id); if (cuerpoUrl.has(f.id)) { URL.revokeObjectURL(cuerpoUrl.get(f.id)); cuerpoUrl.delete(f.id); }
      P().fotoActiva = P().fotos[0] ? P().fotos[0].id : ''; DB.guardar(); persiste(); await pintaFotos(); await cargaTodo(); toast('Foto borrada');
    }
    async function pintaFotos() {
      const urls = await Promise.all(P().fotos.map((f) => urlCuerpo(f.id)));
      clear(tira).append(
        ...P().fotos.map((f, i) => h('div', { class: 'pb__foto' + (f.id === P().fotoActiva ? ' is-sel' : ''), 'data-foto': f.id },
          h('button', { type: 'button', class: 'pb__fotobtn', 'aria-label': `Usar ${f.nombre}`, 'aria-pressed': String(f.id === P().fotoActiva), onClick: async () => { P().fotoActiva = f.id; DB.guardar(); persiste(); await pintaFotos(); await cargaTodo(); } }, h('img', { src: urls[i], alt: f.nombre })),
          f.id === P().fotoActiva ? h('button', { type: 'button', class: 'pb__quita', 'aria-label': 'Borrar esta foto', onClick: () => borraFoto(f) }, $svg('cerrar')) : null)),
        h('button', { type: 'button', class: 'pb__anade', 'data-accion': 'anadir-foto', onClick: () => entradaFoto.click() }, $svg('mas1'), h('span', null, 'Fototeca')),
        h('button', { type: 'button', class: 'pb__anade', onClick: () => entradaCam.click() }, $svg('camara'), h('span', null, 'Hacer foto')));
      escenario.hidden = !P().fotos.length; pista.hidden = !P().fotos.length; barra.hidden = !P().fotos.length; vacioFoto.hidden = !!P().fotos.length;
    }
    const vacioFoto = h('div', { class: 'card pb__vacio' }, h('div', { class: 'pb__vacio-ico', html: ICO.persona }), h('h2', null, 'Pruébate la ropa'),
      h('p', { class: 'hint' }, 'Sube una foto tuya de cuerpo entero, de pie y de frente. Se queda en tu móvil.'));

    /* Prendas por capas */
    const marcaFondo = (p) => (recorteDe(p) ? h('span', { class: 'pb__tick', title: 'Fondo quitado' }, '✓') : null);
    function pintaSelector() {
      clear(selector);
      for (const [capa, nombre, ej] of CAPAS_UI) {
        const lista = estado.prendas.filter((p) => p.estado !== 'vendida' && capaDe(p.tipo) === capa).sort((a, b) => (b.fotos.length ? 1 : 0) - (a.fotos.length ? 1 : 0));
        const puesta = trabajo.items.find((i) => i.capa === capa);
        selector.append(h('div', { class: 'pb__capa', 'data-capa': capa }, h('h3', null, nombre, h('small', null, ej)),
          lista.length ? h('div', { class: 'pb__hilera' }, lista.map((p) => {
            const on = puesta && puesta.prendaId === p.id; const sinFoto = !p.fotos.length;
            const b = h('button', { type: 'button', class: 'pb__prenda' + (on ? ' is-on' : ''), 'data-prenda': p.id, 'aria-pressed': String(!!on), disabled: sinFoto, title: sinFoto ? 'Esta prenda no tiene foto' : titulo(p), onClick: () => alternaPrenda(p) },
              miniatura(p, 'pb__mini'), marcaFondo(p), h('span', null, p.marca || cap(p.tipo)));
            return b;
          })) : h('p', { class: 'hint' }, 'No tienes prendas de este tipo con foto.')));
      }
    }
    async function alternaPrenda(p) {
      const capa = capaDe(p.tipo); const i = trabajo.items.findIndex((x) => x.capa === capa);
      if (i >= 0 && trabajo.items[i].prendaId === p.id) { trabajo.items.splice(i, 1); selId = null; }
      else {
        if (i >= 0) trabajo.items.splice(i, 1);
        let im; try { im = await imgPrenda(p); } catch { im = null; } if (!im) { toast('No he podido abrir la foto de esta prenda.', true); return; }
        imgs.set(p.id, im); const d = DEF[capa]; const asp = cuerpo ? cuerpo.height / cuerpo.width : 4 / 3;
        const w = Math.min(d.wmax, d.h * asp * im.bmp.width / im.bmp.height);
        const it = { prendaId: p.id, capa, x: d.x, y: d.y, w, r: 0 };
        const pos = trabajo.items.findIndex((x) => RANGO[x.capa] > RANGO[capa]); if (pos < 0) trabajo.items.push(it); else trabajo.items.splice(pos, 0, it);
        selId = p.id; if (!im.recorte) toast('Pulsa «Quitar fondo» para que se vea solo la prenda.');
      }
      persiste(); pintaSelector(); pintaBarra(); pintaPista(); redibuja();
    }

    /* Barra de la prenda elegida */
    const cambia = (fn) => { const it = itemSel(); if (!it) return; fn(it); persiste(); redibuja(); };
    function pintaPista() {
      const f = fotoAct(); const it = itemSel();
      pista.textContent = modoCal === 1 ? 'Toca la parte más alta de tu cabeza.' : modoCal === 2 ? 'Ahora toca la planta de tus pies.'
        : !trabajo.items.length ? 'Elige prendas abajo para superponerlas.' : it ? `${titulo(prendaPorId(it.prendaId) || {})}: arrastra, o con dos dedos escala y gira.` : 'Toca una prenda para moverla.';
      if (f && !f.cal && !modoCal && trabajo.items.length) pista.textContent += ' Calibra tu altura para ver la ropa a escala real.';
    }
    async function quitaFondo(p) {
      if (!p.fotos[0]) { toast('Esta prenda no tiene foto.', true); return; }
      const foto = await DB.blobFoto(p.fotos[0]); if (!foto) { toast('No encuentro la foto de la prenda.', true); return; }
      const rec = recorteDe(p); const pb = rec ? await DB.blobRecorte(p.id) : null;
      const r = await editaRecorte({ fotoBlob: foto, previo: pb ? { blob: pb, meta: rec } : null, titulo: 'Quitar el fondo · ' + titulo(p) });
      if (!r) return;
      await DB.guardaRecorteBin(p.id, r.blob); P().recortes[p.id] = { foto: p.fotos[0], v: Date.now(), ...r.meta }; DB.guardar(); prendaBmp.delete(p.id);
      imgs = await cargaItems(trabajo.items); pintaSelector(); pintaBarra(); redibuja(); toast('Recorte guardado');
    }
    function escalaReal(todas) {
      const f = fotoAct(); if (!f || !f.cal) { toast('Primero calibra: marca cabeza y pies en tu foto.', true); return; }
      const altura = P().medidas.altura; if (!(altura > 0)) { toast('Apunta tu altura en «Mis medidas» para poder escalar.', true); return; }
      const dy = Math.abs(f.cal.y1 - f.cal.y0); const asp = cuerpo.width / cuerpo.height; // W/H
      const its = todas ? trabajo.items : [itemSel()].filter(Boolean); let hechas = 0; const faltan = [];
      for (const it of its) {
        const p = prendaPorId(it.prendaId); const im = imgs.get(it.prendaId); const t = p && tamanoReal(p); if (!p || !im) continue;
        if (!t) { faltan.push(titulo(p)); continue; }
        if (!im.recorte) { faltan.push(titulo(p) + ' (quita el fondo)'); continue; }
        const aspI = im.bmp.width / im.bmp.height;
        it.w = t.alto ? (t.alto * dy / altura) / asp * aspI : (t.ancho * dy / altura) / asp; // w en fracción del ancho de la foto
        it.w = Math.max(.02, Math.min(3, it.w)); hechas++;
      }
      persiste(); redibuja();
      if (hechas) toast(hechas === 1 ? 'Prenda a escala real' : `${hechas} prendas a escala real`);
      if (faltan.length) pista.textContent = `No puedo escalar: ${faltan.join(', ')}. Apunta su largo o sisa a sisa en «¿Me vale?».`;
      else if (!its.length) pista.textContent = 'Elige una prenda para escalarla.';
    }
    function pintaBarra() {
      const it = itemSel(); const p = it && prendaPorId(it.prendaId);
      clear(barra);
      if (it && p) {
        barra.append(h('div', { class: 'pb__sel' }, h('b', null, titulo(p)), recorteDe(p) ? h('span', { class: 'chip chip--ok' }, 'Sin fondo') : h('span', { class: 'chip chip--warn' }, 'Con fondo')),
          h('div', { class: 'pb__botones' },
            h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'quitar-fondo', onClick: () => quitaFondo(p) }, recorteDe(p) ? 'Retocar recorte' : 'Quitar fondo'),
            h('button', { type: 'button', class: 'btn', 'data-accion': 'escala-real', onClick: () => escalaReal(false) }, 'A escala real'),
            h('button', { type: 'button', class: 'btn', 'data-accion': 'subir', onClick: () => { const i = trabajo.items.indexOf(it); if (i < trabajo.items.length - 1) { [trabajo.items[i], trabajo.items[i + 1]] = [trabajo.items[i + 1], trabajo.items[i]]; persiste(); redibuja(); } } }, 'Subir capa'),
            h('button', { type: 'button', class: 'btn', 'data-accion': 'bajar', onClick: () => { const i = trabajo.items.indexOf(it); if (i > 0) { [trabajo.items[i], trabajo.items[i - 1]] = [trabajo.items[i - 1], trabajo.items[i]]; persiste(); redibuja(); } } }, 'Bajar capa'),
            h('button', { type: 'button', class: 'btn', 'aria-label': 'Más pequeña', onClick: () => cambia((t) => { t.w = Math.max(.02, t.w / 1.06); }) }, '−'),
            h('button', { type: 'button', class: 'btn', 'aria-label': 'Más grande', onClick: () => cambia((t) => { t.w = Math.min(3, t.w * 1.06); }) }, '+'),
            h('button', { type: 'button', class: 'btn', 'aria-label': 'Girar a la izquierda', onClick: () => cambia((t) => { t.r -= .05; }) }, '↺'),
            h('button', { type: 'button', class: 'btn', 'aria-label': 'Girar a la derecha', onClick: () => cambia((t) => { t.r += .05; }) }, '↻'),
            h('button', { type: 'button', class: 'btn', 'data-accion': 'restablecer', onClick: () => cambia((t) => { const d = DEF[t.capa]; const im = imgs.get(t.prendaId); const asp = cuerpo ? cuerpo.height / cuerpo.width : 4 / 3; Object.assign(t, { x: d.x, y: d.y, r: 0, w: im ? Math.min(d.wmax, d.h * asp * im.bmp.width / im.bmp.height) : t.w }); }) }, 'Restablecer'),
            h('button', { type: 'button', class: 'btn btn--link', 'data-accion': 'quitar-prenda', onClick: () => { trabajo.items = trabajo.items.filter((x) => x !== it); selId = null; persiste(); pintaSelector(); pintaBarra(); pintaPista(); redibuja(); } }, 'Quitar')));
      }
      const f = fotoAct();
      barra.append(h('div', { class: 'pb__botones' },
        h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'guardar-look', disabled: !trabajo.items.length, onClick: guardaLook }, 'Guardar look'),
        h('button', { type: 'button', class: 'btn', 'data-accion': 'calibrar', onClick: () => { modoCal = 1; pintaBarra(); pintaPista(); redibuja(); } }, f && f.cal ? 'Recalibrar altura' : 'Calibrar altura'),
        trabajo.items.length > 1 ? h('button', { type: 'button', class: 'btn', 'data-accion': 'escala-todas', onClick: () => escalaReal(true) }, 'Todas a escala') : null,
        trabajo.items.length ? h('button', { type: 'button', class: 'btn', 'data-accion': 'vaciar', onClick: () => { trabajo.items = []; trabajo.lookId = ''; selId = null; persiste(); pintaSelector(); pintaBarra(); pintaPista(); redibuja(); } }, 'Vaciar') : null));
      if (modoCal) barra.append(h('button', { type: 'button', class: 'btn btn--soft', onClick: () => { modoCal = 0; pintaBarra(); pintaPista(); redibuja(); } }, 'Cancelar calibración'));
    }
    async function guardaLook() {
      if (!trabajo.items.length) return;
      const prev = P().looks.find((l) => l.id === trabajo.lookId);
      const inp = h('input', { class: 'input', type: 'text', maxlength: 60, autocomplete: 'off', placeholder: 'Ej. Domingo en la ciudad', 'aria-label': 'Nombre del look' }); inp.value = prev ? prev.nombre : '';
      const botones = [{ texto: 'Cancelar', valor: null }, ...(prev ? [{ texto: 'Guardar como nuevo', valor: 'nuevo' }] : []), { texto: prev ? 'Actualizar' : 'Guardar', valor: 'guardar', clase: 'btn--primary' }];
      const r = await dialogo({ titulo: prev ? 'Actualizar look' : 'Guardar look', cuerpo: h('div', null, h('p', null, 'Ponle un nombre para reconocerlo.'), inp), botones });
      if (!r) return;
      const nombre = inp.value.trim() || `Look ${P().looks.length + 1}`; const datos = { nombre, foto: P().fotoActiva, items: trabajo.items.map((i) => ({ ...i })) };
      if (r === 'guardar' && prev) Object.assign(prev, datos); else { const l = { id: 'l' + uid(), creado: Date.now(), ...datos }; P().looks.unshift(l); trabajo.lookId = l.id; }
      DB.guardar(); persiste(); toast('Look guardado');
    }

    /* Gestos */
    const ptrs = new Map(); let modo = null; // { tipo:'arrastre'|'tirador'|'pellizco', ... }
    const aNorm = (e) => { const r = lienzo.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, px: e.clientX - r.left, py: e.clientY - r.top, w: r.width, h: r.height }; };
    const local = (it, q) => { // punto (px) → coordenadas locales del item
      const im = imgs.get(it.prendaId); const g = geom(it, im, q.w, q.h); const dx = q.px - g.cx, dy = q.py - g.cy, c = Math.cos(-it.r), s = Math.sin(-it.r);
      return { u: dx * c - dy * s, v: dx * s + dy * c, g };
    };
    const opaco = (im, u, v, g) => { // con recorte, solo cuenta tocar la parte visible de la prenda
      if (!im.recorte) return true;
      if (!im.mask) { const c = document.createElement('canvas'); c.width = 96; c.height = Math.max(1, Math.round(96 * im.bmp.height / im.bmp.width)); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im.bmp, 0, 0, c.width, c.height); im.mask = { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data }; }
      const ix = Math.min(im.mask.w - 1, Math.max(0, Math.floor((u / g.dw + .5) * im.mask.w))), iy = Math.min(im.mask.h - 1, Math.max(0, Math.floor((v / g.dh + .5) * im.mask.h)));
      return im.mask.d[(iy * im.mask.w + ix) * 4 + 3] > 40;
    };
    const dentro = (it, q) => { const im = imgs.get(it.prendaId); if (!im) return false; const { u, v, g } = local(it, q); return Math.abs(u) <= g.dw / 2 && Math.abs(v) <= g.dh / 2 && opaco(im, u, v, g); };
    const enTirador = (it, q) => { if (!it || !imgs.get(it.prendaId)) return false; const { u, v, g } = local(it, q); return Math.hypot(u - g.dw / 2, v - g.dh / 2) <= 22; };
    const toca = (e) => {
      const q = aNorm(e);
      if (modoCal) {
        if (modoCal === 1) { calY0 = q.y; modoCal = 2; } else { const f = fotoAct(); f.cal = { y0: Math.min(calY0, q.y), y1: Math.max(calY0, q.y) }; modoCal = 0; DB.guardar(); toast('Altura calibrada'); }
        pintaBarra(); pintaPista(); redibuja(); return;
      }
    };
    lienzo.addEventListener('pointerdown', (e) => {
      if (modoCal) { e.preventDefault(); toca(e); return; }
      e.preventDefault(); try { lienzo.setPointerCapture(e.pointerId); } catch { /* puntero sintético */ }
      const q = aNorm(e); ptrs.set(e.pointerId, q);
      if (ptrs.size === 2 && itemSel()) {
        const [a, b] = [...ptrs.values()]; const it = itemSel();
        modo = { tipo: 'pellizco', d0: Math.hypot(a.px - b.px, a.py - b.py) || 1, a0: Math.atan2(b.py - a.py, b.px - a.px), w0: it.w, r0: it.r, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, x0: it.x, y0: it.y }; return;
      }
      if (ptrs.size > 1) return;
      const cur = itemSel();
      if (cur && enTirador(cur, q)) { const g = local(cur, q).g; modo = { tipo: 'tirador', d0: Math.hypot(q.px - g.cx, q.py - g.cy) || 1, a0: Math.atan2(q.py - g.cy, q.px - g.cx), w0: cur.w, r0: cur.r }; return; }
      let hit = cur && dentro(cur, q) ? cur : null;
      if (!hit) for (let i = trabajo.items.length - 1; i >= 0; i--) if (dentro(trabajo.items[i], q)) { hit = trabajo.items[i]; break; }
      const nuevo = hit ? hit.prendaId : null; if (nuevo !== selId) { selId = nuevo; pintaBarra(); pintaPista(); }
      modo = hit ? { tipo: 'arrastre', dx: hit.x - q.x, dy: hit.y - q.y, it: hit } : null; redibuja();
    });
    lienzo.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return; const q = aNorm(e); ptrs.set(e.pointerId, q); const it = itemSel(); if (!modo || !it) return; e.preventDefault();
      if (modo.tipo === 'arrastre') { it.x = modo.dx + q.x; it.y = modo.dy + q.y; }
      else if (modo.tipo === 'pellizco' && ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.px - b.px, a.py - b.py) || 1, an = Math.atan2(b.py - a.py, b.px - a.px);
        it.w = Math.max(.02, Math.min(3, modo.w0 * d / modo.d0)); it.r = modo.r0 + (an - modo.a0); it.x = modo.x0 + ((a.x + b.x) / 2 - modo.mx); it.y = modo.y0 + ((a.y + b.y) / 2 - modo.my);
      } else if (modo.tipo === 'tirador') {
        const g = local(it, q).g; const d = Math.hypot(q.px - g.cx, q.py - g.cy) || 1, an = Math.atan2(q.py - g.cy, q.px - g.cx);
        it.w = Math.max(.02, Math.min(3, modo.w0 * d / modo.d0)); it.r = modo.r0 + (an - modo.a0);
      }
      redibuja();
    });
    const suelta = (e) => {
      ptrs.delete(e.pointerId);
      if (ptrs.size === 1 && modo && modo.tipo === 'pellizco') { const it = itemSel(); const q = [...ptrs.values()][0]; modo = it ? { tipo: 'arrastre', dx: it.x - q.x, dy: it.y - q.y, it } : null; }
      else if (!ptrs.size) { if (modo) persiste(); modo = null; }
    };
    lienzo.addEventListener('pointerup', suelta); lienzo.addEventListener('pointercancel', suelta);
    lienzo.addEventListener('wheel', (e) => {
      const it = itemSel(); if (!it) return; e.preventDefault();
      if (e.shiftKey || e.altKey) it.r += e.deltaY * 0.002; else it.w = Math.max(.02, Math.min(3, it.w * Math.exp(-e.deltaY * 0.0015)));
      persiste(); redibuja();
    }, { passive: false });
    lienzo.addEventListener('keydown', (e) => {
      const it = itemSel(); if (!it) return; const paso = 0.01;
      const m = { ArrowLeft: () => (it.x -= paso), ArrowRight: () => (it.x += paso), ArrowUp: () => (it.y -= paso), ArrowDown: () => (it.y += paso), '+': () => (it.w *= 1.04), '-': () => (it.w /= 1.04), '[': () => (it.r -= .04), ']': () => (it.r += .04) }[e.key];
      if (m) { e.preventDefault(); m(); persiste(); redibuja(); }
    });

    raiz.append(vacioFoto, h('div', { class: 'card pb__fotos-card' }, h('h2', null, 'Mis fotos'), tira, entradaFoto, entradaCam),
      h('div', { class: 'pb__grid' }, h('div', { class: 'pb__izq' }, escenario, pista, barra), h('div', { class: 'pb__der' }, h('div', { class: 'card' }, h('h2', null, 'Tus prendas'), h('p', { class: 'hint' }, 'Toca una para ponértela encima de la foto; otra vez para quitarla.'), selector))),
      h('p', { class: 'hint pb__aviso' }, AVISO));
    const refresca = async () => { pintaSelector(); await pintaFotos(); await cargaTodo(); };
    raiz.refresca = refresca; refresca();
    raiz.abreLook = async (look) => { P().fotoActiva = look.foto; trabajo.items = look.items.map((i) => ({ ...i })); trabajo.lookId = look.id; selId = null; DB.guardar(); persiste(); await refresca(); };
    return raiz;
  }

  /* ---------------- Vista: Looks y comparador ---------------- */
  function vistaLooks(irAMontaje) {
    const raiz = h('div', { class: 'pl' }); const elegidos = [];
    const lista = h('div', { class: 'pl__lista' }); const cmpBtn = h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'comparar', disabled: true }, 'Comparar'); const cmp = h('div', { class: 'pl__cmp', hidden: true });
    const vacio = h('p', { class: 'vacio' }, 'Aún no tienes looks. Monta uno en «Montaje» y guárdalo.');
    async function pinta() {
      clear(lista); vacio.hidden = P().looks.length > 0; elegidos.splice(0, elegidos.length, ...elegidos.filter((id) => P().looks.some((l) => l.id === id)));
      cmpBtn.disabled = elegidos.length !== 2; cmpBtn.textContent = elegidos.length === 2 ? 'Comparar los 2' : `Comparar (${elegidos.length}/2)`;
      for (const l of P().looks) {
        const caja = h('div', { class: 'pl__img' });
        renderLook(l, 260).then((c) => { c.setAttribute('role', 'img'); c.setAttribute('aria-label', l.nombre); caja.append(c); }).catch(() => {});
        const on = elegidos.includes(l.id);
        lista.append(h('div', { class: 'pl__look', 'data-look': l.id }, caja, h('h3', null, l.nombre),
          h('div', { class: 'pl__acc' },
            h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'abrir-look', onClick: async () => { await montaje.abreLook(l); irAMontaje(); } }, 'Abrir'),
            h('button', { type: 'button', class: 'btn' + (on ? ' btn--primary' : ''), 'data-accion': 'elegir-look', 'aria-pressed': String(on), onClick: () => { const i = elegidos.indexOf(l.id); if (i >= 0) elegidos.splice(i, 1); else { if (elegidos.length === 2) elegidos.shift(); elegidos.push(l.id); } pinta(); } }, on ? 'Elegido' : 'Comparar'),
            h('button', { type: 'button', class: 'btn btn--link', 'data-accion': 'borrar-look', onClick: async () => { if (!(await confirmar('¿Borrar este look?', `Se borrará «${l.nombre}». No se puede deshacer.`, 'Borrar', true))) return; P().looks = P().looks.filter((x) => x.id !== l.id); if (trabajo.lookId === l.id) { trabajo.lookId = ''; persiste(); } DB.guardar(); pinta(); toast('Look borrado'); } }, 'Borrar'))));
      }
    }
    cmpBtn.addEventListener('click', async () => {
      const ls = elegidos.map((id) => P().looks.find((l) => l.id === id)).filter(Boolean); if (ls.length !== 2) return;
      clear(cmp); cmp.hidden = false; lista.hidden = true; cmpBtn.hidden = true;
      const cols = await Promise.all(ls.map(async (l) => { const c = await renderLook(l, 560); c.className = 'pl__cmp-img'; return h('figure', { class: 'pl__col' }, c, h('figcaption', null, l.nombre)); }));
      cmp.append(h('div', { class: 'pl__cols' }, cols), h('button', { type: 'button', class: 'btn', 'data-accion': 'cerrar-comparar', onClick: () => { cmp.hidden = true; lista.hidden = false; cmpBtn.hidden = false; } }, 'Volver a mis looks'));
    });
    raiz.append(h('div', { class: 'row' }, cmpBtn), vacio, lista, cmp); raiz.refresca = pinta; pinta(); return raiz;
  }

  /* ---------------- Vista: ¿Me vale? ---------------- */
  function vistaMeVale() {
    const raiz = h('div', { class: 'pm' });
    const num = (valor, onInput, extra = {}) => { const el = h('input', { class: 'input', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '—', ...extra }); el.value = coma(valor); el.addEventListener('input', () => onInput(parseNum(el.value))); return el; };
    const campo = (l, el) => h('label', { class: 'field' }, h('span', { class: 'field__label' }, l), el);

    /* Mis medidas */
    const medCard = h('div', { class: 'card' }); const medFecha = h('p', { class: 'hint' });
    const pintaMed = () => {
      const vacias = !MEDIDAS_CUERPO.some(([k]) => P().medidas[k] != null);
      medFecha.textContent = vacias ? 'Rellena tus medidas (cm; el peso en kg) para que pueda comparar prendas con tu cuerpo. Se guardan solo en tu móvil.' : `Medidas${P().medidas.fecha ? ' del ' + fecha(P().medidas.fecha) : ''} (cm; el peso en kg). Se guardan solo en tu móvil.`;
    };
    medCard.append(h('h2', null, 'Mis medidas'), medFecha, h('div', { class: 'pm__cuerpo' }, MEDIDAS_CUERPO.map(([k, l]) => campo(l, num(P().medidas[k], (v) => { if (v == null) return; P().medidas[k] = v; P().medidas.fecha = todayISO(); DB.guardar(); pintaMed(); calcula(); }, { 'data-medida': k })))));
    pintaMed();

    /* Referencias */
    const refCard = h('div', { class: 'card' }); const selP = h('select', { class: 'select', 'aria-label': 'Prenda del armario' });
    async function editaPlano(p) {
      const campos = camposDe(p.tipo).filter(([k]) => !k.startsWith('contorno')); if (!campos.length) { toast('De este tipo de prenda no guardo medidas.', true); return; }
      const v = { ...p.plano }; const chk = h('input', { type: 'checkbox', id: 'chk-ref', style: 'width:24px;height:24px' }); chk.checked = p.referencia;
      const cuerpo = h('div', null, h('p', { class: 'hint' }, 'Medidas en plano, con la prenda tendida y en centímetros.'),
        h('div', { class: 'pm__cuerpo' }, campos.map(([k, l]) => campo(l, num(v[k], (n) => { v[k] = n; }, { 'data-plano': k })))),
        h('label', { class: 'pm__chk' }, chk, h('span', null, 'Me queda bien: úsala de referencia')));
      const r = await dialogo({ titulo: titulo(p), cuerpo, botones: [{ texto: 'Cancelar', valor: false }, { texto: 'Guardar', valor: true, clase: 'btn--primary' }] });
      if (!r) return; p.plano = { ...planoVacio(), ...v }; p.referencia = chk.checked; DB.guardar(); ctx.refresca();
    }
    async function creaReferencia() {
      const tipo = h('select', { class: 'select', 'aria-label': 'Tipo' }, TIPOS_ME_VALE.map((t) => h('option', { value: t }, cap(t)))); const nombre = h('input', { class: 'input', type: 'text', placeholder: 'Marca y modelo (opcional)', autocomplete: 'off', 'aria-label': 'Nombre' });
      const r = await dialogo({ titulo: 'Nueva prenda de referencia', cuerpo: h('div', null, h('p', { class: 'hint' }, 'Se añade a tu armario; luego puedes ponerle foto.'), campo('Tipo', h('span', { class: 'selwrap' }, tipo)), campo('Nombre', nombre)), botones: [{ texto: 'Cancelar', valor: false }, { texto: 'Crear', valor: true, clase: 'btn--primary' }] });
      if (!r) return; const p = prendaVacia({ tipo: tipo.value, modelo: nombre.value.trim(), referencia: true, talla: (DB.talla(tipo.value) || {}).valor || '' }); estado.prendas.push(p); DB.guardar(); ctx.refresca(); editaPlano(p);
    }
    const resumenPlano = (p) => PLANO_ETQ.filter(([k]) => p.plano[k] != null).map(([k, l]) => `${l} ${coma(p.plano[k])}`).join(' · ') || 'Sin medidas todavía';
    const PLANO_ETQ = [['sisa', 'sisa'], ['largo', 'largo'], ['hombros', 'hombros'], ['manga', 'manga'], ['cintura', 'cintura'], ['tiro', 'tiro'], ['entrepierna', 'entrep.'], ['bajo', 'bajo']];
    function pintaRefs() {
      const refs = estado.prendas.filter((p) => p.referencia); const posibles = estado.prendas.filter((p) => grupoDe(p.tipo));
      clear(selP).append(h('option', { value: '' }, 'Elige una prenda…'), ...posibles.map((p) => h('option', { value: p.id }, titulo(p) + (p.talla ? ' · ' + p.talla : ''))));
      clear(refCard).append(h('h2', null, 'Mis prendas de referencia'), h('p', { class: 'hint' }, 'Las que te quedan bien. Apunta sus medidas en plano y comparo lo nuevo con ellas.'),
        refs.length ? h('div', { class: 'list' }, refs.map((p) => h('div', { class: 'item', 'data-ref': p.id }, miniatura(p, 'thumb'), h('div', { class: 'item__main' }, h('span', { class: 'item__t' }, titulo(p)), h('span', { class: 'item__s' }, [cap(p.tipo), p.talla && 'talla ' + p.talla].filter(Boolean).join(' · ')), h('span', { class: 'item__s' }, resumenPlano(p)),
          h('span', { class: 'item__a' }, h('button', { type: 'button', class: 'btn btn--soft', onClick: () => editaPlano(p) }, 'Medidas'), h('button', { type: 'button', class: 'btn', onClick: () => { p.referencia = false; DB.guardar(); ctx.refresca(); } }, 'Quitar')))))) : h('p', { class: 'vacio' }, 'Todavía no tienes ninguna.'),
        h('div', { class: 'row', style: 'margin-top:10px' }, h('span', { class: 'selwrap grow' }, selP), h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'apuntar-medidas', onClick: () => { const p = prendaPorId(selP.value); if (!p) { toast('Elige primero una prenda.', true); return; } editaPlano(p); } }, 'Apuntar medidas')),
        h('button', { type: 'button', class: 'btn', style: 'margin-top:8px', 'data-accion': 'crear-referencia', onClick: creaReferencia }, $svg('mas1'), 'Crear una prenda de referencia'));
    }

    /* Comprobar */
    const cand = { tipo: 'chaqueta', nombre: '', plano: planoVacio(), contornoPecho: null, contornoCintura: null, refId: '' };
    const formBox = h('div', { class: 'pm__cuerpo' }); const resBox = h('div', { class: 'pm__res', 'data-resultado-me-vale': '', 'aria-live': 'polite' }); const refSel = h('select', { class: 'select', 'aria-label': 'Comparar con' });
    let ultimo = null;
    const tipoSel = h('select', { class: 'select', 'aria-label': 'Tipo de prenda', 'data-campo': 'tipo' }, TIPOS_ME_VALE.map((t) => h('option', { value: t }, cap(t)))); tipoSel.value = cand.tipo;
    const nombreIn = h('input', { class: 'input', type: 'text', placeholder: 'Ej. Chaqueta Carhartt (Vinted)', autocomplete: 'off', 'aria-label': 'Nombre' }); nombreIn.addEventListener('input', () => { cand.nombre = nombreIn.value; });
    function pintaForm() {
      clear(formBox).append(...camposDe(cand.tipo).map(([k, l]) => campo(l, num(k.startsWith('contorno') ? cand[k] : cand.plano[k], (v) => { if (k.startsWith('contorno')) cand[k] = v; else cand.plano[k] = v; calcula(); }, { 'data-medida-nueva': k }))));
      const g = grupoDe(cand.tipo); const refs = estado.prendas.filter((p) => p.referencia && grupoDe(p.tipo) === g);
      clear(refSel).append(h('option', { value: '' }, 'La más parecida (automático)'), ...refs.map((p) => h('option', { value: p.id }, titulo(p)))); refSel.value = refs.some((p) => p.id === cand.refId) ? cand.refId : '';
    }
    tipoSel.addEventListener('change', () => { cand.tipo = tipoSel.value; pintaForm(); calcula(); });
    refSel.addEventListener('change', () => { cand.refId = refSel.value; calcula(); });
    const COL = { ok: 'ok', justa: 'warn', holgada: 'azul', dudosa: 'warn', sin: 'gris' };
    const ICO_V = { ok: '✓', justa: '↔', holgada: '⤢', dudosa: '?', sin: '…' };
    const pct = (g) => { const span = g.b - g.a || 1, ini = g.a - span, fin = g.b + span; return Math.max(2, Math.min(98, ((g.v - ini) / (fin - ini)) * 100)); };
    function calcula() {
      const ref = (cand.refId && prendaPorId(cand.refId)) || buscaReferencia(estado.prendas, cand.tipo, grupoDe(cand.tipo) === 'pantalon' ? (cand.contornoCintura ?? (cand.plano.cintura ? cand.plano.cintura * 2 : null)) : (cand.contornoPecho ?? (cand.plano.sisa ? cand.plano.sisa * 2 : null)));
      const r = compara(cand, P().medidas, ref); ultimo = { r, ref };
      clear(resBox);
      if (r.nivel === 'sin' && !r.filas.length) { resBox.append(h('div', { class: 'callout' }, r.veredicto + '. ' + r.motivo)); return; }
      resBox.append(h('div', { class: 'pm__veredicto pm__v--' + COL[r.nivel], 'data-nivel': r.nivel },
        h('div', { class: 'pm__anillo', 'aria-hidden': 'true' }, ICO_V[r.nivel]), h('div', null, h('h3', null, r.veredicto), h('p', null, r.motivo))),
        h('p', { class: 'hint' }, ref ? `Comparo con tu referencia: ${tituloRef(ref)}.` : 'No tienes referencia de este tipo: comparo solo con tu cuerpo.'),
        h('div', { class: 'pm__filas' }, r.filas.map((f) => h('div', { class: 'pm__fila', 'data-medida-res': f.id, 'data-estado': f.estado == null ? 'sin' : f.estado },
          h('div', { class: 'pm__fila-cab' }, h('b', null, f.nombre, h('small', null, ' ' + (f.unidad === 'contorno' ? 'contorno ' : '') + fmt(f.valor) + ' cm')), h('span', { class: 'chip pm__chip' + (f.estado == null ? '' : f.estado === 0 ? ' chip--ok' : ' chip--warn') }, f.etiqueta)),
          f.gauge ? h('div', { class: 'pm__gauge', role: 'img', 'aria-label': f.etiqueta }, h('i', { class: 'z1' }), h('i', { class: 'z2' }), h('i', { class: 'z3' }), h('span', { class: 'pm__marca', style: `left:${pct(f.gauge)}%` })) : null,
          h('p', { class: 'hint' }, f.detalle)))),
        h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'guardar-comprobacion', onClick: guardaComprobacion }, 'Guardar comprobación')));
    }
    function guardaComprobacion() {
      if (!ultimo) return; const { r, ref } = ultimo;
      P().comprobaciones.unshift({ id: 'k' + uid(), fecha: todayISO(), nombre: cand.nombre.trim() || cap(cand.tipo), tipo: cand.tipo, medidas: { ...planoVacio(), ...cand.plano }, contornoPecho: cand.contornoPecho, contornoCintura: cand.contornoCintura, veredicto: r.veredicto, motivo: r.motivo, referencia: ref ? tituloRef(ref) : '' });
      DB.guardar(); pintaGuardadas(); toast('Comprobación guardada');
    }
    const guardBox = h('div', { class: 'card' });
    function pintaGuardadas() {
      const L = P().comprobaciones; guardBox.hidden = !L.length; if (!L.length) return;
      clear(guardBox).append(h('h2', null, 'Comprobaciones guardadas'), h('div', { class: 'list' }, L.map((c) => h('div', { class: 'item item--col', 'data-comprobacion': c.id },
        h('span', { class: 'item__t' }, c.nombre), h('span', { class: 'item__s' }, `${fecha(c.fecha)} · ${c.veredicto}`), h('span', { class: 'item__s' }, c.motivo),
        h('div', { class: 'item__a' },
          h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'a-quiero', onClick: () => { const d = deseoVacio({ tipo: c.tipo, notas: `¿Me vale?: ${c.veredicto}. ${c.motivo}` }); d.modelo = c.nombre; estado.deseos.push(d); DB.guardar(); ctx.refresca(); toast('Apuntada en Quiero'); } }, 'Apuntar en Quiero'),
          h('button', { type: 'button', class: 'btn btn--link', onClick: async () => { if (await confirmar('¿Borrar la comprobación?', c.nombre, 'Borrar', true)) { P().comprobaciones = P().comprobaciones.filter((x) => x.id !== c.id); DB.guardar(); pintaGuardadas(); } } }, 'Borrar'))))));
    }
    const nuevaCard = h('div', { class: 'card' }, h('h2', null, 'Comprobar una prenda'), h('p', { class: 'hint' }, 'Mete las medidas del anuncio (en plano) o las de la tabla de tallas de la marca (contorno).'),
      campo('Tipo', h('span', { class: 'selwrap' }, tipoSel)), campo('Nombre (opcional)', nombreIn), formBox, campo('Comparar con', h('span', { class: 'selwrap' }, refSel)), resBox);
    raiz.append(nuevaCard, guardBox, refCard, medCard);
    raiz.refresca = () => { pintaRefs(); pintaForm(); calcula(); pintaGuardadas(); };
    raiz.refresca(); return raiz;
  }

  /* ---------------- Montaje de la pestaña ---------------- */
  const montaje = vistaMontaje(); const looks = vistaLooks(() => muestra('montaje')); const meVale = vistaMeVale();
  const vistas = { montaje, looks, mevale: meVale };
  const SUBS = [['montaje', 'Montaje'], ['looks', 'Looks'], ['mevale', '¿Me vale?']];
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Sección del probador' }, SUBS.map(([v, t]) => h('button', { type: 'button', 'data-sub': v, onClick: () => muestra(v) }, t)));
  function muestra(v) {
    sub = v; for (const [k, el] of Object.entries(vistas)) el.hidden = k !== v;
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sub === v)));
    if (v === 'looks') looks.refresca(); if (v === 'montaje') montaje.refresca(); if (v === 'mevale') meVale.refresca();
  }
  cont.append(h('h1', null, 'Probador'), h('p', { class: 'sub' }, 'Pruébate tu ropa en tu foto y comprueba si una prenda te vale.'), seg, montaje, looks, meVale);
  muestra('montaje');
  registra(() => { if (sub === 'montaje') montaje.refresca(); if (sub === 'mevale') meVale.refresca(); if (sub === 'looks') looks.refresca(); });
  cont.alMostrar = () => muestra(sub);
  return cont;
}
