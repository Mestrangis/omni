// Copia a web/ las librerias y fuentes de node_modules. Solo hace falta al actualizarlas.
import fs from 'node:fs';
import esbuild from 'esbuild';

const nm = 'node_modules/';
const copiar = (de, a) => fs.copyFileSync(nm + de, 'web/' + a);
const sinMapa = (de, a) =>
  fs.writeFileSync('web/' + a, fs.readFileSync(nm + de, 'utf8').replace(/\n?\/\/# sourceMappingURL=.*\s*$/, '\n'));

sinMapa('@supabase/supabase-js/dist/umd/supabase.js', 'vendor/supabase.js');
sinMapa('cropperjs/dist/cropper.min.js', 'vendor/cropper.js');
copiar('cropperjs/dist/cropper.min.css', 'vendor/cropper.css');
sinMapa('@capacitor/core/dist/capacitor.js', 'vendor/capacitor.js');

// El mapa de La caza. Se rebaja a lo que entienden los iPhone y Android con unos anos.
for (const f of ['maplibre-gl', 'maplibre-gl-worker']) {
  const { code } = esbuild.transformSync(fs.readFileSync(`${nm}maplibre-gl/dist/${f}.mjs`, 'utf8'), { target: ['chrome87', 'safari15'], format: 'esm', minify: true, legalComments: 'none' });
  fs.writeFileSync(`web/vendor/${f}.js`, `/* MapLibre GL JS ${JSON.parse(fs.readFileSync(nm + 'maplibre-gl/package.json', 'utf8')).version}. BSD-3-Clause, ver maplibre-LICENCIA.txt */\n${code}`);
}
copiar('maplibre-gl/LICENSE.txt', 'vendor/maplibre-LICENCIA.txt');

const V = '@fontsource-variable/', F = '@fontsource/';
const fuentes = [
  // familia, paquete, archivo sin subconjunto, estilo, peso, extra
  ['Arimo', V + 'arimo', 'arimo-*-wght-normal', 'normal', '400 700'],
  ['IBM Plex Sans Condensed', F + 'ibm-plex-sans-condensed', 'ibm-plex-sans-condensed-*-500-normal', 'normal', '500'],
  ['Archivo', V + 'archivo', 'archivo-*-wdth-normal', 'normal', '100 900', 'font-stretch:62% 125%;'],
  ['Anton', F + 'anton', 'anton-*-400-normal', 'normal', '400'],
  ['Bebas Neue', F + 'bebas-neue', 'bebas-neue-*-400-normal', 'normal', '400'],
  ['Big Shoulders Display', V + 'big-shoulders-display', 'big-shoulders-display-*-wght-normal', 'normal', '100 900'],
  ['DM Serif Display', F + 'dm-serif-display', 'dm-serif-display-*-400-normal', 'normal', '400'],
  ['DM Serif Display', F + 'dm-serif-display', 'dm-serif-display-*-400-italic', 'italic', '400'],
  ['Space Mono', F + 'space-mono', 'space-mono-*-400-normal', 'normal', '400'],
  ['Space Mono', F + 'space-mono', 'space-mono-*-700-normal', 'normal', '700'],
  ['Unbounded', V + 'unbounded', 'unbounded-*-wght-normal', 'normal', '200 900'],
  ['Nunito', V + 'nunito', 'nunito-*-wght-italic', 'italic', '200 1000'],
  ['Nunito', V + 'nunito', 'nunito-*-wght-normal', 'normal', '200 1000'],
];
const rangos = {
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
};
let css = '/* Generado por scripts/vendor.mjs. Fuentes con licencia SIL OFL 1.1 (ver fonts/LICENCIAS.txt). */\n';
let licencias = '';
for (const [familia, paquete, archivo, estilo, peso, extra = ''] of fuentes) {
  for (const [sub, rango] of Object.entries(rangos)) {
    const n = archivo.replace('*', sub) + '.woff2';
    copiar(`${paquete}/files/${n}`, 'fonts/' + n);
    css += `@font-face{font-family:'${familia}';font-style:${estilo};font-weight:${peso};${extra}font-display:swap;src:url(${n}) format('woff2');unicode-range:${rango}}\n`;
  }
  const lic = fs.readFileSync(`${nm}${paquete}/LICENSE`, 'utf8');
  if (!licencias.includes(`===== ${familia} =====`)) licencias += `===== ${familia} =====\n${lic}\n\n`;
}
fs.writeFileSync('web/fonts/fuentes.css', css);
fs.writeFileSync('web/fonts/LICENCIAS.txt', licencias);
console.log('Librerias y fuentes copiadas');
