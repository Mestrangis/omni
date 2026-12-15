package app.omni.grupo;

import com.getcapacitor.JSArray;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;

/** La app avisa a los widgets de Contadores cuando cambian los datos (sin red para el widget). */
@CapacitorPlugin(name = "Widgets")
public class WidgetsPlugin extends Plugin {

    @PluginMethod
    public void contadores(PluginCall call) {
        JSArray lista = call.getArray("lista");
        if (lista == null) { call.reject("Falta la lista"); return; }
        try {
            Widgets.desdeApp(getContext(), lista);
            call.resolve();
        } catch (JSONException e) {
            call.reject("Lista no valida");
        }
    }
}
