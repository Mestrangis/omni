package app.omni.grupo;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.IOException;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Los +1 que faltan por enviar: los pulsados en un widget y los que la app dejo a medias al cerrarse. Mismo contrato que
 * web/js/tools/contadores/cola.js: se guardan antes de mandarlos y van a contador_sumar con su id (para no apuntarlos dos
 * veces) y con lo que hace que se pulso (para que cuenten a su hora).
 *
 * Cada uno: { id, contador, t (ms), usuario, intentado } o, si se deshizo cuando quiza ya habia llegado, { ..., quitar, contado }.
 * De la app: ademas { app, nota }; no se suman a lo que se ve, que ella ya los cuenta.
 */
final class Cola {
    /** Lo que dura "Deshacer". Hasta entonces no se manda. */
    static final long PLAZO = 5000;
    static final Object ENVIO = new Object();

    private Cola() {}

    private static SharedPreferences prefs(Context c) { return Widgets.prefs(c); }

    static synchronized List<JSONObject> leer(Context c) {
        List<JSONObject> l = new ArrayList<>();
        try {
            JSONArray q = new JSONArray(prefs(c).getString("cola", "[]"));
            for (int i = 0; i < q.length(); i++) {
                JSONObject o = q.optJSONObject(i);
                if (o == null) continue;
                // De la version anterior: no guardaba la hora ni de quien era.
                if (!o.has("t")) o.put("t", System.currentTimeMillis()).put("usuario", String.valueOf(Nube.miId(c)));
                l.add(o);
            }
        } catch (JSONException ignorada) { }
        return l;
    }
    private static synchronized void escribir(Context c, List<JSONObject> l) {
        prefs(c).edit().putString("cola", new JSONArray(l).toString()).commit();
    }
    static boolean vacia(Context c) { return leer(c).isEmpty(); }

    static synchronized String meter(Context c, String contador) {
        List<JSONObject> l = leer(c);
        String id = UUID.randomUUID().toString();
        try { l.add(new JSONObject().put("id", id).put("contador", contador).put("t", System.currentTimeMillis()).put("usuario", Nube.miId(c))); } catch (JSONException ignorada) { }
        escribir(c, l);
        return id;
    }

    static synchronized void deshacer(Context c, String contador, String id) {
        List<JSONObject> l = leer(c);
        JSONObject x = null;
        for (JSONObject o : l) if (id.equals(o.optString("id"))) x = o;
        try {
            if (x == null) l.add(new JSONObject().put("id", id).put("contador", contador).put("t", System.currentTimeMillis()).put("usuario", Nube.miId(c)).put("quitar", true).put("contado", true));
            else if (x.optBoolean("quitar")) return;
            else if (x.optBoolean("intentado")) x.put("quitar", true);
            else l.remove(x);
        } catch (JSONException ignorada) { }
        escribir(c, l);
    }

    /** Los que la app tiene sin enviar: sustituyen a los que hubiera dejado antes. */
    static synchronized void deLaApp(Context c, JSONArray lista) throws JSONException {
        List<JSONObject> l = leer(c);
        l.removeIf((o) -> o.optBoolean("app"));
        for (int i = 0; i < lista.length(); i++) {
            JSONObject x = lista.getJSONObject(i);
            l.add(new JSONObject().put("app", true).put("id", x.getString("id")).put("contador", x.getString("contador")).put("t", x.getLong("pulsado"))
                .put("usuario", Nube.miId(c)).put("nota", x.isNull("nota") ? JSONObject.NULL : x.optString("nota")));
        }
        escribir(c, l);
    }

    /** Lo que hay que sumar a la cifra del servidor. desde y hasta: solo los pulsados en ese rato (0: todos). */
    static int pendientes(Context c, String contador, long desde, long hasta) {
        String yo = Nube.miId(c);
        int n = 0;
        for (JSONObject o : leer(c)) {
            if (o.optBoolean("app") || !contador.equals(o.optString("contador")) || !o.optString("usuario").equals(yo)) continue;
            long t = o.optLong("t");
            if (hasta > 0 && (t < desde || t >= hasta)) continue;
            if (!o.optBoolean("quitar")) n++; else if (o.optBoolean("contado")) n--;
        }
        return n;
    }
    /** Los que siguen aqui pasado el plazo de deshacer: es que no hay conexion. */
    static int atascados(Context c, String contador) {
        int n = 0;
        for (JSONObject o : leer(c)) if (!o.optBoolean("app") && !o.optBoolean("quitar") && contador.equals(o.optString("contador")) && System.currentTimeMillis() - o.optLong("t") > PLAZO + 4000) n++;
        return n;
    }

    private static synchronized JSONObject siguiente(Context c, String yo) {
        long ahora = System.currentTimeMillis();
        List<JSONObject> l = leer(c);
        for (JSONObject o : l) {
            if (!o.optString("usuario").equals(yo) || (!o.optBoolean("quitar") && ahora - o.optLong("t") < PLAZO)) continue;
            if (!o.optBoolean("intentado")) {
                try { o.put("intentado", true); } catch (JSONException ignorada) { }
                escribir(c, l); // si se deshace a mitad del envio, hay que mirar tambien en el servidor
            }
            return o;
        }
        return null;
    }
    /** Quita el que se acaba de mandar, salvo que mientras tanto se haya deshecho. Devuelve si se ha quitado. */
    private static synchronized boolean hecho(Context c, JSONObject x) {
        List<JSONObject> l = leer(c);
        boolean fuera = l.removeIf((o) -> x.optString("id").equals(o.optString("id")) && x.optBoolean("quitar") == o.optBoolean("quitar"));
        escribir(c, l);
        return fuera;
    }

    /** Manda lo que toque. Devuelve false si hay que reintentar (sin red o sin sesion valida). */
    static boolean enviar(Context c) {
        synchronized (ENVIO) {
            Nube n = Nube.de(c);
            String yo = Nube.miId(c);
            if (n == null || yo == null) return vacia(c);
            boolean refrescar = false;
            try {
                JSONObject x;
                while ((x = siguiente(c, yo)) != null) {
                    String id = x.getString("id"), contador = x.getString("contador");
                    boolean quitar = x.optBoolean("quitar");
                    Nube.Respuesta r = quitar ? n.pedir("DELETE", "/rest/v1/contador_entradas?id=eq." + URLEncoder.encode(id, "UTF-8"), null, null)
                        : n.pedir("POST", "/rest/v1/rpc/contador_sumar", new JSONObject().put("c", contador).put("id", id)
                            .put("hace", Math.max(0, System.currentTimeMillis() - x.optLong("t"))).put("nota", x.has("nota") ? x.get("nota") : JSONObject.NULL).toString(), null);
                    if (r.codigo >= 500 || r.codigo == 429 || r.codigo == 408 || r.codigo == 404) return false;
                    if (!r.bien() && !quitar && r.cuerpo.contains("PU048")) caducar(c, x);
                    boolean fuera = hecho(c, x);
                    if (r.bien() && fuera && !quitar && !x.optBoolean("app")) Widgets.sumado(c, contador, new JSONObject(r.cuerpo));
                    if (quitar || !r.bien() || x.optBoolean("app")) refrescar = true;
                    Widgets.pintarContador(c, contador);
                }
                return true;
            } catch (IOException | Nube.SinSesion e) {
                return false;
            } catch (JSONException e) {
                return true;
            } finally {
                if (refrescar) Trabajos.refrescar(c, 0);
            }
        }
    }

    // Mas de 48 horas sin conexion: ya no se apunta solo. Lo recoge la app al abrirse, que pregunta que se hace con el.
    private static synchronized void caducar(Context c, JSONObject x) throws JSONException {
        if (x.optBoolean("app")) return;
        JSONArray l = new JSONArray(prefs(c).getString("caducadas", "[]"));
        l.put(new JSONObject().put("id", x.getString("id")).put("contador", x.getString("contador")).put("pulsado", x.getLong("t")).put("usuario", x.optString("usuario")));
        prefs(c).edit().putString("caducadas", l.toString()).commit();
    }
    static synchronized JSONArray recoger(Context c) {
        String s = prefs(c).getString("caducadas", "[]");
        prefs(c).edit().remove("caducadas").apply();
        try { return new JSONArray(s); } catch (JSONException e) { return new JSONArray(); }
    }
}
