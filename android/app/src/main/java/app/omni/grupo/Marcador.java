package app.omni.grupo;

import android.app.PendingIntent;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.view.View;
import android.widget.RemoteViews;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/** Los widgets Contador y Clasificacion: se dibujan enteros en una imagen, con un boton transparente encima del +1. */
final class Marcador {
    private static final int BLANCO = 0xFFFFFFFF, NEGRO = 0xFF111214, ORO = 0xFFF5C542, PLATA = 0xFFC9CED6, BRONCE = 0xFFE3A06A;
    private static final int[] BOTONES = { R.id.mas_abajo, R.id.mas_lado, R.id.mas_columna, R.id.mas_vacio, R.id.mas_fila, R.id.mas_ancho };

    private final Context c;
    private final Canvas cv;
    private final float w, h;
    private final JSONObject boton; // estado del boton +1
    int pulsable; // cual de los botones transparentes toca
    String leido = "";

    private Marcador(Context c, Canvas cv, float w, float h, JSONObject boton) { this.c = c; this.cv = cv; this.w = w; this.h = h; this.boton = boton; }

    static RemoteViews vista(Context c, int widget, String tipo, int w, int h) {
        JSONObject conf = Widgets.conf(c, widget);
        String id = conf.optString("contador");
        boolean clasif = Widgets.CLASIFICACION.equals(tipo);
        JSONObject k = id.isEmpty() ? null : Widgets.contador(c, widget, id);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_lamina);
        for (int b : BOTONES) v.setViewVisibility(b, View.GONE);
        String titulo = null, texto = null;
        PendingIntent toque;
        if (Nube.sesion(c) == null) { titulo = "Entra en Putedex"; texto = "Toca para abrir la app"; toque = Widgets.abrir(c, widget, "inicio"); }
        else if (id.isEmpty()) { titulo = clasif ? "Elige una competición" : "Elige un contador"; texto = "Toca para configurarlo"; toque = Widgets.abrirConfiguracion(c, widget); }
        else if (k == null && Datos.de(c) == null) { titulo = "Cargando…"; texto = "Hace falta conexión"; toque = Widgets.abrir(c, widget, "inicio"); }
        else if (k == null) { titulo = clasif ? "Esta competición ya no está" : "Este contador ya no está"; texto = "Toca para elegir otro"; toque = Widgets.abrirConfiguracion(c, widget); }
        else toque = Widgets.abrir(c, widget, "contadores/" + id);
        float e = Widgets.escala(c, w, h);
        if (titulo != null) {
            v.setImageViewBitmap(R.id.fondo, aviso(c, w, h, e, titulo, texto, true));
            v.setContentDescription(R.id.raiz, titulo + ". " + texto);
        } else {
            JSONObject b = Widgets.boton(c, id);
            Pintor.Lamina l = new Pintor.Lamina(w, h, e, 24);
            Marcador m = new Marcador(c, l.cv, w, h, b);
            if (clasif && Datos.de(c) != null) m.clasificacion(k, conf); else m.contador(k, conf);
            v.setImageViewBitmap(R.id.fondo, l.b);
            v.setContentDescription(R.id.raiz, m.leido);
            if (m.pulsable != 0) {
                boolean des = "deshacer".equals(b.optString("estado"));
                v.setViewVisibility(m.pulsable, View.VISIBLE);
                v.setContentDescription(m.pulsable, des ? "Deshacer el +1" : "Sumar uno a " + k.optString("titulo"));
                v.setOnClickPendingIntent(m.pulsable, Widgets.toque(c, widget, tipo, des ? Widgets.ACCION_DESHACER : Widgets.ACCION_SUMAR, id, b.optString("id"), 0));
            }
        }
        v.setOnClickPendingIntent(R.id.raiz, toque);
        return v;
    }
    /** Para la configuracion: como quedaria. */
    static Bitmap previa(Context c, JSONObject k, JSONObject conf, boolean clasif, int w, int h, float e) {
        Pintor.Lamina l = new Pintor.Lamina(w, h, e, 24);
        Marcador m = new Marcador(c, l.cv, w, h, new JSONObject());
        if (clasif) m.clasificacion(k, conf); else m.contador(k, conf);
        return l.b;
    }

    static Bitmap aviso(Context c, float w, float h, float e, String titulo, String texto, boolean oscuro) {
        Pintor.Lamina l = new Pintor.Lamina(w, h, e, 24);
        l.cv.drawColor(oscuro ? 0xFF17181B : 0xFFFFFFFF);
        int t = oscuro ? 0xFFF5F2EA : 0xFF141518;
        StaticLayout a = Pintor.parrafo(titulo, centrada(Pintor.tinta(c, "negrita", Math.min(16, h * .16f), t)), w - 28, 3, 1.1f), b = Pintor.parrafo(texto, centrada(Pintor.tinta(c, "texto", Math.min(12.5f, h * .13f), Pintor.alfa(t, .7f))), w - 28, 3, 1.15f);
        float y = (h - a.getHeight() - 5 - b.getHeight()) / 2;
        Pintor.parrafo(l.cv, a, w / 2, y);
        Pintor.parrafo(l.cv, b, w / 2, y + a.getHeight() + 5);
        return l.b;
    }
    private static TextPaint centrada(TextPaint p) { p.setTextAlign(Paint.Align.CENTER); return p; }

    // --- Contador ------------------------------------------------------------------------------

    /** Cifra, unidad y linea de debajo. */
    private String[] cifras(JSONObject k, Competicion t) {
        long ahora = System.currentTimeMillis();
        String id = k.optString("id"), tipo = k.optString("tipo");
        int parados = Cola.atascados(c, id);
        String espera = parados == 0 ? null : parados == 1 ? "1 pendiente de enviar" : parados + " pendientes de enviar";
        if (t != null) return new String[] { Pintor.cifra(t.mia == null ? (t.filas.isEmpty() ? 0 : t.filas.get(0).n) : t.mia.n), t.cuando.toLowerCase(Pintor.ES), espera != null ? espera : t.resumen() };
        if ("tiempo".equals(tipo)) {
            long desde = Datos.instante(Datos.cadena(k, "desde")), s = Math.max(0, (ahora - desde) / 1000), d = s / 86400;
            String sub = "Desde el " + dia(desde);
            if (!k.isNull("record_segundos")) sub += " · récord " + Pintor.cifra(Math.max(d, k.optLong("record_segundos") / 86400));
            if (d == 0) return new String[] { String.valueOf(s / 3600), s / 3600 == 1 ? "hora" : "horas", sub };
            return new String[] { Pintor.cifra(d), d == 1 ? "día" : "días", sub };
        }
        if ("cuenta".equals(tipo)) {
            long hasta = Datos.instante(Datos.cadena(k, "hasta")), s = Math.max(0, (hasta - ahora) / 1000), d = s / 86400;
            String sub = dia(hasta) + " · " + hora(hasta);
            if (s == 0) return new String[] { "0", "días", "Ha llegado" };
            if (d == 0) return new String[] { String.valueOf(Math.max(1, s / 3600)), s / 3600 <= 1 ? "hora" : "horas", sub };
            return new String[] { Pintor.cifra(d), d == 1 ? "día" : "días", sub };
        }
        int n = Math.max(0, k.optInt("valor") + Cola.pendientes(c, id, 0, 0));
        long ultima = Datos.instante(Datos.cadena(k, "ultima_en"));
        return new String[] { Pintor.cifra(n), "", espera != null ? espera : ultima == 0 ? "" : "Último: " + hace(ultima) };
    }

    private void contador(JSONObject k, JSONObject conf) {
        Escena.Estilo e = Escena.estilo(k);
        Datos d = Datos.de(c);
        Competicion t = Competicion.es(k) && d != null && !k.optBoolean("anterior") ? Competicion.de(c, d, k, false) : null;
        String[] cif = cifras(k, t);
        String titulo = Pintor.mayus(k.optString("titulo"));
        boolean mas = conf.optBoolean("mas", true) && k.optBoolean("suma"), lado = w >= 200 && w > h * 1.25f; // casi cuadrado, como el pequeno
        leido = k.optString("titulo") + ": " + cif[0] + " " + cif[1];
        float pad = lado ? 18 : 14;
        RectF b = !mas ? null : lado ? caja(w - 18 - Math.min(84, h - 26), Math.min(84, h - 26)) : new RectF(14, h - 14 - Math.min(44, h * .3f), w - 14, h - 14);
        float derecha = mas && lado ? b.left - 12 : w - pad, ancho = derecha - pad;
        boolean hueco = e.tema != null;

        TextPaint pt = Pintor.rotulo(c, lado ? 11.5f : 10.5f, Pintor.alfa(e.texto, .88f)), pu = Pintor.tinta(c, "negrita", lado ? 15 : 13, Pintor.alfa(e.texto, .82f)), ps = Pintor.tinta(c, "texto", lado ? 12.5f : 11, Pintor.alfa(e.texto, .84f));
        if (e.texto == BLANCO) for (Paint p : new Paint[] { pt, pu, ps }) p.setShadowLayer(3, 0, 1, 0x80000000);
        float anchoTexto = lado && hueco ? ancho * (mas ? .72f : .62f) : ancho;
        StaticLayout lt = Pintor.parrafo(titulo, pt, anchoTexto, h < 120 ? 1 : 2, 1.1f);
        if (!lado) cif[2] = cif[2].replace(" · ", "\n");
        String sub = lado || !mas ? cif[2] : cif[2].contains("pendiente") ? cif[2] : "";
        StaticLayout ls = sub.isEmpty() ? null : Pintor.parrafo(sub, ps, anchoTexto, lado ? 1 : 2, 1.1f);

        // La cifra ocupa lo que queda, sin pasarse del tamano del diseno.
        float suelo = lado ? h - 12 : (mas ? b.top - 13 : h - 16), arriba = lado ? 12 : pad;
        float alto = suelo - arriba - lt.getHeight() - (lado ? 9 : 8) - (ls == null ? 0 : ls.getHeight() + 8);
        TextPaint pn = Pintor.tinta(c, e.letra, 100, e.numero);
        if (!"tiempo".equals(e.letra)) pn.setLetterSpacing(.01f); else pn.setLetterSpacing(-.04f);
        Rect r = new Rect();
        pn.getTextBounds("0", 0, 1, r);
        float cap = r.height() / 100f, unidad = cif[1].isEmpty() ? 0 : pu.measureText(cif[1]) + 7;
        boolean debajo = !lado && unidad > ancho * .42f; // "esta noche" no cabe al lado
        if (debajo) { unidad = 0; if (alto < 48) { cif[1] = ""; debajo = false; } else alto -= 16; }
        float tam = Math.min(alto / cap, (lado ? 52 : Math.max(46, h * .28f)) / cap * (e.tema == null ? 1.15f : 1));
        pn.setTextSize(tam);
        float hastaDonde = ancho - unidad - (hueco && !lado && ancho > 100 ? 26 : 0), mide = pn.measureText(cif[0]);
        if (mide > hastaDonde) { tam *= hastaDonde / mide; pn.setTextSize(tam); mide = pn.measureText(cif[0]); }
        float altoN = tam * cap;

        float bloque = lt.getHeight() + (lado ? 9 : 8) + altoN + (debajo ? 16 : 0) + (ls == null ? 0 : ls.getHeight() + 8);
        float y = lado ? Math.max(12, (h - bloque) / 2) : pad, y0 = y;
        float yn = y + lt.getHeight() + (lado ? 9 : 8) + altoN, fin = y + bloque, x1 = Math.max(pad + mide + unidad, debajo ? pad + pu.measureText(cif[1]) : 0);
        float xl = lado ? Math.max(x1, pad + Math.max(ancho(lt), ls == null ? 0 : ancho(ls))) + 12 : x1 + 9;
        RectF libre = new RectF(xl, lado ? 14 : y0 + lt.getHeight() + 6, derecha - (lado && !mas ? 4 : 0), lado ? h - 14 : mas ? b.top - 8 : fin);
        if (lado && libre.width() > 120) libre.left = libre.right - 120;
        Escena.pintar(c, cv, new RectF(0, 0, w, h), k, e, libre, Math.min(fin + 7, h - 9), b, lado ? Escena.Velo.LADO : Escena.Velo.ABAJO);

        Pintor.parrafo(cv, lt, pad, y);
        numero(cif[0], pad, yn, pn, e);
        if (unidad > 0) cv.drawText(cif[1], pad + mide + 7, yn, pu);
        if (debajo) cv.drawText(cif[1], pad, yn + 15, pu);
        if (ls != null) Pintor.parrafo(cv, ls, pad, fin - ls.getHeight());
        if (mas) { boton(b, e, "+1", lado ? 28 : 22); pulsable = lado ? R.id.mas_lado : R.id.mas_abajo; }
    }
    private RectF caja(float x, float lado) { return new RectF(x, (h - lado) / 2, x + lado, (h + lado) / 2); }
    private static float ancho(StaticLayout l) { float m = 0; for (int i = 0; i < l.getLineCount(); i++) m = Math.max(m, l.getLineWidth(i)); return m; }

    /** La cifra con el efecto de su tema (x, base). */
    private void numero(String s, float x, float y, TextPaint p, Escena.Estilo e) {
        if ("gilipolleces".equals(e.tema)) {
            TextPaint n = new TextPaint(p);
            n.setColor(0xFF111111);
            cv.drawText(s, x + p.getTextSize() * .06f, y + p.getTextSize() * .07f, n);
            n.setStyle(Paint.Style.STROKE); n.setStrokeWidth(p.getTextSize() * .085f); n.setStrokeJoin(Paint.Join.ROUND);
            cv.drawText(s, x, y, n);
        } else if ("discoteca".equals(e.tema)) p.setShadowLayer(12, 0, 0, 0xFFFF2BD6);
        else if (e.texto == BLANCO) p.setShadowLayer(8, 0, 2, 0x80000000);
        cv.drawText(s, x, y, p);
        p.clearShadowLayer();
    }

    /** El +1 en cualquiera de sus tres estados. */
    private void boton(RectF r, Escena.Estilo e, String texto, float tam) {
        String s = boton.optString("estado");
        boolean des = "deshacer".equals(s);
        if (!s.isEmpty()) { texto = des ? "Deshacer" : "¿Seguro?"; tam = Math.min(16, tam); }
        Paint f = Pintor.liso(des ? 0xFF2B2C31 : e.acento);
        f.setShadowLayer(6, 0, 3, 0x59000000);
        cv.drawRoundRect(r, 16, 16, f);
        if (des) { RectF i = new RectF(r); i.inset(.75f, .75f); cv.drawRoundRect(i, 15, 15, Pintor.raya(0x66FFFFFF, 1.5f)); }
        TextPaint p = Pintor.tinta(c, "negrita", tam, des ? BLANCO : e.sobre);
        while (p.measureText(texto) > r.width() - 10 && p.getTextSize() > 8) p.setTextSize(p.getTextSize() - .5f);
        Pintor.centrado(cv, texto, p, r);
    }

    // --- Clasificacion ---------------------------------------------------------------------------

    private static int medalla(int puesto) { return puesto == 1 ? ORO : puesto == 2 ? PLATA : puesto == 3 ? BRONCE : 0xB3FFFFFF; }
    private String actualizado() { Datos d = Datos.de(c); return d == null || d.ultima() == 0 ? "" : "Act. " + hora(d.ultima()); }

    private void clasificacion(JSONObject k, JSONObject conf) {
        Escena.Estilo e = Escena.estilo(k);
        if (Pintor.luz(e.acento) < 60) { e.acento = 0xFFF5F2EA; e.sobre = 0xFF141518; } // sobre el cartel oscuro no se veria
        Competicion t = Competicion.de(c, Datos.de(c), k, !"historico".equals(conf.optString("alacabar", "resultado")));
        boolean mas = t.mia != null && t.suma && k.optBoolean("suma"), puesto = conf.optBoolean("puesto", true);
        leido = k.optString("titulo") + ", " + t.cuando + ". " + t.resumen() + (t.mia == null ? "" : ". Tú, " + t.mia.n);
        cv.drawColor(NEGRO);
        if (h < 260) mediana(k, e, t, mas, puesto); else grande(k, e, t, mas, puesto);
    }

    private void mediana(JSONObject k, Escena.Estilo e, Competicion t, boolean mas, boolean puesto) {
        float cab = h < 150 ? 36 : 46;
        TextPaint pt = Pintor.rotulo(c, 11, 0xE0FFFFFF), pa = Pintor.tinta(c, "texto", 11.5f, 0xC7FFFFFF);
        pt.setShadowLayer(3, 0, 1, 0x80000000); pa.setShadowLayer(3, 0, 1, 0x80000000);
        String act = actualizado();
        float xa = w - 16 - pa.measureText(act), sitio = xa - 12 - 16;
        String cola = " · " + Pintor.mayus(t.cuando), titulo = Pintor.corta(Pintor.mayus(k.optString("titulo")), pt, sitio - pt.measureText(cola)) + cola;
        RectF z = new RectF(0, 0, w, cab);
        Escena.pintar(c, cv, z, k, conTexto(e), new RectF(16 + pt.measureText(titulo) + 10, 5, xa - 16, cab - 5), cab - 9, null, Escena.Velo.FRANJA);
        cv.drawText(titulo, 16, cab / 2 + 4, pt);
        cv.drawText(act, xa, cab / 2 + 4, pa);

        if (t.filas.isEmpty()) {
            float l = Math.min(74, h - cab - 20);
            RectF b = new RectF(w - 16 - l, cab + (h - cab - l) / 2, w - 16, cab + (h - cab + l) / 2);
            float an = (mas ? b.left - 14 : w - 16) - 16;
            StaticLayout a = Pintor.parrafo(vacio(t)[0], Pintor.tinta(c, "negrita", 16, BLANCO), an, 2, 1.12f), s = Pintor.parrafo(vacio(t)[1], Pintor.tinta(c, "texto", 12.5f, 0xB3FFFFFF), an, 2, 1.15f);
            float y = cab + (h - cab - a.getHeight() - 6 - s.getHeight()) / 2;
            Pintor.parrafo(cv, a, 16, y); Pintor.parrafo(cv, s, 16, y + a.getHeight() + 6);
            if (mas) { boton(b, e, "+1", 24); pulsable = R.id.mas_vacio; }
            return;
        }
        // Con una o dos personas las filas crecen, y no quedan huecos donde faltan.
        int n = Math.min(3, t.filas.size());
        float x1 = t.mia == null ? w - 16 : w - 16 - 92 - 12, y0 = cab + 8, alto = h - y0 - 10, fila = Math.min(n == 3 ? 38 : 46, alto / n), y = y0 + (alto - fila * n) / 2;
        for (int i = 0; i < n; i++, y += fila) fila(t.filas.get(i), 16, x1, y + fila / 2, Math.min(n == 3 ? 13 : 16, fila * .38f), e);
        if (t.mia == null) return;
        float xc = w - 16 - 40;
        cv.drawRect(w - 16 - 92, y0 + 4, w - 16 - 91, h - 14, Pintor.liso(0x1AFFFFFF));
        TextPaint py = centrada(Pintor.rotulo(c, 11, 0xB8FFFFFF));
        cv.drawText(puesto && t.mia.puesto > 0 ? "TÚ · " + t.mia.puesto + ".º" : "TÚ", xc, y0 + 14, py);
        RectF b = new RectF(xc - 40, h - 12 - Math.min(38, alto * .36f), xc + 40, h - 12);
        TextPaint pn = Pintor.tinta(c, e.letra, 30, BLANCO);
        String cifra = Pintor.cifra(t.mia.n);
        ajustar(pn, cifra, 78);
        cifraEn(cifra, pn, xc, (y0 + 18 + (mas ? b.top : h - 14)) / 2);
        if (mas) { boton(b, e, "+1", 18); pulsable = R.id.mas_columna; }
    }
    // En la franja el texto siempre es blanco, aunque el color del contador sea claro.
    private Escena.Estilo conTexto(Escena.Estilo e) {
        if (e.tema != null || Pintor.luz(e.fondo) <= 150) return e;
        Escena.Estilo o = new Escena.Estilo();
        int f = e.fondo;
        o.fondo = 0xFF000000 | ((f >> 16 & 255) * 2 / 5) << 16 | ((f >> 8 & 255) * 2 / 5) << 8 | (f & 255) * 2 / 5;
        return o;
    }
    private static String[] vacio(Competicion t) {
        if (!t.enCurso && t.cuando.startsWith("A")) return new String[] { "Nadie apuntó nada", "La siguiente empieza de cero." };
        return new String[] { "Nadie ha apuntado nada aún", "Esta noche".equals(t.cuando) ? "La primera la marca quien abra la noche." : "Lo primero que se apunte manda." };
    }
    private void fila(Competicion.Fila f, float x0, float x1, float y, float r, Escena.Estilo e) {
        int m = medalla(f.puesto);
        TextPaint pp = centrada(Pintor.tinta(c, "negrita", 13, m)), pn = Pintor.tinta(c, "negrita", r > 14 ? 15.5f : 14, BLANCO), pc = Pintor.tinta(c, e.letra, r > 14 ? 25 : 22, BLANCO);
        cv.drawText(String.valueOf(f.puesto), x0 + 9, y + 4.6f, pp);
        float xa = x0 + 28 + r + 2;
        Pintor.cara(c, cv, xa, y, r, Widgets.cara(c, f.foto), f.nombre, f.color, m, NEGRO);
        String n = Pintor.cifra(f.n);
        float mide = pc.measureText(n);
        cifraEn(n, pc, x1 - mide / 2, y);
        cv.drawText(Pintor.corta(f.yo ? "Tú" : f.nombre, pn, x1 - mide - 8 - xa - r - 12), xa + r + 12, y + 5, pn);
    }
    private void cifraEn(String s, TextPaint p, float xc, float yc) {
        Rect r = new Rect();
        p.getTextBounds("0", 0, 1, r);
        Paint.Align a = p.getTextAlign();
        p.setTextAlign(Paint.Align.CENTER);
        cv.drawText(s, xc, yc + r.height() / 2f, p);
        p.setTextAlign(a);
    }
    private static void ajustar(TextPaint p, String s, float ancho) { float m = p.measureText(s); if (m > ancho) p.setTextSize(p.getTextSize() * ancho / m); }

    private void grande(JSONObject k, Escena.Estilo e, Competicion t, boolean mas, boolean puesto) {
        float cab = Math.min(104, h * .29f);
        String act = actualizado(), der = t.filas.isEmpty() ? act : t.filas.size() + (t.enCurso ? " jugando" : t.filas.size() == 1 ? " persona" : " personas") + " · " + act;
        TextPaint pr = Pintor.rotulo(c, 10.5f, 0xDBFFFFFF), pa = Pintor.tinta(c, "texto", 12, 0xCCFFFFFF);
        TextPaint pt = Pintor.tinta(c, e.letra, 30, BLANCO);
        for (Paint p : new Paint[] { pr, pa, pt }) p.setShadowLayer(4, 0, 1, 0x99000000);
        Escena.pintar(c, cv, new RectF(0, 0, w, cab), k, conTexto(e), new RectF(w * .56f, 9, w - 18, cab - 38), cab * .4f, null, Escena.Velo.CABECERA);
        String titulo = k.optString("titulo");
        float an = w - 36 - pa.measureText(der) - 12;
        while (pt.measureText(titulo) > an && pt.getTextSize() > 19) pt.setTextSize(pt.getTextSize() - 1);
        cv.drawText(Pintor.mayus(t.cuando) + " · COMPETICIÓN", 18, cab - 45, pr);
        cv.drawText(Pintor.corta(titulo, pt, an), 18, cab - 16, pt);
        cv.drawText(der, w - 18 - pa.measureText(der), cab - 16, pa);

        if (t.filas.isEmpty()) {
            RectF b = new RectF(16, h - 16 - 48, w - 16, h - 16);
            StaticLayout a = Pintor.parrafo(vacio(t)[0], centrada(Pintor.tinta(c, "negrita", 18, BLANCO)), w - 48, 2, 1.12f), s = Pintor.parrafo(vacio(t)[1], centrada(Pintor.tinta(c, "texto", 13.5f, 0xB3FFFFFF)), w - 48, 2, 1.15f);
            float y = cab + ((mas ? b.top : h) - cab - a.getHeight() - 7 - s.getHeight()) / 2;
            Pintor.parrafo(cv, a, w / 2, y); Pintor.parrafo(cv, s, w / 2, y + a.getHeight() + 7);
            if (mas) { boton(b, e, "+1 para mí", 17); pulsable = R.id.mas_ancho; }
            return;
        }
        float bajo = h - 16;
        if (t.mia != null) {
            RectF r = new RectF(16, h - 16 - 60, w - 16, h - 16), b = new RectF(r.right - 78, r.top + 8, r.right - 8, r.bottom - 8);
            cv.drawRoundRect(r, 16, 16, Pintor.liso(0x14FFFFFF));
            float y = r.centerY();
            boolean num = puesto && t.mia.puesto > 0;
            if (num) cv.drawText(String.valueOf(t.mia.puesto), r.left + 19, y + 4.6f, centrada(Pintor.tinta(c, "negrita", 13, medalla(t.mia.puesto))));
            float xa = r.left + (num ? 50 : 28), x1 = mas ? b.left - 14 : r.right - 18;
            Pintor.cara(c, cv, xa, y, 16, Widgets.cara(c, t.mia.foto), t.mia.nombre, t.mia.color, 0, NEGRO);
            cv.drawText("Tú", xa + 26, y + 5, Pintor.tinta(c, "negrita", 15, BLANCO));
            TextPaint pn = Pintor.tinta(c, e.letra, 26, BLANCO);
            String n = Pintor.cifra(t.mia.n);
            cifraEn(n, pn, x1 - pn.measureText(n) / 2, y);
            if (mas) { boton(b, e, "+1", 20); pulsable = R.id.mas_fila; }
            bajo = r.top - 12;
        }
        // Los que van detras del podio, sin mi (que estoy abajo).
        List<String> resto = new ArrayList<>();
        for (int i = 3; i < t.filas.size(); i++) if (t.mia == null || !t.filas.get(i).yo) resto.add(t.filas.get(i).puesto + ". " + t.filas.get(i).nombre + " · " + Pintor.cifra(t.filas.get(i).n));
        if (!resto.isEmpty()) {
            TextPaint p = Pintor.tinta(c, "texto", 12.5f, 0xADFFFFFF);
            float x = 22;
            for (int i = 0; i < resto.size() && i < 3; i++) {
                float m = p.measureText(resto.get(i));
                if (i > 0 && x + m > w - 22) break;
                cv.drawText(Pintor.corta(resto.get(i), p, w - 44), x, bajo - 2, p);
                x += m + 22;
            }
            bajo -= 22;
        }
        podio(t, e, cab + 14, bajo);
    }

    /** Con empate, la misma medalla y la misma altura. Con una o dos personas, solo sus sitios, centrados. */
    private void podio(Competicion t, Escena.Estilo e, float y0, float y1) {
        int n = Math.min(3, t.filas.size());
        int[] orden = n == 3 ? new int[] { 1, 0, 2 } : n == 2 ? new int[] { 0, 1 } : new int[] { 0 };
        float ancho = Math.min(n == 1 ? 150 : 128, (w - 40 - 10 * (n - 1)) / n), x = (w - ancho * n - 10 * (n - 1)) / 2;
        float alto = Math.min(110, y1 - y0 - 27 * 2 - 8 - 22);
        for (int i : orden) {
            Competicion.Fila f = t.filas.get(i);
            int m = medalla(f.puesto);
            float a = Math.max(34, alto * (f.puesto == 1 ? 1 : f.puesto == 2 ? .75f : .58f)), r = f.puesto == 1 ? 27 : 22, xc = x + ancho / 2;
            RectF b = new RectF(x, y1 - a, x + ancho, y1);
            cv.save();
            cv.clipRect(b);
            cv.drawRoundRect(new RectF(b.left, b.top, b.right, b.bottom + 14), 12, 12, Pintor.liso(0x17FFFFFF));
            cv.drawRect(b.left, b.top, b.right, b.top + 3, Pintor.liso(m));
            cv.restore();
            TextPaint pn = Pintor.tinta(c, e.letra, 30, BLANCO), pp = centrada(Pintor.tinta(c, "negrita", 13, BLANCO));
            String s = Pintor.cifra(f.n);
            pn.setTextSize(Math.min(30, a * .62f));
            ajustar(pn, s, ancho - 12);
            cifraEn(s, pn, xc, b.centerY() + 2);
            cv.drawText(Pintor.corta(f.yo ? "Tú" : f.nombre, pp, ancho), xc, b.top - 8, pp);
            Pintor.cara(c, cv, xc, b.top - 24 - r - 3, r, Widgets.cara(c, f.foto), f.nombre, f.color, m, NEGRO);
            x += ancho + 10;
        }
    }

    // --- Fechas ----------------------------------------------------------------------------------

    private static ZonedDateTime de(long t) { return Instant.ofEpochMilli(t).atZone(ZoneId.systemDefault()); }
    static String hora(long t) { return de(t).format(DateTimeFormatter.ofPattern("HH:mm")); }
    static String dia(long t) {
        ZonedDateTime d = de(t);
        String m = d.getDayOfMonth() + " " + d.getMonth().getDisplayName(TextStyle.SHORT, Pintor.ES).replace(".", "");
        return d.getYear() == LocalDate.now().getYear() ? m : m + " " + d.getYear();
    }
    private static String hace(long t) {
        ZonedDateTime d = de(t);
        long n = ChronoUnit.DAYS.between(d.toLocalDate(), LocalDate.now());
        return n <= 0 ? "hoy a las " + hora(t) : n == 1 ? "ayer" : n < 7 ? d.getDayOfWeek().getDisplayName(TextStyle.FULL, Pintor.ES) : dia(t);
    }
}
