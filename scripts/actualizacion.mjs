// Prepara lo que usan las apps instaladas para actualizarse (ver web/js/core/actualizar.js y ActualizadorPlugin.java):
// web.zip (el _site sellado) y actualizacion.json. Decide solo si la release necesita APK nuevo: compara la huella
// de la parte nativa (codigo Android, plugins de Capacitor y su configuracion) con la de la release anterior.
// Si no ha cambiado, las apps con ese APK se actualizan en caliente; si ha cambiado, apkMin sube a esta version.
// Uso (en CI, tras sellar): node scripts/actualizacion.mjs <version> <codigo> <tag> [actualizacion-anterior.json]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const [version, codigo, tag, anterior] = process.argv.slice(2);
if (!version || !+codigo || !tag) throw new Error('Uso: node scripts/actualizacion.mjs <version> <codigo> <tag> [anterior.json]');
const REPO = /REPO = '([^']+)'/.exec(fs.readFileSync('web/js/config.js', 'utf8'))[1];

// Huella nativa: todo lo que acaba en el APK salvo la web.
const archivos = [];
const recorrer = (d) => {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name).replaceAll('\\', '/');
    if (f.isDirectory()) { if (!/\/assets$/.test(p)) recorrer(p); } else archivos.push(p);
  }
};
recorrer('android/app/src/main');
archivos.push('android/app/build.gradle', 'android/build.gradle', 'android/variables.gradle', 'capacitor.config.json');
const h = crypto.createHash('sha256');
for (const f of archivos.sort()) if (fs.existsSync(f)) h.update(f).update(fs.readFileSync(f));
const paquetes = JSON.parse(fs.readFileSync('package.json', 'utf8')).dependencies;
const bloqueo = JSON.parse(fs.readFileSync('package-lock.json', 'utf8')).packages ?? {};
for (const n of Object.keys(paquetes).filter((n) => n.startsWith('@capacitor/')).sort()) h.update(n).update(bloqueo[`node_modules/${n}`]?.version ?? paquetes[n]);
const nativo = h.digest('hex').slice(0, 16);

let previo = null;
try { previo = anterior && JSON.parse(fs.readFileSync(anterior, 'utf8')); } catch { previo = null; }
const apkMin = process.env.FORZAR_APK !== '1' && previo?.nativo === nativo ? previo.apkMin : +codigo;

fs.rmSync('web.zip', { force: true });
execFileSync('zip', ['-qrX', '../web.zip', '.', '-x', 'icons/iphone/*'], { cwd: '_site', stdio: 'inherit' });
const zip = fs.readFileSync('web.zip');
const base = `https://github.com/${REPO}/releases/download/${tag}/`;
const m = { version, codigo: +codigo, apkMin, nativo, apk: `${base}putedex.apk`,
  web: { url: `${base}web.zip`, sha256: crypto.createHash('sha256').update(zip).digest('hex'), bytes: zip.length } };
fs.writeFileSync('actualizacion.json', JSON.stringify(m, null, 2));
console.log(`${version}: ${apkMin === +codigo ? 'necesita APK nuevo' : `solo web (vale desde el APK ${apkMin})`}; nativo ${nativo}; web.zip ${zip.length} bytes`);
