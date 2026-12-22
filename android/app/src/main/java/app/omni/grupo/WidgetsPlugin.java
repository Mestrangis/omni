package app.omni.grupo;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Lo que la app les dice a los widgets, y lo que les pregunta. */
@CapacitorPlugin(name = "Widgets")
public class WidgetsPlugin extends Plugin {

    private Context app() { return getContext().getApplicationContext(); }

    /** Han cambiado los contadores. */
    @PluginMethod
    public void contadores(PluginCall call) {
        JSArray lista = call.getArray("lista");
        if (lista == null) { call.reject("Falta la lista"); return; }
        Context c = app();
        Widgets.HILO.execute(() -> Widgets.desdeApp(c, lista));
        call.resolve();
    }

    /** Ha cambiado otra cosa que se ve en ellos (cartas favoritas...). */
    @PluginMethod
    public void refrescar(PluginCall call) {
        if (Widgets.hay(app())) Trabajos.refrescar(app(), 1500);
        call.resolve();
    }

    /** Los +1 de la app que aun no ha confirmado el servidor: si se cierra, se mandan desde aqui al haber conexion. */
    @PluginMethod
    public void pendientes(PluginCall call) {
        JSArray lista = call.getArray("lista");
        if (lista == null) { call.reject("Falta la lista"); return; }
        try { Cola.deLaApp(app(), lista); } catch (JSONException e) { call.reject("Lista no valida"); return; }
        if (lista.length() > 0) Trabajos.enviar(app(), 20000);
        call.resolve();
    }

    /** Los +1 de los widgets que han pasado mas de 48 horas sin conexion. */
    @PluginMethod
    public void caducadas(PluginCall call) {
        JSObject r = new JSObject();
        r.put("lista", Cola.recoger(app()));
        call.resolve(r);
    }

    /** Los que hay puestos, para volver a su configuracion desde la app. */
    @PluginMethod
    public void colocados(PluginCall call) {
        JSONArray l = new JSONArray();
        Datos d = Datos.de(app());
        try {
            for (int id : Widgets.ids(app(), null)) {
                JSONObject k = d == null ? null : d.contador(Widgets.conf(app(), id).optString("contador"));
                l.put(new JSONObject().put("id", id).put("tipo", Widgets.tipo(app(), id)).put("detalle", k == null ? "" : k.optString("titulo")));
            }
        } catch (JSONException ignorada) { }
        JSObject r = new JSObject();
        r.put("lista", l);
        AppWidgetManager m = AppWidgetManager.getInstance(app());
        r.put("anadir", m != null && m.isRequestPinAppWidgetSupported());
        call.resolve(r);
    }

    @PluginMethod
    public void configurar(PluginCall call) {
        Integer id = call.getInt("id");
        if (id == null || Widgets.tipo(app(), id) == null) { call.reject("Ese widget ya no está."); return; }
        getActivity().startActivity(ConfigurarWidget.intencion(getContext(), id));
        call.resolve();
    }

    @PluginMethod
    public void anadir(PluginCall call) {
        Class<?> k = Widgets.clase(call.getString("tipo", ""));
        AppWidgetManager m = AppWidgetManager.getInstance(app());
        if (k == null || m == null || !m.isRequestPinAppWidgetSupported() || !m.requestPinAppWidget(new ComponentName(app(), k), null, null)) { call.reject("Tu pantalla de inicio no deja añadirlo desde aquí."); return; }
        call.resolve();
    }
}
