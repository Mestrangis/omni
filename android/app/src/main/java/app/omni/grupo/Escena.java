package app.omni.grupo;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.RectF;
import android.graphics.Shader;
import android.text.TextPaint;
import java.util.Random;
import org.json.JSONObject;

/**
 * Las escenas de los temas de Contadores, quietas. Son las de web/js/tools/contadores/escenas.js y temas.css, recolocadas
 * para un widget: los dibujos solo van en el hueco que dejan el texto y el boton (libre) y el ambiente se apoya en el suelo,
 * que esta por debajo del texto.
 */
final class Escena {
    /** Como en temas.js: numero, fondo, acento y lo que va sobre el acento. */
    private static final Object[][] TEMAS = {
        { "cubatas", 0xFFFFF4E2, 0xFF160A05, 0xFFF2A33A, 0xFF2C1308 }, { "humo", 0xFFF1F5EE, 0xFF0E1210, 0xFFA9C4A0, 0xFF0E1210 },
        { "futbol", 0xFFFFFFFF, 0xFF0C1A10, 0xFFFFFFFF, 0xFF0C1A10 }, { "tiempo", 0xFFF5E9D3, 0xFF0E1424, 0xFFE8C48A, 0xFF0E1424 },
        { "gilipolleces", 0xFFFFFFFF, 0xFF121212, 0xFFFFD23F, 0xFF111111 }, { "discoteca", 0xFFFFFFFF, 0xFF07060C, 0xFFFF2BD6, 0xFFFFFFFF },
        { "fuego", 0xFFFFF1D6, 0xFF140604, 0xFFFFB800, 0xFF2A0A05 }, { "bote", 0xFFF4FBF3, 0xFF0D1F16, 0xFFE8C25A, 0xFF1D3A2A },
        { "resaca", 0xFFF3F1EA, 0xFF171A14, 0xFFB7D96A, 0xFF171A14 },
    };
    enum Velo { ABAJO, LADO, FRANJA, CABECERA }

    /** Los colores y la letra de un contador, con tema o sin el. */
    static final class Estilo {
        String tema, letra;
        int fondo, numero, acento, sobre, texto;
        boolean mayusculas;
    }
    static Estilo estilo(JSONObject k) {
        Estilo e = new Estilo();
        String tipo = k.optString("tipografia", "cartel");
        e.letra = tipo;
        for (Object[] t : TEMAS) if (t[0].equals(Datos.cadena(k, "tema"))) {
            e.tema = (String) t[0]; e.numero = (int) t[1]; e.fondo = (int) t[2]; e.acento = (int) t[3]; e.sobre = (int) t[4];
            if (k.optBoolean("tema_letra", true)) e.letra = "fuego".equals(e.tema) ? "cartel" : e.tema; // Fuego usa Anton, que es Cartel
        }
        if (e.tema == null) {
            e.fondo = Pintor.color(k.optString("color_fondo"), 0xFF2A2A2E);
            e.numero = Pintor.color(k.optString("color_numero"), 0xFFF5F2EA);
            e.acento = e.numero;
            e.sobre = Pintor.luz(e.acento) > 150 ? 0xFF141518 : 0xFFFFFFFF;
        }
        boolean claro = e.tema == null && Datos.cadena(k, "imagen_url") == null && Pintor.luz(e.fondo) > 150;
        e.texto = claro ? 0xFF141518 : 0xFFFFFFFF;
        return e;
    }

    private final Context c;
    private final Canvas cv;
    private final RectF z, libre, boton;
    private final float suelo, f, mas;
    private final boolean detalles, foto;
    private boolean cabecera; // el texto va abajo: ahi no puede haber nada suelto
    private final Random azar = new Random(7);

    private Escena(Context c, Canvas cv, RectF z, JSONObject k, RectF libre, float suelo, RectF boton, boolean foto) {
        this.c = c; this.cv = cv; this.z = z; this.libre = libre; this.suelo = suelo; this.boton = boton == null ? new RectF() : boton; this.foto = foto;
        f = k.optInt("tema_intensidad", 50) / 100f;
        mas = .3f + 1.4f * f;
        detalles = k.optBoolean("tema_detalles", true);
    }

    /** Fondo (con la foto, si tiene), ambiente, velado para que se lea y, encima, los dibujos. */
    static void pintar(Context c, Canvas cv, RectF z, JSONObject k, Estilo e, RectF libre, float suelo, RectF boton, Velo velo) {
        cv.save();
        cv.clipRect(z);
        cv.drawRect(z, Pintor.liso(e.fondo));
        Bitmap b = Pintor.leer(Widgets.foto(c, k), 900);
        if (b != null) { Pintor.cubrir(cv, b, z, 0); b.recycle(); }
        Escena s = new Escena(c, cv, z, k, libre, suelo, boton, b != null);
        s.cabecera = velo == Velo.CABECERA;
        if (e.tema != null) s.ambiente(e.tema);
        s.velar(velo, e, b != null);
        if (e.tema != null && libre.width() >= (velo == Velo.FRANJA ? 50 : 26) && libre.height() >= 26) s.dibujos(e.tema);
        cv.restore();
    }

    private void velar(Velo v, Estilo e, boolean foto) {
        if (e.tema == null && !foto) return; // un color liso no lo necesita
        int n = 0x08080A;
        float k = foto ? 1.1f : 1;
        Shader s;
        if (v == Velo.ABAJO) s = new android.graphics.LinearGradient(0, z.top, 0, z.bottom, new int[] { Pintor.alfa(n, .62f * k), Pintor.alfa(n, .34f * k), Pintor.alfa(n, .4f * k) }, new float[] { 0, .55f, 1 }, Shader.TileMode.CLAMP);
        else if (v == Velo.CABECERA) s = Pintor.lineal(0, z.top, 0, z.bottom, Pintor.alfa(n, .15f), Pintor.alfa(n, .8f));
        else s = new android.graphics.LinearGradient(z.left, 0, z.right, 0, new int[] { Pintor.alfa(n, .72f * k), Pintor.alfa(n, .46f * k), Pintor.alfa(n, .16f * k) }, new float[] { 0, .5f, 1 }, Shader.TileMode.CLAMP);
        cv.drawRect(z, Pintor.sombreado(s));
    }

    private void ambiente(String t) {
        switch (t) {
            case "cubatas": {
                if (!foto) cv.drawRect(z, Pintor.sombreado(Pintor.lineal(0, z.top, 0, z.bottom, 0xFF1A0C06, 0xFF2A1509)));
                float alto = 2 + 5 * f;
                cv.drawPath(ola(suelo - 3, alto * .8f, 120, 40), Pintor.liso(Pintor.alfa(0xC0682A, .55f)));
                Path p = ola(suelo, alto, 150, 0);
                cv.drawPath(p, Pintor.sombreado(Pintor.lineal(0, suelo - alto, 0, Math.max(suelo + 40, z.bottom), Pintor.alfa(0x8A4519, foto ? .86f : 1), Pintor.alfa(0x5A2A10, foto ? .86f : 1), Pintor.alfa(0x2C1308, foto ? .86f : 1))));
                cv.drawPath(cresta(suelo, alto, 150, 0), Pintor.raya(0x99FFDCAA, 1.6f));
                motas(Math.round(10 + 22 * f), cabecera ? libre.left : z.left, z.right, suelo + 7, cabecera ? libre.bottom : z.bottom - 3, 1.2f, 2.6f, 0x33FFECD2, 0xAAFFECD2);
                break;
            }
            case "humo": {
                if (!foto) cv.drawRect(z, Pintor.radial(z.left + z.width() * .8f, z.bottom, z.width() * .7f, 0xFF1F3324));
                Bitmap b = Pintor.recurso(c, "humo");
                if (b == null) break;
                nube(b, z.top - 6, z.height() * 1.05f, 0, .62f * mas);
                nube(b, z.top + z.height() * .12f, z.height() * .95f, 200, .5f * mas);
                if (f > .65f) nube(b, z.top, z.height(), 330, 1.4f * mas - 1.4f);
                b.recycle();
                break;
            }
            case "futbol": {
                if (!foto) {
                    Paint a = Pintor.liso(0xFF2A7332), o = Pintor.liso(0xFF246A2C);
                    float paso = Math.max(30, z.height() * .26f);
                    int i = 0;
                    for (float x = z.left - z.height(); x < z.right + paso; x += paso, i++) {
                        Path p = new Path();
                        p.moveTo(x, z.bottom); p.lineTo(x + paso, z.bottom); p.lineTo(x + paso + z.height() * .3f, z.top); p.lineTo(x + z.height() * .3f, z.top); p.close();
                        cv.drawPath(p, i % 2 == 0 ? a : o);
                    }
                }
                float r = z.height() * (.7f + .6f * f);
                cv.drawRect(z, Pintor.radial(z.left, z.top, r, Pintor.alfa(0xFFF8DC, .34f * mas)));
                cv.drawRect(z, Pintor.radial(z.right, z.top, r, Pintor.alfa(0xFFF8DC, .42f * mas)));
                break;
            }
            case "tiempo": {
                if (!foto) cv.drawRect(z, Pintor.sombreado(Pintor.lineal(0, z.top, 0, z.bottom, 0xFF1D2A44, 0xFF0E1424)));
                cv.drawPath(ola(suelo + 5, 5, 260, 60), Pintor.sombreado(Pintor.lineal(0, suelo, 0, z.bottom, Pintor.alfa(0xE8C48A, .34f * mas), Pintor.alfa(0xB88A4E, .16f * mas))));
                cv.drawPath(ola(suelo + 12, 7, 340, 210), Pintor.sombreado(Pintor.lineal(0, suelo, 0, z.bottom, Pintor.alfa(0xE8C48A, .42f * mas), Pintor.alfa(0x9C6E36, .2f * mas))));
                motas(Math.round(8 + 24 * f), libre.left, libre.right, z.top + 4, suelo, .7f, 1.4f, 0xB3E8C48A, 0);
                break;
            }
            case "gilipolleces": {
                luz(.72f, .1f, 1.1f, Pintor.alfa(0xFF4F9E, .42f * mas));
                luz(.3f, .75f, 1f, Pintor.alfa(0x3DD6F5, .28f * mas));
                int capa = cv.saveLayer(z, null);
                Paint p = Pintor.liso(0xFFFF4F9E);
                for (float y = z.top + 5; y < z.bottom; y += 11) for (float x = z.left + 5; x < z.right; x += 11) cv.drawCircle(x, y, 1.6f, p);
                Paint m = Pintor.sombreado(Pintor.lineal(z.right, z.top, z.left + z.width() * .35f, z.bottom, Pintor.alfa(0, .55f * mas), 0));
                m.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
                cv.drawRect(z, m);
                cv.restoreToCount(capa);
                int[] cs = { 0xFFFFD23F, 0xFFFF4F9E, 0xFF3DD6F5 };
                for (int i = 0; i < Math.round(3 + 10 * f); i++) cv.drawCircle(entre(libre.left, libre.right), entre(libre.top, suelo), entre(1.4f, 2.6f), Pintor.liso(cs[i % 3]));
                break;
            }
            case "discoteca": {
                luz(.62f, 0, 1.25f, Pintor.alfa(0xFF2BD6, .52f * mas));
                luz(1, .3f, 1.15f, Pintor.alfa(0x22E4FF, .44f * mas));
                luz(.2f, 1, 1f, Pintor.alfa(0x7C4DFF, .4f * mas));
                luz(.95f, 1, .8f, Pintor.alfa(0xFFE14D, .22f * mas));
                break;
            }
            case "fuego": {
                cv.drawRect(z, Pintor.radial(z.centerX(), z.bottom, z.width() * .75f, Pintor.alfa(0xFF7800, .5f * mas)));
                if (boton.width() < z.width() * .7f) llamas(z.left, z.right, z.bottom, cabecera ? 13 : Math.max(10, (z.bottom - suelo) * (.75f + .5f * f)), false);
                break;
            }
            case "bote": {
                luz(.85f, 1, 1.3f, Pintor.alfa(0xE8C25A, .34f * mas));
                luz(.05f, 0, 1.1f, Pintor.alfa(0x2E7D4F, .55f * mas));
                break;
            }
            case "resaca": {
                luz(.3f, .2f, 1f, Pintor.alfa(0xB7D96A, .34f * mas));
                luz(.8f, .5f, .95f, Pintor.alfa(0xF3AAB4, .3f * mas));
                luz(.55f, 1, .9f, Pintor.alfa(0x9FD3E8, .3f * mas));
                break;
            }
            default:
        }
    }

    // Los dibujos, enteros y solo en el hueco.
    private void dibujos(String t) {
        float x = libre.centerX(), y = libre.centerY();
        switch (t) {
            case "cubatas": {
                if (!detalles) break;
                float l = Math.min(30, Math.min(libre.width() * .42f, z.height() * .16f)), sup = Math.min(suelo, abajo() ? boton.top - 4 - l * .5f : z.bottom);
                hielo(libre.left + libre.width() * .3f, sup - l * .12f, l, -14);
                if (libre.width() > l * 2.2f) hielo(libre.left + libre.width() * .74f, sup - l * .05f, l * .86f, 11);
                break;
            }
            case "futbol": {
                if (!detalles) break;
                float an = Math.min(libre.width(), libre.height() * 1.75f), al = Math.min(libre.height(), an * .62f), g = Math.max(2.4f, an * .035f);
                RectF p = new RectF(x - an / 2 + g / 2, y - al / 2 + g / 2, x + an / 2 - g / 2, y + al / 2);
                cv.drawRect(p, Pintor.liso(0x99081209));
                cv.save(); cv.clipRect(p);
                Paint r = Pintor.raya(0x66FFFFFF, .9f);
                float u = Math.max(7, an * .08f);
                for (float yy = p.top; yy < p.bottom + u; yy += u * .87f) for (float xx = p.left; xx < p.right + u; xx += u) {
                    Path h = new Path();
                    h.moveTo(xx, yy + u * .43f); h.lineTo(xx + u * .25f, yy); h.lineTo(xx + u * .75f, yy); h.lineTo(xx + u, yy + u * .43f); h.lineTo(xx + u * .75f, yy + u * .87f); h.lineTo(xx + u * .25f, yy + u * .87f); h.close();
                    cv.drawPath(h, r);
                }
                cv.restore();
                Path m = new Path();
                m.moveTo(p.left, p.bottom); m.lineTo(p.left, p.top); m.lineTo(p.right, p.top); m.lineTo(p.right, p.bottom);
                Paint poste = Pintor.raya(0xFFFFFFFF, g);
                poste.setStrokeJoin(Paint.Join.ROUND); poste.setStrokeCap(Paint.Cap.ROUND);
                cv.drawPath(m, poste);
                break;
            }
            case "tiempo": { if (detalles) reloj(Math.min(libre.height(), libre.width() * 1.53f)); break; }
            case "gilipolleces": { if (detalles) bocadillo(libre.width() > 74 ? "JA, JA" : "¿EH?"); break; }
            case "fuego": {
                if (abajo()) llamas(libre.left, boton.right - 4, boton.top + 4, Math.min(libre.height(), 34 + 46 * f), true);
                break;
            }
            case "bote": {
                if (detalles) billete(x, y, Math.min(libre.width() * .92f, libre.height() * 1.7f));
                for (int i = 0; i < Math.round(3 + 8 * f); i++) destello(entre(libre.left, libre.right), entre(libre.top, libre.bottom), entre(1, 2.2f));
                break;
            }
            case "resaca": {
                for (int i = 0; i < Math.round(4 + 12 * f); i++) { float r = entre(1.4f, 3.6f); cv.drawCircle(entre(libre.left, libre.right), entre(libre.top, libre.bottom), r, Pintor.raya(0xB3FFFFFF, .9f)); }
                break;
            }
            default:
        }
    }

    /** El boton va a lo ancho, debajo. */
    private boolean abajo() { return boton.width() >= z.width() * .7f; }

    // Piezas ------------------------------------------------------------------------------------
    private float entre(float a, float b) { return a + azar.nextFloat() * Math.max(0, b - a); }
    private void motas(int n, float x0, float x1, float y0, float y1, float r0, float r1, int relleno, int borde) {
        for (int i = 0; i < n && y1 > y0; i++) {
            float x = entre(x0, x1), y = entre(y0, y1), r = entre(r0, r1);
            if (boton.contains(x, y)) continue;
            cv.drawCircle(x, y, r, Pintor.liso(relleno));
            if (borde != 0) cv.drawCircle(x, y, r, Pintor.raya(borde, .7f));
        }
    }
    private void luz(float x, float y, float r, int color) {
        float px = z.left + z.width() * x, py = z.top + z.height() * y;
        cv.drawRect(z, Pintor.radial(px, py, Math.min(z.width(), z.height() * 1.4f) * .62f * r * (.75f + .5f * f), color));
    }
    private Path cresta(float y, float alto, float largo, float desvio) {
        Path p = new Path();
        p.moveTo(z.left - desvio, y);
        for (float x = z.left - desvio; x < z.right + largo; x += largo) { p.rQuadTo(largo / 4, -alto, largo / 2, 0); p.rQuadTo(largo / 4, alto, largo / 2, 0); }
        return p;
    }
    private Path ola(float y, float alto, float largo, float desvio) {
        Path p = cresta(y, alto, largo, desvio);
        p.lineTo(z.right + largo * 2, z.bottom + 4); p.lineTo(z.left - desvio, z.bottom + 4); p.close();
        return p;
    }
    private void nube(Bitmap b, float y, float alto, float desvio, float alfa) {
        if (alfa <= 0) return;
        float k = alto / b.getHeight();
        Matrix m = new Matrix();
        m.setScale(Math.max(k, .8f), k); m.postTranslate(z.left - desvio, y);
        BitmapShader s = new BitmapShader(b, Shader.TileMode.REPEAT, Shader.TileMode.CLAMP);
        s.setLocalMatrix(m);
        Paint p = Pintor.sombreado(s);
        p.setAlpha(Math.round(255 * Math.min(1, alfa)));
        cv.drawRect(z.left, y, z.right, y + alto, p);
    }
    /** borde: se desvanecen hacia los lados, para no acabar de golpe junto al numero. */
    private void llamas(float x0, float x1, float base, float alto, boolean borde) {
        Bitmap b = Pintor.recurso(c, "llamas");
        if (b == null || x1 <= x0) return;
        Bitmap uno = Bitmap.createBitmap(b, 0, b.getHeight() / 8 * 2, b.getWidth(), b.getHeight() / 8);
        float k = alto / uno.getHeight();
        Matrix m = new Matrix();
        m.setScale(Math.max(k, .42f), k); m.postTranslate(x0 - 30, base - alto);
        BitmapShader s = new BitmapShader(uno, Shader.TileMode.REPEAT, Shader.TileMode.CLAMP);
        s.setLocalMatrix(m);
        RectF r = new RectF(x0, base - alto, x1, base);
        int capa = cv.saveLayer(r, null);
        cv.drawRect(r, Pintor.sombreado(s));
        if (borde) {
            float m2 = Math.min(30, r.width() * .4f);
            for (int i = 0; i < 2; i++) {
                Paint d = Pintor.sombreado(i == 0 ? Pintor.lineal(x0, 0, x0 + m2, 0, 0, 0xFF000000) : Pintor.lineal(x1 - m2 / 2, 0, x1, 0, 0xFF000000, 0));
                d.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
                cv.drawRect(r, d);
            }
        }
        cv.restoreToCount(capa);
    }
    private void hielo(float x, float y, float l, float giro) {
        cv.save(); cv.translate(x, y); cv.rotate(giro);
        RectF r = new RectF(-l / 2, -l / 2, l / 2, l / 2);
        cv.drawRoundRect(r, l * .22f, l * .22f, Pintor.sombreado(Pintor.lineal(-l / 2, -l / 2, l / 2, l / 2, 0xA6EBF8FF, 0x4DBEE1F5)));
        r.inset(.7f, .7f);
        cv.drawRoundRect(r, l * .2f, l * .2f, Pintor.raya(0xA6FFFFFF, 1.4f));
        cv.drawLine(-l * .26f, -l * .08f, -l * .26f, -l * .26f, brillo(l)); cv.drawLine(-l * .26f, -l * .26f, -l * .04f, -l * .26f, brillo(l));
        cv.restore();
    }
    private Paint brillo(float l) { Paint p = Pintor.raya(0x8CFFFFFF, l * .08f); p.setStrokeCap(Paint.Cap.ROUND); return p; }
    /** El reloj de arena del diseno, que mide 150 x 230. */
    private void reloj(float alto) {
        cv.save();
        float k = alto / 230;
        cv.translate(libre.centerX() - 75 * k, libre.centerY() - alto / 2); cv.scale(k, k);
        Paint madera = Pintor.sombreado(Pintor.lineal(0, 0, 0, 230, 0xFFD4A468, 0xFF9C6E36));
        cv.drawRect(14, 18, 21, 212, Pintor.liso(0xFFB88A4E)); cv.drawRect(129, 18, 136, 212, Pintor.liso(0xFFB88A4E));
        Path v = new Path();
        v.moveTo(32, 20); v.lineTo(118, 20); v.cubicTo(118, 70, 82, 96, 79, 115); v.cubicTo(82, 134, 118, 160, 118, 210); v.lineTo(32, 210); v.cubicTo(32, 160, 68, 134, 71, 115); v.cubicTo(68, 96, 32, 70, 32, 20); v.close();
        cv.drawPath(v, Pintor.liso(0x2E9FB7D9));
        Paint arena = Pintor.liso(0xFFE8C48A);
        Path a = new Path();
        a.moveTo(48, 62); a.lineTo(102, 62); a.cubicTo(96, 80, 80, 96, 75, 106); a.cubicTo(70, 96, 54, 80, 48, 62); a.close();
        a.moveTo(38, 208); a.cubicTo(52, 182, 66, 176, 75, 176); a.cubicTo(84, 176, 98, 182, 112, 208); a.close();
        cv.drawPath(a, arena);
        cv.drawRect(73.5f, 104, 76.5f, 182, arena);
        cv.drawPath(v, Pintor.raya(0xB3BED2EB, 4));
        Path b = new Path(); b.moveTo(40, 28); b.cubicTo(44, 60, 58, 78, 64, 94);
        cv.drawPath(b, Pintor.raya(0x59FFFFFF, 4));
        cv.drawRoundRect(new RectF(8, 2, 142, 18), 5, 5, madera); cv.drawRoundRect(new RectF(8, 212, 142, 228), 5, 5, madera);
        cv.restore();
    }
    private void bocadillo(String t) {
        TextPaint p = Pintor.tinta(c, "gilipolleces", 24, 0xFF111111);
        p.setLetterSpacing(.04f);
        float w = p.measureText(t) + 28, k = Math.min(1, Math.min((libre.width() - 4) / (w * 1.02f), (libre.height() - 4) / 66));
        cv.save(); cv.translate(libre.centerX(), libre.centerY()); cv.rotate(-5); cv.scale(k, k); cv.translate(-w / 2, -31);
        Path b = Pintor.redonda(new RectF(0, 0, w, 48), 14), q = new Path();
        q.moveTo(w - 34, 44); q.lineTo(w - 12, 62); q.lineTo(w - 18, 44); q.close();
        b.op(q, Path.Op.UNION);
        cv.drawPath(b, Pintor.liso(0xFFFFD23F));
        Paint r = Pintor.raya(0xFF111111, 3); r.setStrokeJoin(Paint.Join.ROUND);
        cv.drawPath(b, r);
        Pintor.centrado(cv, t, p, new RectF(0, 0, w, 48));
        cv.restore();
    }
    private void billete(float x, float y, float an) {
        cv.save(); cv.translate(x, y); cv.rotate(-14); cv.scale(an / 128, an / 128); cv.translate(-60, -30);
        cv.drawRoundRect(new RectF(1, 1, 119, 59), 6, 6, Pintor.liso(0xFF2E7D4F));
        cv.drawRoundRect(new RectF(1, 1, 119, 59), 6, 6, Pintor.raya(0xFF1D5535, 2));
        Paint d = Pintor.raya(0xFFA8E0B5, 1.5f); d.setPathEffect(new DashPathEffect(new float[] { 3, 2 }, 0));
        cv.drawRoundRect(new RectF(7, 7, 113, 53), 4, 4, d);
        cv.drawCircle(60, 30, 15, Pintor.liso(0xFFA8E0B5));
        Pintor.centrado(cv, "PP", Pintor.tinta(c, "bote", 14, 0xFF1D5535), new RectF(45, 15, 75, 45));
        TextPaint n = Pintor.tinta(c, "bote", 12, 0xFFA8E0B5);
        cv.drawText("50", 12, 22, n); cv.drawText("50", 90, 50, n);
        cv.restore();
    }
    private void destello(float x, float y, float r) {
        cv.drawCircle(x, y, r * 3, Pintor.radial(x, y, r * 3, 0x99E8C25A));
        cv.drawCircle(x, y, r * .8f, Pintor.liso(0xFFFFF0B8));
    }
}
