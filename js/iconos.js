/* Iconos SVG (trazo) y marcador de prenda sin foto. */
const S = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
export const ICO = {
  armario: S('<path d="M12 8.2a2.6 2.6 0 1 0-2.6-2.6"/><path d="M12 8.2V10l8.6 5.6a1.4 1.4 0 0 1-.8 2.6H4.2a1.4 1.4 0 0 1-.8-2.6L12 10"/>'),
  lupa: S('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
  etiqueta: S('<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7a1 1 0 0 1 .7.3l7.3 7.3a1 1 0 0 1 0 1.4l-7.7 7.7a1 1 0 0 1-1.4 0l-7.3-7.3a1 1 0 0 1-.3-.7z"/><circle cx="8.2" cy="8.2" r="1.3"/>'),
  corazon: S('<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>'),
  mas: S('<circle cx="12" cy="12" r="9"/><path d="M8 12h.01M12 12h.01M16 12h.01" stroke-width="2.6"/>'),
  cerrar: S('<path d="m6 6 12 12M18 6 6 18"/>'),
  camara: S('<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
  filtro: S('<path d="M4 6h16M7 12h10M10 18h4"/>'),
  copiar: S('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  mas1: S('<path d="M12 5v14M5 12h14"/>'),
  persona: S('<circle cx="12" cy="5.5" r="2.6"/><path d="M8 21v-6.2L6.2 10.6A1.8 1.8 0 0 1 7.9 8.2h8.2a1.8 1.8 0 0 1 1.7 2.4L16 14.8V21"/><path d="M12 11v10"/>'),
  conjuntos: S('<path d="M12 7.5a2.3 2.3 0 1 0-2.3-2.3"/><path d="M12 7.5v2L3.6 15a1.4 1.4 0 0 0 .8 2.5h15.2a1.4 1.4 0 0 0 .8-2.5L12 9.5"/><path d="M8 20.5h8"/>'),
  calendario: S('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  web: S('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.8 5.3 3.8 8.5s-1.2 6.1-3.8 8.5c-2.6-2.4-3.8-5.3-3.8-8.5S9.4 5.9 12 3.5z"/>'),
  varita: S('<path d="m5 19 9-9"/><path d="m13 6 1-2.5L15 6l2.5 1L15 8l-1 2.5L13 8l-2.5-1z"/><path d="M18 14l.6-1.4.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6z"/>'),
  pincel: S('<path d="M14.5 5.5 18.5 9.5 9 19H5v-4z"/><path d="m13 7 4 4"/>'),
  flecha: S('<path d="M9 5l7 7-7 7"/>'),
  refrescar: S('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 5v6h-6"/>'),
  basura: S('<path d="M4 7h16M10 7V4h4v3M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/>'),
  camiseta: S('<path d="M8 3 3 6.5 5.5 10 8 8.5V21h8V8.5l2.5 1.5L21 6.5 16 3c-.6 1.6-2.2 2.5-4 2.5S8.6 4.6 8 3z"/>'),
  pantalon: S('<path d="M7 3h10l1.6 18h-5.2L12 9.5 10.6 21H5.4z"/><path d="M7.3 6.5h9.4"/>'),
  chaqueta: S('<path d="M9 3 4 6l-1 14h4.2l.8-8.5V21h8V11.5l.8 8.5H21L20 6l-5-3-3 3z"/><path d="M12 6v15"/>'),
  calzado: S('<path d="M3 16.5c0-2.3 1.2-3.6 3.2-3.8L9 7.5l2.2 2c1.6 1.4 3.6 1.8 6 2.8 2.2.9 3.8 2 3.8 4.2V18H3z"/><path d="M3 18h18"/>'),
};
export const TIPOS = ['pantalón', 'vaquero', 'camisa', 'camiseta', 'jersey', 'sudadera', 'forro polar', 'chaqueta', 'cazadora', 'abrigo', 'chaleco', 'calzado', 'accesorio', 'otro'];
const GRUPOS = {
  pantalon: ['pantalon', 'vaquero'], camiseta: ['camiseta', 'camisa', 'jersey', 'sudadera'],
  chaqueta: ['chaqueta', 'cazadora', 'abrigo', 'chaleco', 'forro polar'], calzado: ['calzado'],
};
export function iconoTipo(tipo) {
  const t = String(tipo || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  for (const [ico, tipos] of Object.entries(GRUPOS)) if (tipos.some((x) => t.includes(x))) return ICO[ico];
  return ICO.armario;
}
export function iniciales(marca) {
  const p = String(marca || '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return '';
  return (p.length === 1 ? p[0].slice(0, 2) : p[0][0] + p[1][0]).toUpperCase();
}
