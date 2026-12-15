package app.omni.grupo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Estado y logica de los widgets de Contadores: que contador muestra cada uno, los datos guardados,
 * la cola de sumas pendientes de enviar y el pintado.
 */
final class Widgets {
    static final String ACCION_SUMAR = "app.omni.grupo.SUMAR";
    static final String EXTRA_WIDGET = "widget";
    private static final String PREFS = "putedex_widgets";

    private Widgets() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    // --- Que muestra cada widget ---------------------------------------------------------------

    static int[] ids(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] a = m.getAppWidgetIds(new ComponentName(c, WidgetPequeno.class));
        int[] b = m.getAppWidgetIds(new ComponentName(c, WidgetMediano.class));
        int[] t = new int[a.length + b.length];
        System.arraycopy(a, 0, t, 0, a.length);
        System.arraycopy(b, 0, t, a.length, b.length);
        return t;
    }

    static String contadorDe(Context c, int widget) { return prefs(c).getString("w_" + widget, null); }
    static boolean puedeSumar(Context c, int widget) { return prefs(c).getBoolean("p_" + widget, false); }
    /** Con boton +1: contadores en los que puedo sumar y competiciones en las que participo (lo dice la app o la red). */
    static boolean sumable(Context c, int widget, JSONObject k) {
        if (k == null) return false;
        if (Competicion.es(k)) return k.has("participo") ? k.optBoolean("participo") : puedeSumar(c, widget);
        return "contador".equals(k.optString("tipo")) && puedeSumar(c, widget);
    }

    static Set<String> contadoresEnUso(Context c) {
        Set<String> s = new HashSet<>();
        for (int id : ids(c)) { String k = contadorDe(c, id); if (k != null) s.add(k); }
        return s;
    }

    static void asignar(Context c, int widget, JSONObject k, boolean puede) {
        guardarDatos(c, k);
        prefs(c).edit().putString("w_" + widget, k.optString("id")).putBoolean("p_" + widget, puede).commit();
    }

    static void olvidar(Context c, int widget) {
        prefs(c).edit().remove("w_" + widget).remove("p_" + widget).apply();
    }

    static JSONObject datos(Context c, String contador) {
        String s = prefs(c).getString("c_" + contador, null);
        if (s == null) return null;
        try { return new JSONObject(s); } catch (JSONException e) { return null; }
    }

    static void guardarDatos(Context c, JSONObject k) {
        prefs(c).edit().putString("c_" + k.optString("id"), k.toString()).commit();
    }

    // --- Cola de sumas (se envian en orden, con id propio para no sumar dos veces) ---------------

    static synchronized JSONArray cola(Context c) {
        try { return new JSONArray(prefs(c).getString("cola", "[]")); } catch (JSONException e) { return new JSONArray(); }
    }

    static synchronized void ponerEnCola(Context c, String contador) {
        JSONArray q = cola(c);
        try { q.put(new JSONObject().put("id", UUID.randomUUID().toString()).put("contador", contador)); } catch (JSONException ignorada) { }
        prefs(c).edit().putString("cola", q.toString()).commit();
    }

    private static synchronized void quitarDeCola(Context c, String id) {
        JSONArray q = cola(c), n = new JSONArray();
        for (int i = 0; i < q.length(); i++) {
            JSONObject o = q.optJSONObject(i);
            if (o != null && !id.equals(o.optString("id"))) n.put(o);
        }
        prefs(c).edit().putString("cola", n.toString()).commit();
    }

    static int pendientes(Context c, String contador) {
        JSONArray q = cola(c);
        int n = 0;
        for (int i = 0; i < q.length(); i++) if (contador.equals(q.optJSONObject(i).optString("contador"))) n++;
        return n;
    }

    /** +1 desde el widget: se ve al momento, vibra y se envia (ahora o al volver la conexion). */
    static void sumar(Context c, int widget) {
        String k = contadorDe(c, widget);
        if (k == null || !sumable(c, widget, datos(c, k)) || Nube.sesion(c) == null) return;
        ponerEnCola(c, k);
        vibrar(c);
        pintarContador(c, k);
        Trabajos.enviar(c);
    }

    private static void vibrar(Context c) {
        Vibrator v = c.getSystemService(Vibrator.class);
        if (v != null && v.hasVibrator()) v.vibrate(VibrationEffect.createOneShot(25, VibrationEffect.DEFAULT_AMPLITUDE));
    }

    /** Envia la cola. Devuelve false si hay que reintentar (sin red o sin sesion valida). */
    static boolean enviarCola(Context c) {
        Nube n = Nube.de(c);
        if (n == null) return false;
        while (true) {
            JSONArray q = cola(c);
            if (q.length() == 0) return true;
            JSONObject it = q.optJSONObject(0);
            String id = it.optString("id"), contador = it.optString("contador");
            Nube.Respuesta r;
            try {
                JSONObject cuerpo = new JSONObject().put("id", id).put("contador_id", contador).put("tipo", "suma");
                r = n.pedir("POST", "/rest/v1/contador_entradas", cuerpo.toString(), "return=representation");
            } catch (IOException | Nube.SinSesion e) {
                return false;
            } catch (JSONException e) {
                quitarDeCola(c, id);
                continue;
            }
            if (r.codigo >= 500) return false;
            if (r.bien()) {
                try {
                    JSONObject e = new JSONArray(r.cuerpo).getJSONObject(0);
                    JSONObject k = datos(c, contador);
                    if (Competicion.es(k)) { Competicion.sumado(k, e); guardarDatos(c, k); }
                    else if (k != null && !e.isNull("valor")) { k.put("valor", e.getInt("valor")); guardarDatos(c, k); }
                } catch (JSONException ignorada) { }
            }
            // 409: ya estaba (reintento de una que si llego). Otros 4xx: sin permiso o contador borrado; se descarta.
            quitarDeCola(c, id);
            if (!r.bien() && r.codigo != 409) Trabajos.refrescar(c);
            pintarContador(c, contador);
        }
    }

    // --- Datos desde la app o desde la red ------------------------------------------------------

    /** La app manda su lista de contadores al cambiar: se actualizan los que tienen widget, sin red. */
    static void desdeApp(Context c, JSONArray lista) throws JSONException {
        Set<String> uso = contadoresEnUso(c);
        if (uso.isEmpty()) return;
        boolean imagenes = false;
        for (int i = 0; i < lista.length(); i++) {
            JSONObject k = lista.getJSONObject(i);
            String id = k.optString("id");
            if (!uso.contains(id)) continue;
            JSONObject antes = datos(c, id);
            if (antes == null || !antes.optString("imagen_url").equals(k.optString("imagen_url"))) imagenes = true;
            guardarDatos(c, k);
            pintarContador(c, id);
        }
        if (imagenes) Trabajos.refrescar(c);
    }

    /** Trae de la red los contadores con widget, sus imagenes y los permisos. Devuelve false si no hay red. */
    static boolean refrescarRed(Context c) {
        Set<String> uso = contadoresEnUso(c);
        if (uso.isEmpty()) return true;
        Nube n = Nube.de(c);
        String yo = Nube.miId(c);
        if (n == null || yo == null) return true;
        try {
            Nube.Respuesta r = n.pedir("GET", "/rest/v1/contadores?select=*&id=in.(" + String.join(",", uso) + ")", null, null);
            if (!r.bien()) return r.codigo < 500;
            JSONArray l = new JSONArray(r.cuerpo);
            Map<String, JSONObject> llegan = new HashMap<>();
            for (int i = 0; i < l.length(); i++) llegan.put(l.getJSONObject(i).optString("id"), l.getJSONObject(i));
            Permisos per = Permisos.traer(n, yo);
            Competicion.completar(n, yo, new java.util.ArrayList<>(llegan.values()));
            for (String id : uso) {
                JSONObject k = llegan.get(id);
                if (k == null) {
                    JSONObject viejo = datos(c, id);
                    if (viejo != null) { viejo.put("perdido", true); guardarDatos(c, viejo); }
                    continue;
                }
                guardarDatos(c, k);
                bajarImagen(c, k);
            }
            SharedPreferences.Editor e = prefs(c).edit();
            for (int w : ids(c)) {
                JSONObject k = llegan.get(contadorDe(c, w));
                if (k != null) e.putBoolean("p_" + w, per.puedeSumar(k, yo));
            }
            e.putLong("ultima", System.currentTimeMillis()).commit();
            return true;
        } catch (IOException e) {
            return false;
        } catch (Nube.SinSesion | JSONException e) {
            return true;
        } finally {
            pintarTodos(c);
        }
    }

    static boolean viejos(Context c) {
        return System.currentTimeMillis() - prefs(c).getLong("ultima", 0) > 3 * 3600 * 1000L;
    }

    // --- Imagenes ------------------------------------------------------------------------------

    private static File archivo(Context c, String contador) {
        File d = new File(c.getFilesDir(), "widget-img");
        if (!d.exists()) d.mkdirs();
        return new File(d, contador + ".jpg");
    }

    static Bitmap imagen(Context c, String contador, int ancho) {
        return Pintor.leerImagen(archivo(c, contador), ancho);
    }

    static void bajarImagen(Context c, JSONObject k) throws IOException {
        String id = k.optString("id"), url = k.isNull("imagen_url") ? "" : k.optString("imagen_url");
        File f = archivo(c, id);
        if (url.isEmpty()) { f.delete(); prefs(c).edit().remove("iu_" + id).apply(); return; }
        if (url.equals(prefs(c).getString("iu_" + id, null)) && f.exists()) return;
        if (!url.startsWith("https://res.cloudinary.com/")) return;
        String pequena = url.replace("/upload/", "/upload/f_jpg,q_auto,c_limit,w_800/");
        HttpURLConnection con = (HttpURLConnection) new URL(pequena).openConnection();
        con.setConnectTimeout(10000);
        con.setReadTimeout(20000);
        try {
            if (con.getResponseCode() != 200) return;
            File tmp = new File(f.getPath() + ".tmp");
            try (InputStream in = con.getInputStream(); OutputStream out = new FileOutputStream(tmp)) {
                byte[] buf = new byte[16384];
                int r;
                while ((r = in.read(buf)) > 0) out.write(buf, 0, r);
            }
            if (tmp.renameTo(f)) prefs(c).edit().putString("iu_" + id, url).apply();
        } finally {
            con.disconnect();
        }
    }

    // --- Pintado -------------------------------------------------------------------------------

    static void pintarTodos(Context c) {
        for (int id : ids(c)) pintar(c, id);
    }

    static void pintarContador(Context c, String contador) {
        for (int id : ids(c)) if (contador.equals(contadorDe(c, id))) pintar(c, id);
    }

    static void pintar(Context c, int widget) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        AppWidgetProviderInfo info = m.getAppWidgetInfo(widget);
        if (info == null) return;
        boolean mediano = info.provider.getClassName().endsWith("WidgetMediano");
        float dp = c.getResources().getDisplayMetrics().density;
        Bundle o = m.getAppWidgetOptions(widget);
        int wdp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, mediano ? 250 : 110);
        int hdp = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110);
        if (wdp <= 0) wdp = mediano ? 250 : 110;
        if (hdp <= 0) hdp = 110;
        // Tope de tamano para no pasarse de la memoria que admite un widget.
        float esc = Math.min(dp, 1100f / Math.max(wdp, hdp));
        int w = Math.round(wdp * esc), h = Math.round(hdp * esc);

        String cid = contadorDe(c, widget);
        JSONObject k = cid == null ? null : datos(c, cid);
        boolean perdido = k != null && k.optBoolean("perdido", false);
        boolean haySesion = Nube.sesion(c) != null;
        String aviso = !haySesion ? "Entra en Putedex para ver el contador" : perdido ? "Este contador ya no está. Toca para elegir otro" : null;
        boolean boton = k != null && !perdido && haySesion && sumable(c, widget, k);
        int valor = k == null ? 0 : k.optInt("valor", 0) + pendientes(c, cid);

        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_contador);
        v.setImageViewBitmap(R.id.fondo, Pintor.pintar(c, k, valor, mediano, boton, aviso, w, h, esc));
        v.setContentDescription(R.id.fondo, k == null ? "Elegir contador" : k.optString("titulo") + ": " + Pintor.cifras(k, valor, System.currentTimeMillis())[0]);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent abrir;
        if (k == null || perdido) {
            abrir = new Intent(c, ConfigurarWidget.class).setAction(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widget).setData(Uri.parse("putedex-widget://" + widget));
        } else {
            abrir = new Intent(Intent.ACTION_VIEW, Uri.parse("app.omni.grupo://abrir/contadores/" + cid), c, Principal.class);
        }
        v.setOnClickPendingIntent(R.id.raiz, PendingIntent.getActivity(c, widget * 2, abrir, flags));

        if (boton) {
            int tinta = Pintor.color(k.optString("color_numero"), 0xFFF5F2EA);
            v.setViewVisibility(R.id.mas, View.VISIBLE);
            v.setTextColor(R.id.mas, tinta);
            Intent sumar = new Intent(c, info.provider.getClassName().endsWith("WidgetMediano") ? WidgetMediano.class : WidgetPequeno.class)
                .setAction(ACCION_SUMAR).putExtra(EXTRA_WIDGET, widget).setData(Uri.parse("putedex-widget://sumar/" + widget));
            v.setOnClickPendingIntent(R.id.mas, PendingIntent.getBroadcast(c, widget * 2 + 1, sumar, flags));
        } else {
            v.setViewVisibility(R.id.mas, View.GONE);
        }
        m.updateAppWidget(widget, v);
    }
}
