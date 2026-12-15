package app.omni.grupo;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import java.io.File;
import java.text.NumberFormat;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.json.JSONObject;

/** Dibuja la franja del contador (fondo o imagen con velado, titulo y numero con su tipografia) en un bitmap. */
final class Pintor {
    private Pintor() {}

    private static final Map<String, Typeface> LETRAS = new HashMap<>();

    /** La tipografia de la franja; Grada y Bloque (fuentes variables) usan una fuerte del sistema. */
    static synchronized Typeface letra(Context c, String tipo) {
        if (tipo == null) tipo = "cartel";
        Typeface t = LETRAS.get(tipo);
        if (t != null) return t;
        switch (tipo) {
            case "cartel": case "estadio": case "titular": case "marcador":
                try { t = Typeface.createFromAsset(c.getAssets(), "fuentes-widget/" + tipo + ".ttf"); } catch (RuntimeException e) { t = null; }
                break;
            case "grada":
                t = Typeface.create("sans-serif-condensed", Typeface.BOLD);
                break;
            default:
                t = Build.VERSION.SDK_INT >= 28 ? Typeface.create(Typeface.SANS_SERIF, 900, false) : Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD);
        }
        if (t == null) t = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD);
        LETRAS.put(tipo, t);
        return t;
    }

    static boolean mayusculas(String tipo) {
        return "cartel".equals(tipo) || "grada".equals(tipo) || "marcador".equals(tipo);
    }

    static int color(String hex, int defecto) {
        try { return Color.parseColor(hex); } catch (RuntimeException e) { return defecto; }
    }

    static long instante(String iso) {
        if (iso == null || iso.isEmpty() || "null".equals(iso)) return 0;
        try { return OffsetDateTime.parse(iso.replace(' ', 'T')).toInstant().toEpochMilli(); } catch (RuntimeException e) { return 0; }
    }

    /** Numero grande y etiqueta pequena que corresponden al contador ahora mismo. */
    static String[] cifras(JSONObject k, int valor, long ahora) {
        String tipo = k.optString("tipo", "contador");
        if (Competicion.es(k)) return new String[] { NumberFormat.getIntegerInstance(new Locale("es", "ES")).format(valor), Competicion.etiqueta(k, valor) };
        if ("contador".equals(tipo)) return new String[] { NumberFormat.getIntegerInstance(new Locale("es", "ES")).format(valor), "" };
        boolean atras = "cuenta".equals(tipo);
        long s = Math.max(0, (atras ? instante(k.optString("hasta")) - ahora : ahora - instante(k.optString("desde"))) / 1000);
        long d = s / 86400, h = (s % 86400) / 3600;
        if (atras && s == 0) return new String[] { "0", "Ha llegado" };
        String dias = d == 1 ? "día" : "días";
        return new String[] { NumberFormat.getIntegerInstance(new Locale("es", "ES")).format(d), dias + " · " + h + " h" };
    }

    static Bitmap pintar(Context c, JSONObject k, int valor, boolean mediano, boolean conBoton, String aviso, int w, int h, float dp) {
        Bitmap b = Bitmap.createBitmap(Math.max(w, 1), Math.max(h, 1), Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Path borde = new Path();
        borde.addRoundRect(new RectF(0, 0, w, h), 20 * dp, 20 * dp, Path.Direction.CW);
        cv.clipPath(borde);

        int fondo = k == null ? 0xFF1A1A1C : color(k.optString("color_fondo"), 0xFF2A2A2E);
        int tinta = k == null ? 0xFFF5F2EA : color(k.optString("color_numero"), 0xFFF5F2EA);
        cv.drawColor(fondo);

        Bitmap foto = k == null ? null : Widgets.imagen(c, k.optString("id"), w);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        if (foto != null) {
            // Recorte centrado (object-fit: cover) y velado oscuro para que se lea el numero.
            float esc = Math.max((float) w / foto.getWidth(), (float) h / foto.getHeight());
            float fw = foto.getWidth() * esc, fh = foto.getHeight() * esc;
            cv.drawBitmap(foto, null, new RectF((w - fw) / 2, (h - fh) / 2, (w + fw) / 2, (h + fh) / 2), p);
            foto.recycle();
            cv.drawColor(0x59000000);
        }
        Paint velo = new Paint();
        velo.setShader(new LinearGradient(0, h * 0.35f, 0, h, 0x00000000, foto != null ? 0x8C000000 : 0x33000000, Shader.TileMode.CLAMP));
        cv.drawRect(0, 0, w, h, velo);

        float pad = 14 * dp;
        if (k == null || aviso != null) {
            TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            t.setColor(0xFFF5F2EA);
            t.setTextSize(Math.min(15 * dp, h * 0.14f));
            t.setTypeface(Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD));
            String texto = aviso != null ? aviso : "Toca para elegir un contador";
            StaticLayout l = capa(texto, t, (int) (w - 2 * pad), 4, Layout.Alignment.ALIGN_CENTER);
            cv.save();
            cv.translate(pad, (h - l.getHeight()) / 2f);
            l.draw(cv);
            cv.restore();
            return b;
        }

        String tipo = k.optString("tipografia", "cartel");
        Typeface letra = letra(c, tipo);
        String[] cif = cifras(k, valor, System.currentTimeMillis());
        float top = pad;

        if (mediano) {
            TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG);
            t.setTypeface(letra);
            t.setColor(0xFFF5F2EA);
            t.setTextSize(Math.min(19 * dp, h * 0.15f));
            t.setShadowLayer(3 * dp, 0, dp, 0x66000000);
            String titulo = k.optString("titulo", "");
            if (mayusculas(tipo)) titulo = titulo.toUpperCase(new Locale("es", "ES"));
            StaticLayout l = capa(titulo, t, (int) (w - 2 * pad), 2, Layout.Alignment.ALIGN_NORMAL);
            cv.save();
            cv.translate(pad, pad);
            l.draw(cv);
            cv.restore();
            top = pad + l.getHeight() + 4 * dp;
        }

        // Etiqueta (dias y horas) abajo; el numero ocupa el resto, encogido para que quepa.
        TextPaint et = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        et.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        et.setTextSize(Math.min(13 * dp, h * 0.12f));
        et.setColor((tinta & 0x00FFFFFF) | 0xE6000000);
        et.setShadowLayer(2 * dp, 0, dp, 0x66000000);
        float alturaEt = cif[1].isEmpty() ? 0 : et.getTextSize() * 1.3f;
        float boton = conBoton ? 56 * dp : 0;

        Paint num = new Paint(Paint.ANTI_ALIAS_FLAG);
        num.setTypeface(letra);
        num.setColor(tinta);
        num.setShadowLayer(4 * dp, 0, dp, 0x55000000);
        float alto = h - top - pad - alturaEt;
        float ancho = w - 2 * pad - (mediano ? boton : 0);
        float tam = Math.max(10 * dp, alto * (mediano ? 0.95f : 0.78f));
        num.setTextSize(tam);
        Rect caja = new Rect();
        num.getTextBounds(cif[0], 0, cif[0].length(), caja);
        float medida = num.measureText(cif[0]);
        if (medida > ancho) { tam = tam * ancho / medida; num.setTextSize(tam); num.getTextBounds(cif[0], 0, cif[0].length(), caja); }
        if (caja.height() > alto) { tam = tam * alto / caja.height(); num.setTextSize(tam); num.getTextBounds(cif[0], 0, cif[0].length(), caja); }

        float base;
        if (mediano) base = h - pad - alturaEt;
        else base = conBoton ? top + caja.height() : top + (alto + caja.height()) / 2f;
        cv.drawText(cif[0], pad - caja.left, base - caja.bottom, num);
        if (!cif[1].isEmpty()) {
            String e = TextUtils.ellipsize(cif[1], et, w - 2 * pad - (conBoton ? boton : 0), TextUtils.TruncateAt.END).toString();
            cv.drawText(e, pad, mediano || !conBoton ? h - pad - et.descent() : base + et.getTextSize() * 1.25f, et);
        }
        return b;
    }

    private static StaticLayout capa(String texto, TextPaint t, int ancho, int lineas, Layout.Alignment al) {
        return StaticLayout.Builder.obtain(texto, 0, texto.length(), t, Math.max(ancho, 1))
            .setAlignment(al).setMaxLines(lineas).setEllipsize(TextUtils.TruncateAt.END).setIncludePad(false).build();
    }

    static Bitmap leerImagen(File f, int ancho) {
        if (!f.exists()) return null;
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(f.getPath(), o);
        int s = 1;
        while (o.outWidth / (s * 2) >= ancho) s *= 2;
        o = new BitmapFactory.Options();
        o.inSampleSize = s;
        return BitmapFactory.decodeFile(f.getPath(), o);
    }
}
