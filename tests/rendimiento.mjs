// Mide cuanto tardan el inicio y la coleccion con muchas cartas, en Chrome sin ventana, con la CPU frenada
// y espera de red. Uso: node tests/rendimiento.mjs [carpeta web] [cartas] [repeticiones]
// Arranca su propio servidor (tests/nube-falsa.mjs) y su propio Chrome, y los cierra al acabar.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// FOTO: ms que tarda cada foto en llegar.
const FOTO = +(process.env.FOTO ?? 0);

const [web = 'web', cartas = '600', veces = '5'] = process.argv.slice(2);
const PUERTO = 5181, CPU = 4, ESPERA = 150, BASE = `http://localhost:${PUERTO}`;
const CHROME = process.env.CHROME ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((f) => fs.existsSync(f));
const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'putedex-medir-'));
const servidor = spawn(process.execPath, [path.join(import.meta.dirname, 'nube-falsa.mjs')], { env: { ...process.env, PUERTO, WEB: path.resolve(web), MUCHAS: cartas, ESPERA } });
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
const cerrar = async () => {
  servidor.kill(); chrome.kill();
  await new Promise((ok) => (chrome.exitCode !== null ? ok() : chrome.once('exit', ok)));
  try { fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* Chrome aun lo suelta */ }
};
const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

try {
  await new Promise((ok, mal) => { servidor.stdout.on('data', (d) => /http:/.test(d) && ok()); servidor.stderr.on('data', (d) => process.stderr.write(d)); servidor.once('exit', () => mal(new Error('El servidor no arranca'))); });
  const fichero = path.join(perfil, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(fichero); i++) await new Promise((ok) => setTimeout(ok, 50));
  const cdp = fs.readFileSync(fichero, 'utf8').split('\n')[0];
  const pagina = (await (await fetch(`http://127.0.0.1:${cdp}/json`)).json()).find((p) => p.type === 'page');
  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((ok) => ws.addEventListener('open', ok));
  let n = 0;
  const esperan = new Map(), fotos = [], datos = new Map();
  let bytes = 0;
  const pedir = (method, params = {}) => new Promise((ok, mal) => { const id = ++n; esperan.set(id, [ok, mal]); ws.send(JSON.stringify({ id, method, params })); });
  const jpeg = new Map(); // ancho -> base64
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const [ok, mal] = esperan.get(m.id); esperan.delete(m.id); return m.error ? mal(new Error(m.error.message)) : ok(m.result); }
    if (m.method === 'Network.responseReceived' && m.params.response.url.includes('/rest/v1/')) datos.set(m.params.requestId, 1);
    if (m.method === 'Network.loadingFinished' && datos.has(m.params.requestId)) bytes += m.params.encodedDataLength;
    if (m.method === 'Fetch.requestPaused') {
      const w = +(/w_(\d+)/.exec(m.params.request.url)?.[1] ?? 1000);
      fotos.push(w);
      const c = [...jpeg.keys()].find((k) => k >= w) ?? 1600;
      setTimeout(() => pedir('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'image/jpeg' }, { name: 'Cache-Control', value: 'max-age=9999' }, { name: 'Access-Control-Allow-Origin', value: '*' }], body: jpeg.get(c) }).catch(() => {}), FOTO);
    }
  });
  const evaluar = async (f, ...a) => {
    const r = await pedir('Runtime.evaluate', { expression: `(${f})(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await pedir('Page.enable'); await pedir('Network.enable'); await pedir('Runtime.enable');
  await pedir('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2.75, mobile: true });
  const ir = async (url) => { const carga = new Promise((ok) => { const f = (e) => { if (JSON.parse(e.data).method === 'Page.loadEventFired') { ws.removeEventListener('message', f); ok(); } }; ws.addEventListener('message', f); }); await pedir('Page.navigate', { url }); await carga; };
  await ir(`${BASE}/manifest.webmanifest`);
  // Fotos de mentira, con detalle, del ancho que se pide.
  for (const w of [24, 160, 240, 320, 480, 640, 1000, 1600]) {
    jpeg.set(w, await evaluar((w) => {
      const c = document.createElement('canvas'); c.width = w; c.height = (w * 2) / 3;
      const x = c.getContext('2d');
      for (let i = 0; i < 400; i++) { x.fillStyle = `hsl(${(i * 47) % 360} 60% ${30 + (i % 50)}%)`; x.fillRect(((i * 97) % 100) / 100 * w, ((i * 61) % 100) / 100 * c.height, w / 6, w / 9); }
      return c.toDataURL('image/jpeg', 0.8).split(',')[1];
    }, w));
  }
  await pedir('Fetch.enable', { patterns: [{ urlPattern: 'https://res.cloudinary.com/*' }] });
  const s = (await (await fetch(`${BASE}/functions/v1/acceso`, { method: 'POST', body: JSON.stringify({ accion: 'entrar', nombre: 'PRUEBA-1', codigo: '2580' }) })).json()).sesion;
  const id = JSON.parse(Buffer.from(s.access_token.split('.')[1], 'base64url')).sub;
  const cab = { Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' };
  await fetch(`${BASE}/rest/v1/rpc/tutorial_visto`, { method: 'POST', headers: cab, body: JSON.stringify({ t: 'cartas' }) });
  const contador = (await (await fetch(`${BASE}/rest/v1/contadores?select=id`, { headers: cab })).json())[0].id;
  await fetch(`${BASE}/rest/v1/usuarios?id=eq.${id}`, { method: 'PATCH', headers: cab, body: JSON.stringify({ inicio_contadores: `{${contador}}` }) });
  const sesion = JSON.stringify({ ...s, token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86000, user: { id, aud: 'authenticated', role: 'authenticated' } });
  // En cada pagina: cuando aparece (y se pinta) cada cosa y cuanto se bloquea la interfaz.
  await pedir('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const M = window.__m = { bloqueo: 0, nuevos: 0 };
    try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { M.bloqueo += Math.max(0, e.duration - 50); })).observe({ type: 'longtask', buffered: true }); } catch {}
    // Todas las fotos que se ven, puestas y decodificadas.
    const fotos = () => {
      const l = [...document.querySelectorAll('.crt-rejilla .crt-foto')].filter((x) => { const b = x.getBoundingClientRect(); return b.width && b.top < innerHeight && b.bottom > 0; });
      if (l.length > 2 && l.every((x) => { const i = x.querySelector('img'); return i?.complete && i.naturalWidth > 24; })) { M.fotos = performance.now(); return; }
      requestAnimationFrame(fotos);
    };
    window.__mirar = fotos;
    if (location.hash === '#/cartas') fotos();
    const BUSCA = { inicio: '.ini-lanzador a', completo: '.ini-cnt', rejilla: '.crt-rejilla a .crt' };
    const ver = () => { for (const k in BUSCA) if (!(k in M) && document.querySelector(BUSCA[k])) { M[k] = 0; requestAnimationFrame(() => setTimeout(() => { M[k] = performance.now(); })); } };
    new MutationObserver((l) => { for (const m of l) for (const x of m.addedNodes) if (x.nodeType === 1) M.nuevos += 1 + x.getElementsByTagName('*').length; ver(); }).observe(document, { childList: true, subtree: true });
  })()` });
  const quieto = async () => { // sin peticiones ni cambios durante 600 ms
    await evaluar(async () => { let a = -1, t = performance.now(); while (performance.now() - t < 600) { await new Promise((ok) => setTimeout(ok, 50)); const b = window.__m.nuevos + performance.getEntriesByType('resource').length; if (a !== b) { a = b; t = performance.now(); } } });
  };
  const limpiar = async (todo) => {
    await ir(`${BASE}/manifest.webmanifest`);
    if (todo) { await pedir('Storage.clearDataForOrigin', { origin: BASE, storageTypes: 'all' }); await pedir('Network.clearBrowserCache'); }
    await evaluar((v) => localStorage.setItem('omni-sesion', v), sesion);
  };
  const r = {};
  const anotar = (k, v) => (r[k] ??= []).push(v);
  const abrir = async (ruta, que, nombre) => {
    bytes = 0; fotos.length = 0;
    await ir(`${BASE}/${ruta}`);
    await evaluar(async (que) => { while (!window.__m[que]) await new Promise((ok) => setTimeout(ok, 20)); }, que);
    await quieto();
    const m = await evaluar(() => ({ ...window.__m, dom: document.getElementsByTagName('*').length }));
    return { m, nombre };
  };
  const freno = (rate) => pedir('Emulation.setCPUThrottlingRate', { rate });
  for (let i = 0; i < +veces; i++) {
    for (const [frio, sufijo] of [[true, 'primera vez'], [false, 'con cache']]) {
      await freno(1); await limpiar(frio); await freno(CPU);
      const a = await abrir('#/', 'completo', 'inicio');
      anotar(`Inicio, ${sufijo}: herramientas a la vista (ms)`, a.m.inicio);
      anotar(`Inicio, ${sufijo}: completo (ms)`, a.m.completo);
      anotar(`Inicio, ${sufijo}: interfaz bloqueada (ms)`, a.m.bloqueo);
    }
    for (const [frio, sufijo] of [[true, 'primera vez'], [false, 'con cache']]) {
      await freno(1); await limpiar(frio); await freno(CPU);
      const { m } = await abrir('#/cartas', 'rejilla', 'coleccion');
      anotar(`Coleccion, ${sufijo}: cartas a la vista (ms)`, m.rejilla);
      anotar(`Coleccion, ${sufijo}: fotos a la vista (ms)`, m.fotos);
      anotar(`Coleccion, ${sufijo}: interfaz bloqueada (ms)`, m.bloqueo);
      anotar(`Coleccion, ${sufijo}: fotos pedidas a la red`, fotos.length);
      anotar(`Coleccion, ${sufijo}: datos bajados (KB)`, bytes / 1024);
      anotar(`Coleccion, ${sufijo}: elementos en la pagina`, m.dom);
      anotar(`Coleccion, ${sufijo}: ancho de las miniaturas (px)`, Math.max(0, ...fotos));
    }
    // Desde el inicio ya abierto, tocar Cartas.
    await freno(1); await limpiar(false); await freno(CPU);
    await abrir('#/', 'completo', 'inicio');
    anotar('Del inicio a la coleccion (ms)', await evaluar(async () => {
      const t = window.__t = performance.now();
      document.querySelector('.ini-lanzador a[href="#/cartas"]').click();
      window.__mirar();
      while (!window.__m.rejilla) await new Promise((ok) => setTimeout(ok, 5));
      return window.__m.rejilla - t;
    }));
    anotar('Del inicio a la coleccion: fotos a la vista (ms)', await evaluar(async () => { while (!window.__m.fotos) await new Promise((ok) => setTimeout(ok, 5)); return window.__m.fotos - window.__t; }));
    await quieto();
    // Cambia un dato de una carta en el servidor y la app se entera.
    const [tarda, nuevos] = await evaluar(async (token, base) => {
      const datos = await import('/js/tools/cartas/datos.js');
      const c = datos.todo().cartas[2];
      await fetch(`${base}/medir/tocar?id=${c.id}&n=${Math.round(performance.now())}`);
      window.__m.nuevos = 0; window.__m.bloqueo = 0;
      await datos.refrescar();
      const t = performance.now();
      await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok)));
      await new Promise((ok) => setTimeout(ok, 500));
      return [window.__m.bloqueo, window.__m.nuevos];
    }, s.access_token, BASE);
    anotar('Cambia una carta: interfaz bloqueada (ms)', tarda);
    anotar('Cambia una carta: elementos recreados', nuevos);
    // Bajar por la coleccion: cuadros perdidos.
    const [fps, peor] = await evaluar(async () => {
      let n = 0, peor = 0, t = performance.now(); const t0 = t;
      while (performance.now() - t0 < 3000) { scrollBy(0, 60); const x = await new Promise(requestAnimationFrame); const a = performance.now(); peor = Math.max(peor, a - t); t = a; n++; }
      return [n / 3, peor];
    });
    // Como en la mano: el sensor de inclinacion manda lecturas sin parar mientras se baja y se sube.
    const [fps2, trabajo] = await evaluar(async () => {
      const n0 = performance.now(); let n = 0, g = 0, baja = -1, js = 0;
      const reloj = setInterval(() => { g++; dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 40 + 15 * Math.sin(g / 20), gamma: 15 * Math.cos(g / 17) })); }, 16);
      while (performance.now() - n0 < 3000) { if (scrollY <= 0) baja = 1; else if (scrollY + innerHeight >= document.documentElement.scrollHeight - 5) baja = -1; scrollBy(0, 12 * baja); await new Promise(requestAnimationFrame); n++; }
      clearInterval(reloj);
      let quietos = 0; const t1 = performance.now();
      const otro = setInterval(() => { g++; dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 40 + 15 * Math.sin(g / 20), gamma: 15 * Math.cos(g / 17) })); }, 16);
      while (performance.now() - t1 < 2000) { await new Promise(requestAnimationFrame); quietos++; }
      clearInterval(otro);
      return [n / 3, quietos / 2];
    });
    anotar('Con el sensor de inclinacion, moviendose: cuadros por segundo', fps2);
    anotar('Con el sensor de inclinacion, quieta: cuadros por segundo', trabajo);
    anotar('Bajando por la coleccion: cuadros por segundo', fps);
    anotar('Bajando por la coleccion: peor cuadro (ms)', peor);
  }
  const fin = Object.fromEntries(Object.entries(r).map(([k, l]) => [k, Math.round(mediana(l))]));
  console.log(JSON.stringify({ web, cartas: +cartas, veces: +veces, cpu: `${CPU}x mas lenta`, red: `${ESPERA} ms por peticion`, medianas: fin }, null, 1));
  if (process.env.CAPTURA) fs.writeFileSync(process.env.CAPTURA, Buffer.from((await pedir('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  ws.close();
} finally { await cerrar(); }
