/* Foto limpia «tipo tienda», todo en el dispositivo: quita el fondo (fondo liso → relleno desde los bordes; si no, MediaPipe;
 * si no, relleno por color), recorta la prenda a un PNG con transparencia, calcula el color dominante y genera miniaturas. */
import { colorDominante } from './colores.js';
import { quitaPorColor, suaviza, cajaOpaca, segmentaToque } from './recorte.js';

const LADO = 1280;
const carga = (blob) => new Promise((res, rej) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('No se ha podido leer la imagen.')); }; i.src = u; });
const aBlob = (c, tipo = 'image/png', q) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('No se ha podido crear la imagen.'))), tipo, q));

/** ¿El borde de la imagen es de un solo color (fondo liso o casi)? Devuelve { liso, r, g, b, fraccion }. */
export function analizaBorde(px, W, H) {
  const R = [], G = [], B = [];
  const toma = (x, y) => { const i = (y * W + x) * 4; R.push(px[i]); G.push(px[i + 1]); B.push(px[i + 2]); };
  const g = Math.max(1, Math.min(3, W >> 6));
  for (let k = 0; k < g; k++) { for (let x = 0; x < W; x++) { toma(x, k); toma(x, H - 1 - k); } for (let y = g; y < H - g; y++) { toma(k, y); toma(W - 1 - k, y); } }
  const med = (a) => { const s = Uint8Array.from(a).sort(); return s[s.length >> 1]; };
  const r = med(R), gg = med(G), b = med(B);
  let ok = 0; for (let i = 0; i < R.length; i++) if (Math.hypot(R[i] - r, G[i] - gg, B[i] - b) <= 38) ok++;
  const fraccion = ok / R.length;
  const ds = R.map((_, i) => Math.hypot(R[i] - r, G[i] - gg, B[i] - b)).sort((a, c) => a - c);
  const p90 = ds[Math.floor(ds.length * 0.9)] || 0; // dispersión del fondo (ruido, degradado, sombra suave)
  return { liso: fraccion >= 0.86, r, g: gg, b, fraccion, p90 };
}

/** Quita también los huecos de fondo que no tocan el borde (entre piernas, asas…) si son grandes y del color del fondo. */
function quitaIslas(px, W, H, alfa, fondo, tol) {
  const lim = (tol * 3.2) ** 2, n = W * H, min = n * 0.012;
  const cerca = (p) => { const i = p * 4; const a = px[i] - fondo.r, b = px[i + 1] - fondo.g, c = px[i + 2] - fondo.b; return a * a + b * b + c * c <= lim; };
  const vis = new Uint8Array(n), pila = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (vis[s] || alfa[s] === 0 || !cerca(s)) continue;
    let sp = 0, cnt = 0; const comp = []; pila[sp++] = s; vis[s] = 1;
    while (sp) {
      const p = pila[--sp]; comp.push(p); cnt++; const x = p % W, y = (p / W) | 0;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (q >= 0 && !vis[q] && alfa[q] !== 0 && cerca(q)) { vis[q] = 1; pila[sp++] = q; }
    }
    if (cnt >= min) for (const p of comp) alfa[p] = 0;
  }
}
function erosiona(a, W, H) { // 1 px: limpia el halo del fondo
  const o = new Uint8ClampedArray(a.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let m = 255;
    for (let dy = -1; dy <= 1 && m; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= W) continue; if (a[yy * W + xx] < m) m = a[yy * W + xx]; } }
    o[y * W + x] = m;
  }
  return o;
}
const fraccionOpaca = (a) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] > 127) n++; return n / a.length; };
const valida = (f) => f > 0.03 && f < 0.93;

/**
 * Calcula la máscara de la prenda. Devuelve { alfa, modo } o null si no ha sido posible.
 * modo: 'fondo-liso' | 'mediapipe' | 'color'
 */
export async function calculaMascara(canvas, px, W, H, { permitirIA = true } = {}) {
  const borde = analizaBorde(px, W, H);
  if (borde.liso) {
    const tol = Math.max(7, Math.min(20, (borde.p90 * 1.5 + 10) / 3.2)); // tolerancia (distancia RGB ≈ tol × 3,2) ajustada a lo que varía el fondo
    let a = quitaPorColor(px, W, H, tol);
    quitaIslas(px, W, H, a, borde, tol);
    if (valida(fraccionOpaca(a))) return { alfa: suaviza(erosiona(a, W, H), W, H), modo: 'fondo-liso' };
  }
  if (permitirIA) {
    try {
      const m = await segmentaToque(canvas, 0.5, 0.5);
      if (valida(fraccionOpaca(m))) return { alfa: suaviza(m, W, H), modo: 'mediapipe' };
    } catch (e) { console.warn('Recorte inteligente no disponible', e && e.message); }
  }
  let a = quitaPorColor(px, W, H, 40);
  if (valida(fraccionOpaca(a))) return { alfa: suaviza(erosiona(a, W, H), W, H), modo: 'color' };
  return null;
}

/** Del alfa y los píxeles a un PNG recortado a la prenda (y su miniatura). */
export async function construyeRecorte(px, W, H, alfa) {
  const caja = cajaOpaca(alfa, W, H); if (!caja) return null;
  const c = document.createElement('canvas'); c.width = caja.w; c.height = caja.h; const x = c.getContext('2d');
  const d = x.createImageData(caja.w, caja.h);
  for (let yy = 0; yy < caja.h; yy++) for (let xx = 0; xx < caja.w; xx++) { const s = (caja.y + yy) * W + caja.x + xx, o = (yy * caja.w + xx) * 4; d.data[o] = px[s * 4]; d.data[o + 1] = px[s * 4 + 1]; d.data[o + 2] = px[s * 4 + 2]; d.data[o + 3] = alfa[s]; }
  x.putImageData(d, 0, 0);
  const k = Math.min(1, 360 / Math.max(caja.w, caja.h));
  const m = document.createElement('canvas'); m.width = Math.max(1, Math.round(caja.w * k)); m.height = Math.max(1, Math.round(caja.h * k));
  const mx = m.getContext('2d'); mx.imageSmoothingQuality = 'high'; mx.drawImage(c, 0, 0, m.width, m.height);
  return { full: await aBlob(c), mini: await aBlob(m), caja, d };
}

/**
 * Procesa la foto de una prenda (File o Blob). Devuelve:
 * { full, mini, recorte: { full, mini } | null, modo, color: {nombre, hex, colores} | null }
 */
export async function procesaFoto(file, { permitirIA = true } = {}) {
  const img = await carga(file);
  const k = Math.min(1, LADO / Math.max(img.naturalWidth, img.naturalHeight));
  const W = Math.max(1, Math.round(img.naturalWidth * k)), H = Math.max(1, Math.round(img.naturalHeight * k));
  const jpg = (lado, q) => { const kk = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * kk)); c.height = Math.max(1, Math.round(img.naturalHeight * kk)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); return aBlob(c, 'image/jpeg', q); };
  const [full, mini] = await Promise.all([jpg(1280, 0.8), jpg(360, 0.75)]);
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H).data;
  let recorte = null, modo = 'ninguno', color = null;
  try {
    const m = await calculaMascara(canvas, px, W, H, { permitirIA });
    if (m) {
      const r = await construyeRecorte(px, W, H, m.alfa);
      if (r) { recorte = { full: r.full, mini: r.mini, meta: { bx: r.caja.x, by: r.caja.y, bw: r.caja.w, bh: r.caja.h, W, H } }; modo = m.modo; color = colorDominante(r.d.data, r.caja.w, r.caja.h); }
    }
  } catch (e) { console.warn('No se ha podido limpiar la foto', e); }
  if (!color) { // sin recorte: color de la zona central
    const cw = Math.round(W * 0.5), ch = Math.round(H * 0.5), sub = ctx.getImageData(Math.round(W * 0.25), Math.round(H * 0.25), cw, ch);
    color = colorDominante(sub.data, cw, ch);
  }
  return { full, mini, recorte, modo, color };
}

/** Miniatura (≤ 360 px) de un PNG recortado. */
export async function miniDePng(blob) {
  const img = await carga(blob); const k = Math.min(1, 360 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return aBlob(c);
}
export const aDataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
