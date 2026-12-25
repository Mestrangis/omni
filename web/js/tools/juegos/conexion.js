// Una sala en directo, para todos los juegos: el aviso de cada cambio trae la sala entera, lo que hago yo se ve al momento
// y, si se pierde algo (sin cobertura, pantalla bloqueada), al volver se pone al dia. No envia nada continuo.
import { miId, mensaje } from '../../core/nube.js';
import { enPrimerPlano, alCambiarPlano } from '../../core/vida.js';
import { retraso } from '../../core/calma.js';
import { seguir } from '../../core/actividad.js';
import * as datos from './datos.js';

const LATE = 12e3, SIN_DIRECTO = 4e3, INTENTOS = 5;
const MOVIL = /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'PC';
// Fallos de red o del servidor saturado: se vuelve a intentar. Los demas son respuestas de verdad.
const deRed = (e) => !navigator.onLine || !e?.code || /^(PGRST00|57014|5\d\d$|08|53)/.test(e.code) || /fetch|network|load failed|timed? ?out|abort/i.test(e.message ?? '');
const yaListo = (d, u) => ({ ...d, listos: [...(d.listos ?? []).filter((x) => x !== u), u] });

// Como queda la sala con lo que acabo de hacer, sin esperar al servidor.
function adelanta(b, { ac, d, ronda, fase }) {
  const { s, mi } = b, yo = miId();
  if (!s || s.ronda !== ronda || (s.datos.fase ?? s.estado) !== fase) return b;
  const con = (datos, m = mi) => ({ ...b, s: { ...s, datos }, mi: m });
  if (s.juego === 'probable') return ac === 'voto' ? { ...b, s: { ...s, votaron: [...new Set([...(s.votaron ?? []), yo])] }, mi: { ...mi, voto: d.u } } : b;
  if (ac === 'opciones') return { ...b, s: { ...s, opciones: { ...s.opciones, ...d } } };
  if (ac === 'aguja') return con(yaListo(s.datos, yo), { ...mi, respuesta: d.v });
  if (ac === 'palabra' || ac === 'respuesta') return con(yaListo(s.datos, yo), { ...mi, respuesta: d.t });
  if (ac === 'voto') return con(yaListo(s.datos, yo), { ...mi, voto: d.i ?? d.u ?? null });
  if (ac === 'lista') return con(yaListo(s.datos, yo));
  if (ac === 'pista') { const mias = (mi.mias ?? []).map((x, i) => (i === (d.i ?? 0) ? { ...x, pista: d.t } : x)); return con(mias.every((x) => x.pista) ? yaListo(s.datos, yo) : s.datos, { ...mi, mias }); }
  if (ac === 'puesto') return con(d.n === s.ronda ? yaListo(s.datos, yo) : s.datos, { ...mi, puestos: { ...mi.puestos, [d.n]: d.p } });
  if (ac === 'dicha' && s.datos.turno === d.turno && d.turno + 1 < s.datos.juegan.length * s.datos.vueltas) return con({ ...s.datos, turno: d.turno + 1 });
  return b;
}
const AL_MOMENTO = new Set(['aguja', 'palabra', 'respuesta', 'voto', 'lista', 'pista', 'puesto', 'dicha', 'opciones']);
// Fases en las que hay algo mio que pedir. En las demas basta con el aviso.
const pide = (s) => { const d = s.datos, f = d.fase; return s.juego === 'caza' || s.estado === 'jugando' && ((s.juego === 'sintonia' && (f === 'escribiendo' || (f === 'agujas' && d.da === miId()))) || (s.juego === 'impostor' && f === 'papel') || (s.juego === 'contesta' && f === 'votando')); };

// cambia() se llama con cada novedad; falla(texto) cuando algo mio no ha podido ser.
export function conectar(id, { cambia, falla }) {
  let vivo = true, base = { s: null, mi: {}, fuera: [] }, visto = base, pendientes = [], fila = Promise.resolve(), ocupado = 0;
  let fallo = null, entrado = false, cortar = null, directo = false, hubo = false, tarea = null, otra = false, pulso = 0, cola = 0, aire = 0, desfase = 0, mejorViaje = Infinity;
  let m = null; // como va la partida en este movil
  const cero = () => ({ jugadas: 0, total: 0, peor: 0, llegan: 0, suma: 0, reconexiones: 0, errores: 0 });
  const yo = miId();
  let malas = 0; // peticiones seguidas sin respuesta
  let hechas = 0; // jugadas contestadas: lo que se pidio antes de una ya no dice como esta lo mio
  const informe = () => m && { movil: MOVIL, jugadas: m.jugadas, retraso: m.jugadas ? Math.round(m.total / m.jugadas) : null, peor: Math.round(m.peor), llegada: m.llegan ? Math.round(m.suma / m.llegan) : null, reconexiones: m.reconexiones, errores: m.errores };
  const pinta = () => { visto = pendientes.reduce(adelanta, base); if (vivo) cambia(); };

  // Pone una sala mas nueva. Lo mio de la ronda anterior ya no vale (menos los puestos de Ranking).
  function poner(s) {
    const a = base.s;
    if (a && s.v <= a.v) return false;
    const misma = a && a.ronda === s.ronda && a.estado === s.estado, jugaba = a && !['esperando', 'cerrada'].includes(a.estado), juega = !['esperando', 'cerrada'].includes(s.estado);
    if (juega && !jugaba) m = cero();
    base = { ...base, s, mi: misma || (juega && s.juego === 'ranking') ? base.mi : {} };
    return !misma || a.datos.fase !== s.datos.fase;
  }
  const reloj = (t, antes, ahora) => { const v = ahora - antes; if (t && v < mejorViaje * 1.5) { mejorViaje = Math.min(mejorViaje, v); desfase = t - (antes + ahora) / 2; } };
  function recibe(r, k = hechas) {
    if (r.sala) poner(r.sala);
    if (base.s && k === hechas && r.ronda === base.s.ronda) base = { ...base, mi: r.mi ?? {}, fuera: r.fuera ?? [] }; else otra = true;
  }
  function oir() {
    const dentro = vivo && enPrimerPlano() && entrado && base.s?.dentro.includes(yo) && datos.viva(base.s);
    if (dentro && !cortar) {
      cortar = datos.difusion(`sala:${id}`, ({ sala, t }) => {
        if (!vivo) return;
        if (!sala) return void refrescar();
        if (m && t) { m.llegan++; m.suma += Math.max(0, Date.now() + desfase - t); }
        const nueva = poner(sala);
        // En La caza el circulo cambia sin cambiar de fase. Con mucha gente, cada movil un poco a su aire.
        if (base.s.juego === 'caza') { clearTimeout(aire); aire = setTimeout(refrescar, Math.random() * 700); } else if (nueva && pide(base.s)) refrescar();
        pinta(); oir();
      }, (si) => {
        if (si && !directo) { if (hubo && m) m.reconexiones++; hubo = true; refrescar(); }
        directo = si;
      });
    } else if (!dentro && cortar) { cortar(); cortar = null; directo = false; }
  }
  // Pide lo mio y, si ha cambiado, la sala. Si llega otro aviso mientras tanto, se repite una vez.
  function refrescar() {
    if (tarea) { otra = true; return tarea; }
    tarea = (async () => {
      try {
        do {
          otra = false;
          const t0 = Date.now(), k = hechas, llega = !entrado && !base.s, r = await (llega ? datos.llegar(id) : datos.mio(id, base.s?.v ?? -1, informe()));
          if (!vivo) return;
          if (!r || (!entrado && !r.sala?.dentro.includes(yo) && !base.s?.dentro.includes(yo))) {
            if (r?.sala) poner(r.sala);
            if (entrado) { base = { ...base, s: base.s && { ...base.s, estado: 'cerrada' } }; break; }
            if (base.s && !datos.viva(base.s)) break;
            await datos.entrar({ id }); entrado = true; otra = true; continue;
          }
          if (!llega) reloj(r.t, t0, Date.now()); // la llegada pudo pedirse antes
          entrado = true; recibe(r, k); fallo = null; malas = 0;
        } while (otra && vivo);
      } catch (e) { const red = deRed(e); if (red) malas++; if (m && red) m.errores++; if ((!base.s || !entrado) && (!red || malas > 5)) fallo = mensaje(e); }
    })().finally(() => { tarea = null; if (vivo) { pinta(); oir(); latir(); } });
    return seguir(tarea, 'sala');
  }
  function latir() { clearTimeout(pulso); if (vivo && enPrimerPlano() && (!base.s || datos.viva(base.s))) pulso = setTimeout(refrescar, malas ? retraso(malas, 800, 15e3) : (directo ? LATE : SIN_DIRECTO) * (0.85 + Math.random() * 0.3)); }
  // Mi jugada aun no se ha avisado al resto (van como mucho dos avisos por segundo): se intenta en un momento.
  function avisaLuego(ms, n = 0) { clearTimeout(cola); cola = setTimeout(() => datos.avisar(id).then((falta) => { if (falta && n < 8) avisaLuego(300 + Math.random() * 400, n + 1); }).catch(() => {}), ms); }
  // Espera antes de otro intento; si vuelve la red, sigue enseguida.
  const aguarda = (ms) => new Promise((ok) => { const f = () => { clearTimeout(t); removeEventListener('online', f); ok(); }, t = setTimeout(f, ms); addEventListener('online', f); });

  async function enviar(x) {
    for (let n = 1; ; n++) {
      const t0 = Date.now();
      try {
        const r = await datos.jugar(id, x.ac, x.d, x.r), v = Date.now() - t0;
        reloj(r.t, t0, Date.now()); hechas++; recibe(r);
        if (m) { m.jugadas++; m.total += Date.now() - x.toque; m.peor = Math.max(m.peor, Date.now() - x.toque); }
        if (r.pendiente) avisaLuego(Math.max(100, 600 - v));
        return true;
      } catch (e) {
        const red = deRed(e);
        if (red && m) m.errores++;
        if (red && n < INTENTOS && vivo) { await aguarda(retraso(n, 500, 8000)); continue; }
        await refrescar();
        // Si no era el primer intento, lo mas probable es que el anterior si llegara.
        if (!red && n > 1) return true;
        falla(mensaje(e));
        return false;
      }
    }
  }
  // Manda algo a la sala, en orden. Devuelve si ha ido bien.
  function jugar(ac, d = {}, r = null) {
    const lento = !AL_MOMENTO.has(ac);
    if (lento && ocupado) return Promise.resolve(false);
    const s = visto.s, x = { ac, d: d ?? {}, r, ronda: s.ronda, fase: s.datos.fase ?? s.estado, toque: Date.now() };
    pendientes = [...pendientes, x]; if (lento) ocupado++;
    pinta();
    const p = fila.then(() => enviar(x)).finally(() => { pendientes = pendientes.filter((y) => y !== x); if (lento) ocupado--; if (otra && !tarea) refrescar(); pinta(); oir(); latir(); });
    fila = p.catch(() => {});
    // Cargando se distingue de esperar a los demas: lo mio que aun no ha llegado gira, en su boton o (si ya se ve hecho) arriba.
    return seguir(p, 'jugada', lento ? 'hace' : 'refresca');
  }
  // Como jugar(), pero sin cartel ni espera: para lo que se manda solo (La caza). Devuelve null o el error.
  async function callado(ac, d, r) {
    try { recibe(await datos.jugar(id, ac, d, r), ++hechas); malas = 0; pinta(); return null; }
    catch (e) { if (deRed(e)) malas++; pinta(); return { red: deRed(e), texto: mensaje(e) }; }
  }
  const volver = () => refrescar();
  const baja = alCambiarPlano((si) => { if (si) refrescar(); else { clearTimeout(pulso); oir(); } });
  addEventListener('online', volver);
  refrescar();
  return {
    get s() { return visto.s; }, get mi() { return visto.mi; }, get fuera() { return visto.fuera; }, get fallo() { return fallo; }, get entrado() { return entrado; }, get ocupado() { return ocupado > 0; },
    jugar, refrescar, callado,
    // La hora del servidor, y si ahora mismo no se llega a el.
    ahora: () => Date.now() + desfase, get cortado() { return !navigator.onLine || malas > 1; },
    async entrar() { ocupado++; pinta(); try { await datos.entrar({ id }); } catch (e) { falla(mensaje(e)); } ocupado--; await refrescar(); },
    fin() { vivo = false; clearTimeout(pulso); clearTimeout(cola); clearTimeout(aire); baja(); removeEventListener('online', volver); cortar?.(); cortar = null; },
  };
}
