/* Color dominante de una prenda calculado en el dispositivo (sobre los píxeles opacos del recorte) y nombre en español. */

/* Colores de referencia tal y como se ven en la ropa (RGB sRGB). */
export const PALETA = [
  ['negro', [28, 28, 30]], ['gris antracita', [70, 73, 78]], ['gris', [128, 128, 130]], ['gris claro', [196, 196, 198]],
  ['blanco', [242, 242, 240]], ['crudo', [232, 224, 205]], ['beige', [212, 195, 163]], ['camel', [176, 130, 80]],
  ['marrón', [101, 67, 42]], ['marrón oscuro', [60, 40, 30]], ['burdeos', [97, 22, 42]], ['rojo', [190, 32, 40]],
  ['naranja', [228, 125, 32]], ['mostaza', [200, 155, 35]], ['amarillo', [236, 204, 50]], ['rosa', [229, 150, 172]],
  ['morado', [100, 55, 130]], ['azul marino', [26, 36, 74]], ['azul', [48, 88, 168]], ['azul claro', [130, 172, 214]],
  ['vaquero', [70, 100, 140]], ['turquesa', [40, 150, 160]], ['verde', [50, 130, 72]], ['verde oliva', [98, 102, 52]],
  ['verde botella', [26, 68, 46]], ['caqui', [150, 140, 92]],
];

const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export function aLab([r, g, b]) {
  const R = lin(r), G = lin(g), B = lin(b);
  let x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, y = 0.2126 * R + 0.7152 * G + 0.0722 * B, z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const LAB = PALETA.map(([n, rgb]) => [n, aLab(rgb)]);
export function nombreColor(rgb) {
  const l = aLab(rgb); let mejor = LAB[0][0], d0 = Infinity;
  for (const [n, c] of LAB) { const d = dist(l, c); if (d < d0) { d0 = d; mejor = n; } }
  return mejor;
}
export const hex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
export const deHex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));

/** px: RGBA (Uint8ClampedArray). Solo cuentan píxeles con alfa ≥ 200. Devuelve { nombre, hex, colores: [nombres] } o null. */
export function colorDominante(px, W, H) {
  const paso = Math.max(1, Math.round(Math.sqrt((W * H) / 40000))); // ≈ 40 000 muestras como máximo
  const muestras = [];
  for (let y = 0; y < H; y += paso) for (let x = 0; x < W; x += paso) {
    const i = (y * W + x) * 4;
    if (px[i + 3] >= 200) muestras.push([px[i], px[i + 1], px[i + 2]]);
  }
  if (muestras.length < 30) return null;
  const labs = muestras.map(aLab);
  // Agrupa por cuantización gruesa en Lab y se queda con el grupo más grande; luego refina con la media de sus vecinos cercanos.
  const grupos = new Map();
  labs.forEach((l, i) => { const k = `${Math.round(l[0] / 12)}|${Math.round(l[1] / 12)}|${Math.round(l[2] / 12)}`; const g = grupos.get(k); if (g) g.push(i); else grupos.set(k, [i]); });
  const orden = [...grupos.values()].sort((a, b) => b.length - a.length);
  const media = (idx) => { const m = [0, 0, 0]; for (const i of idx) { m[0] += muestras[i][0]; m[1] += muestras[i][1]; m[2] += muestras[i][2]; } return m.map((v) => v / idx.length); };
  const cerca = (c, r) => { const lc = aLab(c); const out = []; labs.forEach((l, i) => { if (dist(l, lc) <= r) out.push(i); }); return out; };
  const c1 = media(cerca(media(orden[0]), 16));
  const nombre = nombreColor(c1);
  const colores = [nombre];
  // Segundo color: el siguiente grupo grande que no se parezca al primero y pese ≥ 18 %.
  for (const g of orden.slice(1, 12)) {
    if (g.length / muestras.length < 0.18) break;
    const c = media(g), n = nombreColor(c);
    if (!colores.includes(n) && dist(aLab(c), aLab(c1)) > 28) { colores.push(n); break; }
  }
  return { nombre, hex: hex(c1), colores };
}
