package app.omni.grupo;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import java.io.File;
import java.text.NumberFormat;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Herramientas de dibujo de los widgets. Todo se dibuja en dp sobre un lienzo ya escalado. */
final class Pintor {
    static final Locale ES = new Locale("es", "ES");
    private static final Map<String, Typeface> LETRAS = new HashMap<>();

    private Pintor() {}

    /** De assets/fuentes-widget: las seis de Contadores, la de cada tema, "texto", "negrita", "cifras" y "relato". */
    static synchronized Typeface letra(Context c, String nombre) {
        Typeface t = LETRAS.get(nombre);
        if (t == null) {
            try { t = Typeface.createFromAsset(c.getAssets(), "fuentes-widget/" + nombre + ".ttf"); } catch (RuntimeException e) { t = Typeface.DEFAULT_BOLD; }
            LETRAS.put(nombre, t);
        }
        return t;
    }
    static TextPaint tinta(Context c, String letra, float tam, int color) {
        TextPaint p = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG | Paint.LINEAR_TEXT_FLAG);
        p.setTypeface(letra(c, letra));
        p.setTextSize(tam);
        p.setColor(color);
        return p;
    }
    /** Rotulos pequenos en mayusculas. */
    static TextPaint rotulo(Context c, float tam, int color) {
        TextPaint p = tinta(c, "negrita", tam, color);
        p.setLetterSpacing(0.08f);
        return p;
    }
    static Paint liso(int color) { Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG); p.setColor(color); return p; }
    static Paint raya(int color, float grueso) { Paint p = liso(color); p.setStyle(Paint.Style.STROKE); p.setStrokeWidth(grueso); return p; }
    static Paint sombreado(Shader s) { Paint p = liso(0xFFFFFFFF); p.setShader(s); return p; }
    static Shader lineal(float x0, float y0, float x1, float y1, int... colores) { return new LinearGradient(x0, y0, x1, y1, colores, null, Shader.TileMode.CLAMP); }
    static Paint radial(float x, float y, float r, int color) {
        return sombreado(new RadialGradient(x, y, Math.max(1, r), new int[] { color, color & 0xFFFFFF }, null, Shader.TileMode.CLAMP));
    }
    static int alfa(int color, float a) { return (Math.round(Math.max(0, Math.min(1, a)) * 255) << 24) | (color & 0xFFFFFF); }

    static int color(String hex, int defecto) { try { return Color.parseColor(hex); } catch (RuntimeException e) { return defecto; } }
    static float luz(int c) { return 0.299f * Color.red(c) + 0.587f * Color.green(c) + 0.114f * Color.blue(c); }
    static int sobre(int c) { return luz(c) > 150 ? 0xFF141518 : 0xFFFFFFFF; }
    static String cifra(long n) { return NumberFormat.getIntegerInstance(ES).format(n); }
    static String mayus(String s) { return s.toUpperCase(ES); }

    static String corta(String s, TextPaint p, float ancho) { return TextUtils.ellipsize(s, p, Math.max(0, ancho), TextUtils.TruncateAt.END).toString(); }
    static StaticLayout parrafo(String s, TextPaint p, float ancho, int lineas, float interlineado) {
        boolean centro = p.getTextAlign() == Paint.Align.CENTER; // entonces se coloca por su centro
        p.setTextAlign(Paint.Align.LEFT);
        return StaticLayout.Builder.obtain(s, 0, s.length(), p, Math.max(1, (int) ancho)).setMaxLines(Math.max(1, lineas)).setEllipsize(TextUtils.TruncateAt.END)
            .setIncludePad(false).setLineSpacing(0, interlineado).setAlignment(centro ? Layout.Alignment.ALIGN_CENTER : Layout.Alignment.ALIGN_NORMAL).build();
    }
    static float parrafo(Canvas cv, StaticLayout l, float x, float y) { cv.save(); cv.translate(l.getAlignment() == Layout.Alignment.ALIGN_CENTER ? x - l.getWidth() / 2f : x, y); l.draw(cv); cv.restore(); return y + l.getHeight(); }
    /** El texto centrado en una caja. */
    static void centrado(Canvas cv, String s, TextPaint p, RectF r) {
        Paint.FontMetrics m = p.getFontMetrics();
        cv.drawText(s, r.centerX() - p.measureText(s) / 2, r.centerY() - (m.ascent + m.descent) / 2, p);
    }

    static Bitmap leer(File f, int ancho) {
        if (f == null || !f.exists()) return null;
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(f.getPath(), o);
        int s = 1;
        while (o.outWidth / (s * 2) >= ancho) s *= 2;
        o = new BitmapFactory.Options();
        o.inSampleSize = s;
        return BitmapFactory.decodeFile(f.getPath(), o);
    }
    static synchronized Bitmap recurso(Context c, String nombre) {
        try (java.io.InputStream in = c.getAssets().open("widget/" + nombre + ".webp")) { return BitmapFactory.decodeStream(in); } catch (java.io.IOException e) { return null; }
    }
    /** Como object-fit: cover, con las esquinas redondeadas. */
    static void cubrir(Canvas cv, Bitmap b, RectF r, float radio) {
        float k = Math.max(r.width() / b.getWidth(), r.height() / b.getHeight());
        Matrix m = new Matrix();
        m.setScale(k, k);
        m.postTranslate(r.centerX() - b.getWidth() * k / 2, r.centerY() - b.getHeight() * k / 2);
        BitmapShader s = new BitmapShader(b, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        s.setLocalMatrix(m);
        cv.drawRoundRect(r, radio, radio, sombreado(s));
    }
    /** La cara de alguien, con su foto o sus iniciales. aro: 0 para no ponerlo. */
    static void cara(Context c, Canvas cv, float x, float y, float r, File foto, String nombre, String color, int aro, int fondo) {
        if (aro != 0) { cv.drawCircle(x, y, r + 4, liso(aro)); cv.drawCircle(x, y, r + 2, liso(fondo)); }
        Bitmap b = leer(foto, 160);
        RectF caja = new RectF(x - r, y - r, x + r, y + r);
        if (b != null) { cubrir(cv, b, caja, r); b.recycle(); return; }
        int k = color(color, 0xFF6A6D75);
        cv.drawCircle(x, y, r, sombreado(lineal(x - r, y - r, x + r, y + r, k, alfa(k, .8f))));
        String i = nombre == null || nombre.isEmpty() ? "?" : mayus(nombre.substring(0, nombre.offsetByCodePoints(0, Math.min(2, nombre.codePointCount(0, nombre.length())))));
        centrado(cv, i, tinta(c, "negrita", r * 0.72f, sobre(k)), caja);
    }

    static Path redonda(RectF r, float radio) { Path p = new Path(); p.addRoundRect(r, radio, radio, Path.Direction.CW); return p; }

    /** Un lienzo de w x h dp, con las esquinas del widget ya recortadas. */
    static final class Lamina {
        final Bitmap b;
        final Canvas cv;
        final float w, h;
        Lamina(float w, float h, float escala, float radio) {
            this.w = w; this.h = h;
            b = Bitmap.createBitmap(Math.max(1, Math.round(w * escala)), Math.max(1, Math.round(h * escala)), Bitmap.Config.ARGB_8888);
            cv = new Canvas(b);
            cv.scale(escala, escala);
            if (radio > 0) cv.clipPath(redonda(new RectF(0, 0, w, h), radio));
        }
    }
}
