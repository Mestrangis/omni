// Detalle de una competicion: mi cuenta con +1, ranking con podio (esta noche o historico), noches anteriores y cronologia.
import { html, crear } from '../../core/html.js';
import { icono } from '../../core/iconos.js';
import { campana, tocarCampana } from './campana.js';
import { vibrar, aviso, fecha, diaCorto, hora, elegir, confirmar, abrirCapa } from '../../core/ui.js';
import { mensaje, miId } from '../../core/nube.js';
import * as gente from '../../core/gente.js';
import * as datos from './datos.js';
import { LETRAS, fuente, medidas, acento } from './estilo.js';
import { fondo, acentos, ponerNumero, barraPendientes } from './franja.js';
import { pendientes, caducadas, nocheDe, fotoDe as fotoGuardada, descartar, alPoner, alAcabar } from './cola.js';
import { temaDe } from './temas.js';
import { escenario, latir, LATIDO } from './escenas.js';
import { cada } from '../../core/vida.js';
import { abrirNota } from './anotar.js';
import { fotoDe, hayCamara } from './foto.js';
import { botonVolver } from '../../core/volver.js';
import { volver } from '../../app.js';
import { esperar } from '../../core/espera.js';

const CORTA = 8, TANDA = 50;
const PUESTO = ['1.º', '2.º', '3.º'];

export function montar(raiz, id) {
  const el = crear(html`<div class="cnt cnt-comp"><div class="cnt-escenario"><div data-hero></div></div><div data-resto></div></div>`);
  raiz.append(el);
  const $hero = el.querySelector('[data-hero]'), $resto = el.querySelector('[data-resto]');
  let entradas = null, cuantas = CORTA, vista = null, reciente = null, vivo = true, vuelta = 0, moldeHero = '', moldeResto = '', golpe = -1e9;
  const tema = escenario($hero.parentElement);

  const vistaAhora = (c) => vista ?? datos.vistaDe(c);
  const est = (c) => datos.estadoDe(c);
  // "Esta noche" mientras dura; fuera de horario, la ultima que hubo.
  function rotuloPeriodo(c) {
    const a = est(c)?.actual;
    if (!a || a.en_curso) return datos.nombrePeriodo(c, true);
    return c.periodo === 'dia' ? 'Ayer' : 'Última noche';
  }
  function lineaPeriodo(c) {
    const a = est(c)?.actual;
    if (c.periodo === 'ninguno' || !a) return '';
    if (a.en_curso) return c.periodo === 'dia' ? 'Hoy, hasta medianoche' : `En curso · termina a las ${hora(a.hasta)}`;
    return `Terminó el ${diaCorto(a.hasta)} a las ${hora(a.hasta)} · la próxima empieza a las ${hora(proxima(c, a))}`;
  }
  const proxima = (c, a) => new Date(new Date(a.hasta).getTime() + (((c.periodo_inicio - c.periodo_fin + 1440) % 1440) || 1440) * 60000);

  function dibujar() {
    if (!vivo) return;
    const c = datos.uno(id);
    if (!c) {
      $hero.innerHTML = moldeHero = '';
      tema.poner(null, null);
      $resto.innerHTML = moldeResto = String(html`<header class="cnt-cab"><div>${botonVolver('Contadores', html`data-a="volver"`)}</div></header>
        <div class="cnt-vacio"><span>${datos.todos() ? 'Esta competición ya no existe o no está compartida contigo.' : esperar()}</span></div>`);
      return;
    }
    const h = String(hero(c));
    tema.poner(c, temaDe(c) && fondo(c, 1600, 'detalle', (entradas ?? []).filter((e) => e.texto).slice(0, 5).map((e) => e.texto)));
    if (h !== moldeHero) {
      $hero.innerHTML = moldeHero = h; numero(c, true);
      if (performance.now() - golpe < LATIDO) latir($hero.querySelector('.cnt-num'), c, performance.now() - golpe);
    } else numero(c);
    const r = String(html`${pestanas(c)}${ranking(c)}${anteriores(c)}${cronologia(c)}<div class="cnt-fin"></div>`);
    if (r !== moldeResto) $resto.innerHTML = moldeResto = r;
  }
  function numero(c, siempre) {
    const sec = $hero.firstElementChild;
    if (sec?.querySelector('[data-num]')) ponerNumero(sec, c, siempre, medidas(c).gran * 0.8, $hero.clientWidth - 40);
  }

  function hero(c) {
    const l = LETRAS[c.tipografia], f = fuente(c), yo = datos.participa(c), v = datos.vistaDe(c);
    const lider = datos.lider(c, v), n = datos.participantesDe(c.id).length, a = acentos(c);
    return html`<section class="cnt-hero corta${a.clase}" style="${a.estilo}">${!temaDe(c) && fondo(c, 1600)}
      <header>${botonVolver('Contadores', html`data-a="volver"`)}<div>
        ${!c.archivado && campana(c)}
        ${datos.gestiona(c) && html`<a class="cnt-b44" href="#/contadores/${c.id}/editar" aria-label="Editar competición">${icono('editar', 20)}</a>`}
        <button class="cnt-b44" data-a="opciones" aria-label="Más opciones">${icono('opciones', 20)}</button></div></header>
      <div class="cnt-heroe">
        <div class="cnt-tipo">${icono('competicion', 14)}<span>${[c.archivado && 'Archivada', 'Competición', n === 1 ? '1 participante' : `${n} participantes`].filter(Boolean).join(' · ')}</span></div>
        <h1 style="${f.titulo}font-size:${l.granTitulo}px">${c.titulo}</h1>
        ${yo ? html`<div class="cnt-comp-mia"><span class="cnt-lab">Tu cuenta · ${v === 'actual' ? datos.nombrePeriodo(c) : 'histórico'}</span>
          <div class="cnt-num" style="${f.numero}"><span data-num></span></div></div>`
          : html`<p class="cnt-dato"><span>${c.abierta ? 'No participas todavía.' : 'No participas en esta competición.'}</span></p>`}
        <div class="cnt-dato">${lider ? html`<span class="cnt-comp-va">${gente.avatar(lider.usuario, 24, true)}${lider.usuario === miId() ? 'Vas primero' : `Va primero ${gente.nombreDe(lider.usuario)}`} con ${lider.n}</span>`
          : html`<span>Nadie ha sumado ${v === 'actual' ? datos.nombrePeriodo(c) : 'aún'}</span>`}${lineaPeriodo(c) && html`<span>${lineaPeriodo(c)}</span>`}</div>
      </div>
      ${reciente && html`<button class="cnt-avisonota" data-a="nota">${icono('nota', 16)}<span>+1 apuntado. Añade una nota o una foto</span>${icono('adelante', 16)}</button>`}
      ${barraPendientes(c)}${caducadas(c.id).filter((x) => nocheDe(x, datos.tardias(c))).slice(0, 1).map((x) => html`<button class="cnt-avisonota" data-a="caducada">${icono('tiempo', 16)}<span>Un +1 (${fecha(x.pulsado)}) pasó más de 48 horas sin conexión. Anótalo a mano</span>${icono('adelante', 16)}</button>`)}
      ${c.archivado ? '' : yo ? html`<div class="cnt-mandos"><button class="menos" data-a="quitar" aria-label="Quitar mi último +1">−1</button><button class="suma" data-a="sumar" aria-label="Sumarme uno">+1</button></div>`
        : c.abierta ? html`<div class="cnt-mandos"><button class="banda cnt-ancho" style="background:${acento(c)}" data-a="unirme">${icono('mas', 24)}Unirme</button></div>` : ''}</section>`;
  }

  function pestanas(c) {
    if (c.periodo === 'ninguno') return '';
    const v = vistaAhora(c);
    return html`<nav class="cnt-tabs cnt-comp-tabs" aria-label="Periodo"><button data-vista="actual" aria-pressed="${String(v === 'actual')}">${rotuloPeriodo(c)}</button>
      <button data-vista="total" aria-pressed="${String(v === 'total')}">Histórico</button></nav>`;
  }

  function ranking(c) {
    const v = vistaAhora(c), l = datos.cuentas(c, v);
    if (!l.length) return html`<section class="cnt-sec"><p class="cnt-ayuda" style="padding:24px 20px">Aún no hay nadie en esta competición.${c.abierta ? ' Pulsa «Unirme» para empezar.' : ''}</p></section>`;
    const max = Math.max(1, l[0].n), corrige = datos.gestiona(c) && !c.archivado;
    const lista = gente.coloresDe(l.map((x) => x.usuario)), colores = new Map(l.map((x, i) => [x.usuario, lista[i]]));
    const podio = l.slice(0, 3);
    // Orden del podio: 2.º, 1.º, 3.º
    const huecos = [podio[1], podio[0], podio[2]].map((x, i) => x && { ...x, puesto: [1, 0, 2][i] }).filter(Boolean);
    return html`<section class="cnt-sec"><h2 class="cnt-lab">${v === 'actual' ? rotuloPeriodo(c) : 'Histórico'}</h2>
      <div class="cnt-podio">${huecos.map((x) => { const col = colores.get(x.usuario);
        return html`<div class="p${x.puesto}${x.n ? '' : ' cero'}">${gente.avatar(x.usuario, x.puesto ? 52 : 68, true)}<b>${x.usuario === miId() ? 'Tú' : gente.nombreDe(x.usuario)}</b>
          <div class="cnt-escalon" style="background:${col};color:${gente.tintaSobre(col)}"><strong>${x.n}</strong><small>${PUESTO[x.puesto]}</small></div></div>`; })}</div>
      ${l.length > 3 && html`<ol class="cnt-tabla">${l.slice(3).map((x, i) => { const col = colores.get(x.usuario);
        return html`<li><span>${i + 4}</span>${gente.avatar(x.usuario, 32, true)}<b>${x.usuario === miId() ? 'Tú' : gente.nombreDe(x.usuario)}</b>
          <i><i style="width:${Math.round((x.n / max) * 100)}%;background:${col}"></i></i><strong>${x.n}</strong></li>`; })}</ol>`}
      ${corrige && html`<button class="cnt-enlace" data-a="corregir">${icono('editar', 16)}Corregir una cuenta</button>`}</section>`;
  }

  // "Sabado 19" (y el mes, si no es el de ahora).
  function dia(clave) {
    const f = new Date(`${clave}T12:00`), t = f.toLocaleDateString('es-ES', { weekday: 'long' }), m = f.getMonth() !== new Date().getMonth() || f.getFullYear() !== new Date().getFullYear();
    return `${t[0].toUpperCase()}${t.slice(1)} ${f.getDate()}${m ? ` de ${f.toLocaleDateString('es-ES', { month: 'long' })}` : ''}`;
  }
  const juntar = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);
  // Una linea de texto por noche; en empate, todos. Las noches sin anotaciones no vienen del servidor.
  function anteriores(c) {
    const g = est(c)?.ganadores ?? [], tarde = datos.tardias(c);
    if (c.periodo === 'ninguno' || (!g.length && !tarde.length)) return '';
    const limite = tarde[0] && new Date(tarde[0].limite);
    return html`<section class="cnt-sec"><h2 class="cnt-lab">${c.periodo === 'dia' ? 'Días anteriores' : 'Noches anteriores'}</h2>
      ${tarde.length > 0 && html`<button class="cnt-olvidada" data-a="tarde">${icono('tiempo', 20)}<span><b>Anotar una olvidada</b>${dia(tarde[0].clave)}: hasta ${limite.toDateString() === new Date().toDateString() ? 'hoy' : `el ${diaCorto(limite)}`} a las ${hora(limite)}</span>${icono('adelante', 16)}</button>`}
      ${g.length > 0 && html`<ol class="cnt-noches">${g.slice(0, 30).map((x) => html`<li>${dia(x.periodo)}: <b>${juntar((x.usuarios ?? [x.usuario]).map(gente.nombreDe))}</b>, ${x.n}${x.provisional && html`<em>provisional</em>`}</li>`)}</ol>`}</section>`;
  }

  const menu = (e, c) => (e.autor === miId() || datos.gestiona(c)) && !c.archivado
    ? html`<button class="cnt-b44 cnt-menu" data-entrada="${e.id}" aria-label="Opciones de esta entrada">${icono('opciones', 18)}</button>` : '';
  const captura = (e) => e.imagen_url && html`<button class="cnt-captura" data-foto="${e.imagen_url}" aria-label="Ver imagen"><img src="${gente.miniatura(e.imagen_url, gente.anchoPara(390))}" alt="" loading="lazy" decoding="async"></button>`;
  function cronologia(c) {
    if (!entradas) return esperar('poco');
    if (!entradas.length) return html`<section class="cnt-sec"><h2 class="cnt-lab">Cronología</h2><p class="cnt-ayuda">Cada +1 quedará apuntado aquí, con lo que se haya dicho.</p></section>`;
    return html`<section class="cnt-sec"><h2 class="cnt-lab">Cronología</h2>
      ${entradas.slice(0, cuantas).map((e) => { const quien = e.para ?? e.autor;
        return html`<article class="cnt-ent"><div>${gente.avatar(quien, 36, true)}<span class="cnt-quien"><b>${gente.nombreDe(quien)}</b>
          <span>${e.tarde ? `${dia(e.periodo)}, hacia las ${hora(e.creado_en)}` : fecha(e.creado_en)}${e.para && e.autor !== e.para ? ` · corregido por ${gente.nombreDe(e.autor)}` : ''}${e.tipo === 'suma' && !e.periodo && c.periodo !== 'ninguno' ? ' · fuera de horario' : ''}</span>${e.tarde && html`<em class="cnt-tarde">Anotado tarde</em>`}</span>
          ${e.tipo === 'suma' && html`<span class="cnt-cuanto">+1 <small>→ ${e.valor}</small></span>`}${menu(e, c)}</div>
          ${e.texto && html`<blockquote>«${e.texto}»</blockquote>`}${captura(e)}</article>`; })}
      ${entradas.length > cuantas && html`<button class="cnt-enlace" data-a="mas">${cuantas === CORTA ? 'Ver toda la cronología' : 'Ver más'}</button>`}</section>`;
  }

  async function cargar() {
    const mia = ++vuelta;
    try {
      const l = await datos.entradas(id, cuantas + 1);
      if (!vivo || mia !== vuelta) return;
      entradas = l;
      dibujar();
    } catch (e) { console.warn(e); }
  }

  const acciones = {
    volver: () => volver('#/contadores'),
    campana: tocarCampana,
    sumar(c) {
      const e = datos.apuntar(c, 'suma');
      vibrar();
      reciente = { e };
      dibujar();
      const n = $hero.querySelector('.cnt-num');
      if (n && temaDe(c) && c.tema_suma !== false) { golpe = performance.now(); tema.sumar(c); latir(n, c); }
      else if (n) { n.style.transform = 'scale(1.06)'; setTimeout(() => { n.style.transform = ''; }, 220); }
      e.promesa.catch(() => { if (reciente?.e === e) reciente = null; dibujar(); });
      if (hayCamara && datos.fotoSiempre(c)) fotoDe(e, { hecha: () => { if (reciente?.e === e) { reciente = null; dibujar(); } }, fin: cargar });
    },
    tarde: (c) => abrirNota(c, { tarde: datos.tardias(c).map((t) => ({ ...t, nombre: dia(t.clave) })), alGuardar: () => { aviso('Anotada. Sale en el registro como «anotado tarde».'); cargar(); } }),
    despendiente(c) { const x = pendientes(c.id).at(-1); if (x) { reciente = null; vibrar(); datos.deshacer(c, { id: x.id, delta: 1, para: miId() }).catch(() => {}); } },
    // Uno que no se pudo enviar en 48 horas: el panel de "anotar tarde", con lo que ya se sabia.
    caducada(c) {
      const x = caducadas(c.id).find((y) => nocheDe(y, datos.tardias(c)));
      if (!x) return;
      const t = nocheDe(x, datos.tardias(c));
      abrirNota(c, { tarde: [{ ...t, nombre: dia(t.clave) }], previa: { hora: hora(x.pulsado), texto: x.texto, foto: fotoGuardada(x) },
        alGuardar: () => { descartar(x.id); aviso('Anotada. Sale en el registro como «anotado tarde».'); cargar(); } });
    },
    quitar(c) {
      reciente = null;
      datos.quitarUltima(c).then((q) => { if (q !== null) { aviso('Quitado tu último +1.'); cargar(); } }, () => {});
    },
    nota(c) { const r = reciente; reciente = null; dibujar(); abrirNota(c, { entrada: r.e, etiqueta: '+1 apuntado', alGuardar: cargar }); },
    async unirme(c) {
      try { await datos.unirme(c); aviso('Ya compites. Suma con el +1.'); } catch (e) { aviso(mensaje(e)); }
    },
    async corregir(c) {
      const u = await elegir({ titulo: 'Corregir la cuenta de…', oscura: true,
        opciones: datos.cuentas(c, vistaAhora(c)).map((x) => ({ id: x.usuario, nombre: `${gente.nombreDe(x.usuario)} (${x.n})` })) });
      if (!u) return;
      const que = await elegir({ titulo: gente.nombreDe(u), oscura: true, opciones: [
        { id: 'mas', nombre: 'Sumarle uno', icono: icono('mas', 18) },
        { id: 'menos', nombre: 'Quitarle su último +1', clase: 'peligro', icono: icono('deshacer', 18) }] });
      if (que === 'mas') datos.apuntar(c, 'suma', { para: u }).promesa.then(cargar, () => {});
      if (que === 'menos') datos.quitarUltima(c, u, vistaAhora(c)).then((q) => q !== null && cargar(), () => {});
    },
    mas() { cuantas = cuantas === CORTA ? TANDA : cuantas + TANDA; cargar(); },
    async opciones(c) {
      const fijado = datos.fijadoEnInicio(c.id), yo = datos.participa(c);
      const que = await elegir({ titulo: c.titulo, oscura: true, opciones: [
        !c.archivado && { id: 'fijar', nombre: fijado ? 'Quitar del inicio' : 'Fijar en el inicio', icono: icono('inicio', 18) },
        yo && !c.archivado && { id: 'nota', nombre: 'Añadir nota suelta', icono: icono('nota', 18) },
        datos.tardias(c).length > 0 && { id: 'tarde', nombre: 'Anotar una olvidada', icono: icono('tiempo', 18) },
        yo && c.foto_siempre && hayCamara && !c.archivado && { id: 'foto', nombre: datos.sinFoto(c) ? 'Volver a la foto siempre' : 'Quitarme la foto siempre', icono: icono('camara', 18) },
        yo && c.creador !== miId() && { id: 'salir', nombre: 'Dejar de participar', icono: icono('salir', 18) },
        datos.gestiona(c) && { id: 'archivar', nombre: c.archivado ? 'Sacar del archivo' : 'Archivar', icono: icono('archivo', 18) }].filter(Boolean) });
      if (que === 'fijar') datos.fijarEnInicio(c.id, !fijado).then(() => aviso(fijado ? 'Ya no sale en el inicio.' : 'Fijada en el inicio.'), (e) => aviso(mensaje(e)));
      if (que === 'nota') abrirNota(c, { alGuardar: cargar });
      if (que === 'tarde') acciones.tarde(c);
      if (que === 'foto') { const si = !datos.sinFoto(c); datos.ponerSinFoto(c, si).then(() => aviso(si ? 'Tu +1 ya no abrirá la cámara. A los demás les sigue igual.' : 'Tu +1 vuelve a abrir la cámara.'), (e) => aviso(mensaje(e))); }
      if (que === 'salir' && await confirmar('Dejar de participar', 'Tus sumas se quedan guardadas, pero dejas de salir en el ranking. Puedes volver a unirte si la competición está abierta.', 'Salir', { oscura: true })) {
        datos.salir(c).then(() => aviso('Ya no participas.'), (e) => aviso(mensaje(e)));
      }
      if (que === 'archivar') datos.archivar(c.id, !c.archivado).then(() => aviso(c.archivado ? 'Vuelve a estar en la lista.' : 'Archivada.'), (e) => aviso(mensaje(e)));
    },
  };
  async function entrada(c, eid) {
    const e = entradas.find((x) => x.id === eid);
    if (!e) return;
    const que = await elegir({ titulo: fecha(e.creado_en), oscura: true, opciones: [
      e.autor === miId() && { id: 'nota', nombre: e.texto || e.imagen_url ? 'Editar la nota' : 'Añadir nota o foto', icono: icono('nota', 18) },
      { id: 'quitar', nombre: 'Eliminar', clase: 'peligro', icono: icono('deshacer', 18) }].filter(Boolean) });
    if (que === 'nota') abrirNota(c, { entrada: e, etiqueta: e.tipo === 'suma' ? '+1' : 'Nota', alGuardar: cargar });
    if (que === 'quitar') {
      if (e.tipo === 'nota' && !(await confirmar('¿Seguro?', 'Se borra esta nota.', 'Sí', { oscura: true }))) return;
      reciente = null;
      datos.deshacer(c, { id: eid, delta: e.tipo === 'suma' ? 1 : 0, para: e.para, periodo: e.periodo }).then(() => { if (e.tarde) datos.refrescar().catch(() => {}); cargar(); }).catch(() => {});
    }
  }
  el.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-a],[data-entrada],[data-foto],[data-vista]');
    if (!b) return;
    const c = datos.uno(id);
    if (b.dataset.foto) {
      const v = crear(html`<div class="cnt-visor" role="dialog" aria-modal="true" aria-label="Imagen"><img src="${gente.miniatura(b.dataset.foto, 1600)}" alt=""><button class="cnt-b44" aria-label="Cerrar">${icono('cerrar', 20)}</button></div>`);
      const capa = abrirCapa(v);
      v.addEventListener('click', () => capa.cerrar());
      v.querySelector('button').focus();
    } else if (b.dataset.vista) { vista = b.dataset.vista; dibujar(); }
    else if (b.dataset.entrada) entrada(c, b.dataset.entrada);
    else if (c || b.dataset.a === 'volver') acciones[b.dataset.a](c);
  });

  const reajustar = () => { const c = datos.uno(id); if (c) numero(c, true); };
  addEventListener('resize', reajustar);
  document.fonts?.addEventListener('loadingdone', reajustar);
  // Al terminar (o empezar) la noche se vuelve a pedir el estado.
  const pararTic = cada(30000, () => {
    const c = datos.uno(id), a = c && est(c)?.actual;
    if (!a) return;
    const limite = a.en_curso ? new Date(a.hasta) : proxima(c, a);
    const plazos = (est(c).tardias ?? []).some((t) => Date.now() >= new Date(t.limite)); // se ha cerrado el margen de alguna noche
    if (Date.now() >= limite || plazos) datos.refrescar().catch(() => {});
  });
  const bajas = [datos.alCambiar(dibujar), gente.alCambiar(dibujar), datos.enDirecto(cargar), alPoner(cargar), alAcabar(cargar)];
  (async () => {
    await datos.cargarCache();
    dibujar();
    cargar();
    try { await datos.refrescar(); } catch (e) { console.warn(e); }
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
