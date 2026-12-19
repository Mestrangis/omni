// Reduce imagenes fuera del hilo principal, para que la pantalla no se pare. Lo usa core/imagenes.js, de una en una.
// Devuelve JPEG ya girados segun su EXIF y sin metadatos (el lienzo solo guarda los pixeles).
async function lienzo(bmp, { lado, cuadrado }, calidad) {
  const corto = Math.min(bmp.width, bmp.height), w0 = cuadrado ? corto : bmp.width, h0 = cuadrado ? corto : bmp.height;
  const k = Math.min(1, lado / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, w, h);
  x.imageSmoothingQuality = 'high';
  x.drawImage(bmp, (bmp.width - w0) / 2, (bmp.height - h0) / 2, w0, h0, 0, 0, w, h);
  const blob = await c.convertToBlob({ type: 'image/jpeg', quality: calidad });
  c.width = c.height = 0; // suelta la memoria ya, sin esperar al recolector
  return { blob, ancho: w, alto: h };
}
// medidas: [{ lado, cuadrado }]. Todas salen de abrir la foto una sola vez.
export async function reducir(archivo, medidas, calidad) {
  const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  try {
    const r = [];
    for (const m of medidas) r.push(await lienzo(bmp, m, calidad));
    return r;
  } finally { bmp.close(); }
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data: { n, archivo, medidas, calidad } }) => {
    try { self.postMessage({ n, r: await reducir(archivo, medidas, calidad) }); } catch (e) { self.postMessage({ n, error: String(e?.message ?? e) }); }
  };
}
