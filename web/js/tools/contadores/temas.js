// Temas de contador: nombre, colores y letra del numero. Lo que se mueve esta en escenas.js (y en temas.css).
// num/gran: tamano del numero en la franja y en el detalle. acento/sobre: botones y barras.
export const TEMAS = {
  cubatas: { nombre: 'Cubatas', numero: '#FFF4E2', fondo: '#160A05', acento: '#F2A33A', sobre: '#2C1308', brillo: '#E8912E',
    letra: { cara: 'Abril Fatface', css: "'Abril Fatface', Georgia, serif", peso: 400, num: 82, gran: 196, junto: '.01em' } },
  humo: { nombre: 'Humo', numero: '#F1F5EE', fondo: '#0E1210', acento: '#A9C4A0', sobre: '#0E1210', brillo: '#FF6A1A',
    letra: { cara: 'Righteous', css: "Righteous, sans-serif", peso: 400, num: 82, gran: 196, junto: '0' } },
  futbol: { nombre: 'Fútbol', numero: '#FFFFFF', fondo: '#0C1A10', acento: '#FFFFFF', sobre: '#0C1A10', brillo: '#FFF3C4',
    letra: { cara: 'Teko', css: "Teko, Impact, sans-serif", peso: 600, num: 112, gran: 268, junto: '.01em' } },
  tiempo: { nombre: 'Tiempo sin…', numero: '#F5E9D3', fondo: '#0E1424', acento: '#E8C48A', sobre: '#0E1424', brillo: '#E8C48A',
    letra: { cara: 'JetBrains Mono', css: "'JetBrains Mono', monospace", peso: 800, num: 68, gran: 176, junto: '-.04em' } },
  gilipolleces: { nombre: 'Gilipolleces', numero: '#FFFFFF', fondo: '#121212', acento: '#FFD23F', sobre: '#111111', brillo: '#FFD23F',
    letra: { cara: 'Bangers', css: "Bangers, Impact, sans-serif", peso: 400, num: 92, gran: 214, junto: '.03em' } },
  discoteca: { nombre: 'Discoteca', numero: '#FFFFFF', fondo: '#07060C', acento: '#FF2BD6', sobre: '#FFFFFF', brillo: '#FF2BD6',
    letra: { cara: 'Bungee', css: "Bungee, Impact, sans-serif", peso: 400, num: 70, gran: 168, junto: '.02em' } },
  fuego: { nombre: 'Fuego', numero: '#FFF1D6', fondo: '#140604', acento: '#FFB800', sobre: '#2A0A05', brillo: '#FF4D00',
    letra: { cara: 'Anton', css: 'Anton, Impact, sans-serif', peso: 400, num: 96, gran: 232, junto: '.01em' } },
  bote: { nombre: 'Bote', numero: '#F4FBF3', fondo: '#0D1F16', acento: '#E8C25A', sobre: '#1D3A2A', brillo: '#E8C25A',
    letra: { cara: 'Archivo Black', css: "'Archivo Black', Impact, sans-serif", peso: 400, num: 74, gran: 180, junto: '-.02em' } },
  resaca: { nombre: 'Resaca', numero: '#F3F1EA', fondo: '#171A14', acento: '#B7D96A', sobre: '#171A14', brillo: '#B7D96A',
    letra: { cara: 'Fredoka', css: "Fredoka, sans-serif", peso: 700, num: 88, gran: 212, junto: '-.01em' } },
};
export const temaDe = (c) => (Object.hasOwn(TEMAS, c.tema ?? '') ? TEMAS[c.tema] : null);
