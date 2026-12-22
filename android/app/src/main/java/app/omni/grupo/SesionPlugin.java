package app.omni.grupo;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Almacen de la sesion de supabase-js en el lado nativo (cifrado), para que el widget use la misma sesion
 * que la app y ninguno de los dos se quede con un token ya rotado.
 */
@CapacitorPlugin(name = "Sesion")
public class SesionPlugin extends Plugin {

    // Solo claves de la sesion de Supabase y la configuracion del servidor.
    private static boolean permitida(String k) {
        return k != null && (k.startsWith(Nube.SESION) || k.equals(Nube.URL_CLAVE) || k.equals(Nube.ANON_CLAVE));
    }

    @PluginMethod
    public void leer(PluginCall call) {
        String k = call.getString("clave");
        if (!permitida(k)) { call.reject("Clave no permitida"); return; }
        JSObject r = new JSObject();
        r.put("valor", Almacen.leer(getContext(), k));
        call.resolve(r);
    }

    @PluginMethod
    public void poner(PluginCall call) {
        String k = call.getString("clave");
        if (!permitida(k)) { call.reject("Clave no permitida"); return; }
        String v = call.getString("valor");
        String antes = Almacen.leer(getContext(), k);
        Almacen.poner(getContext(), k, v);
        if (Nube.SESION.equals(k) && v == null) new Thread(() -> Avisos.desactivar(getContext())).start(); // al cerrar sesion
        // Al entrar o salir, los widgets se repintan (con datos o con el aviso de entrar).
        if (Nube.SESION.equals(k) && (antes == null) != (v == null)) {
            android.content.Context c = getContext().getApplicationContext();
            if (v == null) Datos.borrar(c); else if (Widgets.hay(c)) Trabajos.refrescar(c, 0);
            Widgets.HILO.execute(() -> Widgets.pintarTodos(c));
        }
        call.resolve();
    }

    @PluginMethod
    public void configurar(PluginCall call) {
        String url = call.getString("url"), anon = call.getString("anon");
        if (url == null || anon == null || !url.startsWith("https://")) { call.reject("Configuracion no valida"); return; }
        Almacen.poner(getContext(), Nube.URL_CLAVE, url);
        Almacen.poner(getContext(), Nube.ANON_CLAVE, anon);
        call.resolve();
    }
}
