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

/** El permiso de las notificaciones y lo que la app ya ha ensenado (ver Avisos.java y web/js/core/avisos.js). */
@CapacitorPlugin(name = "Avisos", permissions = @Permission(alias = "avisos", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class AvisosPlugin extends Plugin {

    @Override
    public void load() { Avisos.programar(getContext()); }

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

    @PluginMethod
    public void alDia(PluginCall call) {
        // getLong() da null si el numero cabe en un int: se lee del JSON.
        Avisos.alDia(getContext(), call.getData().optLong("ultimo", 0));
        call.resolve();
    }

    @PluginMethod
    public void quitar(PluginCall call) {
        String origen = call.getString("origen");
        if (origen != null) Avisos.quitar(getContext(), origen);
        call.resolve();
    }
}
