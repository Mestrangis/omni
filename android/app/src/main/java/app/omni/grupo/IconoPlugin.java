package app.omni.grupo;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;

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
        {"trofeo", "IconoTrofeo"}, {"cadena", "IconoCadena"}, {"fuego", "IconoFuego"}, {"cristal", "IconoCristal"},
        {"aero", "IconoAero"}, {"cromo", "IconoCromo"}, {"neon", "IconoNeon"}, {"cubata", "IconoCubata"},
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

    private SharedPreferences ajustes() {
        return getContext().getSharedPreferences("icono", Context.MODE_PRIVATE);
    }

    private int indice(String nombre) {
        for (int i = 0; i < ALIAS.length; i++) if (ALIAS[i][0].equals(nombre)) return i;
        return -1;
    }

    /** Deja activo solo el elegido. Si ya es el unico, no toca nada: cada cambio hace que el lanzador se repinte. */
    private void dejarSolo(int elegido) {
        PackageManager pm = getContext().getPackageManager();
        int si = PackageManager.COMPONENT_ENABLED_STATE_ENABLED, no = PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
        List<Integer> sobran = new ArrayList<>();
        for (int i = 0; i < ALIAS.length; i++) if (i != elegido && activo(i)) sobran.add(i);
        if (Build.VERSION.SDK_INT >= 33) {
            // Todo en un solo cambio: el lanzador nunca llega a ver dos iconos, ni ninguno.
            List<PackageManager.ComponentEnabledSetting> l = new ArrayList<>();
            if (!activo(elegido)) l.add(new PackageManager.ComponentEnabledSetting(componente(ALIAS[elegido][1]), si, PackageManager.DONT_KILL_APP));
            for (int i : sobran) l.add(new PackageManager.ComponentEnabledSetting(componente(ALIAS[i][1]), no, PackageManager.DONT_KILL_APP));
            if (!l.isEmpty()) pm.setComponentEnabledSettings(l);
            return;
        }
        // Primero se activa el nuevo: nunca se queda sin ninguno.
        if (!activo(elegido)) pm.setComponentEnabledSetting(componente(ALIAS[elegido][1]), si, PackageManager.DONT_KILL_APP);
        for (int i : sobran) pm.setComponentEnabledSetting(componente(ALIAS[i][1]), no, PackageManager.DONT_KILL_APP);
    }

    /** Si un cambio se quedo a medias (el movil se apago justo entonces) habria dos iconos: al abrir se deja el elegido. */
    @Override
    public void load() {
        int activos = 0;
        for (int i = 0; i < ALIAS.length; i++) if (activo(i)) activos++;
        if (activos < 2) return;
        int i = indice(ajustes().getString("elegido", ""));
        dejarSolo(i >= 0 ? i : indice(actual()));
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
        int elegido = indice(nombre);
        if (elegido < 0) {
            call.reject("Icono desconocido");
            return;
        }
        ajustes().edit().putString("elegido", nombre).commit();
        dejarSolo(elegido);
        call.resolve(respuesta());
    }
}
