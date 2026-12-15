package app.omni.grupo;

import android.content.ComponentName;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Cambia el icono del lanzador activando uno de los alias del manifiesto y desactivando los demas.
 * Los nombres son los de web/js/core/iconos-app.js (scripts/iconos.mjs genera los dos lados).
 */
@CapacitorPlugin(name = "Icono")
public class IconoPlugin extends Plugin {

    private static final String[][] ALIAS = {
        {"oscuro", "MainActivity"}, {"claro", "IconoClaro"}, {"tapete", "IconoTapete"}, {"boleto", "IconoBoleto"},
        {"cartel", "IconoCartel"}, {"nacar", "IconoNacar"}, {"dorado", "IconoDorado"}, {"atardecer", "IconoAtardecer"},
        {"noche", "IconoNoche"}, {"cobalto", "IconoCobalto"},
    };

    private ComponentName componente(String alias) {
        return new ComponentName(getContext(), "app.omni.grupo." + alias);
    }

    private boolean activo(int i) {
        int estado = getContext().getPackageManager().getComponentEnabledSetting(componente(ALIAS[i][1]));
        // El oscuro esta activo por defecto en el manifiesto; los demas, no.
        return estado == PackageManager.COMPONENT_ENABLED_STATE_ENABLED || (i == 0 && estado == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT);
    }

    private String actual() {
        for (int i = 0; i < ALIAS.length; i++) if (activo(i)) return ALIAS[i][0];
        return "oscuro";
    }

    private JSObject respuesta() {
        String n = actual();
        return new JSObject().put("nombre", n).put("claro", "claro".equals(n));
    }

    @PluginMethod
    public void leer(PluginCall call) {
        call.resolve(respuesta());
    }

    @PluginMethod
    public void poner(PluginCall call) {
        String nombre = call.getString("nombre");
        if (nombre == null) nombre = Boolean.TRUE.equals(call.getBoolean("claro", false)) ? "claro" : "oscuro";
        int elegido = -1;
        for (int i = 0; i < ALIAS.length; i++) if (ALIAS[i][0].equals(nombre)) elegido = i;
        if (elegido < 0) {
            call.reject("Icono desconocido");
            return;
        }
        PackageManager pm = getContext().getPackageManager();
        // Primero se activa el nuevo: nunca se queda sin ninguno.
        pm.setComponentEnabledSetting(componente(ALIAS[elegido][1]), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        for (int i = 0; i < ALIAS.length; i++) {
            if (i != elegido && activo(i)) {
                pm.setComponentEnabledSetting(componente(ALIAS[i][1]), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
            }
        }
        call.resolve(respuesta());
    }
}
