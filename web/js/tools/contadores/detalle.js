// Detalle de un marcador: numero gigante, estadisticas, cronologia y rachas.
import { html, pintar, crear } from '../../core/html.js';
import { icono } from '../../core/iconos.js';
import { vibrar, aviso, hace, fecha, dias, diaCorto, hora, elegir, confirmar, abrirCapa } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as copia from '../../core/copia.js';
import * as gente from '../../core/gente.js';
import * as datos from './datos.js';
import { LETRAS, TIPOS, fuente, medidas, acento, tiempoDe } from './estilo.js';
import { fondo, acentos, ponerNumero, barraPendientes } from './franja.js';
import { pendientes, alPoner, alAcabar } from './cola.js';
import { temaDe } from './temas.js';
import { escenario, latir, LATIDO } from './escenas.js';
import { cada } from '../../core/vida.js';
import { abrirNota } from './anotar.js';
import { fotoDe, hayCamara } from './foto.js';
import { campana, tocarCampana } from './campana.js';
import { botonVolver } from '../../core/volver.js';
import { volver } from '../../app.js';
import { esperar } from '../../core/espera.js';

const CORTA = 5, TANDA = 50;
const diasDe = (s) => Math.floor((s ?? 0) / 86400);
const mes = (f) => new Date(f).toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
function periodo(a, b) {
  const x = new Date(a), y = new Date(b), ax = x.getFullYear(), ay = y.getFullYear();
  const t = ax !== ay ? `${mes(x)} ${ax} – ${mes(y)} ${ay}` : x.getMonth() !== y.getMonth() ? `${mes(x)} – ${mes(y)} ${ay}` : `${mes(x)} ${ax}`;
  return t[0].toUpperCase() + t.slice(1);
}

export function montar(raiz, id) {
  const el = crear(html`<div class="cnt"><div class="cnt-escenario"><div data-hero></div></div><div data-resto></div></div>`);
  raiz.append(el);
  const $hero = el.querySelector('[data-hero]'), $resto = el.querySelector('[data-resto]');
  let d = { entradas: null, rachas: null, est: null }, cuantas = CORTA, reciente = null, confirmando = false;
  let corto = null, vistas = []; // lo guardado de esta pantalla
  let vivo = true, moldeHero = '', moldeResto = '', vuelta = 0, golpe = -1e9;
  const tema = escenario($hero.parentElement);

  function dibujar() {
    if (!vivo) return;
    const c = datos.uno(id);
    if (!c) {
      $hero.innerHTML = moldeHero = '';
      tema.poner(null, null);
      pintar($resto, html`<header class="cnt-cab"><div>${botonVolver('Contadores', html`data-a="volver"`)}</div></header>
        <div class="cnt-vacio"><span>${datos.todos() ? 'Este marcador ya no existe o no está compartido contigo.' : esperar()}</span></div>`);
      moldeResto = '';
      return;
    }
    const h = String(hero(c));
    tema.poner(c, temaDe(c) && fondo(c, 1600, 'detalle', (d.entradas ?? []).filter((e) => e.texto).slice(0, 5).map((e) => e.texto)));
    if (h !== moldeHero) {
      $hero.innerHTML = moldeHero = h; numero(c, true);
      if (performance.now() - golpe < LATIDO) latir($hero.querySelector('.cnt-num'), c, performance.now() - golpe);
    } else numero(c);
    const r = String(html`${c.tipo === 'contador' && estadisticas(c)}${c.tipo === 'tiempo' && rachas(c)}${cronologia(c)}<div class="cnt-fin"></div>`);
    if (r !== moldeResto) $resto.innerHTML = moldeResto = r;
    total(c);
  }
  function numero(c, siempre) {
    const base = medidas(c).gran * (c.tipo === 'cuenta' ? 0.85 : 1);
    ponerNumero($hero.firstElementChild, c, siempre, base, $hero.clientWidth - 40);
  }
  function total(c) { const t = $resto.querySelector('[data-total]'); if (t) t.textContent = datos.valorDe(c); }

  function hero(c) {
    const l = LETRAS[c.tipografia], f = fuente(c), suma = datos.puedeSumar(c) && !c.archivado;
    const deQuien = datos.sujeto(c), ult = d.entradas?.[0], rec = diasDe(c.record_segundos), a = acentos(c);
    return html`<section class="cnt-hero${a.clase}" style="${a.estilo}">${!temaDe(c) && fondo(c, 1600)}
      <header>${botonVolver('Contadores', html`data-a="volver"`)}<div>
        ${c.tipo === 'contador' && !c.archivado && campana(c)}
        ${datos.gestiona(c) && html`<a class="cnt-b44" href="#/contadores/${c.id}/editar" aria-label="Editar marcador">${icono('editar', 20)}</a>`}
        ${(suma || datos.gestiona(c)) && html`<button class="cnt-b44" data-a="opciones" aria-label="Más opciones">${icono('opciones', 20)}</button>`}</div></header>
      <div class="cnt-heroe">
        <div class="cnt-tipo">${icono(c.tipo, 14)}<span>${[c.archivado && 'Archivado', TIPOS[c.tipo], datos.procedencia(c).texto, deQuien && `Sujeto: ${deQuien}`].filter(Boolean).join(' · ')}</span></div>
        <h1 style="${f.titulo}font-size:${l.granTitulo}px">${c.titulo}</h1>
        <div class="cnt-num" style="${f.numero}">${c.tipo === 'contador' ? html`<span data-num></span>`
          : html`<span class="cnt-mide"><span data-num></span><small class="${c.tipo}">${c.tipo === 'tiempo' ? 'DÍAS' : 'días'}</small></span>`}</div>
        ${c.tipo !== 'contador' && html`<div class="cnt-reloj${c.tipo === 'tiempo' ? ' mono' : ''}" data-reloj></div>`}
        ${c.tipo === 'contador' && html`<div class="cnt-dato">${ult ? html`<span>Último: ${gente.nombreDe(ult.autor)}, ${hace(ult.creado_en)}</span>` : html`<span>Todavía sin estrenar</span>`}
          ${c.mostrar_desde && c.desde && html`<span>Desde el ${diaCorto(c.desde)}</span>`}
          ${d.est?.record_dia && html`<span>Récord en un día: ${d.est.record_dia.n}</span>`}</div>`}
        ${c.tipo === 'cuenta' && html`<div class="cnt-dato"><span>${diaCorto(c.hasta)} · ${hora(c.hasta)}</span></div>`}
        ${c.tipo === 'tiempo' && marcaRecord(c, rec)}
      </div>
      ${reciente && html`<button class="cnt-avisonota" data-a="nota">${icono('nota', 16)}<span>${reciente.texto} Añade lo que ha dicho o una captura</span>${icono('adelante', 16)}</button>`}
      ${barraPendientes(c)}
      ${mandos(c, suma)}</section>`;
  }
  function marcaRecord(c, rec) {
    const ahora = tiempoDe(c), batido = c.record_segundos !== null && ahora.s > c.record_segundos;
    const faltan = Math.max(1, Math.ceil(((c.record_segundos ?? 0) - ahora.s) / 86400));
    if (c.record_segundos === null) return html`<div class="cnt-dato"><span>Primera racha, desde el ${diaCorto(c.desde)}</span></div>`;
    return html`<div style="display:flex;flex-direction:column;gap:8px;padding-top:6px"><div class="cnt-dato lados"><span>Récord: ${dias(rec)}</span>
        <span>${batido ? 'Récord batido' : `${faltan === 1 ? 'Falta' : 'Faltan'} ${dias(faltan)} para batirlo`}</span></div>
      <div class="cnt-regla" role="img" aria-label="Racha actual frente al récord"><div style="width:${batido ? 100 : Math.round((ahora.s / Math.max(1, c.record_segundos)) * 100)}%;background:${acento(c)}"></div></div></div>`;
  }
  function mandos(c, suma) {
    if (!suma) return '';
    if (c.tipo === 'contador') return html`<div class="cnt-mandos"><button class="menos" data-a="restar" aria-label="Restar uno">−1</button><button class="suma" data-a="sumar" aria-label="Sumar uno">+1</button></div>`;
    if (c.tipo === 'cuenta') return html`<div class="cnt-mandos"><button class="banda cnt-ancho" style="background:${acento(c)}" data-a="anotar">${icono('nota', 24)}Añadir nota</button></div>`;
    if (!confirmando) return html`<div class="cnt-mandos"><button class="banda cnt-ancho" style="background:${acento(c)}" data-a="preguntar">${icono('reiniciar', 24)}Ha pasado · reiniciar</button></div>`;
    return html`<div class="cnt-confirma" role="alertdialog" aria-label="Confirmar reinicio"><p>Se guarda la racha de <b>${dias(tiempoDe(c).d)}</b> y el tiempo vuelve a cero.</p>
      <div><button data-a="cancelar">Cancelar</button><button data-a="reiniciar" style="color:${acento(c)}">Sí, reiniciar</button></div></div>`;
  }

  function estadisticas() {
    const e = d.est;
    if (!e) return '';
    const max = Math.max(1, ...e.semanas), coma = (n) => Number(n).toLocaleString('es-ES', { maximumFractionDigits: 1 });
    return html`<section class="cnt-sec"><h2 class="cnt-lab">Estadísticas</h2><div class="cnt-datos">
        <div><span>Total</span><b data-total></b></div><div><span>Esta semana</span><b>${e.esta_semana}</b></div>
        <div><span>Media por semana</span><b>${coma(e.media)}</b></div>
        <div><span>Récord en un día${e.record_dia ? ` · ${diaCorto(`${e.record_dia.dia}T12:00`)}` : ''}</span><b>${e.record_dia?.n ?? 0}</b></div></div>
      <div class="cnt-graf"><p><span>Últimas 12 semanas</span>${e.quien && html`<span>Quién suma más: ${gente.nombreDe(e.quien.usuario)} (${e.quien.n})</span>`}</p>
        <div role="img" aria-label="Sumas por semana en las últimas 12 semanas: ${e.semanas.join(', ')}">${e.semanas.map((n, i) => html`<i style="height:${(n / max) * 100}%" title="${i === 11 ? 'Esta semana' : i === 10 ? 'La semana pasada' : `Hace ${11 - i} semanas`}: ${n}"></i>`)}</div></div></section>`;
  }

  const menu = (e, c) => ((e.autor === miId() && datos.puedeSumar(c)) || datos.gestiona(c)) && !String(e.id).startsWith('quitar')
    ? html`<button class="cnt-b44 cnt-menu" data-entrada="${e.id}" aria-label="Opciones de esta entrada">${icono('opciones', 18)}</button>` : '';
  const captura = (e) => e.imagen_url && html`<button class="cnt-captura" data-foto="${e.imagen_url}" aria-label="Ver imagen"><img src="${gente.miniatura(e.imagen_url, gente.anchoPara(390))}" alt="" loading="lazy" decoding="async"></button>`;

  function rachas(c) {
    if (!d.rachas) return '';
    const t = tiempoDe(c), tope = Math.max(1, t.s, c.record_segundos ?? 0);
    // La mas larga; si hay empate, solo la primera que lo consiguio.
    const mejor = d.rachas.reduce((m, r) => (!m || r.racha_segundos >= m.racha_segundos ? r : m), null);
    const todas = [{ viva: true, dias: t.d, s: t.s, rotulo: 'En curso', nota: `Empezó el ${diaCorto(c.desde)}.` },
      ...d.rachas.map((r) => ({ r, dias: diasDe(r.racha_segundos), s: r.racha_segundos, rotulo: periodo(r.racha_desde, r.creado_en) + (r === mejor ? ' · récord' : ''),
        nota: `${r.texto ? `${r.texto}${/[.!?…»]$/.test(r.texto) ? '' : '.'} ` : 'Sin nota. '}${r.autor ? `Apuntado por ${gente.nombreDe(r.autor)}.` : ''}`, mejor: r === mejor }))];
    const media = todas.reduce((s, r) => s + r.s, 0) / todas.length;
    return html`<section class="cnt-sec"><h2 class="cnt-lab">Rachas</h2>${todas.map((r, i) => {
      const color = r.viva ? acento(c) : r.mejor ? '#F5F2EA' : 'rgba(245,242,234,.5)';
      return html`<article class="cnt-racha"><div class="cnt-racha-cab"><span>#${todas.length - i}</span><b>${r.rotulo}</b><strong style="color:${color}">${r.dias} d</strong>${r.r && menu(r.r, c)}</div>
        <div class="cnt-regla"><div style="width:${Math.max(2, Math.round((r.s / tope) * 100))}%;background:${color}"></div></div><p>${r.nota}</p>${r.r && captura(r.r)}</article>`;
    })}</section>
    <section class="cnt-datos mono" style="margin-top:24px"><div><span>Media por racha</span><b>${diasDe(media)} d</b></div><div><span>Reinicios</span><b>${d.rachas.length}</b></div></section>`;
  }

  function cronologia(c) {
    if (!d.entradas) return esperar('poco');
    // En "tiempo desde" los reinicios ya salen en Rachas.
    const l = d.entradas.filter((e) => c.tipo !== 'tiempo' || e.tipo === 'nota');
    if (!l.length) return c.tipo === 'contador' ? html`<section class="cnt-sec"><h2 class="cnt-lab">Cronología</h2><p class="cnt-ayuda">Cada +1 quedará apuntado aquí, con lo que se haya dicho.</p></section>` : '';
    return html`<section class="cnt-sec"><h2 class="cnt-lab">${c.tipo === 'contador' ? 'Cronología' : 'Notas'}</h2>
      ${l.slice(0, cuantas).map((e) => html`<article class="cnt-ent"><div>${gente.avatar(e.autor, 36, true)}<span class="cnt-quien"><b>${gente.nombreDe(e.autor)}</b><span>${fecha(e.creado_en)}</span></span>
        ${e.tipo !== 'nota' && html`<span class="cnt-cuanto${e.tipo === 'resta' ? ' menos' : ''}">${e.tipo === 'resta' ? '−1' : '+1'} <small>→ ${e.valor}</small></span>`}${menu(e, c)}</div>
        ${e.texto && (e.tipo === 'resta' ? html`<p>${e.texto}</p>` : html`<blockquote>«${e.texto}»</blockquote>`)}${captura(e)}</article>`)}
      ${(l.length > cuantas || d.entradas.length >= cuantas + 1) && html`<button class="cnt-enlace" data-a="mas">${cuantas === CORTA ? 'Ver toda la cronología' : 'Ver más'}</button>`}</section>`;
  }

  async function cargar() {
    const mia = ++vuelta, c = datos.uno(id);
    if (!c) return;
    try {
      const corta = cuantas === CORTA, [nuevo, mas] = await Promise.all([datos.detalle(id), corta ? null : datos.entradas(id, cuantas + 1)]);
      if (nuevo) {
        corto = nuevo;
        // vistas: las fotos de mas atras que ya se han visto, para borrarlas si deja de ser mio.
        copia.guardar(`contador-${id}`, { ...nuevo, vistas });
      }
      if (!vivo || mia !== vuelta || (!nuevo && !corto)) return;
      if (mas) { vistas = mas.map((e) => e.imagen_url).filter(Boolean); copia.guardar(`contador-${id}`, { ...corto, vistas }); }
      d = { ...corto, entradas: mas ?? corto.entradas };
      dibujar();
    } catch (e) { console.warn(e); }
  }

  // La animacion del tema; si el contador no la quiere (o no tiene tema), la de siempre.
  function celebrar(c) {
    const n = $hero.querySelector('.cnt-num');
    if (temaDe(c) && c.tema_suma !== false) { golpe = performance.now(); tema.sumar(c); latir(n, c); return; }
    n.style.transform = 'scale(1.06)'; setTimeout(() => { n.style.transform = ''; }, 220);
  }
  function cambio(c, tipo) {
    if (tipo === 'resta' && datos.valorDe(c) <= 0) return aviso('Ya está a cero.');
    if (tipo === 'resta' && pendientes(c.id).length) return acciones.despendiente(c);
    const e = datos.apuntar(c, tipo);
    vibrar();
    reciente = tipo === 'resta' ? null : { e, texto: '+1 apuntado.', etiqueta: '+1 apuntado' };
    dibujar();
    if (tipo === 'suma') celebrar(c);
    if (tipo === 'suma' && hayCamara && datos.fotoSiempre(c)) fotoDe(e, { hecha: () => { if (reciente?.e === e) { reciente = null; dibujar(); } }, fin: cargar });
    e.promesa.then(e.contador ? null : cargar, () => { if (reciente?.e === e) reciente = null; dibujar(); });
  }
  const acciones = {
    // Quita el ultimo +1 que aun no se ha enviado.
    despendiente(c) { const x = pendientes(c.id).at(-1); if (x) { reciente = null; vibrar(); datos.deshacer(c, { id: x.id, delta: 1 }).catch(() => {}); } },
    volver: () => volver('#/contadores'),
    campana: tocarCampana,
    sumar: (c) => cambio(c, 'suma'),
    restar: (c) => cambio(c, 'resta'),
    anotar: (c) => abrirNota(c, { alGuardar: cargar }),
    nota(c) { const r = reciente; reciente = null; dibujar(); abrirNota(c, { entrada: r.e, etiqueta: r.etiqueta, alGuardar: cargar }); },
    preguntar() { confirmando = true; dibujar(); },
    cancelar() { confirmando = false; dibujar(); },
    async reiniciar(c) {
      confirmando = false;
      const e = datos.apuntar(c, 'reinicio');
      dibujar();
      if (temaDe(c)) celebrar(c);
      try {
        const hecha = await e.promesa;
        vibrar(30);
        reciente = { e, texto: hecha.es_record ? 'Racha guardada: nuevo récord.' : 'Racha guardada.', etiqueta: 'Reinicio apuntado' };
        await cargar();
        dibujar();
      } catch { /* el aviso ya ha salido */ }
    },
    mas() { cuantas = cuantas === CORTA ? TANDA : cuantas + TANDA; cargar(); },
    async opciones(c) {
      const fijado = datos.fijadoEnInicio(c.id);
      const que = await elegir({ titulo: c.titulo, oscura: true, opciones: [
        !c.archivado && { id: 'fijar', nombre: fijado ? 'Quitar del inicio' : 'Fijar en el inicio', icono: icono('inicio', 18) },
        datos.puedeSumar(c) && !c.archivado && { id: 'nota', nombre: 'Añadir nota suelta', icono: icono('nota', 18) },
        c.foto_siempre && hayCamara && datos.puedeSumar(c) && !c.archivado && { id: 'foto', nombre: datos.sinFoto(c) ? 'Volver a la foto siempre' : 'Quitarme la foto siempre', icono: icono('camara', 18) },
        datos.gestiona(c) && { id: 'archivar', nombre: c.archivado ? 'Sacar del archivo' : 'Archivar', icono: icono('archivo', 18) }].filter(Boolean) });
      if (que === 'fijar') datos.fijarEnInicio(c.id, !fijado).then(() => aviso(fijado ? 'Ya no sale en el inicio.' : 'Fijado en el inicio.'), (e) => aviso(mensaje(e)));
      if (que === 'nota') abrirNota(c, { alGuardar: cargar });
      if (que === 'foto') { const si = !datos.sinFoto(c); datos.ponerSinFoto(c, si).then(() => aviso(si ? 'Tu +1 ya no abrirá la cámara. A los demás les sigue igual.' : 'Tu +1 vuelve a abrir la cámara.'), (e) => aviso(mensaje(e))); }
      if (que === 'archivar') datos.archivar(c.id, !c.archivado).then(() => aviso(c.archivado ? 'Vuelve a estar en la lista.' : 'Archivado.'), (e) => aviso(mensaje(e)));
    },
  };
  async function entrada(c, eid) {
    const e = [...(d.entradas ?? []), ...(d.rachas ?? [])].find((x) => x.id === eid);
    const quitable = e.tipo !== 'reinicio' || d.rachas?.[0]?.id === eid;
    const que = await elegir({ titulo: fecha(e.creado_en), oscura: true, opciones: [
      e.autor === miId() && { id: 'nota', nombre: e.texto || e.imagen_url ? 'Editar la nota' : 'Añadir nota o imagen', icono: icono('nota', 18) },
      quitable && { id: 'quitar', nombre: e.tipo === 'reinicio' ? 'Deshacer este reinicio' : 'Eliminar', clase: 'peligro', icono: icono('deshacer', 18) }].filter(Boolean) });
    if (que === 'nota') abrirNota(c, { entrada: e, etiqueta: { suma: '+1', resta: '−1', reinicio: 'Reinicio', nota: 'Nota' }[e.tipo], alGuardar: cargar });
    if (que === 'quitar') {
      const ok = e.tipo === 'suma' || e.tipo === 'resta' || await confirmar('¿Seguro?', e.tipo === 'reinicio' ? 'El tiempo volverá a contar desde donde estaba.' : 'Se borra esta nota.', 'Sí', { oscura: true });
      if (!ok) return;
      reciente = null;
      datos.deshacer(c, { id: eid, delta: { suma: 1, resta: -1 }[e.tipo] ?? 0 }).then(() => datos.refrescar()).then(cargar).catch(() => {});
    }
  }
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a],[data-entrada],[data-foto]');
    if (!b) return;
    const c = datos.uno(id);
    if (b.dataset.foto) {
      const v = crear(html`<div class="cnt-visor" role="dialog" aria-modal="true" aria-label="Imagen"><img src="${gente.miniatura(b.dataset.foto, 1600)}" alt=""><button class="cnt-b44" aria-label="Cerrar">${icono('cerrar', 20)}</button></div>`);
      const capa = abrirCapa(v);
      v.addEventListener('click', () => capa.cerrar());
      v.querySelector('button').focus();
    } else if (b.dataset.entrada) entrada(c, b.dataset.entrada);
    else if (c || b.dataset.a === 'volver') acciones[b.dataset.a](c);
  });

  const reajustar = () => { const c = datos.uno(id); if (c && $hero.firstElementChild) numero(c, true); };
  addEventListener('resize', reajustar);
  document.fonts?.addEventListener('loadingdone', reajustar);
  const pararTic = cada(1000, () => { const c = datos.uno(id); if (c && c.tipo !== 'contador' && $hero.firstElementChild) numero(c); }, $hero);
  const bajas = [datos.alCambiar(dibujar), gente.alCambiar(dibujar), datos.enDirecto(cargar), alPoner(cargar), alAcabar(cargar)];
  (async () => {
    await datos.cargarCache();
    const g = await copia.leer(`contador-${id}`);
    if (g && !corto) { corto = g; vistas = g.vistas ?? []; if (!d.entradas) d = g; }
    dibujar();
    cargar();
    try { await datos.refrescar(); if (!d.entradas) cargar(); } catch (e) { console.warn(e); }
  })();
  return () => {
    vivo = false;
    tema.parar();
    pararTic();
    removeEventListener('resize', reajustar);
    document.fonts?.removeEventListener('loadingdone', reajustar);
    bajas.forEach((f) => f());
  };
}
