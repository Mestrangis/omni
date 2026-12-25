// Que peticion se ensena y donde (core/actividad.js). Uso: node tests/actividad.test.mjs
import assert from 'node:assert/strict';
import { clase, apuntar, seguir, vivas, cortarLecturas } from '../web/js/core/actividad.js';
const t = (u, m) => clase(`https://x.supabase.co${u}`, m).tipo;
// Los +1 siguen libres: ni rueda ni bloqueo.
assert.equal(t('/rest/v1/rpc/contador_sumar', 'POST'), 'callada');
assert.equal(t('/rest/v1/contador_entradas?select=*', 'POST'), 'callada');
assert.equal(t('/rest/v1/contador_entradas?id=eq.1', 'DELETE'), 'callada');
assert.equal(t('/rest/v1/contador_entradas?id=eq.1', 'PATCH'), 'hace');
assert.equal(t('/rest/v1/rpc/encuesta_votar', 'POST'), 'callada');
assert.equal(t('/auth/v1/token?grant_type=refresh_token', 'POST'), 'callada');
assert.equal(t('/rest/v1/rpc/copias', 'POST'), 'refresca');
assert.equal(t('/rest/v1/rpc/encuesta_ver', 'POST'), 'lee');
assert.equal(t('/rest/v1/usuarios?select=*'), 'lee');
for (const f of ['porras_apostar', 'porras_crear', 'bingo_crear', 'piques_duelo_guardar', 'guardar_contador', 'encuesta_crear']) assert.equal(t(`/rest/v1/rpc/${f}`, 'POST'), 'hace', f);
// Reintentar corta lo que se lee, nunca lo que cambia algo.
const cortadas = [];
const a = apuntar({ nombre: 'a', tipo: 'lee', cortar: () => cortadas.push('a') }), b = apuntar({ nombre: 'b', tipo: 'hace', cortar: () => cortadas.push('b') });
cortarLecturas(); assert.deepEqual(cortadas, ['a']);
a(); a(); b(); assert.equal(vivas.size, 0);
await seguir(Promise.reject(new Error('x')), 'c').catch(() => {}); await null; assert.equal(vivas.size, 0);
console.log('actividad: bien');
