package app.omni.grupo;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.text.StaticLayout;
import android.text.TextPaint;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * La carta y sus datos. El anverso es el de web/js/tools/cartas/carta.js y cartas.css, con sus mismas medidas (300 x 419
 * unidades); si el nombre va al lado, no se repite dentro y ese sitio es para la foto.
 */
final class Carta {
    private static final int TINTA = 0xFF1E1F22, GRIS = 0xFF6B6E75, RAYA = 0xFFEAEAE7;
    static final String[] RAREZAS = { "comun", "rara", "epica", "legendaria", "mitica" };
    private static final String[] NOMBRES = { "Común", "Rara", "Épica", "Legendaria", "Mítica" };
    private static final int[][] MARCO = { { 0xFFFBFBFB, 0xFFE4E4E2, 0xFFD2D2D0 }, { 0xFFF3F7FA, 0xFFCFDFEB, 0xFFA4C1D8 }, { 0xFFF8F5FA, 0xFFDED1E8, 0xFFB9A5CF },
        { 0xFFFBF4DE, 0xFFE9D190, 0xFFC9A24F, 0xFFF2E1AB, 0xFFB88E3D }, { 0xFFF3C8DE, 0xFFC9D0F4, 0xFFBCE8DF, 0xFFF1E6B4, 0xFFDFC4EC, 0xFFF3C8DE } };
    private static final float[][] PASOS = { { 0, .6f, 1 }, { 0, .5f, 1 }, { 0, .5f, 1 }, { 0, .28f, .52f, .74f, 1 }, null };
    private static final int[] BORDE = { 0xFFD6D6D3, 0xFFBFD3E3, 0xFFD2C3DF, 0xFFDEC37E, 0xFFDCCFE3 }, FONDO = { 0xFFF3F3F1, 0xFFEEF3F7, 0xFFF4F0F7, 0xFFF8F2E2, 0xFFF6F1F5 };
    private static final int[] CLARO = { 0xFF6E6F73, 0xFF3F6A8E, 0xFF6A4D8C, 0xFF7C5C17, 0xFF7A4E7E };
    // Las del diseno se leian mal sobre el grafito: estas pasan de 8:1.
    private static final int[] OSCURO = { 0xFFD8DADF, 0xFFA3D0F2, 0xFFD6BCF7, 0xFFF5D47E, 0xFFF9C4E8 };
    private static final int[][] GEMA = { { 0xFFB9BABD, 0xFF8C8D91 }, { 0xFF9DBBD3, 0xFF4F7FA8 }, { 0xFFBFA9D6, 0xFF7A5C9E }, { 0xFFE2BE63, 0xFF9A7426 }, { 0xFFF2C9DE, 0xFFC9D2F2, 0xFFBFE6DD } };

    private Carta() {}

    static int rareza(JSONObject k) { for (int i = 0; i < 5; i++) if (RAREZAS[i].equals(k.optString("rareza"))) return i; return 0; }
    static String nombreRareza(JSONObject k) { return NOMBRES[rareza(k)]; }
    static int tinta(JSONObject k, boolean oscuro) { return (oscuro ? OSCURO : CLARO)[rareza(k)]; }

    /** De quien viene: quien la regalo, quien la descubrio o quien la hizo. */
    static String autor(JSONObject k) {
        String o = k.optString("origen"), de = Datos.cadena(k, "de"), desc = Datos.cadena(k, "descubierta_por");
        if ("regalada".equals(o)) return de;
        return desc != null ? desc : Datos.cadena(k, "creador");
    }
    static String procedencia(Datos d, JSONObject k) {
        boolean regalo = "regalada".equals(k.optString("origen")), desc = Datos.cadena(k, "descubierta_por") != null;
        String a = autor(k), nombre = a == null ? "alguien" : a.equals(d.yo()) ? "ti" : d.nombre(a);
        return (regalo ? "Regalo de " : desc ? "Descubierta por " : "Creada por ") + nombre;
    }

    static void gema(Canvas cv, float x, float y, float lado, JSONObject k) {
        int[] g = GEMA[rareza(k)];
        float r = lado * .4375f, cx = x + lado / 2, cy = y + lado / 2;
        Path p = new Path();
        p.moveTo(cx, cy - r); p.lineTo(cx + r, cy); p.lineTo(cx, cy + r); p.lineTo(cx - r, cy); p.close();
        cv.drawPath(p, Pintor.sombreado(Pintor.lineal(cx - r, cy - r, cx + r, cy + r, g)));
        Path a = new Path();
        a.moveTo(cx, cy - r); a.lineTo(cx + r, cy); a.lineTo(cx - r, cy); a.close();
        cv.drawPath(a, Pintor.liso(0x80FFFFFF));
        cv.drawPath(p, Pintor.raya(0x2E000000, lado * .035f));
    }

    static List<String[]> estadisticas(JSONObject k) {
        List<String[]> l = new ArrayList<>();
        JSONArray a = k.optJSONArray("estadisticas");
        for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) l.add(new String[] { a.optJSONObject(i).optString("nombre"), a.optJSONObject(i).optString("valor") });
        return l;
    }

    /**
     * r: donde va. u: lo que mide una unidad de la carta (ancho / 300 en la de verdad). compacta: para el widget pequeno, que no
     * tiene su proporcion: la foto se queda con todo el sitio que sobra.
     */
    static void pintar(Context c, Canvas cv, RectF r, float u, JSONObject k, boolean conNombre, boolean compacta, float radio) {
        int q = rareza(k);
        double g = Math.toRadians((q == 4 ? 120 : 160) - 90);
        float dx = (float) Math.cos(g), dy = (float) Math.sin(g), m = Math.abs(r.width() * dx) / 2 + Math.abs(r.height() * dy) / 2;
        cv.drawRoundRect(r, radio, radio, Pintor.sombreado(new LinearGradient(r.centerX() - dx * m, r.centerY() - dy * m, r.centerX() + dx * m, r.centerY() + dy * m, MARCO[q], PASOS[q], Shader.TileMode.CLAMP)));
        RectF in = new RectF(r);
        in.inset(7 * u, 7 * u);
        float ri = Math.max(2 * u, radio - 7 * u);
        cv.drawRoundRect(in, ri, ri, Pintor.liso(0xFFFCFCFB));
        cv.drawRoundRect(new RectF(in.left + u / 2, in.top + u / 2, in.right - u / 2, in.bottom - u / 2), ri, ri, Pintor.raya(BORDE[q], u));

        float x0 = in.left + 10 * u, x1 = in.right - 10 * u, y = in.top + 9 * u, y1 = in.bottom - 9 * u, an = x1 - x0;
        List<String[]> st = estadisticas(k);
        // De abajo arriba, lo que tiene sitio fijo.
        TextPaint pp = Pintor.tinta(c, "texto", 8 * u, GRIS);
        pp.setLetterSpacing(.04f);
        String lugar = Datos.cadena(k, "lugar"), marca = "PUTEDEX", num = String.format(Pintor.ES, "Nº %02d", k.optInt("numero")) + (lugar == null || lugar.isEmpty() ? "" : " · " + lugar);
        cv.drawText(marca, x1 - pp.measureText(marca), y1 - 1.5f * u, pp);
        cv.drawText(Pintor.corta(num, pp, an - pp.measureText(marca) - 8 * u), x0, y1 - 1.5f * u, pp);
        y1 -= 9.6f * u + 7 * u;
        if (!st.isEmpty() && (!compacta || r.height() / u > 330)) {
            float t = y1 - 37 * u, hueco = an / st.size();
            cv.drawRect(x0, t, x1, t + u, Pintor.liso(RAYA));
            for (int i = 0; i < st.size(); i++) {
                RectF caja = new RectF(x0 + hueco * i, t, x0 + hueco * (i + 1), y1);
                if (i > 0) cv.drawRect(caja.left, t, caja.left + u, y1, Pintor.liso(RAYA));
                TextPaint pn = Pintor.tinta(c, "texto", 7.5f * u, GRIS), pv = Pintor.tinta(c, "cifras", 19 * u, TINTA);
                pn.setLetterSpacing(.08f);
                String n = Pintor.corta(Pintor.mayus(st.get(i)[0]), pn, hueco - 2 * u), v = Pintor.corta(st.get(i)[1], pv, hueco - 2 * u);
                cv.drawText(n, caja.centerX() - pn.measureText(n) / 2, t + 13.5f * u, pn);
                cv.drawText(v, caja.centerX() - pv.measureText(v) / 2, y1 - 3.5f * u, pv);
            }
            y1 = t - 7 * u;
        }
        // De arriba abajo.
        float fila = conNombre ? 18.4f * u : 0, extra = conNombre ? 0 : 25 * u;
        if (conNombre) {
            float lado = 15 * u;
            TextPaint pn = Pintor.tinta(c, "texto", 16 * u, TINTA);
            String n = k.optString("nombre");
            while (pn.measureText(n) > an - lado - 8 * u && pn.getTextSize() > 12 * u) pn.setTextSize(pn.getTextSize() - .5f * u);
            cv.drawText(Pintor.corta(n, pn, an - lado - 8 * u), x0, y + fila / 2 + pn.getTextSize() * .35f, pn);
            gema(cv, x1 - lado, y + fila / 2 - lado / 2, lado, k);
            y += fila + 7 * u;
        }
        float linea = 20.5f * u, alto = compacta ? y1 - y - 7 * u - linea : Math.min(an * 2 / 3 + extra, y1 - y - 7 * u - linea);
        RectF foto = new RectF(x0, y, x1, y + alto);
        cv.drawRect(foto, Pintor.liso(FONDO[q]));
        Bitmap b = Pintor.leer(Widgets.fotoCarta(c, Datos.cadena(k, "foto_url")), 640);
        if (b != null) { Pintor.cubrir(cv, b, foto, 0); b.recycle(); }
        cv.drawRect(foto.left + u / 2, foto.top + u / 2, foto.right - u / 2, foto.bottom - u / 2, Pintor.raya(0x1A000000, u));
        y += alto + 7 * u;
        cv.drawRect(x0, y, x1, y + u, Pintor.liso(RAYA));
        cv.drawRect(x0, y + linea - u, x1, y + linea, Pintor.liso(RAYA));
        TextPaint pl = Pintor.tinta(c, "texto", 8.5f * u, CLARO[q]);
        pl.setLetterSpacing(.12f);
        String fecha = Pintor.mayus(k.optBoolean("comunitaria") ? "Comunitaria" : fecha(k));
        cv.drawText(Pintor.mayus(nombreRareza(k)), x0, y + linea / 2 + 3 * u, pl);
        pl.setColor(GRIS);
        cv.drawText(fecha, x1 - pl.measureText(fecha), y + linea / 2 + 3 * u, pl);
        y += linea + 7 * u;
        String desc = k.optString("descripcion");
        if (!compacta && y1 - y > 11 * u && !desc.isEmpty()) {
            StaticLayout l;
            float t = 12.5f;
            do { l = Pintor.parrafo(desc, Pintor.tinta(c, "relato", t * u, 0xFF4A4C52), an, 99, 1.06f); t -= .5f; } while (l.getHeight() > y1 - y && t >= 9.5f);
            if (l.getHeight() > y1 - y) l = Pintor.parrafo(desc, Pintor.tinta(c, "relato", 9.5f * u, 0xFF4A4C52), an, Math.max(1, (int) ((y1 - y) / (l.getHeight() / (float) l.getLineCount()))), 1.06f);
            Pintor.parrafo(cv, l, x0, y);
        }
    }
    static String fecha(JSONObject k) { return Marcador.dia(Datos.instante(Datos.cadena(k, "fecha"))); }

    static void sombra(Canvas cv, RectF r, float radio, boolean oscuro) {
        Paint p = Pintor.liso(0xFF000000 | (oscuro ? 0x101113 : 0xE9E9E7));
        p.setShadowLayer(9, 0, 5, oscuro ? 0x99000000 : 0x47000000);
        cv.drawRoundRect(r, radio, radio, p);
    }
}
