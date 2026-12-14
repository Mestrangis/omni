import { html, pintar } from '../core/html.js';
import { campo, enviar } from '../core/ui.js';
import { acceso } from '../core/nube.js';
import { logotipo } from '../core/marca.js';

export function montar(raiz) {
  pintar(raiz, html`<div class="pagina centrada">
    <div class="marca">${logotipo(34)}</div>
    <div><h1>Únete al grupo</h1><p class="suave" style="margin-top:8px">Pídele la clave del grupo al admin. Solo hace falta la primera vez.</p></div>
    <form class="formulario">
      ${campo({ id: 'nombre', nombre: 'Nombre', ayuda: 'Así te verán los demás en la app.', auto: 'username', max: 24 })}
      ${campo({ id: 'codigo', nombre: 'Código personal', tipo: 'password', ayuda: '4 cifras para entrar. Que no sea 1234.', auto: 'new-password', codigo: true, max: 4 })}
      ${campo({ id: 'clave', nombre: 'Clave del grupo' })}
      <p class="error" role="alert" hidden></p>
      <button class="boton principal">Crear cuenta</button>
    </form>
    <p class="suave">¿Ya tienes cuenta? <a href="#/acceso">Entra</a></p>
  </div>`);
  enviar(raiz.querySelector('form'), (d) => acceso('registrar', d));
}
