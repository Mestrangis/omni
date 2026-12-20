// Lienzos del detalle: humo, fuego y ondas con un shader pequeno, y polvo en 2D. A media resolucion y 30 fps, uno solo a la vez.
// Sin WebGL (o si falla) se queda la version de CSS que hay debajo.
const COMUN = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 r;uniform float t,g,k;
float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float b(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+17.;a*=.5;}return s;}
`;
// Salen con el alfa ya multiplicado. t: segundos (con vuelta), g: golpe del +1 (1 a 0), k: altura del fuego.
const SHADERS = {
  humo: `void main(){vec2 u=gl_FragCoord.xy/r.x;float y=gl_FragCoord.y/r.y;vec2 q=vec2(b(u*2.2+vec2(0,-t*.06)),b(u*2.2+vec2(5.2,-t*.05)));
float d=b(u*2.4+q*1.7+vec2(t*.015,-t*.11));d=smoothstep(.38,.95,d+g*.12)*(1.-.55*y)*.62;gl_FragColor=vec4(vec3(.89,.91,.885)*d,d);}`,
  fuego: `void main(){vec2 u=gl_FragCoord.xy/r.x;float y=gl_FragCoord.y/r.y;float alto=.42+.2*k+.3*g;vec2 p=vec2(u.x*4.2,u.y*2.6-t*1.5);
float w=b(p+vec2(b(p*1.3+t*.4)*.9,0));float f=w*1.5-(y/alto)*1.05+.06;f=clamp(f,0.,1.);
vec3 c=mix(vec3(.5,.06,0),vec3(1.,.3,0),smoothstep(0.,.3,f));c=mix(c,vec3(1.,.66,.04),smoothstep(.28,.62,f));c=mix(c,vec3(1.,.9,.6),smoothstep(.66,1.,f));
float a=smoothstep(.0,.22,f);gl_FragColor=vec4(c*a,a);}`,
  resaca: `void main(){vec2 p=gl_FragCoord.xy/r.x*390.;float w=(n(vec2(p.x*.011,p.y*.006+t*.22))-.5)*46.+(n(vec2(p.x*.03+t*.15,p.y*.016))-.5)*16.;w*=1.+g;
float l=abs(fract((p.y+w)/34.)-.5)*34.;float a=(1.-smoothstep(.5,1.9,17.-l))*.42;gl_FragColor=vec4(vec3(.72,.85,.415)*a,a);}`,
};
const CADA = 1000 / 30, GOLPE = 1200;

function conShader(cv, tema, marco) {
  const gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const pieza = (tipo, src) => { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, pieza(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'));
  gl.attachShader(p, pieza(gl.FRAGMENT_SHADER, COMUN + SHADERS[tema]));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; }
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const [r, t, g, k] = ['r', 't', 'g', 'k'].map((x) => gl.getUniformLocation(p, x));
  return { pintar(s, golpe) {
    gl.viewport(0, 0, cv.width, cv.height);
    gl.uniform2f(r, cv.width, cv.height); gl.uniform1f(t, s % 600); gl.uniform1f(g, golpe);
    gl.uniform1f(k, +getComputedStyle(marco).getPropertyValue('--racha') || 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }, soltar() { gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
}
// Polvo dorado que baja, 40 granos.
function polvo(cv) {
  const x = cv.getContext('2d'), al = Math.random;
  const l = Array.from({ length: 40 }, () => ({ x: al(), y: al(), v: 0.07 + al() * 0.09, r: 0.6 + al() * 0.7, d: al() * 6 }));
  return { pintar(s, golpe, dt) {
    x.clearRect(0, 0, cv.width, cv.height);
    x.fillStyle = '#E8C48A';
    for (const p of l) {
      p.y += p.v * dt * (1 + golpe * 6);
      if (p.y > 1.02) { p.y = -0.02; p.x = al(); }
      x.globalAlpha = 0.65 * Math.min(1, (1.02 - p.y) * 5);
      x.beginPath(); x.arc((p.x + Math.sin(s * 0.5 + p.d) * 0.012) * cv.width, p.y * cv.height, p.r * cv.width / 195, 0, 7); x.fill();
    }
  }, soltar() {} };
}

export function lienzo(marco, tema) {
  const cv = document.createElement('canvas');
  cv.className = 'tm-lienzo';
  const medir = () => { const w = Math.max(2, Math.round(cv.clientWidth / 2)), h = Math.max(2, Math.round(cv.clientHeight / 2)); if (w !== cv.width || h !== cv.height) { cv.width = w; cv.height = h; } };
  marco.prepend(cv);
  medir();
  const m = tema === 'tiempo' ? polvo(cv) : conShader(cv, tema, marco);
  if (!m) { cv.remove(); return null; }
  marco.classList.add('con-lienzo');
  let cuadro = 0, antes = 0, s = 20, golpe = 0, muerto = false;
  const uno = (dt) => { s += dt; golpe = Math.max(0, golpe - (dt * 1000) / GOLPE); m.pintar(s, golpe * golpe, dt); };
  function vuelta(ahora) {
    cuadro = requestAnimationFrame(vuelta);
    const dt = ahora - antes;
    if (dt < CADA - 2) return;
    antes = ahora;
    uno(Math.min(0.1, dt / 1000));
  }
  const ro = new ResizeObserver(() => { medir(); if (!muerto) uno(0); });
  ro.observe(cv);
  cv.addEventListener('webglcontextlost', () => { if (!muerto) { parar(); marco.classList.remove('con-lienzo'); cv.remove(); } });
  function parar() { muerto = true; cancelAnimationFrame(cuadro); cuadro = 0; ro.disconnect(); m.soltar(); }
  uno(0);
  return {
    mover(si) { if (muerto) return; if (si && !cuadro) { antes = performance.now(); cuadro = requestAnimationFrame(vuelta); } else if (!si) { cancelAnimationFrame(cuadro); cuadro = 0; } },
    golpe() { golpe = 1; },
    parar,
  };
}
