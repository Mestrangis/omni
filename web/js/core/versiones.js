// En la app de Android, mira si hay una release mas nueva que la instalada.
import { VERSION, REPO } from '../config.js';
import { nativa } from './ui.js';

export const APK = `https://github.com/${REPO}/releases/latest/download/putedex.apk`;
const numero = (v) => v.replace(/^v/, '').split('.').reduce((s, n) => s * 1000 + (+n || 0), 0);
let respuesta;
export function hayActualizacion() {
  if (!nativa || VERSION === 'desarrollo') return Promise.resolve(null);
  respuesta ??= fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
    .then((r) => (r.ok ? r.json() : null))
    .then((r) => (r && numero(r.tag_name) > numero(VERSION) && r.assets.some((a) => a.name === 'putedex.apk') ? r.tag_name : null))
    .catch(() => null);
  return respuesta;
}
