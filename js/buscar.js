/* Búsqueda de texto libre y «¿Ya tengo algo así?» (parecido por tipo, marca, color, tejido y palabras). */
import { norm } from './util.js';

/* Grupos de sinónimos: [categoría, concepto, [formas...]]. Las formas van sin tildes y en minúscula. */
const G = [
  ['tipo', 'pantalon', ['pantalon', 'pantalones', 'pant', 'pants', 'chino', 'chinos', 'trousers']],
  ['tipo', 'vaquero', ['vaquero', 'vaqueros', 'jeans', 'jean', 'denim', 'tejano', 'tejanos']],
  ['tipo', 'camisa', ['camisa', 'camisas', 'shirt', 'overshirt', 'sobrecamisa']],
  ['tipo', 'camiseta', ['camiseta', 'camisetas', 'tee', 'tshirt', 't shirt', 'playera', 'polo']],
  ['tipo', 'jersey', ['jersey', 'jerseis', 'jerséis', 'sueter', 'pullover', 'cardigan', 'punto', 'knit', 'knitwear']],
  ['tipo', 'sudadera', ['sudadera', 'sudaderas', 'hoodie', 'hoody', 'sweatshirt', 'sweat']],
  ['tipo', 'forro', ['forro polar', 'forros polares', 'forro', 'fleece', 'polar', 'polares']],
  ['tipo', 'chaqueta', ['chaqueta', 'chaquetas', 'cazadora', 'cazadoras', 'jacket', 'jackets', 'chupa', 'bomber', 'blazer', 'americana']],
  ['tipo', 'abrigo', ['abrigo', 'abrigos', 'parka', 'parkas', 'coat', 'anorak', 'plumas', 'plumifero']],
  ['tipo', 'chaleco', ['chaleco', 'chalecos', 'vest', 'gilet']],
  ['tipo', 'calzado', ['calzado', 'zapatilla', 'zapatillas', 'zapato', 'zapatos', 'bota', 'botas', 'botin', 'botines', 'sneakers', 'sneaker', 'shoes', 'boots']],
  ['tipo', 'accesorio', ['accesorio', 'accesorios', 'gorro', 'gorra', 'bufanda', 'cinturon', 'guantes', 'mochila', 'bolso', 'cap', 'beanie']],
  ['mat', 'pana', ['pana', 'corduroy', 'cord']],
  ['mat', 'algodon', ['algodon', 'cotton']],
  ['mat', 'lana', ['lana', 'wool', 'merino']],
  ['mat', 'cuero', ['cuero', 'piel', 'leather', 'ante', 'suede']],
  ['mat', 'poliester', ['poliester', 'polyester']],
  ['mat', 'nylon', ['nylon', 'nailon', 'ripstop']],
  ['mat', 'lino', ['lino', 'linen']],
  ['mat', 'lona', ['lona', 'canvas', 'duck']],
  ['mat', 'gore', ['gore tex', 'goretex']],
  ['col', 'negro', ['negro', 'negra', 'negros', 'negras', 'black', 'raven', 'noir']],
  ['col', 'blanco', ['blanco', 'blanca', 'blancos', 'blancas', 'white', 'crudo', 'off white']],
  ['col', 'gris', ['gris', 'grises', 'grey', 'gray', 'antracita', 'charcoal']],
  ['col', 'azul', ['azul', 'azules', 'blue', 'indigo', 'indigos']],
  ['col', 'marino', ['marino', 'navy', 'azul marino']],
  ['col', 'verde', ['verde', 'verdes', 'green', 'oliva', 'olive', 'caqui', 'khaki']],
  ['col', 'marron', ['marron', 'marrones', 'brown', 'tabaco', 'chocolate', 'cafe']],
  ['col', 'beige', ['beige', 'crema', 'arena', 'sand', 'camel', 'tostado', 'stone']],
  ['col', 'rojo', ['rojo', 'roja', 'rojos', 'rojas', 'red']],
  ['col', 'burdeos', ['burdeos', 'granate', 'bordeaux', 'burgundy']],
  ['col', 'naranja', ['naranja', 'orange']],
  ['col', 'amarillo', ['amarillo', 'amarilla', 'yellow', 'mostaza']],
];
const FORMA = new Map(); // forma → {cat, c}
const FRASES = [];        // formas de varias palabras
for (const [cat, c, formas] of G) for (const f0 of formas) {
  const f = norm(f0); if (!f) continue;
  if (!FORMA.has(f)) FORMA.set(f, { cat, c });
  if (f.includes(' ')) FRASES.push(f);
}
FRASES.sort((a, b) => b.length - a.length);
/* El «forro» de «forro polar» cuenta como forro polar; «polo» y «polar» sueltos no pisan nada importante. */

/** Texto → lista de conceptos {cat, c, w} (palabras sueltas: cat 'pal'). */
export function conceptos(texto) {
  let t = ' ' + norm(texto) + ' ';
  const out = [];
  for (const f of FRASES) {
    const k = ' ' + f + ' ';
    while (t.includes(k)) { const e = FORMA.get(f); out.push({ ...e, w: f }); t = t.replace(k, ' '); }
  }
  for (const w of t.split(' ').filter(Boolean)) {
    const e = FORMA.get(w) || FORMA.get(w.replace(/s$/, '')) || FORMA.get(w.replace(/es$/, ''));
    if (e) out.push({ ...e, w }); else if (w.length > 1) out.push({ cat: 'pal', c: w.replace(/s$/, ''), w });
  }
  return out;
}
const PESO = { tipo: 4, marca: 3, col: 2.5, mat: 2, pal: 1 };

/** Formas equivalentes de una palabra (para la búsqueda de texto libre). */
function formas(token) {
  const e = FORMA.get(token) || FORMA.get(token.replace(/s$/, ''));
  if (!e) return [token];
  return G.find((g) => g[1] === e.c && g[0] === e.cat)[2].map(norm).filter((x) => !x.includes(' ') || x.length > 3);
}

export const textoPrenda = (p) => norm([p.marca, p.modelo, p.ref, p.tipo, p.color, p.material, p.notas, p.tienda, p.talla, p.ubicacion].join(' '));
export function coincideTexto(p, q) {
  const toks = norm(q).split(' ').filter(Boolean); if (!toks.length) return true;
  const hay = ' ' + textoPrenda(p);
  return toks.every((t) => formas(t).some((f) => hay.includes(f)));
}

/** Puntuación 0..1 de cuánto se parece la prenda a lo que se quiere comprar. */
export function parecido(p, consulta, qc) {
  qc = qc || conceptos(consulta);
  if (!qc.length) return { score: 0, tipo: false };
  const tipoP = conceptos(p.tipo).find((x) => x.cat === 'tipo');
  const modelo = conceptos([p.modelo, p.notas].join(' '));
  const todo = conceptos([p.marca, p.modelo, p.ref, p.color, p.material, p.notas, p.tienda, p.tipo].join(' '));
  const marcaN = norm(p.marca), refN = norm(p.ref), textoN = ' ' + textoPrenda(p) + ' ';
  const marcaToks = new Set(marcaN.split(' ').filter((x) => x.length > 1));
  let got = 0, tot = 0, tipoOk = false;
  for (const q of qc) {
    // «WIP» o «Carhartt» sueltos: pertenecen a la marca
    const esMarca = q.cat === 'pal' && (marcaToks.has(q.w) || (q.w.length > 2 && marcaN.includes(q.w)));
    const peso = esMarca ? PESO.marca : PESO[q.cat];
    tot += peso;
    if (q.cat === 'tipo') {
      if (tipoP && tipoP.c === q.c) { got += peso; tipoOk = true; }
      else if (tipoP && ((tipoP.c === 'forro' && q.c === 'chaqueta') || (tipoP.c === 'chaqueta' && q.c === 'forro'))) { got += peso * 0.4; }
      else if (modelo.some((x) => x.cat === 'tipo' && x.c === q.c)) got += peso * 0.35;
    } else if (esMarca) got += peso;
    else if (q.cat === 'pal' && refN && refN === q.w) got += peso * 3;
    else if (todo.some((x) => x.cat === q.cat && x.c === q.c)) got += peso;
    else if (q.cat === 'pal' && q.w.length > 2 && textoN.includes(' ' + q.w)) got += peso;
  }
  return { score: tot ? Math.min(1, got / tot) : 0, tipo: tipoOk };
}

/* ---- Mensaje en castellano ---- */
const TIPO_TXT = { // concepto → [singular, plural, género]
  pantalon: ['pantalón', 'pantalones', 'm'], vaquero: ['vaquero', 'vaqueros', 'm'], camisa: ['camisa', 'camisas', 'f'], camiseta: ['camiseta', 'camisetas', 'f'],
  jersey: ['jersey', 'jerséis', 'm'], sudadera: ['sudadera', 'sudaderas', 'f'], forro: ['forro polar', 'forros polares', 'm'], chaqueta: ['chaqueta', 'chaquetas', 'f'],
  abrigo: ['abrigo', 'abrigos', 'm'], chaleco: ['chaleco', 'chalecos', 'm'], calzado: ['calzado', 'calzados', 'm'], accesorio: ['accesorio', 'accesorios', 'm'],
};
const ADJ = { negro: 'o', blanco: 'o', rojo: 'o', amarillo: 'o', marino: 'o', gris: 'e', azul: 'e', verde: 'e', marron: 'e', beige: 'x', burdeos: 'x', naranja: 'x' };
const ADJ_PL = { gris: 'grises', azul: 'azules', verde: 'verdes', marron: 'marrones', beige: 'beige', burdeos: 'burdeos', naranja: 'naranjas', marino: 'marinos' };
function adjetivo(c, g, n) {
  const tipo = ADJ[c];
  if (tipo === 'o') { const base = c.slice(0, -1) + (g === 'f' ? 'a' : 'o'); return n > 1 ? base + 's' : base; }
  const base = c === 'marron' ? 'marrón' : c;
  return n > 1 ? (ADJ_PL[c] === 'marrones' ? 'marrones' : ADJ_PL[c] || base + 's') : base;
}
const MAT_TXT = { pana: 'pana', algodon: 'algodón', lana: 'lana', cuero: 'cuero', poliester: 'poliéster', nylon: 'nailon', lino: 'lino', lona: 'lona', gore: 'Gore-Tex' };

/** Analiza la consulta frente al armario → {fuertes, parecidas, mensaje}. */
export function buscaParecidas(prendas, consulta) {
  const qc = conceptos(consulta);
  if (!qc.length) return { fuertes: [], parecidas: [], mensaje: '' };
  const tieneTipo = qc.some((x) => x.cat === 'tipo');
  const filas = prendas.filter((p) => p.estado !== 'vendida').map((p) => ({ p, ...parecido(p, consulta, qc) }))
    .filter((r) => r.score > 0.2).sort((a, b) => b.score - a.score);
  const fuertes = filas.filter((r) => r.score >= 0.75 && (!tieneTipo || r.tipo));
  const parecidas = filas.filter((r) => !fuertes.includes(r) && r.score >= 0.4);
  const tipoQ = qc.find((x) => x.cat === 'tipo');
  const t = tipoQ && TIPO_TXT[tipoQ.c];
  let desc = '';
  if (t) {
    const n = fuertes.length || 1, g = t[2];
    const mat = qc.filter((x) => x.cat === 'mat').map((x) => MAT_TXT[x.c]);
    const cols = qc.filter((x) => x.cat === 'col').map((x) => adjetivo(x.c, g, n));
    const marca = prendas.map((p) => p.marca).filter(Boolean).find((m) => qc.some((x) => x.cat === 'pal' && norm(m).split(' ').includes(x.w)));
    desc = [mat.length ? 'de ' + mat.join(' y ') : '', cols.join(' '), marca ? 'de ' + marca : ''].filter(Boolean).join(' ');
  }
  let mensaje;
  if (fuertes.length) {
    const n = fuertes.length;
    mensaje = t ? `Ya tienes ${n === 1 ? (t[2] === 'f' ? 'una' : 'un') : n} ${n === 1 ? t[0] : t[1]}${desc ? ' ' + desc : ''}.`
      : `Ya tienes ${n === 1 ? 'una prenda muy parecida' : n + ' prendas muy parecidas'}.`;
  } else if (parecidas.length) {
    mensaje = `Nada igual, pero tienes ${parecidas.length === 1 ? 'una prenda parecida' : parecidas.length + ' prendas parecidas'}.`;
  } else mensaje = 'No tienes nada parecido.';
  return { fuertes, parecidas, mensaje, hay: fuertes.length > 0 };
}
