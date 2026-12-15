package app.omni.grupo;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Cliente minimo de Supabase para el widget. Usa la misma sesion que la app (clave "omni-sesion" del Almacen,
 * con el formato de supabase-js) y la refresca si ha caducado, guardando la nueva para que la app la recoja.
 */
final class Nube {
    static final String SESION = "omni-sesion";
    static final String URL_CLAVE = "config-url", ANON_CLAVE = "config-anon";

    static final class SinSesion extends Exception {
        SinSesion() { super("Sin sesion"); }
    }

    static final class Respuesta {
        final int codigo;
        final String cuerpo;
        Respuesta(int codigo, String cuerpo) { this.codigo = codigo; this.cuerpo = cuerpo; }
        boolean bien() { return codigo >= 200 && codigo < 300; }
    }

    private final Context c;
    private final String url, anon;

    private Nube(Context c, String url, String anon) { this.c = c.getApplicationContext(); this.url = url; this.anon = anon; }

    /** null si la app aun no ha pasado la configuracion del servidor. */
    static Nube de(Context c) {
        String u = Almacen.leer(c, URL_CLAVE), a = Almacen.leer(c, ANON_CLAVE);
        return u == null || a == null ? null : new Nube(c, u, a);
    }

    static JSONObject sesion(Context c) {
        String s = Almacen.leer(c, SESION);
        if (s == null) return null;
        try { return new JSONObject(s); } catch (JSONException e) { return null; }
    }

    static String miId(Context c) {
        JSONObject s = sesion(c);
        JSONObject u = s == null ? null : s.optJSONObject("user");
        return u == null ? null : u.optString("id", null);
    }

    // Un solo refresco a la vez dentro de la app (widget, trabajos en segundo plano).
    private static final Object CERROJO = new Object();

    String token(boolean forzar) throws IOException, SinSesion {
        synchronized (CERROJO) {
            JSONObject s = sesion(c);
            if (s == null) throw new SinSesion();
            long ahora = System.currentTimeMillis() / 1000;
            if (!forzar && s.optLong("expires_at", 0) - ahora > 60) return s.optString("access_token");
            String usado = s.optString("refresh_token", "");
            if (usado.isEmpty()) throw new SinSesion();
            Respuesta r = refrescar(usado);
            if (!r.bien()) {
                // Puede que la app lo haya refrescado justo antes: se prueba con el que haya guardado ahora.
                JSONObject otra = sesion(c);
                String nuevo = otra == null ? "" : otra.optString("refresh_token", "");
                if (nuevo.isEmpty() || nuevo.equals(usado)) {
                    if (r.codigo >= 400 && r.codigo < 500) throw new SinSesion();
                    throw new IOException("Refresco fallido " + r.codigo);
                }
                if (otra.optLong("expires_at", 0) - ahora > 60) return otra.optString("access_token");
                r = refrescar(nuevo);
                if (!r.bien()) throw new SinSesion();
            }
            try {
                JSONObject n = new JSONObject(r.cuerpo);
                if (!n.has("expires_at")) n.put("expires_at", ahora + n.optLong("expires_in", 3600));
                Almacen.poner(c, SESION, n.toString());
                return n.optString("access_token");
            } catch (JSONException e) {
                throw new IOException(e);
            }
        }
    }

    private Respuesta refrescar(String refresh) throws IOException {
        JSONObject cuerpo = new JSONObject();
        try { cuerpo.put("refresh_token", refresh); } catch (JSONException ignorada) { }
        return http("POST", url + "/auth/v1/token?grant_type=refresh_token", cuerpo.toString(), null, null);
    }

    /** Peticion a la API REST (ruta como "/rest/v1/tabla?..."). Si el token no vale, se refresca y se repite una vez. */
    Respuesta pedir(String metodo, String ruta, String cuerpo, String prefer) throws IOException, SinSesion {
        Respuesta r = http(metodo, url + ruta, cuerpo, token(false), prefer);
        if (r.codigo == 401) r = http(metodo, url + ruta, cuerpo, token(true), prefer);
        if (r.codigo == 401) throw new SinSesion();
        return r;
    }

    private Respuesta http(String metodo, String direccion, String cuerpo, String token, String prefer) throws IOException {
        HttpURLConnection con = (HttpURLConnection) new URL(direccion).openConnection();
        try {
            con.setConnectTimeout(10000);
            con.setReadTimeout(15000);
            con.setRequestMethod(metodo);
            con.setRequestProperty("apikey", anon);
            con.setRequestProperty("Authorization", "Bearer " + (token != null ? token : anon));
            con.setRequestProperty("Accept", "application/json");
            if (prefer != null) con.setRequestProperty("Prefer", prefer);
            if (cuerpo != null) {
                con.setDoOutput(true);
                con.setRequestProperty("Content-Type", "application/json");
                try (OutputStream o = con.getOutputStream()) { o.write(cuerpo.getBytes(StandardCharsets.UTF_8)); }
            }
            int codigo = con.getResponseCode();
            InputStream in = codigo >= 400 ? con.getErrorStream() : con.getInputStream();
            return new Respuesta(codigo, in == null ? "" : leerTodo(in));
        } finally {
            con.disconnect();
        }
    }

    static String leerTodo(InputStream in) throws IOException {
        try (InputStream i = in) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = i.read(buf)) > 0) b.write(buf, 0, n);
            return b.toString("UTF-8");
        }
    }
}
