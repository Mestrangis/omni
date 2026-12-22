package app.omni.grupo;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.RectF;
import android.net.Uri;
import android.text.TextPaint;
import android.view.View;
import android.widget.RemoteViews;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Accesos a cuatro herramientas. En fila o en cuadro, segun la forma que se le de al widget. */
final class Accesos {
    private static final int[] CELDAS = { R.id.celda0, R.id.celda1, R.id.celda2, R.id.celda3 };
    private static final String POR_DEFECTO = "[\"contadores\",\"cartas\",\"azar\",\"porras\"]";

    private Accesos() {}

    /** Las de la app y los accesos a otras webs que puede ver quien ha entrado (lo decide el servidor). */
    static List<JSONObject> todas(Context c) {
        List<JSONObject> l = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(Nube.leerTodo(c.getAssets().open("widget/herramientas.json")));
            for (int i = 0; i < a.length(); i++) l.add(a.getJSONObject(i));
        } catch (IOException | JSONException ignorada) { }
        Datos d = Datos.de(c);
        if (d != null) l.addAll(d.enlaces());
        return l;
    }
    static JSONArray ids(JSONObject conf) {
        JSONArray a = conf.optJSONArray("ids");
        try { return a == null ? new JSONArray(POR_DEFECTO) : a; } catch (JSONException e) { return new JSONArray(); }
    }
    static List<JSONObject> elegidas(Context c, JSONObject conf) {
        List<JSONObject> l = new ArrayList<>(), todas = todas(c);
        JSONArray ids = ids(conf);
        for (int i = 0; i < ids.length() && l.size() < 4; i++) for (JSONObject h : todas) if (h.optString("id").equals(ids.optString(i))) l.add(h);
        return l;
    }

    static RemoteViews vista(Context c, int widget, int w, int h) {
        boolean fila = w >= h * 1.7f, sesion = Nube.sesion(c) != null;
        RemoteViews v = new RemoteViews(c.getPackageName(), fila ? R.layout.widget_accesos_fila : R.layout.widget_accesos_cuadro);
        List<JSONObject> l = elegidas(c, Widgets.conf(c, widget));
        float e = Widgets.escala(c, w, h);
        if (!sesion || l.isEmpty()) {
            String a = sesion ? "Elige tus accesos" : "Entra en Putedex", b = sesion ? "Toca para configurarlo" : "Toca para abrir la app";
            Carrusel.dosFondos(v, "sistema", Marcador.aviso(c, w, h, e, a, b, false), Marcador.aviso(c, w, h, e, a, b, true));
            for (int id : CELDAS) v.setViewVisibility(id, View.GONE);
            v.setContentDescription(R.id.raiz, a);
            v.setOnClickPendingIntent(R.id.raiz, sesion ? Widgets.abrirConfiguracion(c, widget) : Widgets.abrir(c, widget, "inicio"));
            return v;
        }
        Carrusel.dosFondos(v, "sistema", pintar(c, l, w, h, e, fila, false), pintar(c, l, w, h, e, fila, true));
        for (int i = 0; i < 4; i++) {
            if (i >= l.size()) { v.setViewVisibility(CELDAS[i], fila ? View.GONE : View.INVISIBLE); continue; }
            JSONObject t = l.get(i);
            String url = Datos.cadena(t, "url");
            v.setViewVisibility(CELDAS[i], View.VISIBLE);
            v.setContentDescription(CELDAS[i], t.optString("nombre"));
            v.setOnClickPendingIntent(CELDAS[i], url == null ? Widgets.abrir(c, widget, t.optString("ruta"))
                : PendingIntent.getActivity(c, widget, new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        return v;
    }

    static Bitmap pintar(Context c, List<JSONObject> l, float w, float h, float e, boolean fila, boolean o) {
        Pintor.Lamina m = new Pintor.Lamina(w, h, e, 24);
        m.cv.drawColor(o ? 0xFF1E2023 : 0xFFFFFFFF);
        float pad = 8, cw = (w - pad * 2) / (fila ? l.size() : 2), ch = (h - pad * 2) / (fila ? 1 : 2);
        boolean nombres = ch >= 66;
        float lado = Math.min(fila ? 58 : 62, Math.min(cw - 12, ch - (nombres ? 25 : 8)));
        for (int i = 0; i < l.size(); i++) {
            float x = pad + cw * (fila ? i : i % 2) + cw / 2, y = pad + (fila ? 0 : ch * (i / 2)) + (ch - lado - (nombres ? 20 : 0)) / 2;
            baldosa(c, m.cv, l.get(i), new RectF(x - lado / 2, y, x + lado / 2, y + lado), o);
            if (!nombres) continue;
            TextPaint p = Pintor.tinta(c, "texto", 12, o ? 0xFFF5F5F3 : 0xFF141518);
            String s = l.get(i).optString("nombre");
            while (p.measureText(s) > cw - 4 && p.getTextSize() > 10) p.setTextSize(p.getTextSize() - .5f);
            s = Pintor.corta(s, p, cw - 4);
            m.cv.drawText(s, x - p.measureText(s) / 2, y + lado + 15.5f, p);
        }
        return m.b;
    }
    /** La misma baldosa que en el inicio de la app (scripts/recursos-widgets.py). */
    static void baldosa(Context c, android.graphics.Canvas cv, JSONObject t, RectF r, boolean oscuro) {
        float radio = r.width() * 16 / 60;
        if (Datos.cadena(t, "url") == null) {
            Bitmap b = Pintor.recurso(c, t.optString("id") + (oscuro && "cuentas".equals(t.optString("id")) ? "_noche" : ""));
            if (b != null) cv.drawBitmap(b, null, r, Pintor.liso(0xFFFFFFFF));
            return;
        }
        int k = Pintor.color(t.optString("color"), 0xFF1E1F22);
        cv.drawRoundRect(r, radio, radio, Pintor.liso(k));
        Bitmap b = Pintor.leer(Widgets.icono(c, Datos.cadena(t, "icono_url")), 240);
        if (b != null) Pintor.cubrir(cv, b, r, radio);
        else { String n = t.optString("nombre", "?"); Pintor.centrado(cv, Pintor.mayus(n.substring(0, n.offsetByCodePoints(0, 1))), Pintor.tinta(c, "negrita", r.width() * .43f, 0xFFFFFFFF), r); }
        RectF i = new RectF(r); i.inset(.5f, .5f);
        cv.drawRoundRect(i, radio, radio, Pintor.raya(0x407F7F7F, 1));
    }
}
