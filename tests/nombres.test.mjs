// Nombres sacados del texto que viene con una imagen copiada. Uso: node tests/nombres.test.mjs
import assert from 'node:assert/strict';
import { limpiar, limpiarTexto } from '../web/js/core/nombres.js';

const casos = {
  'Prueba Uno - Wikipedia, la enciclopedia libre': 'Prueba Uno',
  'Foto de Prueba Uno | Hola.com': 'Prueba Uno',
  'Resultado de imagen para paella valenciana': 'Paella valenciana',
  'HOLA.com - Rosalía · 12 de marzo de 2024': 'Rosalía',
  'Zelda: Tears of the Kingdom (2023) 1920x1080': 'Zelda: Tears of the Kingdom',
  'Blade Runner 2049 - FilmAffinity': 'Blade Runner 2049',
  'Póster de El Padrino (1972)': 'El Padrino',
  'Spider-Man': 'Spider-Man',
  'imagen.jpg': '', 'Image': '', 'IMG': '', '': '', '1200x800': '', 'www.hola.com': '',
  'Gato_negro.png': 'Gato negro',
  'Image of Elden Ring | 4K | HD': 'Elden Ring',
  'Sagrada Família, Barcelona': 'Sagrada Família, Barcelona',
  'Dr. Mario': 'Dr. Mario',
  // Reales de Google Imagenes
  'Prueba Uno attends the London photocall for “A Big Bold Beautiful Journey” at The Corinthia in London 🩶': 'Prueba Uno',
  'Prueba Uno: el ascenso de la actriz australiana en la cima del cine internacional | Vogue España': 'Prueba Uno',
  '30.722 fotos de alta resolución de Prueba Uno - Getty Images': 'Prueba Uno',
  'The Legend of Zelda Breath of the Wild': 'The Legend of Zelda Breath of the Wild',
};
for (const [t, n] of Object.entries(casos)) assert.equal(limpiarTexto(t), n, t);
assert.equal(limpiarTexto('Prueba Uno deslumbra en la gala de los Óscar con un vestido negro - Hola.com'), 'Prueba Uno');
assert.equal(limpiar({ alt: '', titulo: '', url: 'https://upload.wikimedia.org/a/b/Prueba_Uno_at_Somerset_House_in_2013.jpg' }), 'Prueba Uno');
assert.equal(limpiar({ url: 'https://i.imgur.com/x7Gh2kQ.jpg' }), '');
assert.equal(limpiar({ url: 'https://encrypted-tbn0.gstatic.com/images' }), '');
assert.equal(limpiar({ url: 'https://x.com/media/image-2.png' }), '');
assert.equal(limpiar({ url: 'https://x.com/media/gato-negro-2.png' }), 'Gato negro');
assert.equal(limpiar({ alt: 'image', titulo: 'Hollow Knight', url: 'https://x.com/a.png' }), 'Hollow Knight');
assert.equal(limpiar(), '');
console.log('Nombres: todo bien');
