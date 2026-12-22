package app.omni.grupo;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Lo comun a los cuatro widgets: que ensena cada uno (su configuracion), los +1 y la puesta al dia. */
final class Widgets {
    static final String CONTADOR = "contador", CLASIFICACION = "clasificacion", CARRUSEL = "carrusel", ACCESOS = "accesos";
    static final String ACCION_SUMAR = "app.omni.grupo.SUMAR", ACCION_DESHACER = "app.omni.grupo.DESHACER", ACCION_PASAR = "app.omni.grupo.PASAR";
    static final String EXTRA_WIDGET = "widget", EXTRA_CONTADOR = "contador", EXTRA_ID = "id", EXTRA_PASO = "paso";
    static final ScheduledExecutorService HILO = Executors.newSingleThreadScheduledExecutor();
    private static final ExecutorService RED = Executors.newSingleThreadExecutor(); // aparte: sin cobertura tarda, y los toques no esperan
    private static final String PREFS = "putedex_widgets";
    private static final Class<?>[] CLASES = { WidgetPequeno.class, WidgetMediano.class, WidgetClasificacion.class, WidgetCarrusel.class, WidgetAccesos.class };
    private static final String[] TIPOS = { CONTADOR, CONTADOR, CLASIFICACION, CARRUSEL, ACCESOS };

    private Widgets() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    // --- Que muestra cada widget ---------------------------------------------------------------

    static List<Integer> ids(Context c, String tipo) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        List<Integer> l = new ArrayList<>();
        if (m == null) return l; // hay aparatos sin widgets (teles, coches)
        for (int i = 0; i < CLASES.length; i++) if (tipo == null || tipo.equals(TIPOS[i])) for (int id : m.getAppWidgetIds(new ComponentName(c, CLASES[i]))) l.add(id);
        return l;
    }
    static boolean hay(Context c) { return !ids(c, null).isEmpty(); }
    static String tipo(Context c, int widget) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        AppWidgetProviderInfo info = m == null ? null : m.getAppWidgetInfo(widget);
        if (info != null) for (int i = 0; i < CLASES.length; i++) if (CLASES[i].getName().equals(info.provider.getClassName())) return TIPOS[i];
        return null;
    }
    static Class<?> clase(String tipo) {
        for (int i = CLASES.length - 1; i >= 0; i--) if (TIPOS[i].equals(tipo)) return CLASES[i];
        return null;
    }

    /** Vacia si no se ha elegido nada. La de los widgets anteriores solo tenia el contador (w_ y p_). */
    static JSONObject conf(Context c, int widget) {
        try {
            String s = prefs(c).getString("conf_" + widget, null);
            if (s != null) return new JSONObject(s);
            String k = prefs(c).getString("w_" + widget, null);
            return k == null ? new JSONObject() : new JSONObject().put("contador", k);
        } catch (JSONException e) { return new JSONObject(); }
    }
    static void configurar(Context c, int widget, JSONObject conf) {
        prefs(c).edit().putString("conf_" + widget, conf.toString()).commit();
    }
    static void olvidar(Context c, int widget) {
        prefs(c).edit().remove("conf_" + widget).remove("w_" + widget).remove("p_" + widget).remove("pos_" + widget).apply();
    }

    static Set<String> contadoresEnUso(Context c) {
        Set<String> s = new LinkedHashSet<>();
        for (String t : new String[] { CONTADOR, CLASIFICACION }) for (int id : ids(c, t)) { String k = conf(c, id).optString("contador"); if (!k.isEmpty()) s.add(k); }
        return s;
    }

    /** Los datos de un contador. Recien actualizada la app, y sin red, los que guardaba la version anterior. */
    static JSONObject contador(Context c, int widget, String id) {
        Datos d = Datos.de(c);
        if (d != null) return d.contador(id);
        try {
            String s = prefs(c).getString("c_" + id, null);
            return s == null ? null : new JSONObject(s).put("anterior", true).put("suma", prefs(c).getBoolean("p_" + widget, false));
        } catch (JSONException e) { return null; }
    }

    // --- El boton +1 ---------------------------------------------------------------------------

    /** Lo que hay que ensenar en el boton de un contador: "sumar", "confirmar" o "deshacer" (con el id del +1). */
    static JSONObject boton(Context c, String contador) {
        try {
            JSONObject b = new JSONObject(prefs(c).getString("b_" + contador, "{}"));
            long va = System.currentTimeMillis() - b.optLong("t");
            if (va >= 0 && va < ("deshacer".equals(b.optString("estado")) ? Cola.PLAZO : 4000)) return b.put("va", va);
        } catch (JSONException ignorada) { }
        return new JSONObject();
    }
    private static void ponerBoton(Context c, String contador, String estado, String id) {
        try {
            prefs(c).edit().putString("b_" + contador, new JSONObject().put("estado", estado).put("id", id).put("t", System.currentTimeMillis()).toString()).commit();
        } catch (JSONException ignorada) { }
        pintarContador(c, contador);
    }

    /** +1 desde un widget: se ve al momento y se manda al acabar el plazo de deshacer (o al volver la conexion). */
    static void sumar(Context c, int widget, String contador) {
        JSONObject k = contador(c, widget, contador), b = boton(c, contador);
        if (k == null || Nube.sesion(c) == null || !k.optBoolean("suma")) { pintar(c, widget); return; }
        String estado = b.optString("estado");
        if ("deshacer".equals(estado)) return; // pulsado varias veces seguidas: solo cuenta la primera
        if (conf(c, widget).optBoolean("confirmar") && (!"confirmar".equals(estado) || b.optLong("va") < 400)) {
            if (estado.isEmpty()) { ponerBoton(c, contador, "confirmar", ""); HILO.schedule(() -> pintarContador(c, contador), 4050, TimeUnit.MILLISECONDS); }
            return;
        }
        String id = Cola.meter(c, contador);
        vibrar(c);
        ponerBoton(c, contador, "deshacer", id);
        // El trabajo lo manda seguro, aunque Android cierre la app; esto, a su hora si sigue viva.
        Trabajos.enviar(c, Cola.PLAZO + 200);
        HILO.schedule(() -> { pintarContador(c, contador); RED.execute(() -> Cola.enviar(c)); }, Cola.PLAZO + 50, TimeUnit.MILLISECONDS);
    }
    static void deshacer(Context c, String contador, String id) {
        JSONObject b = boton(c, contador);
        if (id.equals(b.optString("id")) && b.optLong("va") < 600) return; // el segundo toque de una pulsacion doble
        Cola.deshacer(c, contador, id);
        prefs(c).edit().remove("b_" + contador).commit();
        vibrar(c);
        pintarContador(c, contador);
        if (!Cola.vacia(c)) Trabajos.enviar(c, 0);
    }
    private static void vibrar(Context c) {
        Vibrator v = c.getSystemService(Vibrator.class);
        if (v != null && v.hasVibrator()) v.vibrate(VibrationEffect.createOneShot(25, VibrationEffect.DEFAULT_AMPLITUDE));
    }
    /** El servidor ya tiene un +1 mio (e: su fila): se apunta en lo guardado, sin esperar a pedirlo todo. */
    static void sumado(Context c, String contador, JSONObject e) {
        Datos d = Datos.de(c);
        JSONObject k = d == null ? null : d.contador(contador);
        if (k == null) return;
        try {
            if (Competicion.es(k)) {
                JSONObject a = k.optJSONObject("actual");
                boolean actual = a != null && !e.isNull("periodo") && e.optString("periodo").equals(a.optString("clave"));
                JSONArray ps = k.optJSONArray("participantes");
                for (int i = 0; ps != null && i < ps.length(); i++) {
                    JSONObject p = ps.getJSONObject(i);
                    if (p.optString("usuario").equals(d.yo())) p.put("total", p.optInt("total") + 1).put("actual", p.optInt("actual") + (actual ? 1 : 0));
                }
            } else {
                k.put("valor", e.isNull("valor") ? k.optInt("valor") + 1 : e.optInt("valor"));
                if (!e.isNull("creado_en")) k.put("ultima_en", e.optString("creado_en"));
            }
            Datos.guardar(c, d.todo);
        } catch (JSONException ignorada) { }
    }

    // --- Puesta al dia ---------------------------------------------------------------------------

    /** La app ha cambiado algo: se copia lo que se ve (por si no hay red) y se pide el resto. */
    static void desdeApp(Context c, JSONArray lista) {
        if (!hay(c)) return;
        Set<String> uso = contadoresEnUso(c);
        Datos d = Datos.de(c);
        boolean cambia = false;
        try {
            for (int i = 0; d != null && i < lista.length(); i++) {
                JSONObject n = lista.optJSONObject(i), k = n == null || !uso.contains(n.optString("id")) ? null : d.contador(n.optString("id"));
                if (k == null || !"contador".equals(k.optString("tipo")) || (k.optInt("valor") == n.optInt("valor") && k.optString("titulo").equals(n.optString("titulo")))) continue;
                k.put("valor", n.optInt("valor")).put("titulo", n.optString("titulo"));
                cambia = true;
            }
        } catch (JSONException ignorada) { }
        if (cambia) { Datos.guardar(c, d.todo); pintarContadores(c); }
        Trabajos.refrescar(c, 1500);
    }

    static boolean viejos(Context c) {
        Datos d = Datos.de(c);
        return d == null || System.currentTimeMillis() - d.ultima() > 10 * 60000L;
    }

    /** Trae de la red todo lo que hace falta y sus imagenes. Devuelve false si hay que volver a intentarlo. */
    static boolean refrescarRed(Context c) {
        Set<String> uso = contadoresEnUso(c);
        boolean hay = hay(c), cartas = !ids(c, CARRUSEL).isEmpty(), apuntado = prefs(c).getBoolean("apuntado", false);
        Nube n = Nube.de(c);
        if (n == null || Nube.miId(c) == null) { pintarTodos(c); return true; }
        if (!hay && !apuntado) return true;
        try {
            String disp = Avisos.dispositivo(c);
            if (!pedir(c, n, uso, cartas, disp)) return false;
            prefs(c).edit().putBoolean("apuntado", hay && disp != null).apply();
        } catch (IOException e) {
            pintarTodos(c);
            return false;
        } catch (Nube.SinSesion | JSONException e) {
            pintarTodos(c);
            return true;
        }
        if (!hay) { Datos.borrar(c); Datos.limpiar(c, new HashSet<>()); return true; }
        pintarTodos(c);
        return imagenes(c);
    }
    /** Pide los datos y los guarda. Falso si el servidor no esta para nada. */
    static boolean pedir(Context c, Nube n, Set<String> uso, boolean cartas, String disp) throws IOException, Nube.SinSesion, JSONException {
        synchronized (Cola.ENVIO) { // ni a la vez que un +1: la respuesta podria ser de antes y pisarlo
            Nube.Respuesta r = n.pedir("POST", "/rest/v1/rpc/widgets_datos", new JSONObject().put("ids", new JSONArray(uso)).put("con_cartas", cartas)
                .put("dispositivo", disp == null ? JSONObject.NULL : disp).toString(), null);
            if (!r.bien()) { if (r.codigo < 500) throw new JSONException("Respuesta " + r.codigo); return false; }
            Datos.guardar(c, new JSONObject(r.cuerpo).put("ultima", System.currentTimeMillis()));
            return true;
        }
    }

    private static final int A_FOTO = 900, A_CARA = 160, A_CARTA = 640, A_ICONO = 240;
    static java.io.File foto(Context c, JSONObject k) {
        String u = Datos.cadena(k, "imagen_url");
        if (u == null) return null;
        java.io.File f = Datos.imagen(c, u, A_FOTO);
        return f.exists() ? f : new java.io.File(Datos.carpeta(c), k.optString("id") + ".jpg"); // la de la version anterior
    }
    static java.io.File cara(Context c, String url) { return url == null ? null : Datos.imagen(c, url, A_CARA); }
    static java.io.File fotoCarta(Context c, String url) { return url == null ? null : Datos.imagen(c, url, A_CARTA); }
    static java.io.File icono(Context c, String url) { return url == null ? null : Datos.imagen(c, url, A_ICONO); }

    static boolean bajarIcono(Context c, JSONObject e, Set<String> usadas) throws IOException { return Datos.bajar(c, Datos.cadena(e, "icono_url"), A_ICONO, usadas); }
    static boolean bajarCarta(Context c, Datos d, JSONObject k, Set<String> usadas) throws IOException {
        return Datos.bajar(c, Datos.cadena(k, "foto_url"), A_CARTA, usadas) | Datos.bajar(c, Datos.cadena(d.persona(Carta.autor(k)), "foto"), A_CARA, usadas);
    }
    static boolean bajarDe(Context c, Datos d, JSONObject k, boolean caras, Set<String> usadas) throws IOException {
        boolean nuevas = Datos.bajar(c, Datos.cadena(k, "imagen_url"), A_FOTO, usadas);
        JSONArray ps = k.optJSONArray("participantes");
        for (int i = 0; caras && ps != null && i < ps.length(); i++) nuevas |= Datos.bajar(c, Datos.cadena(d.persona(ps.optJSONObject(i).optString("usuario")), "foto"), A_CARA, usadas);
        return nuevas;
    }

    /** Las imagenes que falten. Las cartas, de cuatro en cuatro, y ensenandolas segun llegan. */
    private static boolean imagenes(Context c) {
        Datos d = Datos.de(c);
        if (d == null) return true;
        Set<String> usadas = java.util.Collections.synchronizedSet(new HashSet<>());
        boolean nuevas = false;
        try {
            for (String id : contadoresEnUso(c)) {
                JSONObject k = d.contador(id);
                if (k != null) nuevas |= bajarDe(c, d, k, true, usadas);
            }
            for (JSONObject e : d.enlaces()) nuevas |= bajarIcono(c, e, usadas);
            if (nuevas) { pintarContadores(c); for (int w : ids(c, ACCESOS)) pintar(c, w); }
            if (!ids(c, CARRUSEL).isEmpty() && !cartas(c, d, usadas)) return false;
        } catch (IOException e) { return false; }
        Datos.limpiar(c, usadas);
        Carrusel.limpiar(c);
        return true;
    }
    private static boolean cartas(Context c, Datos d, Set<String> usadas) {
        ExecutorService h = Executors.newFixedThreadPool(4);
        List<Future<Boolean>> van = new ArrayList<>();
        for (JSONObject k : d.cartas()) van.add(h.submit(() -> bajarCarta(c, d, k, usadas)));
        h.shutdown();
        boolean bien = true;
        int nuevas = 0, primeras = 0;
        for (Future<Boolean> f : van) {
            try { if (f.get()) { nuevas++; if (++primeras == 12) for (int w : ids(c, CARRUSEL)) pintar(c, w); } }
            catch (java.util.concurrent.ExecutionException e) { bien = false; }
            catch (InterruptedException e) { h.shutdownNow(); return false; }
        }
        if (nuevas > 0) for (int w : ids(c, CARRUSEL)) pintar(c, w);
        return bien;
    }

    // --- Pintado -------------------------------------------------------------------------------

    static void pintarTodos(Context c) { for (int id : ids(c, null)) pintar(c, id); }
    static void pintarContadores(Context c) { for (String t : new String[] { CONTADOR, CLASIFICACION }) for (int id : ids(c, t)) pintar(c, id); }
    static void pintarContador(Context c, String contador) {
        for (String t : new String[] { CONTADOR, CLASIFICACION }) for (int id : ids(c, t)) if (contador.equals(conf(c, id).optString("contador"))) pintar(c, id);
    }

    /** Ancho y alto en dp. */
    static int[] medidas(Context c, int widget) {
        Bundle o = AppWidgetManager.getInstance(c).getAppWidgetOptions(widget);
        // En vertical, que es como esta la pantalla de inicio: el ancho minimo y el alto maximo.
        int w = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0), h = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        AppWidgetProviderInfo info = AppWidgetManager.getInstance(c).getAppWidgetInfo(widget);
        float dp = c.getResources().getDisplayMetrics().density;
        if (w <= 0) w = Math.round(info.minWidth / dp);
        if (h <= 0) h = Math.round(info.minHeight / dp);
        return new int[] { w, h };
    }
    static void pintar(Context c, int widget) {
        String t = tipo(c, widget);
        if (t == null) return;
        int[] m = medidas(c, widget);
        int w = m[0], h = m[1];
        try {
            android.widget.RemoteViews v = CARRUSEL.equals(t) ? Carrusel.vista(c, widget, w, h) : ACCESOS.equals(t) ? Accesos.vista(c, widget, w, h) : Marcador.vista(c, widget, t, w, h);
            AppWidgetManager.getInstance(c).updateAppWidget(widget, v);
            if (CARRUSEL.equals(t) && android.os.Build.VERSION.SDK_INT < 31) AppWidgetManager.getInstance(c).notifyAppWidgetViewDataChanged(widget, R.id.pase);
        } catch (RuntimeException e) { android.util.Log.w("Widgets", "No se ha podido pintar", e); } // se queda lo que hubiera
    }

    /** Escala de dibujo (px por dp), con tope para no pasarse de la memoria que admite un widget. */
    static float escala(Context c, int w, int h) { return Math.min(c.getResources().getDisplayMetrics().density, 1150f / Math.max(w, h)); }

    static PendingIntent abrir(Context c, int widget, String ruta) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("app.omni.grupo://abrir/" + ruta), c, Principal.class);
        return PendingIntent.getActivity(c, widget, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static PendingIntent abrirConfiguracion(Context c, int widget) {
        Intent i = ConfigurarWidget.intencion(c, widget).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        return PendingIntent.getActivity(c, widget, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    /** Un toque que no abre nada: lo recibe el propio widget (WidgetBase). */
    static PendingIntent toque(Context c, int widget, String tipo, String accion, String contador, String id, int paso) {
        Intent i = new Intent(c, clase(tipo)).setAction(accion).addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
            .putExtra(EXTRA_WIDGET, widget).putExtra(EXTRA_CONTADOR, contador).putExtra(EXTRA_ID, id).putExtra(EXTRA_PASO, paso).setData(Uri.parse("putedex-widget://toque/" + widget + "/" + paso));
        return PendingIntent.getBroadcast(c, widget, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
