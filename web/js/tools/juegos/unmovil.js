// El impostor con un solo movil: pasa de mano en mano, cada cual mira su palabra y la tapa antes de pasarlo.
// Aqui siempre salen nombres (nunca "Tu"): el movil lo tiene otra persona.
import { html, pintar as poner } from '../../core/html.js';
import { aviso, confirmar, elegir, vibrar } from '../../core/ui.js';
import { mensaje } from '../../core/nube.js';
import { mantener } from '../../core/despierta.js';
import { volver } from '../../app.js';
import { jugadores, cara, alAzar, barajar } from '../azar/piezas.js';
import * as datos from './datos.js';
import { ajustar } from './piezas.js';
import { noMola } from './nomola.js';
import { ic, etq, boton, pie, cuerpo } from './mesa.js';
import { marco, contenido, vestir, verReglas } from './partida.js';
import { tapa, alMantener, quienVota } from './impostor.js';

export function montar(raiz) {
  const j = jugadores({ conNombre: true });
  let vivo = true, fase = 'gente', modo = 'sin', categoria = null, vueltas = null, tot = null, ocupado = false;
  let orden = [], i = 0, carta = null, impostor = null, visto = false, sale = 0, senalado = null, gana = false, acierta = null, puntos = {}, ronda = 0, usadas = [];
  const cuantas = () => vueltas ?? (orden.length === 3 ? 2 : 1), clave = (x) => x.id, quien = (id) => orden.find((x) => x.id === id);
  const cab = (t) => html`<b class="jp-donde">Un solo móvil</b><button type="button" class="jp-redondo" data-reglas aria-label="Reglas">?</button>${t}`;
  const caraDe = (x, t) => cara(x, t);
  const fila = (n, t, v) => html`<button type="button" class="jp-op" data-op="${n}"><span>${t}</span><b>${v}</b>${ic('sigue', 16)}</button>`;
  function pantalla() {
    if (fase === 'gente') {
      const n = j.lista().length, mal = n < 3 ? `Hacen falta al menos 3 personas: ${n === 0 ? 'no hay nadie' : `hay ${n}`}.` : n > 15 ? 'Como mucho, 15 personas.' : '';
      return marco('impostor', cab(contenido('impostor')), html`${cuerpo(html`<h1>El impostor</h1><p class="jp-frase">Todos tienen la misma palabra. Menos uno.</p>
        <div class="jp-seg"><a href="#/juegos/impostor">${ic('moviles', 20)}Varios móviles</a><button type="button" aria-pressed="true">${ic('movil', 20)}Un solo móvil</button></div>
        ${j.pintar('¿Quién juega?')}
        <section class="jp-ops">${etq('El impostor')}<div class="jp-seg">${[['sin', 'Sin palabra'], ['parecida', 'Palabra parecida']].map(([k, t]) => html`<button type="button" data-modo="${k}" aria-pressed="${String(modo === k)}">${t}</button>`)}</div>
          <p class="jp-suave">${modo === 'sin' ? 'Sabe que es el impostor y ve la categoría.' : 'Recibe una palabra parecida y nadie le avisa.'}</p>
          ${fila('categoria', 'Categoría', categoria ?? 'Todas')}${fila('vueltas', 'Vueltas de pistas', vueltas ?? `${n === 3 ? 2 : 1} · según la gente`)}</section>`)}
        ${pie(mal && html`<p class="jp-aguarda quieta">${mal}</p>`, boton('Empezar', { dato: 'data-empezar', ico: 'chispa', no: ocupado || !!mal }))}`);
    }
    const c = cab(html`<span class="jp-ronda">Ronda ${ronda}</span>`), x = orden[i];
    if (fase === 'pasar') return marco('impostor', c, html`${cuerpo(html`<div class="jp-centro pasar">${ic('pasar', 64)}${etq(`Persona ${i + 1} de ${orden.length}`)}${caraDe(x, 112)}<h2 class="jp-t1">Pásale el móvil a ${x.texto}</h2><p>El resto, mirad para otro lado.</p></div>`, 'medio')}${pie(boton(`Soy ${x.texto}`, { dato: 'data-soy' }))}`);
    if (fase === 'ver') return marco('impostor', c, html`${cuerpo(html`<div class="jp-centro"><div class="jp-de centro">${caraDe(x, 40)}<b>${x.texto}</b></div></div>${tapa()}`, 'medio')}${pie(boton(i + 1 < orden.length ? `Tapar y pasar a ${orden[i + 1].texto}` : 'Tapar y empezar las pistas', { dato: 'data-tapar', no: !visto, ico: 'candado' }))}`);
    if (fase === 'corro') {
      const n = orden.length, r = n > 10 ? 43 : n > 6 ? 39 : 36;
      return marco('impostor', c, html`${cuerpo(html`<h2 class="jp-t1 menor">Pistas en corro</h2><p class="jp-suave">Empieza ${orden[sale].texto} y seguid por orden. Una palabra cada persona${cuantas() > 1 ? `, ${cuantas() === 2 ? 'dos' : 'tres'} vueltas` : ''}.</p>
        <div class="jp-corro${n > 10 ? ' muchos' : ''}">${ic('corro', 110)}${orden.map((_, k) => { const y = orden[(sale + k) % n], a = (k / n) * 2 * Math.PI; return html`<div class="${k ? '' : 'sale'}" style="left:${(50 + r * Math.sin(a)).toFixed(1)}%;top:${(48 - r * Math.cos(a)).toFixed(1)}%">${caraDe(y, n > 10 ? 34 : n > 6 ? 44 : 60)}<b>${k ? '' : 'Empieza '}${y.texto}</b></div>`; })}</div>`)}${pie(boton(cuantas() > 1 ? 'Ya hemos dado las vueltas' : 'Ya hemos dado la vuelta', { dato: 'data-senalad' }))}`);
    }
    if (fase === 'senalad') return marco('impostor', c, html`${cuerpo(html`<h2 class="jp-t1 menor">A la de tres, señalad</h2><p class="jp-suave">¿A quién señala más gente? Tocad a esa persona.</p>${quienVota(orden.map((y) => ({ id: clave(y), nombre: y.texto, cara: caraDe(y, 56) })), senalado, 'data-u')}
      <button type="button" class="jp-enlace${senalado === 'empate' ? ' marcado' : ''}" data-u="empate">Hay empate: nadie destaca</button>`)}${pie(boton(!senalado ? 'Elegid a alguien' : senalado === 'empate' ? 'Revelar quién era' : `Revelar si es ${quien(senalado).texto}`, { dato: 'data-revelar', no: !senalado }))}`);
    const imp = quien(impostor), preg = gana && modo === 'sin' && acierta === null;
    return marco('impostor', c, html`${cuerpo(html`<div class="jp-revela">${etq('El impostor era')}<i>${caraDe(imp, 120)}<em>${ic('impostor', 28)}</em></i><h2 data-ajusta="26">${imp.texto}</h2><b class="${gana ? '' : 'escapa'}">${gana ? 'Pillado' : 'Se escapa'}</b></div>
      ${preg ? html`<div class="jp-centro"><h2 class="jp-t2">Última oportunidad</h2><p>${imp.texto}, di en voz alta qué palabra crees que era. El resto dice si aciertas.</p></div>`
        : html`<div class="jp-tarjeta"><div class="jp-dos arriba"><div>${etq('La palabra era')}<h3>${carta.palabra}</h3></div>${modo === 'parecida' && html`<div class="der">${etq('La parecida')}<h3 class="suave">${carta.parecida}</h3></div>`}</div>${acierta && html`<p class="jp-suave">Ha acertado la palabra: +1</p>`}${noMola('impostor', carta.id, 'impostor')}</div>
        <div class="jp-tarjeta">${etq('Marcador')}<div class="jp-filas lisas">${[...orden].sort((a, b) => (puntos[b.id] ?? 0) - (puntos[a.id] ?? 0)).map((y) => html`<div>${caraDe(y, 32)}<span><b>${y.texto}</b><small>${ganado(y.id) ? `+${ganado(y.id)} en esta ronda` : ''}</small></span><strong class="jp-mas">${puntos[y.id] ?? 0}</strong></div>`)}</div></div>`}`)}
      ${preg ? pie(boton('Ha acertado: +1', { dato: 'data-acierta="1"' }), boton('No ha acertado', { dato: 'data-acierta=""', suave: true })) : pie(boton('Otra ronda', { dato: 'data-empezar', ico: 'otra', no: ocupado }), boton('Terminar', { dato: 'data-terminar', suave: true }))}`);
  }
  const ganado = (id) => (gana ? (id === impostor ? (acierta ? 1 : 0) : 1) : id === impostor ? 3 : 0);
  function dibujar() {
    if (!vivo) return;
    poner(raiz, pantalla());
    ajustar(raiz);
    alMantener(raiz, () => (orden[i].id === impostor ? (modo === 'sin' ? { impostor: true, categoria: carta.categoria } : { palabra: carta.parecida, categoria: carta.categoria }) : { palabra: carta.palabra, categoria: carta.categoria }), () => { if (!visto) { visto = true; dibujar(); } });
  }
  const pasa = (f) => { fase = f; vibrar(15); dibujar(); scrollTo(0, 0); };
  async function empezar() {
    ocupado = true; dibujar();
    try {
      if (fase === 'gente') usadas = []; // partida nueva
      carta = await datos.sacarImpostor(usadas, categoria);
      usadas = [...usadas, carta.id];
      if (fase === 'gente') { orden = barajar(j.lista().map((x) => ({ ...x, id: x.id }))); puntos = {}; ronda = 0; }
      ronda++; i = 0; visto = false; senalado = null; acierta = null; gana = false; impostor = orden[alAzar(orden.length)].id; sale = alAzar(orden.length); fase = 'pasar';
    } catch (e) { aviso(mensaje(e)); }
    ocupado = false; dibujar(); scrollTo(0, 0);
  }
  const sumar = () => orden.forEach((x) => { puntos[x.id] = (puntos[x.id] ?? 0) + ganado(x.id); });
  const pulsar = async (e) => {
    const en = (x) => e.target.closest(x);
    if (en('[data-volver]')) {
      if (fase === 'gente') return volver('#/juegos');
      if (await confirmar('Dejar la partida', 'Se pierde la ronda y el marcador.', 'Dejarla', { oscura: true })) pasa('gente');
      return;
    }
    if (en('[data-reglas]')) return verReglas('impostor');
    if (fase === 'gente' && j.pulsar(e)) return dibujar();
    if (en('[data-modo]')) { modo = en('[data-modo]').dataset.modo; return dibujar(); }
    if (en('[data-op]')) {
      const cat = en('[data-op]').dataset.op === 'categoria';
      const r = await elegir({ titulo: cat ? 'Categoría' : 'Vueltas de pistas', oscura: true, opciones: (cat ? [['', 'Todas'], ...Object.entries(tot?.categorias ?? {}).sort().map(([k, n]) => [k, `${k} · ${n}`])] : [['', 'Según la gente: dos si sois tres, una si sois más'], ['1', 'Una'], ['2', 'Dos'], ['3', 'Tres']]).map(([id, nombre]) => ({ id, nombre })) });
      if (r === null) return;
      if (cat) categoria = r || null; else vueltas = r ? +r : null;
      return dibujar();
    }
    if (en('[data-empezar]')) return ocupado || empezar();
    if (en('[data-soy]')) { visto = false; return pasa('ver'); }
    if (en('[data-tapar]')) { visto = false; if (i + 1 < orden.length) { i++; return pasa('pasar'); } return pasa('corro'); }
    if (en('[data-senalad]')) return pasa('senalad');
    if (en('[data-u]')) { senalado = en('[data-u]').dataset.u; return dibujar(); }
    if (en('[data-revelar]')) { gana = senalado === impostor; if (!(gana && modo === 'sin')) sumar(); return pasa('fin'); }
    if (en('[data-acierta]')) { acierta = !!en('[data-acierta]').dataset.acierta; sumar(); return dibujar(); }
    if (en('[data-terminar]')) return pasa('gente');
  };
  const enviar = (e) => { e.preventDefault(); if (e.target.matches('[data-anade]') && j.anadir(e.target)) dibujar(); };
  raiz.addEventListener('click', pulsar); raiz.addEventListener('submit', enviar);
  vestir('impostor'); dibujar();
  datos.visto('impostor').catch(() => {});
  datos.totales().then((t) => { tot = t; }).catch(() => {});
  const soltar = mantener();
  return () => { vivo = false; soltar(); raiz.removeEventListener('click', pulsar); raiz.removeEventListener('submit', enviar); };
}
