package app.omni.grupo;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Actualizaciones sin tienda.
 *
 * Web en caliente: la app descarga el paquete web de la release (web.zip), lo comprueba (sha256), lo descomprime en
 * su carpeta privada y Capacitor lo sirve desde ahi en lugar del que trae el APK. Se aplica al abrir la app o al
 * tocar el aviso. La version nueva queda "a prueba" hasta que la web avisa de que ha arrancado (listo()); si no
 * llega a avisar, se vuelve sola a la anterior y esa version no se vuelve a instalar.
 * Al instalar un APK nuevo se vuelve siempre a la web que trae el APK.
 *
 * APK: se descarga dentro de la app (con progreso) y se abre el instalador del sistema. Si Putedex no tiene permiso
 * para instalar apps, se abre directamente esa pantalla de ajustes.
 */
@CapacitorPlugin(name = "Actualizador")
public class ActualizadorPlugin extends Plugin {

    private static final String PREFS = "Actualizador";
    private static final String CAP_PREFS = "CapWebViewSettings", CAP_RUTA = "serverBasePath";
    private static final long PRUEBA_MS = 20000;
    private static final ExecutorService hilo = Executors.newSingleThreadExecutor();
    private static final Handler principal = new Handler(Looper.getMainLooper());

    // ------------------------------------------------------------------ arranque (antes de crear el puente)

    private static File carpeta(Context c) { return new File(c.getFilesDir(), "web"); }
    private static File carpetaDe(Context c, String version) { return new File(carpeta(c), version); }
    private static long codigoApk(Context c) {
        try {
            PackageInfo p = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return PackageInfoCompat.getLongVersionCode(p);
        } catch (Exception e) { return 0; }
    }
    /** Cambia con cada instalacion del APK (aunque se reinstale la misma version). */
    private static long instalado(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).lastUpdateTime; } catch (Exception e) { return 0; }
    }
    private static String nombreApk(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
    }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }
    private static Set<String> fallidas(SharedPreferences p) { return new HashSet<>(p.getStringSet("fallidas", new HashSet<>())); }

    /** Pone la ruta que servira Capacitor. Se llama en Principal.onCreate, antes de super.onCreate. */
    public static void alArrancar(Context c) {
        SharedPreferences p = prefs(c);
        SharedPreferences.Editor e = p.edit();
        long apk = codigoApk(c), cuando = instalado(c);
        String activa = p.getString("activa", null), lista = p.getString("lista", null);
        // APK nuevo: manda la web que trae el APK.
        if (p.getLong("apk", -1) != apk || p.getLong("instalado", -1) != cuando) {
            borrarTodo(c);
            e.clear().putLong("apk", apk).putLong("instalado", cuando);
            activa = null; lista = null;
        } else if (activa != null && p.getBoolean("probando", false)) {
            // La ultima vez la version nueva no llego a arrancar: vuelta atras.
            Set<String> f = fallidas(p); f.add(activa);
            activa = p.getString("anterior", null);
            e.putStringSet("fallidas", f).putBoolean("probando", false);
        }
        if (activa != null && !carpetaDe(c, activa).isDirectory()) activa = null;
        if (lista != null && carpetaDe(c, lista).isDirectory() && !fallidas(p).contains(lista)) {
            e.putString("anterior", activa).putBoolean("probando", true);
            activa = lista;
        }
        e.remove("lista").putString("activa", activa).apply();
        c.getSharedPreferences(CAP_PREFS, Context.MODE_PRIVATE).edit()
            .putString(CAP_RUTA, activa == null ? "" : carpetaDe(c, activa).getAbsolutePath()).apply();
    }

    /** Despues de cargar: si la version esta a prueba y no avisa a tiempo, se vuelve atras sin cerrar la app. */
    public static void vigilar(Bridge bridge) {
        Context c = bridge.getContext();
        if (!prefs(c).getBoolean("probando", false)) return;
        principal.postDelayed(() -> {
            SharedPreferences p = prefs(c);
            if (!p.getBoolean("probando", false)) return;
            Set<String> f = fallidas(p);
            String mala = p.getString("activa", null), anterior = p.getString("anterior", null);
            if (mala != null) f.add(mala);
            if (anterior != null && !carpetaDe(c, anterior).isDirectory()) anterior = null;
            p.edit().putStringSet("fallidas", f).putBoolean("probando", false).putString("activa", anterior).apply();
            servir(bridge, anterior);
        }, PRUEBA_MS);
    }

    private static void servir(Bridge bridge, String version) {
        Context c = bridge.getContext();
        String ruta = version == null ? "" : carpetaDe(c, version).getAbsolutePath();
        c.getSharedPreferences(CAP_PREFS, Context.MODE_PRIVATE).edit().putString(CAP_RUTA, ruta).apply();
        principal.post(() -> { if (version == null) bridge.setServerAssetPath("public"); else bridge.setServerBasePath(ruta); });
    }

    private static void borrarTodo(Context c) { borrar(carpeta(c)); }
    private static void borrar(File f) {
        File[] hijos = f.listFiles();
        if (hijos != null) for (File h : hijos) borrar(h);
        f.delete();
    }

    // ------------------------------------------------------------------ metodos para la web

    @PluginMethod
    public void estado(PluginCall call) {
        Context c = getContext();
        SharedPreferences p = prefs(c);
        JSObject r = new JSObject();
        r.put("apk", codigoApk(c));
        r.put("apkNombre", nombreApk(c));
        r.put("activa", p.getString("activa", null));
        r.put("lista", p.getString("lista", null));
        r.put("probando", p.getBoolean("probando", false));
        r.put("fallidas", new org.json.JSONArray(fallidas(p)));
        r.put("permisoInstalar", puedeInstalar());
        call.resolve(r);
    }

    /** La web ha arrancado bien: la version activa deja de estar a prueba y se borran las viejas. */
    @PluginMethod
    public void listo(PluginCall call) {
        Context c = getContext();
        SharedPreferences p = prefs(c);
        p.edit().putBoolean("probando", false).remove("anterior").apply();
        // Que conservar se mira en la cola, despues de cualquier descarga pendiente: si se mirase ahora,
        // una version que se esta bajando se borraria nada mas terminar (y el aviso no haria nada).
        hilo.execute(() -> {
            String activa = p.getString("activa", null), lista = p.getString("lista", null);
            File[] hay = carpeta(c).listFiles();
            if (hay != null) for (File f : hay) if (!f.getName().equals(activa) && !f.getName().equals(lista)) borrar(f);
        });
        call.resolve();
    }

    /** Lee un JSON por la red desde el lado nativo (los archivos de las releases no dan permiso CORS). */
    @PluginMethod
    public void leer(PluginCall call) {
        String url = call.getString("url");
        hilo.execute(() -> {
            try {
                HttpURLConnection h = abrir(url);
                if (h.getResponseCode() != 200) { call.resolve(new JSObject().put("estado", h.getResponseCode())); return; }
                try (InputStream in = h.getInputStream()) {
                    byte[] b = in.readAllBytes();
                    call.resolve(new JSObject().put("estado", 200).put("texto", new String(b, "UTF-8")));
                }
            } catch (Exception e) { call.reject("Sin conexión"); }
        });
    }

    @PluginMethod
    public void descargarWeb(PluginCall call) {
        String url = call.getString("url"), version = call.getString("version"), sha = call.getString("sha256", "");
        if (url == null || version == null || !version.matches("[\\w.-]+")) { call.reject("Datos de la versión no válidos"); return; }
        Context c = getContext();
        hilo.execute(() -> {
            File zip = new File(c.getCacheDir(), "web.zip"), destino = carpetaDe(c, version), tmp = new File(carpeta(c), version + ".tmp");
            try {
                if (fallidas(prefs(c)).contains(version)) { call.reject("Esta versión falló al arrancar"); return; }
                bajar(url, zip, null);
                if (!sha.isEmpty() && !sha.equalsIgnoreCase(huella(zip))) throw new Exception("El paquete no coincide (sha256)");
                borrar(tmp);
                descomprimir(zip, tmp);
                if (!new File(tmp, "index.html").isFile()) throw new Exception("Paquete sin index.html");
                borrar(destino);
                if (!tmp.renameTo(destino)) throw new Exception("No se ha podido guardar");
                prefs(c).edit().putString("lista", version).apply();
                call.resolve(new JSObject().put("version", version));
            } catch (Exception e) {
                borrar(tmp);
                call.reject(e.getMessage() == null ? "No se ha podido descargar" : e.getMessage());
            } finally { zip.delete(); }
        });
    }

    /** Cambia ya a la version descargada (recarga la web). */
    @PluginMethod
    public void aplicar(PluginCall call) {
        Context c = getContext();
        SharedPreferences p = prefs(c);
        String lista = p.getString("lista", null);
        if (lista == null || !carpetaDe(c, lista).isDirectory()) {
            p.edit().remove("lista").apply();
            call.reject("La versión nueva no está descargada", "SIN_VERSION");
            return;
        }
        p.edit().putString("anterior", p.getString("activa", null)).putString("activa", lista).remove("lista").putBoolean("probando", true).apply();
        call.resolve();
        servir(getBridge(), lista);
        vigilar(getBridge());
    }

    @PluginMethod
    public void descargarApk(PluginCall call) {
        String url = call.getString("url");
        Context c = getContext();
        hilo.execute(() -> {
            File dir = new File(c.getCacheDir(), "apk"), apk = new File(dir, "putedex.apk"), parte = new File(dir, "putedex.apk.parte");
            try {
                dir.mkdirs();
                bajar(url, parte, (hecho, total) -> {
                    JSObject d = new JSObject();
                    d.put("hecho", hecho);
                    d.put("total", total);
                    notifyListeners("progresoApk", d);
                });
                apk.delete();
                if (!parte.renameTo(apk)) throw new Exception("No se ha podido guardar");
                call.resolve(new JSObject().put("bytes", apk.length()));
            } catch (Exception e) {
                parte.delete();
                call.reject(e.getMessage() == null ? "No se ha podido descargar" : e.getMessage());
            }
        });
    }

    private boolean puedeInstalar() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls();
    }

    /** Abre el instalador con el APK descargado. Si falta el permiso, devuelve { permiso: false } sin abrir nada. */
    @PluginMethod
    public void instalarApk(PluginCall call) {
        Context c = getContext();
        File apk = new File(new File(c.getCacheDir(), "apk"), "putedex.apk");
        if (!apk.isFile()) { call.reject("No hay ningún APK descargado"); return; }
        if (!puedeInstalar()) { call.resolve(new JSObject().put("permiso", false)); return; }
        Uri uri = FileProvider.getUriForFile(c, c.getPackageName() + ".fileprovider", apk);
        Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        Activity a = getActivity();
        try { (a != null ? a : c).startActivity(i); }
        catch (Exception e) { call.reject("No se ha podido abrir el instalador"); return; }
        call.resolve(new JSObject().put("permiso", true));
    }

    /** La pantalla de ajustes "Instalar apps desconocidas" de Putedex. */
    @PluginMethod
    public void abrirPermiso(PluginCall call) {
        Uri app = Uri.parse("package:" + getContext().getPackageName());
        try {
            getContext().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, app).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            // Algun Android sin esa pantalla: los datos de la app, desde donde se llega al permiso.
            try { getContext().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
            catch (Exception x) { call.reject("No se ha podido abrir el ajuste"); return; }
        }
        call.resolve();
    }

    // ------------------------------------------------------------------ red y archivos

    private interface Progreso { void avance(long hecho, long total); }

    private static HttpURLConnection abrir(String url) throws Exception {
        // GitHub redirige los archivos de las releases a otro dominio: se siguen las redirecciones a mano.
        for (int i = 0; i < 6; i++) {
            HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
            h.setInstanceFollowRedirects(false);
            h.setConnectTimeout(15000);
            h.setReadTimeout(30000);
            h.setRequestProperty("User-Agent", "Putedex");
            h.setRequestProperty("Cache-Control", "no-cache");
            int s = h.getResponseCode();
            if (s >= 300 && s < 400 && h.getHeaderField("Location") != null) {
                url = new URL(new URL(url), h.getHeaderField("Location")).toString();
                h.disconnect();
                continue;
            }
            return h;
        }
        throw new Exception("Demasiadas redirecciones");
    }

    private static void bajar(String url, File destino, Progreso p) throws Exception {
        HttpURLConnection h = abrir(url);
        if (h.getResponseCode() != 200) throw new Exception("Error " + h.getResponseCode() + " al descargar");
        long total = h.getContentLengthLong(), hecho = 0, ultimo = 0;
        try (InputStream in = h.getInputStream(); OutputStream out = new FileOutputStream(destino)) {
            byte[] b = new byte[64 * 1024];
            for (int n; (n = in.read(b)) > 0; ) {
                out.write(b, 0, n);
                hecho += n;
                long ahora = System.currentTimeMillis();
                if (p != null && ahora - ultimo > 150) { ultimo = ahora; p.avance(hecho, total); }
            }
        }
        if (p != null) p.avance(hecho, total);
        if (total > 0 && hecho != total) throw new Exception("Descarga incompleta");
    }

    private static String huella(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new java.io.FileInputStream(f)) {
            byte[] b = new byte[64 * 1024];
            for (int n; (n = in.read(b)) > 0; ) md.update(b, 0, n);
        }
        StringBuilder s = new StringBuilder();
        for (byte x : md.digest()) s.append(String.format("%02x", x));
        return s.toString();
    }

    private static void descomprimir(File zip, File destino) throws Exception {
        String base = destino.getCanonicalPath() + File.separator;
        try (ZipInputStream z = new ZipInputStream(new java.io.FileInputStream(zip))) {
            byte[] b = new byte[64 * 1024];
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                File f = new File(destino, e.getName());
                if (!f.getCanonicalPath().startsWith(base)) throw new Exception("Ruta no válida en el paquete");
                if (e.isDirectory()) { f.mkdirs(); continue; }
                f.getParentFile().mkdirs();
                try (OutputStream out = new FileOutputStream(f)) { for (int n; (n = z.read(b)) > 0; ) out.write(b, 0, n); }
            }
        }
    }
}
