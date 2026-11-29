/* «¿Me vale?»: comparar una prenda nueva con tu cuerpo y con tu prenda de referencia. Lógica pura, sin DOM.
 *
 * Holgura = contorno de la prenda − contorno de tu cuerpo (cm). Contorno de la prenda = 2 × medida en plano (sisa a sisa, cintura),
 * o el contorno de la tabla de la marca si lo das directamente.
 * Cada medida sale como −1 (justa/corta), 0 (bien) o +1 (holgada/larga).
 * TODOS los umbrales están en UMBRALES: es lo único que hay que tocar para ajustar el criterio. */

export const GRUPOS = {
  camiseta: { nombre: 'Camiseta, camisa o jersey', tipos: ['camiseta', 'camisa', 'jersey', 'sudadera'], capa: 'arriba' },
  abrigo: { nombre: 'Chaqueta, cazadora o abrigo', tipos: ['chaqueta', 'cazadora', 'abrigo', 'chaleco', 'forro polar'], capa: 'abrigo' },
  pantalon: { nombre: 'Pantalón', tipos: ['pantalón', 'vaquero'], capa: 'abajo' },
};
const sinTildes = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
export function grupoDe(tipo) {
  const t = sinTildes(tipo); if (!t) return null;
  for (const [g, d] of Object.entries(GRUPOS)) if (d.tipos.some((x) => sinTildes(x) === t) || d.tipos.some((x) => t.includes(sinTildes(x)))) return g;
  return null;
}
export const capaDe = (tipo) => { const g = grupoDe(tipo); if (g) return GRUPOS[g].capa; return sinTildes(tipo) === 'calzado' ? 'calzado' : null; };

/* ---- Umbrales (cm) ----
 * holgura: [máx. de «justa», máx. de «bien»]. Por debajo del primero = justa; entre ambos = bien; por encima del segundo = holgada.
 *   · Camisetas/camisas/jerséis: holgura de pecho respecto a tu contorno de pecho.
 *   · Chaquetas, cazadoras, abrigos, chalecos y forro polar: más margen porque llevas capas debajo (camisa, jersey o cazadora vaquera).
 *   · Pantalón: contra tu cintura (medida a la altura del ombligo). El pantalón se lleva más bajo y con tela que cede, por eso los
 *     valores son negativos (un pantalón de contorno ≈ 17 cm menor que tu cintura sigue dentro de «bien»).
 * hombros: diferencia entre los hombros en plano de la prenda (costura a costura) y los tuyos estimados (contorno de hombros ÷ FACTOR_HOMBROS).
 * referencia: tolerancia al compararse con la prenda de referencia: más de `justa` cm por debajo = justa; más de `holgada` por encima = holgada.
 * largos: tolerancia (cm) para largo, manga, tiro, entrepierna y bajo frente a la referencia (o a la estimación por altura en la entrepierna). */
export const UMBRALES = {
  holgura: {
    camiseta: { camiseta: [4, 14], camisa: [6, 16], jersey: [8, 20], sudadera: [8, 20] },
    abrigo: { _: [16, 28] },
    pantalon: { cintura: [-20, -6] },
  },
  hombros: { camiseta: [-1, 4], abrigo: [1, 7] },
  referencia: { contorno: { justa: 3, holgada: 5 }, plano: { justa: 1.5, holgada: 2.5 } },
  largos: { justa: 2, holgada: 3 },
};
export const FACTOR_HOMBROS = 2.35; // contorno de hombros ≈ 2,35 × ancho entre costuras de hombro (estimación)
export const PROPORCION_ENTREPIERNA = 0.45; // entrepierna ≈ 45 % de la altura (estimación cuando no hay referencia)

const R1 = (n) => Math.round(n * 10) / 10;
const ok = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
export const fmt = (n, signo = false) => `${signo && n > 0 ? '+' : ''}${R1(n).toLocaleString('es-ES', { maximumFractionDigits: 1 })}`;

/** Contorno de la prenda a partir de lo que se haya metido (contorno de tabla o 2 × plano). */
export const contornoDe = (contorno, plano) => (ok(contorno) ? contorno : ok(plano) ? plano * 2 : null);

/** Tolerancias de holgura para el tipo (justa, bien). */
export function umbralHolgura(tipo) {
  const g = grupoDe(tipo); if (!g) return null;
  const t = UMBRALES.holgura[g]; if (g === 'abrigo') return t._; if (g === 'pantalon') return t.cintura;
  return t[sinTildes(tipo)] || t.camiseta;
}
const clasifica = (v, [a, b]) => (v < a ? -1 : v > b ? 1 : 0);

/** Prenda de referencia más parecida: mismo tipo exacto > mismo grupo; a igualdad, la de contorno más cercano. */
export function buscaReferencia(prendas, tipo, contorno) {
  const g = grupoDe(tipo); if (!g) return null;
  const cands = prendas.filter((p) => p.referencia && grupoDe(p.tipo) === g && p.estado !== 'vendida');
  if (!cands.length) return null;
  const clave = g === 'pantalon' ? 'cintura' : 'sisa';
  const puntua = (p) => (sinTildes(p.tipo) === sinTildes(tipo) ? 0 : 1000) + (ok(contorno) && ok(p.plano[clave]) ? Math.abs(p.plano[clave] * 2 - contorno) : 50);
  return [...cands].sort((a, b) => puntua(a) - puntua(b))[0];
}

const ETQ = {
  holgura: ['Justa', 'Bien', 'Holgada'], largo: ['Corta', 'Bien', 'Larga'], tiro: ['Bajo', 'Bien', 'Alto'],
};

/**
 * c = { tipo, plano:{sisa,largo,hombros,manga,cintura,tiro,entrepierna,bajo}, contornoPecho, contornoCintura }
 * cuerpo = estado.probador.medidas · ref = prenda de referencia o null
 * Devuelve { grupo, filas:[{id,nombre,valor,unidad,estado,etiqueta,vsCuerpo,vsRef,detalle}], veredicto, nivel:'ok'|'justa'|'holgada'|'dudosa'|'sin', motivo, ref }.
 */
export function compara(c, cuerpo, ref) {
  const g = grupoDe(c.tipo);
  if (!g) return { grupo: null, filas: [], veredicto: 'Elige un tipo de prenda', nivel: 'sin', motivo: 'Necesito saber si es de arriba, un abrigo o un pantalón.', ref: null };
  const P = c.plano || {}, R = (ref && ref.plano) || {};
  const filas = []; const capas = g === 'abrigo';
  const U = UMBRALES.referencia;

  /* Contorno (pecho o cintura): contra el cuerpo y contra la referencia */
  const esPan = g === 'pantalon';
  const cont = esPan ? contornoDe(c.contornoCintura, P.cintura) : contornoDe(c.contornoPecho, P.sisa);
  const contRef = esPan ? contornoDe(null, R.cintura) : contornoDe(null, R.sisa);
  const cuerpoC = esPan ? cuerpo.cintura : cuerpo.pecho; const tengoC = ok(cuerpoC);
  if (cont != null && !tengoC && contRef == null) {
    return { grupo: g, filas: [], veredicto: 'Faltan tus medidas', nivel: 'sin', motivo: `Rellena tu ${esPan ? 'cintura' : 'pecho'} en «Mis medidas», o apunta una prenda de referencia que te quede bien.`, ref };
  }
  if (cont != null) {
    const hol = tengoC ? cont - cuerpoC : null; const um = umbralHolgura(c.tipo);
    const eB = tengoC ? clasifica(hol, um) : 0; let est = eB; let vsRef = null;
    if (contRef != null) { vsRef = cont - contRef; est = vsRef < -U.contorno.justa ? -1 : vsRef > U.contorno.holgada ? 1 : 0;
      if (!esPan && eB === -1 && hol < um[0] - 4) est = -1; // aunque se parezca a la referencia, si va muy corta de pecho para llevar capas, cuenta como justa
    }
    const nombre = esPan ? 'Cintura' : 'Pecho';
    const gauge = vsRef != null ? { v: vsRef, a: -U.contorno.justa, b: U.contorno.holgada } : { v: hol, a: um[0], b: um[1] };
    const txtCuerpo = tengoC ? `${fmt(hol, true)} cm sobre tu ${esPan ? 'cintura' : 'pecho'}` : '';
    filas.push({ id: esPan ? 'cintura' : 'pecho', nombre, clave: true, valor: cont, unidad: 'contorno', estado: est, etiqueta: ETQ.holgura[est + 1], vsCuerpo: hol, vsRef, nivelCuerpo: eB, gauge,
      detalle: [txtCuerpo, vsRef != null ? `${fmt(vsRef, true)} cm vs tu referencia` : ''].filter(Boolean).join(' · ') });
  }
  /* Hombros (arriba y abrigo) */
  if (!esPan && ok(P.hombros) && (ok(cuerpo.hombros) || ok(R.hombros))) {
    const tengoH = ok(cuerpo.hombros); const mios = tengoH ? cuerpo.hombros / FACTOR_HOMBROS : null; const dif = tengoH ? P.hombros - mios : null; const um = UMBRALES.hombros[capas ? 'abrigo' : 'camiseta'];
    const eB = tengoH ? clasifica(dif, um) : 0; let est = eB; let vsRef = null;
    if (ok(R.hombros)) { vsRef = P.hombros - R.hombros; est = vsRef < -U.plano.justa ? -1 : vsRef > U.plano.holgada ? 1 : 0; if (eB === -1 && dif < um[0] - 2) est = -1; }
    const gauge = vsRef != null ? { v: vsRef, a: -U.plano.justa, b: U.plano.holgada } : { v: dif, a: um[0], b: um[1] };
    filas.push({ id: 'hombros', nombre: 'Hombros', clave: true, valor: P.hombros, unidad: 'plano', estado: est, etiqueta: ETQ.holgura[est + 1], vsCuerpo: dif, vsRef, nivelCuerpo: eB, gauge,
      detalle: [tengoH ? `${fmt(dif, true)} cm sobre tus hombros (≈ ${fmt(mios)} cm)` : '', vsRef != null ? `${fmt(vsRef, true)} cm vs tu referencia` : ''].filter(Boolean).join(' · ') });
  }
  /* Largos: solo contra la referencia (la entrepierna, también contra tu altura) */
  const largos = esPan ? [['tiro', 'Tiro', ETQ.tiro], ['entrepierna', 'Entrepierna', ETQ.largo], ['bajo', 'Bajo', ETQ.holgura]] : [['largo', 'Largo', ETQ.largo], ['manga', 'Manga', ETQ.largo]];
  for (const [k, nombre, etq] of largos) {
    if (!ok(P[k])) continue;
    let base = null, quien = '';
    if (ok(R[k])) { base = R[k]; quien = 'tu referencia'; } else if (k === 'entrepierna' && ok(cuerpo.altura)) { base = cuerpo.altura * PROPORCION_ENTREPIERNA; quien = 'lo esperable para tu altura'; }
    if (base == null) { filas.push({ id: k, nombre, valor: P[k], unidad: 'plano', estado: null, etiqueta: 'Sin referencia', vsRef: null, detalle: 'Apunta esta medida en tu prenda de referencia para compararla.' }); continue; }
    const d = P[k] - base; const est = d < -UMBRALES.largos.justa ? -1 : d > UMBRALES.largos.holgada ? 1 : 0;
    filas.push({ id: k, nombre, valor: P[k], unidad: 'plano', estado: est, etiqueta: etq[est + 1], vsRef: quien === 'tu referencia' ? d : null, gauge: { v: d, a: -UMBRALES.largos.justa, b: UMBRALES.largos.holgada }, detalle: `${fmt(d, true)} cm vs ${quien}` });
  }
  if (!filas.length) return { grupo: g, filas, veredicto: 'Faltan medidas', nivel: 'sin', motivo: esPan ? 'Apunta al menos la cintura (en plano o el contorno de la tabla).' : 'Apunta al menos el sisa a sisa (o el contorno de pecho de la tabla).', ref };

  /* Veredicto: manda lo importante (pecho/cintura y hombros); los largos matizan */
  const claves = filas.filter((f) => f.clave); const justas = claves.filter((f) => f.estado === -1), holg = claves.filter((f) => f.estado === 1);
  const otras = filas.filter((f) => !f.clave && f.estado != null && f.estado !== 0);
  const nm = (L) => L.map((f) => f.nombre.toLowerCase()).join(' y ');
  const capasTxt = ' para llevar camisa, jersey o cazadora vaquera debajo';
  let veredicto, nivel, motivo;
  if (!claves.length) { veredicto = 'Revisión parcial'; nivel = 'dudosa'; motivo = 'Sin pecho ni cintura no puedo decirte si te vale; mira los largos.'; }
  else if (justas.length && holg.length) { veredicto = 'Dudosa'; nivel = 'dudosa'; motivo = `Va justa de ${nm(justas)} pero holgada de ${nm(holg)}.`; }
  else if (justas.length) { veredicto = 'Te quedará justa'; nivel = 'justa'; motivo = capas ? `Poco margen de ${nm(justas)}${capasTxt}.` : `Poco margen de ${nm(justas)}${esPan ? '' : ' respecto a tu cuerpo'}.`; }
  else if (holg.length) { veredicto = 'Te quedará holgada'; nivel = 'holgada'; motivo = capas ? `Mucho margen de ${nm(holg)}: te sobrará aun con capas debajo.` : `Le sobra ${nm(holg)}: te quedará grande.`; }
  else { veredicto = 'Te vale'; nivel = 'ok'; motivo = capas ? `Margen justo de ${nm(claves)}${capasTxt}.` : ref ? `Muy parecida a tu ${tituloRef(ref)} en ${nm(claves)}.` : `Holgura adecuada en ${nm(claves)}.`; }
  if (otras.length && nivel === 'ok') motivo += ` Ojo: ${otras.map((f) => `${f.nombre.toLowerCase()} ${f.etiqueta.toLowerCase()}`).join(', ')}.`;
  return { grupo: g, filas, veredicto, nivel, motivo, ref };
}
export const tituloRef = (p) => [p.marca, p.modelo].filter(Boolean).join(' ') || p.tipo || 'prenda';

/** Tamaño real (cm) de la prenda para el probador a escala: { alto } si hay largo, o { ancho } aproximado; null si faltan datos. */
export function tamanoReal(p) {
  const P = p.plano || {}; const g = grupoDe(p.tipo);
  if (g === 'pantalon') { if (ok(P.tiro) && ok(P.entrepierna)) return { alto: P.tiro + P.entrepierna, origen: 'tiro + entrepierna' }; return null; }
  if (ok(P.largo)) return { alto: P.largo, origen: 'largo' };
  if (ok(P.sisa)) return { ancho: P.sisa + (ok(P.manga) ? 2 * P.manga * 0.75 : 0), origen: ok(P.manga) ? 'sisa a sisa y manga (aprox.)' : 'sisa a sisa (aprox.)' };
  return null;
}

/* ---- Importación de medidas por fragmento de URL (#medidas=…) ----
 * El fragmento nunca viaja al servidor. Admite JSON ({"pecho":100,…}) o pares «clave:valor» separados por comas.
 * Devuelve { medidas } con números válidos, o { error } si algo no cuadra (no se aplica nada a medias). */
export const CLAVES_MEDIDAS = ['pecho', 'cintura', 'abdomen', 'cadera', 'cuello', 'hombros', 'altura', 'peso'];
export function parseFragmentoMedidas(hash) {
  const m = /^#?medidas=(.*)$/s.exec(hash || ''); if (!m) return null;
  let txt; try { txt = decodeURIComponent(m[1].replace(/\+/g, ' ')).trim(); } catch { return { error: 'El enlace de medidas no está bien codificado.' }; }
  let crudo = {};
  if (txt.startsWith('{')) { try { crudo = JSON.parse(txt); } catch { return { error: 'El JSON de las medidas no es válido.' }; } if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) return { error: 'El JSON de las medidas no es válido.' }; }
  else for (const par of txt.split(',')) { if (!par.trim()) continue; const i = par.indexOf(':'); if (i < 1) return { error: `«${par.trim().slice(0, 30)}» no es un par clave:valor.` }; crudo[par.slice(0, i).trim().toLowerCase()] = par.slice(i + 1).trim(); }
  const medidas = {};
  for (const [k0, v] of Object.entries(crudo)) {
    const k = sinTildes(k0);
    if (k === 'fecha') {
      const f = String(v).trim(); const d = new Date(f + 'T00:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== f) return { error: `La fecha «${f.slice(0, 20)}» no es válida (usa AAAA-MM-DD).` };
      medidas.fecha = f; continue;
    }
    if (!CLAVES_MEDIDAS.includes(k)) return { error: `«${String(k0).slice(0, 20)}» no es una medida conocida.` };
    const n = typeof v === 'number' ? v : (typeof v === 'string' && /^\d{1,3}([.,]\d{1,2})?$/.test(v.trim()) ? Number(v.trim().replace(',', '.')) : NaN);
    if (!Number.isFinite(n) || n <= 0 || n > 300) return { error: `El valor de «${k}» no es un número válido.` };
    medidas[k] = Math.round(n * 100) / 100;
  }
  if (!CLAVES_MEDIDAS.some((k) => k in medidas)) return { error: 'No hay ninguna medida en el enlace.' };
  return { medidas };
}
