/* Pestaña Más: tallas, IA, búsqueda en la web, copia de seguridad, Quiero, estadísticas, apps hermanas y privacidad. */
import { h, clear, eur, fecha, plural, parseNum, todayISO, cap, toast, dialogo, confirmar, norm } from './util.js';
import * as DB from './db.js';
import { estado, deseoVacio, prendaVacia } from './db.js';
import { exportar, analizar, aplicar, nombreCopia } from './backup.js';
import { $svg, titulo, campo, segmento, plegable, abrePanel, cierraPanel, sesionActual, sucia, refrescos, refresca } from './ui.js';
import { abrePrenda } from './ficha.js';
import { buscaParecidas } from './buscar.js';
import { PROVEEDORES, provInfo, cargarModelos, probar, ErrorIA, modeloActual } from './ia.js';
import { disponible, servidor } from './web.js';
import { categoriaDe } from './reglas.js';

const APPS = [['Mi entrenador', 'https://prodesin.github.io/mi-entrenador/'], ['Mi menú', 'https://prodesin.github.io/mi-menu/'], ['Mi plato', 'https://prodesin.github.io/mi-plato/'], ['Mi salud', 'https://prodesin.github.io/mi-salud/'], ['Mi tensión', 'https://prodesin.github.io/mi-tension/']];

/* ---- Quiero (lista de deseos) ---- */
async function abreDeseo(deseo) {
  const existe = estado.deseos.some((w) => w.id === deseo.id);
  const d = JSON.parse(JSON.stringify(deseo));
  const enl = (k, attrs = {}) => { const el = h('input', { class: 'input', type: 'text', autocomplete: 'off', ...attrs }); el.value = d[k] ?? ''; el.addEventListener('input', () => { d[k] = el.value; sucia(); }); return el; };
  const precio = h('input', { class: 'input', type: 'text', inputmode: 'decimal', placeholder: '0,00' }); precio.value = d.precio == null ? '' : String(d.precio).replace('.', ',');
  precio.addEventListener('input', () => { d.precio = parseNum(precio.value); sucia(); });
  const notas = h('textarea', { class: 'area', rows: 3 }); notas.value = d.notas; notas.addEventListener('input', () => { d.notas = notas.value; sucia(); });
  const res = h('div', { style: 'margin-top:10px' });
  const comprueba = () => {
    clear(res); const q = [d.tipo, d.marca, d.modelo, d.color].filter(Boolean).join(' '); if (!norm(q)) return;
    const r = buscaParecidas(estado.prendas, q);
    res.append(h('div', { class: 'callout ' + (r.hay ? 'callout--warn' : 'callout--ok'), role: 'status', 'data-resultado': r.hay ? 'si' : 'no' }, r.mensaje));
  };
  const prio = segmento([[3, 'Alta'], [2, 'Media'], [1, 'Baja']], d.prioridad, (v) => { d.prioridad = Number(v); sucia(); }, 'Prioridad');
  const cuerpo = h('div', { class: 'ficha' },
    h('div', { class: 'fields2' }, campo('Tipo', enl('tipo', { list: 'dl-tipo', placeholder: 'Pantalón…' })), campo('Marca', enl('marca', { list: 'dl-marca' }))),
    campo('Modelo', enl('modelo')), h('div', { class: 'fields2' }, campo('Talla', enl('talla')), campo('Color', enl('color', { list: 'dl-color' }))),
    h('button', { type: 'button', class: 'btn btn--soft btn--block', 'data-accion': 'lo-tengo', onClick: comprueba }, $svg('lupa'), '¿Ya tengo algo así?'), res,
    h('div', { class: 'fields2' }, campo('Precio objetivo (€)', precio), campo('Tienda', enl('tienda', { list: 'dl-tienda' }))),
    campo('Enlace', enl('enlace', { type: 'url', inputmode: 'url', placeholder: 'https://…', autocapitalize: 'none' })), campo('Notas', notas), campo('Prioridad', prio));
  const guarda = async () => {
    if (!(d.tipo || d.marca || d.modelo).trim()) { toast('Pon al menos el tipo, la marca o el modelo.', true); return; }
    const i = estado.deseos.findIndex((w) => w.id === d.id); if (i >= 0) estado.deseos[i] = d; else estado.deseos.push(d);
    DB.guardar(); refresca(); sesionActual().dirty = false; await cierraPanel(true); toast('Guardado en Quiero');
  };
  const comprado = () => { sesionActual().dirty = false; abrePrenda(prendaVacia({ tipo: d.tipo, marca: d.marca, modelo: d.modelo, talla: d.talla, color: d.color, precio: d.precio, tienda: d.tienda, notas: d.notas, fecha: todayISO() }), { quitaDeseo: deseo.id, sucia: true }); };
  const borra = async () => { if (!(await confirmar('¿Quitar de Quiero?', 'Se borrará de tu lista.', 'Quitar', true))) return; estado.deseos = estado.deseos.filter((w) => w.id !== deseo.id); DB.guardar(); refresca(); await cierraPanel(true); };
  await abrePanel('deseo', existe ? 'Quiero: ' + titulo(deseo) : 'Nuevo deseo', cuerpo, [
    h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'guardar', onClick: guarda }, 'Guardar'), h('button', { type: 'button', class: 'btn', onClick: () => cierraPanel() }, 'Cancelar'),
    existe ? h('button', { type: 'button', class: 'btn btn--soft', onClick: comprado }, 'Lo he comprado') : null, existe ? h('button', { type: 'button', class: 'btn btn--link', onClick: borra }, 'Borrar') : null]);
}

export function tabMas() {
  const cont = h('section', { class: 'tab', id: 'tab-mas', role: 'tabpanel', 'aria-label': 'Más', hidden: true });
  const tallas = h('div', { class: 'card' }), stats = h('div', { class: 'card' }), quiero = h('div', { class: 'card' });

  /* Tallas */
  function pintaTallas() {
    const rows = estado.tallas.map((t) => {
      const val = h('input', { class: 'input', type: 'text', value: t.valor, autocomplete: 'off', 'aria-label': 'Talla de ' + t.nombre });
      const nom = h('input', { class: 'input', type: 'text', value: t.nombre, autocomplete: 'off', 'aria-label': 'Nombre' });
      const cambia = () => { t.nombre = nom.value; t.valor = val.value.trim(); DB.guardar(); };
      [val, nom].forEach((e) => e.addEventListener('change', cambia));
      return h('div', { class: 'talla2' }, nom, val, h('button', { type: 'button', class: 'btn btn--link', 'aria-label': 'Quitar ' + t.nombre, onClick: async () => { if (await confirmar('¿Quitar esta talla?', t.nombre, 'Quitar', true)) { estado.tallas = estado.tallas.filter((x) => x !== t); DB.guardar(); pintaTallas(); } } }, $svg('cerrar')));
    });
    clear(tallas).append(h('h2', null, 'Mis tallas'), ...rows, h('button', { type: 'button', class: 'btn btn--soft', style: 'margin-top:8px', onClick: () => { estado.tallas.push({ id: 't' + Date.now().toString(36), nombre: 'Camisetas', valor: '', nota: '', tipos: [] }); DB.guardar(); pintaTallas(); } }, $svg('mas1'), 'Añadir talla'));
  }

  /* IA */
  const ia = h('div', { class: 'card', 'data-zona': 'ia' });
  function pintaIA() {
    const A = estado.ajustes.ia; const prov = A.proveedor; const info = provInfo(prov);
    const usar = h('input', { type: 'checkbox', id: 'ia-usar', checked: A.usar, 'data-accion': 'ia-usar' });
    usar.checked = A.usar; usar.addEventListener('change', () => { A.usar = usar.checked; DB.guardar(); refresca(); pintaIA(); });
    const seg = segmento(PROVEEDORES.map((p) => [p.id, p.id === 'anthropic' ? 'Claude' : 'Gemini']), prov, (v) => { A.proveedor = v; DB.guardar(); pintaIA(); }, 'Proveedor');
    const clave = h('input', { class: 'input', type: 'password', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'Tu clave de API', value: DB.claveIA(prov), 'aria-label': 'Clave de API', 'data-accion': 'ia-clave' });
    clave.addEventListener('change', () => { DB.poneClaveIA(prov, clave.value); refresca(); });
    const modelos = h('select', { class: 'select', 'aria-label': 'Modelo' }, h('option', { value: modeloActual(prov) }, modeloActual(prov)));
    modelos.addEventListener('change', () => { A.modelos[prov] = modelos.value; DB.guardar(); });
    const msg = h('p', { class: 'hint', role: 'status' });
    const cargaM = async () => {
      DB.poneClaveIA(prov, clave.value); msg.textContent = 'Cargando modelos…';
      try { const ids = await cargarModelos(prov, DB.claveIA(prov)); const act = modeloActual(prov); const L = [...new Set([act, ...ids])]; clear(modelos).append(...L.map((m) => h('option', { value: m }, m))); modelos.value = act; msg.textContent = `${ids.length} modelos disponibles.`; }
      catch (e) { msg.textContent = e instanceof ErrorIA ? e.message : 'No he podido cargar los modelos.'; }
    };
    const prueba = async () => { DB.poneClaveIA(prov, clave.value); msg.textContent = 'Probando…'; try { await probar(); msg.textContent = 'Funciona.'; } catch (e) { msg.textContent = e instanceof ErrorIA ? e.message : 'No ha funcionado.'; } };
    clear(ia).append(h('h2', null, 'Inteligencia artificial'),
      h('label', { class: 'switch' }, usar, h('span', null, 'Usar IA (opcional)')),
      h('p', { class: 'hint' }, 'Sin IA todo funciona con reglas. Con IA se envía a tu proveedor la miniatura de cada prenda nueva y, para conjuntos, solo tipo, color y temporada.'),
      A.usar ? [seg, h('p', { class: 'hint' }, [h('a', { href: info.claveUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Consigue tu clave'), ' · se guarda solo en este dispositivo']), campo('Clave de API', clave), campo('Modelo', h('span', { class: 'selwrap' }, modelos)),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onClick: cargaM }, 'Cargar modelos'), h('button', { type: 'button', class: 'btn btn--soft', onClick: prueba }, 'Probar')), msg] : null);
  }

  /* Servidor casero */
  const web = h('div', { class: 'card', 'data-zona': 'servidor' });
  function pintaWeb() {
    const url = h('input', { class: 'input', type: 'url', inputmode: 'url', autocapitalize: 'none', autocomplete: 'off', value: estado.ajustes.servidor, 'aria-label': 'Dirección del servidor', 'data-accion': 'servidor-url' });
    const msg = h('p', { class: 'hint', role: 'status' });
    url.addEventListener('change', () => { const v = url.value.trim().replace(/\/+$/, ''); if (/^https?:\/\/[^\s]+$/i.test(v)) { estado.ajustes.servidor = v; DB.guardar(); msg.textContent = 'Guardada.'; } else { url.value = estado.ajustes.servidor; msg.textContent = 'La dirección no es válida.'; } });
    clear(web).append(h('h2', null, 'Búsqueda en la web'),
      h('p', { class: 'hint' }, 'La búsqueda pasa por tu servidor de casa; solo se envía el texto que escribes.'), campo('Servidor', url),
      h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { type: 'button', class: 'btn', 'data-accion': 'probar-servidor', onClick: async () => { msg.textContent = 'Probando…'; msg.textContent = (await disponible()) ? 'Conectado.' : 'Conecta Tailscale para buscar en la web'; } }, 'Probar'),
        h('button', { type: 'button', class: 'btn btn--link', onClick: () => { estado.ajustes.servidor = DB.SERVIDOR_DEF; DB.guardar(); pintaWeb(); } }, 'Valor por defecto')), msg);
  }

  /* Quiero */
  const PR = { 3: ['Alta', 'chip--warn'], 2: ['Media', 'chip--accent'], 1: ['Baja', ''] };
  function pintaQuiero() {
    const L = [...estado.deseos].sort((a, b) => b.prioridad - a.prioridad || b.creado - a.creado);
    clear(quiero).append(h('h2', null, 'Quiero', h('small', { class: 'mut' }, ` ${L.length || ''}`)),
      L.length ? h('div', { class: 'list2' }, L.map((w) => h('button', { type: 'button', class: 'fila', 'data-id': w.id, onClick: () => abreDeseo(w) }, h('span', null, h('b', null, titulo(w)), h('small', null, [cap(w.tipo), w.color, w.precio != null && eur(w.precio)].filter(Boolean).join(' · '))), h('span', { class: 'chip ' + PR[w.prioridad][1] }, PR[w.prioridad][0])))) : null,
      h('button', { type: 'button', class: 'btn btn--soft', 'data-accion': 'nuevo-deseo', style: 'margin-top:8px', onClick: () => abreDeseo(deseoVacio()) }, $svg('mas1'), 'Añadir'));
  }

  /* Estadísticas mínimas */
  function pintaStats() {
    const P = estado.prendas.filter((p) => p.estado !== 'vendida' && !p.referencia);
    const dias = Object.keys(estado.calendario).length;
    clear(stats).append(h('h2', null, 'En números'), h('div', { class: 'metrics' },
      h('div', { class: 'metric' }, h('div', { class: 'metric__v' }, String(P.length)), h('div', { class: 'metric__l' }, 'Prendas')),
      h('div', { class: 'metric' }, h('div', { class: 'metric__v' }, String(estado.conjuntos.length)), h('div', { class: 'metric__l' }, 'Conjuntos')),
      h('div', { class: 'metric' }, h('div', { class: 'metric__v' }, String(dias)), h('div', { class: 'metric__l' }, 'Días apuntados'))));
  }

  /* Copia de seguridad */
  const msg = h('p', { class: 'hint', role: 'status', 'data-zona': 'msg-copia' }); const fin = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, id: 'file-import', 'aria-hidden': 'true' });
  const descarga = async () => {
    try {
      const blob = await exportar(); const name = nombreCopia();
      const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      msg.textContent = `Copia guardada: ${name} (${(blob.size / 1048576).toFixed(1).replace('.', ',')} MB).`;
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
      const modo = await dialogo({ titulo: 'Importar copia', cuerpo: h('div', null, h('p', null, `${c.fecha ? 'Del ' + fecha(c.fecha.slice(0, 10)) + ': ' : ''}${plural(c.prendas.length, 'prenda', 'prendas')}, ${plural(c.fotos.length, 'foto', 'fotos')}${c.conjuntos.length ? ` y ${plural(c.conjuntos.length, 'conjunto', 'conjuntos')}` : ''}.`),
        h('p', { class: 'hint' }, `Fusionar añade las ${nuevas} prendas que no tienes. Reemplazar borra lo de ahora y deja solo la copia.`)),
        botones: [{ texto: 'Cancelar', valor: null }, { texto: 'Fusionar', valor: 'fusionar', clase: 'btn--soft' }, { texto: 'Reemplazar', valor: 'reemplazar', clase: 'btn--danger' }] });
      if (!modo) return;
      await cierraPanel(true); await aplicar(c, modo); await DB.precargaMinis(); await DB.precargaLimpias(); refresca();
      msg.textContent = modo === 'fusionar' ? `Fusionada: ${nuevas} prendas nuevas.` : `Copia importada: ${plural(c.prendas.length, 'prenda', 'prendas')}.`; toast('Copia importada');
    } catch (e) { msg.textContent = e.message || 'No se ha podido importar.'; toast(e.message || 'No se ha podido importar.', true); }
  });
  const copia = h('div', { class: 'card' }, h('h2', null, 'Copia de seguridad'),
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'exportar', onClick: descarga }, 'Exportar'),
      navigator.canShare ? h('button', { type: 'button', class: 'btn', onClick: comparte }, 'Compartir') : null,
      h('button', { type: 'button', class: 'btn', 'data-accion': 'importar', onClick: () => fin.click() }, 'Importar')), msg, fin);
  const apps = h('div', { class: 'card' }, h('h2', null, 'Apps hermanas'), APPS.map(([n, u]) => h('a', { class: 'link-row', href: u, target: '_blank', rel: 'noopener' }, h('span', null, n), h('i', { 'aria-hidden': 'true' }, '›'))));
  const priv = h('div', { class: 'card' }, h('h2', null, 'Privacidad'),
    h('p', { class: 'hint' }, 'Tus prendas y fotos se quedan en este dispositivo. Sin cuentas ni analítica. Solo salen el texto de la búsqueda (a tu servidor) y, si activas la IA, lo que se indica arriba. Versión: mi-armario-v3.'));
  cont.append(h('div', { class: 'cab' }, h('h1', null, 'Más')), h('div', { class: 'mas' }, stats, quiero, tallas, ia, web, copia, apps, priv));
  pintaTallas(); pintaIA(); pintaWeb();
  refrescos.push(pintaStats, pintaQuiero, () => { if (!document.activeElement || !ia.contains(document.activeElement)) pintaIA(); });
  return cont;
}
void categoriaDe; void servidor;
