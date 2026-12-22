package app.omni.grupo;

import android.content.Context;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Lo ultimo que dijo el servidor (widgets_datos): contadores, competiciones, cartas, enlaces y personas. Queda guardado en
 * un archivo privado de la app, y es lo que se pinta cuando no hay conexion.
 */
final class Datos {
    private static final String ARCHIVO = "widgets-datos.json";
    private static Datos memoria;

    final JSONObject todo;
    private final Map<String, JSONObject> contadores = new HashMap<>(), cartas = new HashMap<>();

    private Datos(JSONObject todo) {
        this.todo = todo;
        indexar(todo.optJSONArray("contadores"), contadores);
        indexar(todo.optJSONArray("cartas"), cartas);
    }
    private static void indexar(JSONArray l, Map<String, JSONObject> m) {
        for (int i = 0; l != null && i < l.length(); i++) { JSONObject o = l.optJSONObject(i); if (o != null) m.put(o.optString("id"), o); }
    }

    /** null si aun no se ha pedido nunca con esta cuenta. */
    static synchronized Datos de(Context c) {
        String yo = Nube.miId(c);
        if (yo == null) return null;
        if (memoria == null) {
            try { memoria = new Datos(new JSONObject(new String(Files.readAllBytes(archivo(c).toPath()), StandardCharsets.UTF_8))); }
            catch (IOException | JSONException | RuntimeException e) { return null; }
        }
        return yo.equals(memoria.todo.optString("yo")) ? memoria : null;
    }
    private static File archivo(Context c) { return new File(c.getFilesDir(), ARCHIVO); }

    static synchronized void guardar(Context c, JSONObject todo) {
        memoria = new Datos(todo);
        File f = archivo(c), t = new File(f.getPath() + ".tmp");
        try {
            Files.write(t.toPath(), todo.toString().getBytes(StandardCharsets.UTF_8));
            if (!t.renameTo(f)) t.delete();
        } catch (IOException e) { t.delete(); }
    }
    static synchronized void borrar(Context c) { memoria = null; archivo(c).delete(); }

    String yo() { return todo.optString("yo"); }
    long ultima() { return todo.optLong("ultima", 0); }
    JSONObject contador(String id) { return contadores.get(id); }
    JSONObject carta(String id) { return cartas.get(id); }
    JSONObject persona(String id) { JSONObject p = todo.optJSONObject("personas"); return p == null || id == null ? null : p.optJSONObject(id); }
    String nombre(String id) { JSONObject p = persona(id); return p == null ? "Alguien que ya no está" : p.optString("nombre"); }
    boolean hayCartas() { return todo.optJSONArray("cartas") != null; }
    List<JSONObject> cartas() { return lista("cartas"); }
    List<JSONObject> enlaces() { return lista("enlaces"); }
    private List<JSONObject> lista(String k) {
        List<JSONObject> l = new ArrayList<>();
        JSONArray a = todo.optJSONArray(k);
        for (int i = 0; a != null && i < a.length(); i++) if (a.optJSONObject(i) != null) l.add(a.optJSONObject(i));
        return l;
    }
    /** Los contadores como en la app: los que aun no he colocado, arriba; despues, en mi orden. */
    List<JSONObject> contadores() {
        List<JSONObject> l = lista("contadores");
        l.removeIf((k) -> k.optBoolean("archivado"));
        JSONArray o = todo.optJSONArray("orden");
        Map<String, Integer> sitio = new HashMap<>();
        for (int i = 0; o != null && i < o.length(); i++) sitio.put(o.optString(i), i);
        l.sort((a, b) -> Integer.compare(sitio.getOrDefault(a.optString("id"), -1), sitio.getOrDefault(b.optString("id"), -1)));
        return l;
    }

    static String cadena(JSONObject o, String k) { return o == null || o.isNull(k) ? null : o.optString(k); }
    static long instante(String iso) {
        if (iso == null || iso.isEmpty()) return 0;
        try { return OffsetDateTime.parse(iso.replace(' ', 'T')).toInstant().toEpochMilli(); } catch (RuntimeException e) { return 0; }
    }

    // --- Imagenes ------------------------------------------------------------------------------

    static String huella(String s) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-1").digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder b = new StringBuilder();
            for (byte x : h) b.append(String.format("%02x", x));
            return b.toString();
        } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
    static File carpeta(Context c) {
        File d = new File(c.getFilesDir(), "widget-img");
        if (!d.exists()) d.mkdirs();
        return d;
    }
    static File imagen(Context c, String url, int ancho) { return new File(carpeta(c), huella(url + "|" + ancho) + ".img"); }

    /** Si ya la tiene, no la vuelve a pedir. Apunta su nombre en "usadas". Devuelve si ha bajado algo. */
    static boolean bajar(Context c, String url, int ancho, Set<String> usadas) throws IOException {
        if (url == null || !url.startsWith("https://res.cloudinary.com/")) return false;
        File f = imagen(c, url, ancho);
        usadas.add(f.getName());
        if (f.exists()) return false;
        HttpURLConnection con = (HttpURLConnection) new URL(url.replace("/upload/", "/upload/f_webp,q_auto,c_limit,w_" + ancho + "/")).openConnection();
        con.setConnectTimeout(10000);
        con.setReadTimeout(20000);
        try {
            if (con.getResponseCode() != 200) return false;
            File tmp = File.createTempFile("baja", ".tmp", carpeta(c));
            try (InputStream in = con.getInputStream(); OutputStream out = new FileOutputStream(tmp)) {
                byte[] buf = new byte[16384];
                int r;
                while ((r = in.read(buf)) > 0) out.write(buf, 0, r);
            } catch (IOException e) { tmp.delete(); throw e; }
            if (tmp.renameTo(f)) return true;
            tmp.delete();
            return false;
        } finally { con.disconnect(); }
    }
    static void limpiar(Context c, Set<String> usadas) {
        File[] l = carpeta(c).listFiles();
        for (int i = 0; l != null && i < l.length; i++) if (!usadas.contains(l[i].getName())) l[i].delete();
    }
}
