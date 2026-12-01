/* Reglas sin IA: categoría, tipo y temporada a partir del texto; formalidad; combinación de colores; sugerencia de conjuntos. */
import { norm } from './util.js';

export const CATEGORIAS = ['Partes de arriba', 'Pantalones', 'Abrigos y cazadoras', 'Calzado', 'Accesorios'];
export const CAPA_DE = { 'Partes de arriba': 'arriba', 'Pantalones': 'abajo', 'Abrigos y cazadoras': 'abrigo', 'Calzado': 'calzado', 'Accesorios': 'accesorio' };
export const CAPAS = [['arriba', 'Arriba'], ['abajo', 'Abajo'], ['abrigo', 'Abrigo'], ['calzado', 'Calzado'], ['accesorio', 'Accesorio']];
export const ESTACIONES = ['primavera', 'verano', 'otoño', 'invierno'];

/* [tipo, categoría, palabras (sin tildes)]. El orden importa: lo primero que encaja gana. */
const TIPOS = [
  ['forro polar', 'Abrigos y cazadoras', ['forro polar', 'fleece', 'polar', 'retro x', 'retrox']],
  ['chaleco', 'Abrigos y cazadoras', ['chaleco', 'vest', 'gilet', 'bodywarmer']],
  ['abrigo', 'Abrigos y cazadoras', ['abrigo', 'parka', 'coat', 'anorak', 'plumas', 'plumifero', 'puffer', 'down jacket', 'gabardina', 'trench', 'cazadora impermeable']],
  ['cazadora', 'Abrigos y cazadoras', ['cazadora', 'bomber', 'chupa', 'harrington', 'coach jacket', 'windbreaker', 'rompevientos', 'chubasquero', 'shell']],
  ['chaqueta', 'Abrigos y cazadoras', ['chaqueta', 'jacket', 'blazer', 'americana', 'overshirt jacket', 'cardigan']],
  ['vaquero', 'Pantalones', ['vaquero', 'vaqueros', 'jeans', 'jean', 'denim pant']],
  ['pantalón', 'Pantalones', ['pantalon', 'pantalones', 'pant', 'pants', 'trouser', 'trousers', 'chino', 'chinos', 'cargo', 'jogger', 'bermuda', 'short', 'shorts', 'newel']],
  ['sudadera', 'Partes de arriba', ['sudadera', 'hoodie', 'hoody', 'sweatshirt', 'crewneck', 'sweat']],
  ['jersey', 'Partes de arriba', ['jersey', 'jerseis', 'sueter', 'pullover', 'knit', 'sweater', 'jumper', 'punto', 'cuello alto', 'turtleneck']],
  ['camisa', 'Partes de arriba', ['camisa', 'shirt', 'overshirt', 'sobrecamisa', 'blusa']],
  ['camiseta', 'Partes de arriba', ['camiseta', 'tee', 't shirt', 'tshirt', 'polo', 'top', 'tank', 'longsleeve', 'manga larga']],
  ['calzado', 'Calzado', ['zapatilla', 'zapatillas', 'sneaker', 'sneakers', 'bota', 'botas', 'boot', 'boots', 'zapato', 'zapatos', 'shoe', 'shoes', 'mocasin', 'loafer', 'sandalia', 'derby', 'oxford', 'trainer', 'calzado']],
  ['accesorio', 'Accesorios', ['gorro', 'beanie', 'gorra', 'cap', 'bufanda', 'scarf', 'cinturon', 'belt', 'guantes', 'gloves', 'mochila', 'backpack', 'bolso', 'bag', 'reloj', 'watch', 'gafas', 'sunglasses', 'calcetines', 'socks', 'pañuelo', 'panuelo', 'accesorio']],
];
const tiene = (t, w) => new RegExp(`(^| )${w}( |$)`).test(t);
export function infiereTipo(texto) {
  const t = norm(texto);
  if (!t) return null;
  for (const [tipo, categoria, ws] of TIPOS) if (ws.some((w) => tiene(t, norm(w)))) return { tipo, categoria };
  return null;
}
/** Categoría de una prenda: la que tenga puesta, o la deducida de su tipo/nombre. */
export function categoriaDe(p) {
  if (p.categoria) return p.categoria;
  const r = infiereTipo(p.tipo) || infiereTipo([p.marca, p.modelo, p.material].join(' '));
  return r ? r.categoria : 'Otros';
}
export const capaDe = (p) => CAPA_DE[categoriaDe(p)] || null;

const FRIO = ['pana', 'corduroy', 'lana', 'wool', 'merino', 'forro', 'fleece', 'polar', 'plumas', 'down', 'parka', 'abrigo', 'franela', 'flannel', 'cashmere', 'cachemir', 'borrego', 'sherpa', 'gore tex', 'goretex', 'puffer', 'termico', 'bota', 'boots', 'jersey', 'sudadera', 'hoodie', 'knit', 'punto', 'bufanda', 'gorro', 'beanie', 'guantes', 'terciopelo'];
const CALOR = ['lino', 'linen', 'bermuda', 'short', 'shorts', 'sandalia', 'tirantes', 'tank', 'seersucker', 'popelin', 'poplin', 'gafas', 'sunglasses', 'camiseta', 'tee', 'polo'];
/** Temporadas por reglas (pana, lana, forro polar → otoño-invierno; lino → verano…). Sin pistas: todo el año. */
export function infiereTemporada(texto) {
  const t = norm(texto);
  const f = FRIO.some((w) => tiene(t, norm(w))), c = CALOR.some((w) => tiene(t, norm(w)));
  if (f && !c) return ['otoño', 'invierno'];
  if (c && !f) return ['primavera', 'verano'];
  if (/lino|linen/.test(t)) return ['primavera', 'verano'];
  return [...ESTACIONES];
}
export const temporadaDe = (p) => (p.temporada && p.temporada.length ? p.temporada : infiereTemporada([p.tipo, p.modelo, p.material, p.marca].join(' ')));
export const estacionDe = (fecha = new Date()) => { const m = fecha.getMonth() + 1; return m >= 3 && m <= 5 ? 'primavera' : m >= 6 && m <= 8 ? 'verano' : m >= 9 && m <= 11 ? 'otoño' : 'invierno'; };

/* Formalidad 1 (informal) – 3 (elegante). */
const F3 = ['camisa', 'shirt', 'blazer', 'americana', 'chino', 'chinos', 'mocasin', 'loafer', 'zapato', 'zapatos', 'derby', 'oxford', 'polo', 'cinturon', 'belt', 'gabardina', 'trench', 'jersey cuello alto', 'cashmere', 'cachemir', 'vestir'];
const F1 = ['sudadera', 'hoodie', 'camiseta', 'tee', 'zapatilla', 'zapatillas', 'sneaker', 'sneakers', 'forro', 'fleece', 'polar', 'cargo', 'jogger', 'short', 'shorts', 'bermuda', 'gorra', 'cap', 'beanie', 'mochila', 'trail', 'technical', 'tecnico', 'chandal'];
export function formalidadDe(p) {
  const t = norm([p.tipo, p.modelo, p.estilo, p.material].join(' '));
  if (/formal|elegante|vestir/.test(norm(p.estilo))) return 3;
  if (/casual|deportiv|urban|callejer|sport/.test(norm(p.estilo))) return 1;
  const a = F3.some((w) => tiene(t, norm(w))), b = F1.some((w) => tiene(t, norm(w)));
  if (a && !b) return 3; if (b && !a) return 1; return 2;
}
const IMPERMEABLE = ['gore tex', 'goretex', 'impermeable', 'chubasquero', 'parka', 'anorak', 'shell', 'nylon', 'ripstop', 'rompevientos', 'windbreaker', 'bota', 'boots'];
export const esImpermeable = (p) => { const t = norm([p.tipo, p.modelo, p.material].join(' ')); return IMPERMEABLE.some((w) => tiene(t, norm(w))); };

/* Colores */
const NEUTROS = ['negro', 'blanco', 'crudo', 'gris', 'gris claro', 'gris antracita', 'azul marino', 'beige', 'vaquero', 'camel', 'marrón oscuro'];
const TIERRA = ['marrón', 'marrón oscuro', 'camel', 'beige', 'crudo', 'verde oliva', 'caqui', 'mostaza', 'burdeos', 'verde botella'];
const SIN = (s) => norm(s);
const NEUTROS_N = NEUTROS.map(SIN), TIERRA_N = TIERRA.map(SIN);
/** Nombre de color canónico de una prenda: p.color en texto libre → uno de la paleta si se reconoce. */
export function colorDe(p) {
  const t = norm(p.color);
  if (!t) return '';
  const ordenados = [...NEUTROS, ...TIERRA, 'azul', 'azul claro', 'rojo', 'rosa', 'verde', 'naranja', 'amarillo', 'morado', 'turquesa'].map((n) => [n, SIN(n)]).sort((a, b) => b[1].length - a[1].length);
  for (const [n, nn] of ordenados) if (t.includes(nn)) return n;
  if (/raven|noir|black/.test(t)) return 'negro'; if (/white|ivory/.test(t)) return 'blanco'; if (/grey|gray/.test(t)) return 'gris'; if (/navy/.test(t)) return 'azul marino';
  if (/olive/.test(t)) return 'verde oliva'; if (/brown|tabaco/.test(t)) return 'marrón'; if (/red/.test(t)) return 'rojo'; if (/blue/.test(t)) return 'azul'; if (/green/.test(t)) return 'verde';
  return '';
}
const esNeutro = (c) => !c || NEUTROS_N.includes(SIN(c));
/** Puntuación de armonía de una lista de colores (−3 … +3). */
export function armonia(colores) {
  const cs = colores.filter(Boolean); let pts = 0;
  const vivos = cs.filter((c) => !esNeutro(c) && !TIERRA_N.includes(SIN(c)));
  const tierra = cs.filter((c) => TIERRA_N.includes(SIN(c)) && !NEUTROS_N.includes(SIN(c)));
  if (vivos.length === 0) pts += 1; else if (vivos.length === 1) pts += 0.5; else pts -= 1.5 * (vivos.length - 1);
  if (new Set(vivos.map(SIN)).size < vivos.length) pts += 0.3;
  if (cs.includes('negro') && (cs.includes('azul marino') || cs.includes('marrón'))) pts -= 1.2; // negro con marino o marrón: mejor no
  if (cs.includes('marrón') && cs.includes('azul marino')) pts += 0.4;
  if (tierra.length && vivos.length) pts -= 0.8;
  if (cs.filter((c) => SIN(c) === 'gris').length && cs.includes('negro')) pts += 0.3;
  if (cs.length >= 2 && cs.every((c) => SIN(c) === SIN(cs[0])) && cs[0] !== 'negro' && cs[0] !== 'blanco') pts -= 0.3; // todo del mismo color
  return pts;
}

/* Objetivo de formalidad y exigencias por ocasión. */
export const OCASION = {
  'Trabajo': { formal: 2.6, texto: 'Arreglado sin pasarte' },
  'Diario': { formal: 1.8, texto: 'Cómodo para el día a día' },
  'Cena': { formal: 2.4, texto: 'Un punto más arreglado' },
  'Fin de semana': { formal: 1.2, texto: 'Relajado' },
  'Frío y lluvia': { formal: 1.6, texto: 'Para abrigarte y mojarte menos', frio: true },
};

export const hace = (iso, hoy = new Date()) => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number), a = new Date(y, m - 1, d), b = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const n = Math.round((b - a) / 86400000);
  if (n <= 0) return n === 0 ? 'hoy' : 'pronto';
  if (n === 1) return 'ayer';
  if (n < 14) return `hace ${n} días`;
  if (n < 60) return `hace ${Math.round(n / 7)} semanas`;
  if (n < 365) return `hace ${Math.round(n / 30)} meses`;
  return n < 730 ? 'hace 1 año' : `hace ${Math.round(n / 365)} años`;
};

/**
 * Sugiere conjuntos SOLO con la ropa del usuario.
 * ctx: { prendas, ocasion, ultimoUso(id)->ISO|'' , hoy: Date, evita: [[ids]...], semilla: number }
 * Devuelve [{ prendas: [ids], puntos, motivo }] ordenados (los mejores primero, variando la prenda principal).
 */
export function sugiere(ctx) {
  const { ocasion, ultimoUso = () => '', hoy = new Date(), evita = [], semilla = 0 } = ctx;
  const cfg = OCASION[ocasion] || OCASION.Diario;
  const est = cfg.frio && !['otoño', 'invierno'].includes(estacionDe(hoy)) ? 'otoño' : estacionDe(hoy);
  const ps = ctx.prendas.filter((p) => p.estado !== 'vendida' && !p.referencia);
  const por = { arriba: [], abajo: [], abrigo: [], calzado: [], accesorio: [] };
  for (const p of ps) { const c = capaDe(p); if (c) por[c].push(p); }
  const rnd = (() => { let s = (semilla + 1) * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); })();
  const diasSin = (p) => { const u = ultimoUso(p.id); if (!u) return 60; const [y, m, d] = u.split('-').map(Number); return Math.max(0, Math.round((new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) - new Date(y, m - 1, d)) / 86400000)); };
  const sueltas = (p) => {
    let s = 0;
    s -= Math.abs(formalidadDe(p) - cfg.formal) * 0.9;
    s += temporadaDe(p).includes(est) ? 1 : -2;
    const dias = diasSin(p);
    if (dias <= 2) s -= 2.2; else if (dias <= 6) s -= 1; else s += Math.min(1.2, dias / 40); // no repetir lo último usado
    return s;
  };
  const top = (L, n) => L.map((p) => [p, sueltas(p) + rnd() * 0.6]).sort((a, b) => b[1] - a[1]).slice(0, n);
  const ARR = top(por.arriba, 7), ABA = top(por.abajo, 6), ABR = top(por.abrigo, 5), CAL = top(por.calzado, 5), ACC = top(por.accesorio, 4);
  const pide = (L) => (L.length ? L : [[null, 0]]);
  const frio = cfg.frio || est === 'invierno' || est === 'otoño';
  const abrigos = frio && ABR.length ? ABR : [[null, 0], ...(est !== 'verano' ? ABR.slice(0, 2) : [])];
  const res = [];
  for (const [a, sa] of pide(ARR)) for (const [b, sb] of pide(ABA)) for (const [o, so] of abrigos) for (const [c, sc] of pide(CAL)) for (const [x, sx] of [[null, 0], ...ACC.slice(0, 2)]) {
    const items = [a, b, o, c, x].filter(Boolean);
    if (items.length < 2) continue;
    if (!(a || o) || !(b || (a && c))) { if (items.length < 2) continue; }
    let pts = sa + sb + so * (cfg.frio ? 1.2 : 0.8) + sc + sx * 0.5 + armonia(items.map(colorDe)) * 1.4 + items.length * 0.35;
    if (cfg.frio) { if (o && esImpermeable(o)) pts += 1.5; if (c && esImpermeable(c)) pts += 0.8; if (!o && ABR.length) pts -= 2; }
    if (a && b && c) pts += 1; // conjunto completo
    const ids = items.map((p) => p.id);
    if (evita.some((e) => e.length === ids.length && ids.every((i) => e.includes(i)))) pts -= 50;
    res.push({ prendas: ids, puntos: pts, items });
  }
  res.sort((m, n) => n.puntos - m.puntos);
  const out = [], usadas = new Set();
  for (const r of res) { // varía la prenda principal para que no salgan todas iguales
    const clave = (r.items.find((p) => capaDe(p) === 'arriba') || r.items[0]).id + '|' + (r.items.find((p) => capaDe(p) === 'abajo') || { id: '' }).id;
    if (usadas.has(clave)) continue; usadas.add(clave);
    out.push({ prendas: r.prendas, puntos: Math.round(r.puntos * 10) / 10, motivo: motivo(r.items, ocasion, est, ultimoUso) });
    if (out.length >= 8) break;
  }
  return out;
}
function motivo(items, ocasion, est, ultimoUso) {
  const partes = [];
  const cs = [...new Set(items.map(colorDe).filter(Boolean))];
  if (cs.length) partes.push(cs.length === 1 ? `Todo en ${cs[0]}` : `${cs.slice(0, 3).join(' + ')}`);
  if (items.every((p) => temporadaDe(p).includes(est))) partes.push(`Va bien para ${est}`);
  const nuevo = items.filter((p) => !ultimoUso(p.id)).length;
  if (nuevo) partes.push('Estrenas combinación');
  return partes.join(' · ');
}
