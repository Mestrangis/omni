package app.omni.grupo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * El carrusel de cartas. Cada carta es una lamina (una imagen) que se dibuja cuando hace falta y la sirve Laminas; quien las pasa
 * es la pantalla de inicio, que solo lo hace mientras el widget se ve y la pantalla esta encendida: la app no gasta nada.
 *
 * Lo que ensena en cada momento es un "pase": un archivo con el tamano, la variante y las cartas en su orden.
 */
final class Carrusel {
    static final int[] CADA = { 0, 5, 10, 20, 30, 60 };
    private static final int[] DISENO = { R.layout.widget_carrusel_0, R.layout.widget_carrusel_5, R.layout.widget_carrusel_10, R.layout.widget_carrusel_20, R.layout.widget_carrusel_30, R.layout.widget_carrusel_60 };
    private static final int TOPE = 400;

    private Carrusel() {}

    static int diseno(JSONObject conf) {
        int s = conf.optInt("cada", 10);
        for (int i = 0; i < CADA.length; i++) if (CADA[i] == s) return DISENO[i];
        return DISENO[2];
    }
    static String modo(int w, int h, JSONObject conf) {
        if (w < 200) return "sola";
        return ("B".equals(conf.optString("variante")) ? "B" : "A") + (h >= 260 ? "g" : "m");
    }

    /** Las cartas que tocan, en su orden. Solo las que tengo: es lo unico que manda el servidor. */
    static List<JSONObject> cartas(Datos d, JSONObject conf, int semilla) {
        List<JSONObject> l = new ArrayList<>();
        String que = conf.optString("que", "todas"), orden = conf.optString("orden", "azar");
        for (JSONObject k : d.cartas()) if ("favoritas".equals(que) ? k.optBoolean("favorita") : !"raras".equals(que) || Carta.rareza(k) >= 2) l.add(k);
        if ("azar".equals(orden)) {
            l.sort((a, b) -> a.optString("id").compareTo(b.optString("id")));
            Collections.shuffle(l, new Random(semilla * 1000003L + LocalDate.now().toEpochDay())); // cada dia, otro
        } else if ("numero".equals(orden)) l.sort((a, b) -> Integer.compare(a.optInt("numero"), b.optInt("numero")));
        else if ("rareza".equals(orden)) l.sort((a, b) -> Integer.compare(Carta.rareza(b), Carta.rareza(a)));
        return l.size() > TOPE ? l.subList(0, TOPE) : l; // vienen de la ultima conseguida a la primera
    }

    static RemoteViews vista(Context c, int widget, int w, int h) {
        JSONObject conf = Widgets.conf(c, widget);
        RemoteViews v = new RemoteViews(c.getPackageName(), diseno(conf));
        String fondo = conf.optString("fondo", "sistema"), modo = modo(w, h, conf), t1 = null, t2 = null, ruta = "cartas";
        Datos d = Datos.de(c);
        List<JSONObject> l = d == null || !d.hayCartas() ? null : cartas(d, conf, widget);
        if (Nube.sesion(c) == null) { t1 = "Entra en Putedex"; t2 = "Toca para abrir la app"; ruta = "inicio"; }
        else if (l == null) { t1 = "Cargando tus cartas…"; t2 = "Hace falta conexión"; }
        else if (l.isEmpty() && d.cartas().isEmpty()) { t1 = "Aún no tienes cartas"; t2 = "Escribe palabras en Descubrir y aparecerán aquí."; ruta = "cartas/descubrir"; }
        else if (l.isEmpty() && "favoritas".equals(conf.optString("que"))) { t1 = "Aún no tienes favoritas"; t2 = "Abre una carta y toca la estrella."; }
        else if (l.isEmpty()) { t1 = "Aún no tienes ninguna rara"; t2 = "Aquí salen las épicas, legendarias y míticas."; ruta = "cartas/descubrir"; }
        boolean aviso = t1 != null, sola = "sola".equals(modo) && !aviso;
        v.setInt(R.id.raiz, "setBackgroundResource", sola ? R.drawable.widget_nada : "claro".equals(fondo) ? R.drawable.widget_claro : "oscuro".equals(fondo) ? R.drawable.widget_oscuro : R.drawable.widget_sistema);
        v.setViewVisibility(R.id.aviso, aviso ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.pase, aviso ? View.GONE : View.VISIBLE);
        boolean varias = !aviso && !sola && l.size() > 1, b = modo.startsWith("B"), g = modo.endsWith("g");
        boton(c, v, widget, R.id.antes, varias && b, -1, fondo);
        boton(c, v, widget, R.id.luego, varias && b, 1, fondo);
        boton(c, v, widget, R.id.esquina, varias && !b, 1, fondo);
        if (aviso) {
            float e = Widgets.escala(c, w, h);
            dosFondos(v, fondo, vacio(c, w, h, e, t1, t2, false), vacio(c, w, h, e, t1, t2, true));
            v.setContentDescription(R.id.aviso, t1 + ". " + t2);
            v.setOnClickPendingIntent(R.id.aviso, Widgets.abrir(c, widget, ruta));
            return v;
        }
        String pase = guardarPase(c, widget, w, h, modo, l);
        if (Build.VERSION.SDK_INT >= 31) {
            RemoteViews.RemoteCollectionItems.Builder r = new RemoteViews.RemoteCollectionItems.Builder().setHasStableIds(true).setViewTypeCount(1);
            for (int i = 0; i < l.size(); i++) r.addItem(l.get(i).optString("id").hashCode(), pieza(c, pase, i, l.get(i), fondo));
            v.setRemoteAdapter(R.id.pase, r.build());
        } else v.setRemoteAdapter(R.id.pase, new Intent(c, CarruselServicio.class).setData(Uri.parse("putedex-widget://pase/" + widget)).putExtra(Widgets.EXTRA_WIDGET, widget));
        // Cada carta anade cual es. Es lo unico que puede cambiar: el destino va escrito aqui.
        Intent abrir = new Intent(Intent.ACTION_VIEW).setClass(c, Principal.class);
        v.setPendingIntentTemplate(R.id.pase, PendingIntent.getActivity(c, widget, abrir, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)));
        return v;
    }
    private static void boton(Context c, RemoteViews v, int widget, int id, boolean si, int paso, String fondo) {
        v.setViewVisibility(id, si ? View.VISIBLE : View.GONE);
        if (!si) return;
        if (!"sistema".equals(fondo)) {
            boolean o = "oscuro".equals(fondo);
            v.setInt(id, "setBackgroundResource", o ? R.drawable.flecha_fondo_oscuro : R.drawable.flecha_fondo_claro);
            v.setInt(id, "setColorFilter", o ? 0xFFF5F5F3 : 0xFF141518);
        }
        v.setOnClickPendingIntent(id, Widgets.toque(c, widget, Widgets.CARRUSEL, Widgets.ACCION_PASAR, "", "", paso));
    }
    /** La version clara y la oscura de una imagen: cual se ve lo decide el sistema al momento, sin despertar a la app. */
    static void dosFondos(RemoteViews v, String fondo, Bitmap claro, Bitmap oscuro) {
        if (!"sistema".equals(fondo)) una(v, Icon.createWithBitmap("oscuro".equals(fondo) ? oscuro : claro));
        else dos(v, Icon.createWithBitmap(claro), Icon.createWithBitmap(oscuro));
    }
    private static void una(RemoteViews v, Icon i) {
        v.setImageViewIcon(R.id.clara, i);
        v.setViewVisibility(R.id.clara, View.VISIBLE);
        v.setViewVisibility(R.id.oscura, View.GONE);
    }
    private static void dos(RemoteViews v, Icon claro, Icon oscuro) {
        if (Build.VERSION.SDK_INT >= 31) {
            v.setIcon(R.id.clara, "setImageIcon", claro, oscuro);
            v.setViewVisibility(R.id.clara, View.VISIBLE);
            v.setViewVisibility(R.id.oscura, View.GONE);
        } else { v.setImageViewIcon(R.id.clara, claro); v.setImageViewIcon(R.id.oscura, oscuro); } // se ve una u otra: widget_carta.xml
    }

    static RemoteViews pieza(Context c, String pase, int i, JSONObject k, String fondo) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_carta);
        if ("sistema".equals(fondo)) dos(v, Icon.createWithContentUri(Laminas.uri(c, pase, i, false)), Icon.createWithContentUri(Laminas.uri(c, pase, i, true)));
        else una(v, Icon.createWithContentUri(Laminas.uri(c, pase, i, "oscuro".equals(fondo))));
        v.setContentDescription(R.id.pieza, k.optString("nombre") + ", " + Carta.nombreRareza(k));
        v.setOnClickFillInIntent(R.id.pieza, new Intent().setData(Uri.parse("app.omni.grupo://abrir/cartas/" + k.optString("id"))));
        return v;
    }

    static void pasar(Context c, int widget, int paso) {
        RemoteViews v = new RemoteViews(c.getPackageName(), diseno(Widgets.conf(c, widget)));
        if (paso < 0) v.showPrevious(R.id.pase); else v.showNext(R.id.pase);
        AppWidgetManager.getInstance(c).partiallyUpdateAppWidget(widget, v);
    }

    // --- Pases -----------------------------------------------------------------------------------

    private static File carpeta(Context c) { File d = new File(c.getFilesDir(), "pases"); if (!d.exists()) d.mkdirs(); return d; }
    /** Si nada ha cambiado, el nombre es el mismo y la pantalla de inicio no vuelve a cargar nada. */
    private static String guardarPase(Context c, int widget, int w, int h, String modo, List<JSONObject> l) {
        try {
            JSONArray ids = new JSONArray();
            StringBuilder firma = new StringBuilder();
            for (JSONObject k : l) { ids.put(k.optString("id")); firma.append(version(c, k)); }
            JSONObject p = new JSONObject().put("w", w).put("h", h).put("modo", modo).put("ids", ids);
            String nombre = widget + "-" + Datos.huella(p + firma.toString()).substring(0, 10);
            File f = new File(carpeta(c), nombre);
            if (!f.exists()) {
                Files.write(f.toPath(), p.toString().getBytes(StandardCharsets.UTF_8));
                File[] viejos = carpeta(c).listFiles();
                for (int i = 0; viejos != null && i < viejos.length; i++) if (System.currentTimeMillis() - viejos[i].lastModified() > 2 * 86400000L) viejos[i].delete();
            } else f.setLastModified(System.currentTimeMillis());
            prefsUltimo(c, widget, nombre);
            return nombre;
        } catch (JSONException | IOException e) { throw new IllegalStateException(e); }
    }
    private static void prefsUltimo(Context c, int widget, String nombre) { Widgets.prefs(c).edit().putString("pos_" + widget, nombre).apply(); }
    static String ultimoPase(Context c, int widget) { return Widgets.prefs(c).getString("pos_" + widget, null); }
    static JSONObject pase(Context c, String nombre) {
        try { return new JSONObject(new String(Files.readAllBytes(new File(carpeta(c), nombre).toPath()), StandardCharsets.UTF_8)); } catch (IOException | JSONException e) { return null; }
    }
    private static String version(Context c, JSONObject k) {
        File f = Widgets.fotoCarta(c, Datos.cadena(k, "foto_url"));
        return k.optString("cambiado_en") + (f != null && f.exists()) + k.optString("origen") + k.optInt("numero") + k.optString("descubierta_por");
    }
    /** La llave de las laminas: distinta en cada movil, para que ninguna otra app pueda pedirlas. */
    static synchronized String llave(Context c) {
        String s = Widgets.prefs(c).getString("llave", null);
        if (s == null) { s = UUID.randomUUID().toString().replace("-", ""); Widgets.prefs(c).edit().putString("llave", s).commit(); }
        return s;
    }

    /** La lamina de una posicion de un pase, dibujada o de las guardadas. */
    static File lamina(Context c, String nombre, int i, boolean oscuro) throws IOException {
        JSONObject p = pase(c, nombre);
        Datos d = Datos.de(c);
        JSONArray ids = p == null ? null : p.optJSONArray("ids");
        JSONObject k = d == null || ids == null ? null : d.carta(ids.optString(i));
        if (k == null) throw new IOException("Ya no esta");
        int n = ids.length(), w = p.optInt("w"), h = p.optInt("h");
        String modo = p.optString("modo");
        boolean b = modo.startsWith("B");
        JSONObject antes = b && n > 2 ? d.carta(ids.optString((i + n - 1) % n)) : null, luego = b && n > 1 ? d.carta(ids.optString((i + 1) % n)) : null;
        if ("sola".equals(modo)) oscuro = false;
        String clave = "2|" + w + "|" + h + "|" + modo + "|" + oscuro + "|" + (modo.equals("sola") ? "" : Math.min(n, 5) + "|" + punto(i, n) + (modo.endsWith("g") ? "|" + i + "|" + n : "")) + "|" + k + version(c, k)
            + (antes == null ? "" : antes.optString("id") + version(c, antes)) + (luego == null ? "" : luego.optString("id") + version(c, luego)) + d.nombre(Carta.autor(k));
        File dir = new File(c.getCacheDir(), "laminas"), f = new File(dir, Datos.huella(clave) + ".webp");
        if (f.exists()) { f.setLastModified(System.currentTimeMillis()); return f; }
        dir.mkdirs();
        Bitmap m = pintar(c, d, k, antes, luego, modo, w, h, i, n, oscuro, Widgets.escala(c, w, h));
        File t = File.createTempFile("lamina", ".tmp", dir);
        try (java.io.FileOutputStream o = new java.io.FileOutputStream(t)) { m.compress(Build.VERSION.SDK_INT >= 30 ? Bitmap.CompressFormat.WEBP_LOSSY : Bitmap.CompressFormat.WEBP, 92, o); }
        m.recycle();
        if (!t.renameTo(f)) { t.delete(); throw new IOException("No se ha podido guardar"); }
        return f;
    }
    /** Las que llevan tiempo sin verse. */
    static void limpiar(Context c) {
        File[] l = new File(c.getCacheDir(), "laminas").listFiles();
        for (int i = 0; l != null && i < l.length; i++) if (System.currentTimeMillis() - l[i].lastModified() > 4 * 86400000L) l[i].delete();
    }

    // --- Dibujo ------------------------------------------------------------------------------------

    private static int punto(int i, int n) { return n <= 5 ? i : i % 5; }
    private static int tinta(boolean o) { return o ? 0xFFF5F5F3 : 0xFF141518; }
    private static int suave(boolean o) { return o ? 0xFFB4B7BD : 0xFF6A6D75; }

    static Bitmap pintar(Context c, Datos d, JSONObject k, JSONObject antes, JSONObject luego, String modo, float w, float h, int i, int n, boolean o, float e) {
        Pintor.Lamina l = new Pintor.Lamina(w, h, e, 0);
        Canvas cv = l.cv;
        switch (modo) {
            case "sola": Carta.pintar(c, cv, new RectF(0, 0, w, h), Math.min(w, h * .9f) / 215, k, true, true, 20); break;
            case "Am": alLado(c, cv, d, k, w, h, i, n, o); break;
            case "Ag": grande(c, cv, d, k, w, h, i, n, o); break;
            default: tres(c, cv, k, antes, luego, w, h, i, n, o);
        }
        return l.b;
    }
    private static RectF carta(Context c, Canvas cv, JSONObject k, float xc, float y, float alto, boolean o) {
        float an = alto * 300 / 419;
        RectF r = new RectF(xc - an / 2, y, xc + an / 2, y + alto);
        Carta.sombra(cv, r, 4 * an / 300 + 1, o);
        Carta.pintar(c, cv, r, an / 300, k, false, false, 4 * an / 300 + 1);
        return r;
    }
    private static void puntos(Canvas cv, float x, float y, int i, int n, boolean o, boolean centro) {
        if (n < 2) return;
        int m = Math.min(n, 5), a = punto(i, n);
        float ancho = m * 5 + (m - 1) * 5 + 9;
        if (centro) x -= ancho / 2;
        for (int j = 0; j < m; j++) {
            float an = j == a ? 14 : 5;
            cv.drawRoundRect(new RectF(x, y - 2.5f, x + an, y + 2.5f), 2.5f, 2.5f, Pintor.liso(j == a ? tinta(o) : o ? 0xFF55585E : 0xFFD0D0CC));
            x += an + 5;
        }
    }
    private static float rareza(Context c, Canvas cv, JSONObject k, float x, float y, float tam, boolean o, boolean centro) {
        TextPaint p = Pintor.rotulo(c, tam, Carta.tinta(k, o));
        String s = Pintor.mayus(Carta.nombreRareza(k));
        if (centro) x -= (p.measureText(s) + tam * 1.3f + 4) / 2;
        Carta.gema(cv, x, y - tam * .1f, tam * 1.3f, k);
        cv.drawText(s, x + tam * 1.3f + 4, y + tam * .92f, p);
        return y + tam * 1.2f;
    }

    /** Las tres primeras, con su barra si son numeros. Si no tiene, su descripcion. Devuelve hasta donde llega. */
    private static float datos(Context c, Canvas cv, JSONObject k, float x, float y, float an, float sitio, boolean g, boolean o) {
        List<String[]> st = Carta.estadisticas(k);
        if (st.isEmpty()) {
            TextPaint p = Pintor.tinta(c, "texto", g ? 14 : 12, suave(o));
            StaticLayout uno = Pintor.parrafo("x", p, an, 1, 1.2f);
            int caben = (int) (sitio / uno.getHeight());
            return caben < 1 ? y : Pintor.parrafo(cv, Pintor.parrafo(k.optString("descripcion"), p, an, Math.min(caben, g ? 6 : 5), 1.2f), x, y);
        }
        int n = Math.min(3, st.size());
        float paso = Math.min(g ? 27 : 18, sitio / n);
        boolean barras = true;
        for (int i = 0; i < n; i++) { Float v = numero(st.get(i)[1]); if (v == null) barras = false; }
        TextPaint pn = Pintor.rotulo(c, g ? 11 : 10, suave(o)), pv = Pintor.tinta(c, "negrita", g ? 15 : 12, tinta(o));
        float an1 = 0, an2 = 0;
        for (int i = 0; i < n; i++) { an1 = Math.max(an1, pn.measureText(Pintor.mayus(st.get(i)[0]))); an2 = Math.max(an2, pv.measureText(st.get(i)[1])); }
        an2 = Math.min(an2, an * .4f); an1 = Math.min(an1, barras ? an * .46f : an - an2 - 10);
        if (paso < 11) return y;
        for (int i = 0; i < n; i++, y += paso) {
            float m = y + paso / 2;
            String v = Pintor.corta(st.get(i)[1], pv, an2);
            cv.drawText(Pintor.corta(Pintor.mayus(st.get(i)[0]), pn, an1), x, m + (g ? 4 : 3.6f), pn);
            cv.drawText(v, x + an - pv.measureText(v), m + (g ? 5.2f : 4.2f), pv);
            float x0 = x + an1 + 9, x1 = x + an - an2 - 9, gr = g ? 3 : 2;
            if (!barras || x1 - x0 < 14) continue;
            cv.drawRoundRect(new RectF(x0, m - gr, x1, m + gr), gr, gr, Pintor.liso(o ? 0xFF3C3F45 : 0xFFE6E6E3));
            float hasta = x0 + (x1 - x0) * Math.min(100, numero(st.get(i)[1])) / 100; // van de 0 a 100
            if (hasta > x0 + 1) cv.drawRoundRect(new RectF(x0, m - gr, Math.max(hasta, x0 + gr * 2), m + gr), gr, gr, Pintor.liso(tinta(o)));
        }
        return y;
    }
    private static Float numero(String s) { try { return Float.parseFloat(s.trim().replace(',', '.').replace("%", "")); } catch (NumberFormatException e) { return null; } }

    // Variante A: la carta y, al lado, sus datos.
    private static void alLado(Context c, Canvas cv, Datos d, JSONObject k, float w, float h, int i, int n, boolean o) {
        float alto = Math.min(h - 28, w * .42f * 419 / 300);
        RectF r = carta(c, cv, k, 16 + alto * 300 / 419 / 2, (h - alto) / 2, alto, o);
        float x = r.right + 14, an = w - 16 - x, y = Math.max(14, r.top + 1), fin = h - (n > 1 ? 51 : 14); // la flecha llega hasta ahi
        y = rareza(c, cv, k, x, y, 10.5f, o, false) + 5;
        StaticLayout t = Pintor.parrafo(k.optString("nombre"), Pintor.tinta(c, "negrita", h < 140 ? 15 : 18, tinta(o)), an, h < 150 ? 1 : 2, 1.02f);
        y = Pintor.parrafo(cv, t, x, y) + 5;
        if (t.getLineCount() == 1 && fin - y > 54) {
            TextPaint p = Pintor.tinta(c, "texto", 11.5f, suave(o));
            cv.drawText(Pintor.corta(Carta.procedencia(d, k), p, an), x, y + 9.5f, p);
            y += 17;
        }
        datos(c, cv, k, x, y + 2, an, fin - y, false, o);
        puntos(cv, x, h - 27, i, n, o, false);
    }
    private static void grande(Context c, Canvas cv, Datos d, JSONObject k, float w, float h, int i, int n, boolean o) {
        float alto = Math.min(h * .575f, w * .45f * 419 / 300);
        RectF r = carta(c, cv, k, 18 + alto * 300 / 419 / 2, 18, alto, o);
        float x = r.right + 18, an = w - 18 - x, y = rareza(c, cv, k, x, r.top + 4, 11.5f, o, false) + 8;
        StaticLayout t = Pintor.parrafo(k.optString("nombre"), Pintor.tinta(c, "negrita", an < 130 ? 20 : 24, tinta(o)), an, 4, 1.02f);
        y = Pintor.parrafo(cv, t, x, y) + 14;
        String a = Carta.autor(k);
        JSONObject p = d.persona(a);
        TextPaint pa = Pintor.tinta(c, "texto", 12.5f, suave(o));
        StaticLayout quien = Pintor.parrafo(Carta.procedencia(d, k) + "\n" + Marcador.dia(Datos.instante(Datos.cadena(k, "conseguida_en"))), pa, an - 34, 3, 1.15f);
        if (y + quien.getHeight() < r.bottom + 6) {
            Pintor.cara(c, cv, x + 13, y + Math.max(13, quien.getHeight() / 2f), 13, Widgets.cara(c, Datos.cadena(p, "foto")), p == null ? null : d.nombre(a), Datos.cadena(p, "color"), 0, 0);
            Pintor.parrafo(cv, quien, x + 34, y + Math.max(0, 13 - quien.getHeight() / 2f));
        }
        float fin = h - (n > 1 ? 62 : 18);
        y = r.bottom + 14;
        int m = Math.min(3, Carta.estadisticas(k).size());
        if (m > 0) y += Math.max(0, (fin - y - m * 27) / 2);
        datos(c, cv, k, 18, y, w - 36, fin - y, true, o);
        puntos(cv, 18, h - 36, i, n, o, false);
        if (n > 1) cv.drawText((i + 1) + " de " + n, 18 + Math.min(n, 5) * 10 + 14, h - 31.7f, pa);
    }

    // Variante B: tres cartas, la de en medio delante.
    private static void tres(Context c, Canvas cv, JSONObject k, JSONObject antes, JSONObject luego, float w, float h, int i, int n, boolean o) {
        boolean g = h >= 260;
        float alto = g ? h * .52f : h - 14 - 44, y = g ? 18 : 12, an = alto * 300 / 419, lado = Math.min((w - an) / 2 - (g ? 26 : 34), an * .8f), alto2 = alto * .82f;
        for (JSONObject v : new JSONObject[] { antes, luego }) {
            if (v == null) continue;
            RectF r = new RectF(0, 0, w, h);
            int capa = cv.saveLayerAlpha(r, o ? 105 : 120);
            carta(c, cv, v, w / 2 + (v == antes ? -1 : 1) * lado, y + (alto - alto2) / 2, alto2, o);
            cv.restoreToCount(capa);
        }
        carta(c, cv, k, w / 2, y, alto, o);
        y += alto + (g ? 14 : 11);
        TextPaint pn = Pintor.tinta(c, "negrita", g ? 21 : 15, tinta(o));
        String s = k.optString("nombre");
        if (!g) {
            s = Pintor.corta(s, pn, w - 90);
            float m = pn.measureText(s) + 19;
            Carta.gema(cv, w / 2 - m / 2, y - 1, 15, k);
            cv.drawText(s, w / 2 - m / 2 + 19, y + 12, pn);
            puntos(cv, w / 2, h - 11, i, n, o, true);
            return;
        }
        while (pn.measureText(s) > w - 40 && pn.getTextSize() > 15) pn.setTextSize(pn.getTextSize() - 1);
        s = Pintor.corta(s, pn, w - 40);
        cv.drawText(s, (w - pn.measureText(s)) / 2, y + 16, pn);
        y = rareza(c, cv, k, w / 2, y + 25, 11.5f, o, true) + 12;
        List<String[]> st = Carta.estadisticas(k);
        float fin = h - (n > 1 ? 32 : 14);
        if (st.isEmpty()) {
            TextPaint p = Pintor.tinta(c, "texto", 13.5f, suave(o));
            int caben = (int) ((fin - y) / 18);
            p.setTextAlign(Paint.Align.CENTER);
            if (caben > 0) Pintor.parrafo(cv, Pintor.parrafo(k.optString("descripcion"), p, w - 56, Math.min(3, caben), 1.15f), w / 2, y);
        } else if (fin - y > 34) {
            int m = Math.min(3, st.size());
            float hueco = Math.min(120, (w - 40) / m), x = (w - hueco * m) / 2, arriba = y + (fin - y - 40) / 2;
            TextPaint pv = Pintor.tinta(c, "negrita", 21, tinta(o)), pl = Pintor.rotulo(c, 10, suave(o));
            for (int j = 0; j < m; j++, x += hueco) {
                String v = Pintor.corta(st.get(j)[1], pv, hueco - 8), e = Pintor.corta(Pintor.mayus(st.get(j)[0]), pl, hueco - 8);
                cv.drawText(v, x + (hueco - pv.measureText(v)) / 2, arriba + 17, pv);
                cv.drawText(e, x + (hueco - pl.measureText(e)) / 2, arriba + 33, pl);
            }
        }
        puntos(cv, w / 2, h - 17, i, n, o, true);
    }

    static Bitmap vacio(Context c, float w, float h, float e, String t1, String t2, boolean o) {
        Pintor.Lamina l = new Pintor.Lamina(w, h, e, 24);
        boolean lado = w >= 200 && h < 260;
        float alto = lado ? Math.min(h - 36, 128) : Math.min(h * .42f, 150), an = alto * 300 / 419, x = lado ? 18 : (w - an) / 2, y = lado ? (h - alto) / 2 : h < 200 ? 14 : h * .14f;
        Paint r = Pintor.raya(o ? 0xFF6A6D75 : 0xFFB9BABD, 1.6f);
        r.setPathEffect(new android.graphics.DashPathEffect(new float[] { 5, 4 }, 0));
        l.cv.drawRoundRect(new RectF(x, y, x + an, y + alto), 6, 6, r);
        // El destello de la app.
        android.graphics.Path p = new android.graphics.Path();
        float k = an * .36f / 20, cx = x + an / 2, cy = y + alto / 2;
        p.moveTo(cx, cy - 10 * k); p.cubicTo(cx + 1.2f * k, cy - 2.6f * k, cx + 2.6f * k, cy - 1.2f * k, cx + 10 * k, cy); p.cubicTo(cx + 2.6f * k, cy + 1.2f * k, cx + 1.2f * k, cy + 2.6f * k, cx, cy + 10 * k);
        p.cubicTo(cx - 1.2f * k, cy + 2.6f * k, cx - 2.6f * k, cy + 1.2f * k, cx - 10 * k, cy); p.cubicTo(cx - 2.6f * k, cy - 1.2f * k, cx - 1.2f * k, cy - 2.6f * k, cx, cy - 10 * k); p.close();
        l.cv.drawPath(p, Pintor.liso(o ? 0xFFB4B7BD : 0xFF9A9CA2));
        TextPaint p1 = Pintor.tinta(c, "negrita", w < 200 ? 13 : 17, tinta(o)), p2 = Pintor.tinta(c, "texto", w < 200 ? 11 : 13, suave(o));
        float xt = lado ? x + an + 16 : w / 2, at = lado ? w - 18 - xt : w - 24;
        if (!lado) { p1.setTextAlign(Paint.Align.CENTER); p2.setTextAlign(Paint.Align.CENTER); }
        StaticLayout a = Pintor.parrafo(t1, p1, at, 2, 1.1f), b = Pintor.parrafo(t2, p2, at, h < 200 && !lado ? 2 : 4, 1.2f);
        float yt = lado ? (h - a.getHeight() - 6 - b.getHeight()) / 2 : y + alto + (h < 200 ? 9 : 18);
        Pintor.parrafo(l.cv, a, xt, yt);
        if (lado || yt + a.getHeight() + 6 + b.getHeight() < h - 4) Pintor.parrafo(l.cv, b, xt, yt + a.getHeight() + 6);
        return l.b;
    }
}
