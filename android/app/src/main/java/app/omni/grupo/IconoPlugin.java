package app.omni.grupo;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Cambia el icono del lanzador activando uno de los dos alias del manifiesto. */
@CapacitorPlugin(name = "Icono")
public class IconoPlugin extends Plugin {

    private ComponentName alias(boolean claro) {
        return new ComponentName(getContext(), "app.omni.grupo." + (claro ? "IconoClaro" : "MainActivity"));
    }

    private boolean esClaro() {
        return getContext().getPackageManager().getComponentEnabledSetting(alias(true)) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
    }

    private void activar(boolean claro, boolean si) {
        int estado = si ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
        getContext().getPackageManager().setComponentEnabledSetting(alias(claro), estado, PackageManager.DONT_KILL_APP);
    }

    @PluginMethod
    public void leer(PluginCall call) {
        call.resolve(new JSObject().put("claro", esClaro()));
    }

    @PluginMethod
    public void poner(PluginCall call) {
        boolean claro = Boolean.TRUE.equals(call.getBoolean("claro", false));
        // Primero se activa el nuevo: nunca se queda sin ninguno.
        activar(claro, true);
        activar(!claro, false);
        call.resolve(new JSObject().put("claro", esClaro()));
    }
}
