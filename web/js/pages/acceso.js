import { html, pintar } from '../core/html.js';
import { campo, enviar } from '../core/ui.js';
import { acceso } from '../core/nube.js';
import { logotipo } from '../core/marca.js';

export function montar(raiz) {
  pintar(raiz, html`<div class="pagina centrada">
    <div class="marca">${logotipo(34)}</div>
    <div><h1>Entra</h1><p class="suave" style="margin-top:8px">La caja de herramientas del grupo</p></div>
    <form class="formulario">
      ${campo({ id: 'nombre', nombre: 'Nombre', auto: 'username', max: 24 })}
      ${campo({ id: 'codigo', nombre: 'Código personal', tipo: 'password', auto: 'current-password', codigo: true, max: 4 })}
      <p class="error" role="alert" hidden></p>
      <button class="boton principal">Entrar</button>
    </form>
    <p class="suave">¿Primera vez? <a href="#/registro">Únete con la clave del grupo</a></p>
  </div>`);
  enviar(raiz.querySelector('form'), (d) => acceso('entrar', d));
}
