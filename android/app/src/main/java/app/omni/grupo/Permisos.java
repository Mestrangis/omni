package app.omni.grupo;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Quien puede sumar en un contador: la misma regla que puedeSumar() en web/js/tools/contadores/datos.js. */
final class Permisos {
    private final boolean admin;
    private final Map<String, String> miembro; // contador -> permiso

    private Permisos(boolean admin, Map<String, String> miembro) { this.admin = admin; this.miembro = miembro; }

    static Permisos traer(Nube n, String yo) throws IOException, Nube.SinSesion, JSONException {
        Nube.Respuesta u = n.pedir("GET", "/rest/v1/usuarios?select=es_admin&id=eq." + yo, null, null);
        JSONArray lu = u.bien() ? new JSONArray(u.cuerpo) : new JSONArray();
        boolean admin = lu.length() > 0 && lu.getJSONObject(0).optBoolean("es_admin", false);
        Nube.Respuesta m = n.pedir("GET", "/rest/v1/contador_miembros?select=contador_id,permiso&usuario_id=eq." + yo, null, null);
        JSONArray lm = m.bien() ? new JSONArray(m.cuerpo) : new JSONArray();
        Map<String, String> mapa = new HashMap<>();
        for (int i = 0; i < lm.length(); i++) mapa.put(lm.getJSONObject(i).optString("contador_id"), lm.getJSONObject(i).optString("permiso"));
        return new Permisos(admin, mapa);
    }

    boolean puedeSumar(JSONObject k, String yo) {
        boolean sinCreador = k.isNull("creador");
        String creador = sinCreador ? "" : k.optString("creador");
        if (yo.equals(creador) || (sinCreador && admin)) return true;
        String vis = k.optString("visibilidad");
        if ("grupo".equals(vis)) return "sumar".equals(k.optString("grupo_permiso"));
        return "personas".equals(vis) && "sumar".equals(miembro.get(k.optString("id")));
    }
}
