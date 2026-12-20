package app.omni.grupo;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Notificaciones: el permiso, darse de alta y de baja en OneSignal y abrir lo que se toca (ver Avisos.java y web/js/core/push.js). */
@CapacitorPlugin(name = "Avisos", permissions = @Permission(alias = "avisos", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class AvisosPlugin extends Plugin {

    @Override
    public void load() {
        Avisos.preparar(getContext());
        // Se guarda hasta que la web escuche: al tocar un aviso con la app cerrada, llega antes que ella.
        Avisos.alTocar = (ruta) -> notifyListeners("toque", new JSObject().put("ruta", ruta), true);
        new Thread(() -> Avisos.arrancar(getContext(), null)).start();
    }

    @Override
    protected void handleOnDestroy() { Avisos.alTocar = null; }

    private JSObject respuesta() {
        JSObject r = new JSObject();
        if (Avisos.permitidos(getContext())) return r.put("permiso", "si");
        PermissionState e = Build.VERSION.SDK_INT >= 33 ? getPermissionState("avisos") : PermissionState.DENIED;
        return r.put("permiso", e == PermissionState.PROMPT || e == PermissionState.PROMPT_WITH_RATIONALE ? "preguntar" : "no");
    }

    @PluginMethod
    public void estado(PluginCall call) { call.resolve(respuesta()); }

    @PluginMethod
    public void pedir(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && !Avisos.permitidos(getContext())) requestPermissionForAlias("avisos", call, "pedido");
        else call.resolve(respuesta());
    }

    @PermissionCallback
    private void pedido(PluginCall call) { call.resolve(respuesta()); }

    @PluginMethod
    public void ajustes(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName()));
        call.resolve();
    }

    /** Da de alta este movil y devuelve su id, que la web registra en el servidor con la sesion de quien la usa. */
    @PluginMethod
    public void activar(PluginCall call) {
        String app = call.getString("app");
        if (app == null || !app.matches("[0-9a-f-]{36}")) { call.reject("Falta el id de la app"); return; }
        new Thread(() -> {
            String id = Avisos.activar(getContext(), app);
            if (id == null) call.reject("No se ha podido conectar con el servicio de notificaciones. Prueba otra vez.");
            else call.resolve(new JSObject().put("dispositivo", id));
        }).start();
    }

    @PluginMethod
    public void desactivar(PluginCall call) {
        new Thread(() -> { Avisos.desactivar(getContext()); call.resolve(); }).start();
    }

    /** En que pantalla esta: un aviso de lo que ya se esta viendo no se ensena. */
    @PluginMethod
    public void viendo(PluginCall call) { Avisos.viendo = call.getString("ruta", ""); call.resolve(); }

    @PluginMethod
    public void quitar(PluginCall call) {
        String origen = call.getString("origen");
        if (origen != null) new Thread(() -> Avisos.quitar(getContext(), origen)).start();
        call.resolve();
    }
}
