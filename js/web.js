/* Búsqueda de prendas en la web a través del servidor casero (Mis apps). El navegador NO hace la búsqueda ni lleva claves. */
import { estado } from './db.js';

export const servidor = () => (estado.ajustes.servidor || '').replace(/\/+$/, '');
export const imagenUrl = (url) => `${servidor()}/api/mi-armario/imagen?url=${encodeURIComponent(url)}`;

export class ErrorWeb extends Error { constructor(msg, sinServidor = false) { super(msg); this.sinServidor = sinServidor; } }

async function pide(ruta, ms) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(servidor() + ruta, { signal: ctl.signal, credentials: 'omit', cache: 'no-store' }); }
  catch { throw new ErrorWeb('Conecta Tailscale para buscar en la web', true); }
  finally { clearTimeout(t); }
}
/** ¿Responde el servidor casero? (rápido) */
export async function disponible() { try { const r = await pide('/api/estado', 4000); return r.ok; } catch { return false; } }

export async function busca(q) {
  const r = await pide('/api/mi-armario/buscar?q=' + encodeURIComponent(q), 25000);
  let j = null; try { j = await r.json(); } catch { /* sin cuerpo */ }
  if (!r.ok) throw new ErrorWeb((j && j.error) || 'No he podido buscar ahora.');
  return j;
}
export async function descargaImagen(url) {
  const r = await fetch(imagenUrl(url), { credentials: 'omit' }).catch(() => { throw new ErrorWeb('Conecta Tailscale para buscar en la web', true); });
  if (!r.ok) throw new ErrorWeb('No he podido descargar la foto.');
  return r.blob();
}
