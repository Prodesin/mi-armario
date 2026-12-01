/* Quitar el fondo de una prenda, todo en el dispositivo.
 *  1) «Tocar la prenda»: segmentación interactiva de MediaPipe (modelo «magic touch» local, carga perezosa desde /vendor/mediapipe).
 *  2) «Por color»: flood fill desde los bordes con tolerancia ajustable (no necesita nada cargado; es la alternativa si el modelo no carga).
 *  3) Borrador y pincel de restaurar con el dedo. El resultado se recorta al contorno y se guarda como PNG con transparencia. */
import { h, toast } from './util.js';
import { ICO } from './iconos.js';

const LADO = 1280; // lado máximo de trabajo (px)
const BASE = new URL('../vendor/mediapipe/', import.meta.url).href;

/* ---- Segmentador (perezoso y reutilizado) ---- */
let segP = null;
export function cargaSegmentador() {
  if (!segP) segP = (async () => {
    const mod = await import(BASE + 'vision_bundle.mjs');
    const fileset = await mod.FilesetResolver.forVisionTasks(BASE + 'wasm');
    return mod.InteractiveSegmenterLegacy.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: BASE + 'magic_touch.tflite', delegate: 'CPU' }, outputConfidenceMasks: true, outputCategoryMask: false,
    });
  })().catch((e) => { segP = null; throw e; });
  return segP;
}

/** Máscara (Uint8 0/255) de la prenda tocada en (fx, fy) ∈ [0,1]. */
export async function segmentaToque(canvas, fx, fy) {
  const seg = await cargaSegmentador();
  const W = canvas.width, H = canvas.height;
  const res = seg.segment(canvas, { keypoint: { x: fx, y: fy } });
  try {
    const m = res.confidenceMasks && res.confidenceMasks[0]; if (!m) throw new Error('sin máscara');
    const f = m.getAsFloat32Array(); const out = new Uint8ClampedArray(W * H);
    if (m.width === W && m.height === H) for (let i = 0; i < out.length; i++) out[i] = f[i] > 0.5 ? 255 : 0;
    else for (let y = 0; y < H; y++) { const sy = Math.min(m.height - 1, Math.floor(y * m.height / H)); for (let x = 0; x < W; x++) out[y * W + x] = f[sy * m.width + Math.min(m.width - 1, Math.floor(x * m.width / W))] > 0.5 ? 255 : 0; }
    return out;
  } finally { res.close && res.close(); }
}

/* ---- Alternativa por color ---- */
const mediana = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
/** Quita lo que se parece al color del borde y está conectado con él. tol: 0–100. */
export function quitaPorColor(px, W, H, tol) {
  const R = [], G = [], B = [];
  const toma = (x, y) => { const i = (y * W + x) * 4; R.push(px[i]); G.push(px[i + 1]); B.push(px[i + 2]); };
  for (let x = 0; x < W; x++) { toma(x, 0); toma(x, H - 1); } for (let y = 1; y < H - 1; y++) { toma(0, y); toma(W - 1, y); }
  const r0 = mediana(R), g0 = mediana(G), b0 = mediana(B); const lim = (tol * 3.2) ** 2;
  const cerca = (p) => { const i = p * 4; const a = px[i] - r0, b = px[i + 1] - g0, c = px[i + 2] - b0; return a * a + b * b + c * c <= lim; };
  const vis = new Uint8Array(W * H); const pila = new Int32Array(W * H); let n = 0;
  const empuja = (p) => { if (!vis[p] && cerca(p)) { vis[p] = 1; pila[n++] = p; } };
  for (let x = 0; x < W; x++) { empuja(x); empuja((H - 1) * W + x); } for (let y = 0; y < H; y++) { empuja(y * W); empuja(y * W + W - 1); }
  while (n) {
    const p = pila[--n]; const x = p % W, y = (p / W) | 0;
    if (x > 0) empuja(p - 1); if (x < W - 1) empuja(p + 1); if (y > 0) empuja(p - W); if (y < H - 1) empuja(p + W);
  }
  const out = new Uint8ClampedArray(W * H); for (let i = 0; i < out.length; i++) out[i] = vis[i] ? 0 : 255;
  return out;
}

/** Suaviza el borde (desenfoque 3×3 del alfa) para que no se vean escalones. */
export function suaviza(a, W, H) {
  const o = new Uint8ClampedArray(a.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, k = 0;
    for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= W) continue; s += a[yy * W + xx]; k++; } }
    o[y * W + x] = s / k;
  }
  return o;
}

export function cajaOpaca(a, W, H, umbral = 12) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[y * W + x] > umbral) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

const carga = (blob) => new Promise((res, rej) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('No se ha podido leer la imagen.')); }; i.src = u; });
const aBlob = (c, tipo = 'image/png') => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('No se ha podido crear la imagen.'))), tipo));

/**
 * Editor a pantalla completa. fotoBlob: la foto de la prenda. previo: { blob, meta } del recorte anterior (para retocarlo) o null.
 * Devuelve { blob, meta } (PNG recortado + caja en coordenadas de trabajo) o null si se cancela.
 */
export function editaRecorte({ fotoBlob, previo, titulo }) {
  return new Promise(async (resolve) => {
    let img;
    try { img = await carga(fotoBlob); } catch { toast('No he podido abrir la foto de la prenda.', true); resolve(null); return; }
    const k = Math.min(1, LADO / Math.max(img.naturalWidth, img.naturalHeight));
    const W = Math.max(1, Math.round(img.naturalWidth * k)), H = Math.max(1, Math.round(img.naturalHeight * k));
    const orig = document.createElement('canvas'); orig.width = W; orig.height = H; orig.getContext('2d').drawImage(img, 0, 0, W, H);
    const px = orig.getContext('2d').getImageData(0, 0, W, H).data;
    let alfa = new Uint8ClampedArray(W * H).fill(255);
    if (previo && previo.blob && previo.meta) { // retocar: el alfa anterior vuelve a su sitio
      try {
        const pi = await carga(previo.blob); const m = previo.meta; const c = document.createElement('canvas'); c.width = W; c.height = H;
        const sx = W / (m.W || W), sy = H / (m.H || H); // los recortes de la v2 se hicieron a 1024 px de lado
        const x = c.getContext('2d'); x.drawImage(pi, m.bx * sx, m.by * sy, m.bw * sx, m.bh * sy); const d = x.getImageData(0, 0, W, H).data;
        for (let i = 0; i < alfa.length; i++) alfa[i] = d[i * 4 + 3];
      } catch { /* empieza de cero */ }
    }
    const vista = document.createElement('canvas'); vista.width = W; vista.height = H; vista.className = 'editor__lienzo';
    const vctx = vista.getContext('2d'); const datos = vctx.createImageData(W, H); datos.data.set(px);
    const pinta = (x0 = 0, y0 = 0, w = W, h2 = H) => {
      x0 = Math.max(0, x0); y0 = Math.max(0, y0); w = Math.min(W - x0, w); h2 = Math.min(H - y0, h2); if (w <= 0 || h2 <= 0) return;
      for (let y = y0; y < y0 + h2; y++) for (let x = x0; x < x0 + w; x++) datos.data[(y * W + x) * 4 + 3] = alfa[y * W + x];
      vctx.putImageData(datos, 0, 0, x0, y0, w, h2);
    };
    vctx.clearRect(0, 0, W, H); pinta();

    const pila = []; const guardaUndo = () => { pila.push(alfa.slice()); if (pila.length > 12) pila.shift(); deshacer.disabled = false; };
    let herr = 'tocar', ocupado = false;
    const estadoTxt = h('p', { class: 'hint editor__estado', role: 'status' }, 'Toca la prenda para separarla del fondo.');
    const marca = h('span', { class: 'editor__marca', hidden: true });
    const tol = h('input', { type: 'range', min: 5, max: 100, value: 35, 'aria-label': 'Tolerancia del color', class: 'editor__rango' });
    const pincel = h('input', { type: 'range', min: 6, max: 80, value: 26, 'aria-label': 'Tamaño del pincel', class: 'editor__rango' });
    const deshacer = h('button', { type: 'button', class: 'btn', disabled: true, 'data-accion': 'deshacer', onClick: () => { const a = pila.pop(); if (a) { alfa = a; pinta(); } deshacer.disabled = !pila.length; } }, 'Deshacer');
    const ctrlTol = h('label', { class: 'field editor__ctrl', hidden: true }, h('span', { class: 'field__label' }, 'Tolerancia del color'), tol);
    const ctrlPin = h('label', { class: 'field editor__ctrl', hidden: true }, h('span', { class: 'field__label' }, 'Tamaño del pincel'), pincel);
    const HERR = [['tocar', 'Tocar prenda'], ['color', 'Por color'], ['borrar', 'Borrar'], ['restaurar', 'Restaurar']];
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Herramienta' }, HERR.map(([v, t]) => h('button', { type: 'button', 'data-herr': v, onClick: () => elige(v) }, t)));
    const elige = (v) => {
      herr = v; seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.herr === v)));
      ctrlTol.hidden = v !== 'color'; ctrlPin.hidden = v !== 'borrar' && v !== 'restaurar';
      estadoTxt.textContent = { tocar: 'Toca la prenda para separarla del fondo. Si falla, vuelve a tocar en otro punto de la prenda.', color: 'Quito el color del fondo que toca los bordes. Ajusta la tolerancia.', borrar: 'Pasa el dedo por lo que sobra.', restaurar: 'Pasa el dedo por lo que se haya borrado de más.' }[v];
      if (v === 'color') aplicaColor();
    };
    const aplicaColor = () => { guardaUndo(); alfa = suaviza(quitaPorColor(px, W, H, Number(tol.value)), W, H); pinta(); };
    let tmr; tol.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => { alfa = suaviza(quitaPorColor(px, W, H, Number(tol.value)), W, H); pinta(); }, 120); });

    /* Interacción con el lienzo */
    const aImg = (e) => { const r = vista.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height, f: W / r.width }; };
    let trazo = null, inicio = null;
    const pon = (p, valor, rad) => {
      const r2 = rad * rad, x0 = Math.floor(p.x - rad), y0 = Math.floor(p.y - rad), x1 = Math.ceil(p.x + rad), y1 = Math.ceil(p.y + rad);
      for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) { const dx = x - p.x, dy = y - p.y; if (dx * dx + dy * dy <= r2) alfa[y * W + x] = valor; }
      pinta(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    };
    const traza = (a, b, valor, rad) => { const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(d / Math.max(1, rad / 3))); for (let i = 0; i <= n; i++) pon({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }, valor, rad); };
    vista.addEventListener('pointerdown', (e) => {
      if (ocupado) return; const p = aImg(e);
      if (herr === 'borrar' || herr === 'restaurar') { guardaUndo(); trazo = { ult: p, valor: herr === 'borrar' ? 0 : 255 }; try { vista.setPointerCapture(e.pointerId); } catch { /* nada */ } pon(p, trazo.valor, Number(pincel.value) * p.f / 2); e.preventDefault(); }
      else if (herr === 'tocar') { inicio = { x: e.clientX, y: e.clientY, p }; }
    });
    vista.addEventListener('pointermove', (e) => { if (!trazo) return; const p = aImg(e); traza(trazo.ult, p, trazo.valor, Number(pincel.value) * p.f / 2); trazo.ult = p; e.preventDefault(); });
    const fin = () => { trazo = null; };
    vista.addEventListener('pointerup', async (e) => {
      if (trazo) { fin(); return; }
      if (herr !== 'tocar' || !inicio || Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 12) { inicio = null; return; }
      const { p } = inicio; inicio = null; await toca(p.x / W, p.y / H, e.clientX, e.clientY);
    });
    vista.addEventListener('pointercancel', fin);
    async function toca(fx, fy) {
      ocupado = true; estadoTxt.textContent = 'Separando la prenda… (la primera vez tarda unos segundos)';
      try {
        const m = await segmentaToque(orig, fx, fy);
        const n = m.reduce((s, v) => s + (v ? 1 : 0), 0);
        if (n < W * H * 0.01) { estadoTxt.textContent = 'No he encontrado la prenda ahí. Toca en otro punto de la prenda.'; return; }
        guardaUndo(); alfa = suaviza(m, W, H); pinta(); estadoTxt.textContent = 'Listo. Retoca con Borrar y Restaurar o guarda el recorte.'; vista.dataset.segmentado = '1';
      } catch (err) {
        console.warn('Segmentación no disponible', err);
        estadoTxt.textContent = 'No he podido cargar el recortador inteligente. Usa «Por color» y retoca con el dedo.'; toast('Recortador inteligente no disponible; prueba «Por color».', true);
        elige('color');
      } finally { ocupado = false; }
    }

    /* Estructura */
    const cierra = (r) => { ed.remove(); document.removeEventListener('keydown', esc); resolve(r); };
    const esc = (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) cierra(null); };
    const guarda = async () => {
      const caja = cajaOpaca(alfa, W, H);
      if (!caja) { toast('El recorte está vacío. Toca la prenda o restaura lo borrado.', true); return; }
      const c = document.createElement('canvas'); c.width = caja.w; c.height = caja.h; const x = c.getContext('2d');
      const d = x.createImageData(caja.w, caja.h);
      for (let yy = 0; yy < caja.h; yy++) for (let xx = 0; xx < caja.w; xx++) { const s = (caja.y + yy) * W + caja.x + xx, o = (yy * caja.w + xx) * 4; d.data[o] = px[s * 4]; d.data[o + 1] = px[s * 4 + 1]; d.data[o + 2] = px[s * 4 + 2]; d.data[o + 3] = alfa[s]; }
      x.putImageData(d, 0, 0);
      cierra({ blob: await aBlob(c), meta: { bx: caja.x, by: caja.y, bw: caja.w, bh: caja.h, W, H } });
    };
    const ed = h('div', { class: 'editor', role: 'dialog', 'aria-label': titulo || 'Quitar el fondo' },
      h('div', { class: 'editor__cab' }, h('h2', null, titulo || 'Quitar el fondo'),
        h('button', { type: 'button', class: 'btn', 'aria-label': 'Cancelar', onClick: () => cierra(null) }, h('span', { class: 'ico', html: ICO.cerrar }))),
      h('div', { class: 'editor__zona' }, vista, marca),
      h('div', { class: 'editor__pie' }, estadoTxt, seg, ctrlTol, ctrlPin,
        h('div', { class: 'row' }, deshacer, h('button', { type: 'button', class: 'btn', 'data-accion': 'recorte-todo', onClick: () => { guardaUndo(); alfa.fill(255); pinta(); } }, 'Empezar de nuevo'),
          h('button', { type: 'button', class: 'btn btn--primary', 'data-accion': 'guardar-recorte', onClick: guarda }, 'Guardar recorte'))));
    document.body.append(ed); document.addEventListener('keydown', esc);
    elige(previo ? 'restaurar' : 'tocar');
    if (previo) estadoTxt.textContent = 'Retoca el recorte: Borrar quita, Restaurar devuelve lo quitado de más.';
  });
}
