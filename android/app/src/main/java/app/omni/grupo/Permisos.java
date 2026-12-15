package app.omni.grupo;

import java.io.IOException;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Quien puede sumar en un contador: la misma regla que puedeSumar() en web/js/tools/contadores/datos.js. */
final class Permisos {
    private final boolean admin;
    private final Map<String, String> miembro; // contador -> permiso
    private final Set<String> compito; // competiciones en las que participo

    private Permisos(boolean admin, Map<String, String> miembro, Set<String> compito) { this.admin = admin; this.miembro = miembro; this.compito = compito; }

    static Permisos traer(Nube n, String yo) throws IOException, Nube.SinSesion, JSONException {
        Nube.Respuesta u = n.pedir("GET", "/rest/v1/usuarios?select=es_admin&id=eq." + yo, null, null);
        JSONArray lu = u.bien() ? new JSONArray(u.cuerpo) : new JSONArray();
        boolean admin = lu.length() > 0 && lu.getJSONObject(0).optBoolean("es_admin", false);
        Nube.Respuesta m = n.pedir("GET", "/rest/v1/contador_miembros?select=contador_id,permiso&usuario_id=eq." + yo, null, null);
        JSONArray lm = m.bien() ? new JSONArray(m.cuerpo) : new JSONArray();
        Map<String, String> mapa = new HashMap<>();
        for (int i = 0; i < lm.length(); i++) mapa.put(lm.getJSONObject(i).optString("contador_id"), lm.getJSONObject(i).optString("permiso"));
        Nube.Respuesta p = n.pedir("GET", "/rest/v1/contador_participantes?select=contador_id&usuario_id=eq." + yo, null, null);
        JSONArray lp = p.bien() ? new JSONArray(p.cuerpo) : new JSONArray();
        Set<String> compito = new HashSet<>();
        for (int i = 0; i < lp.length(); i++) compito.add(lp.getJSONObject(i).optString("contador_id"));
        return new Permisos(admin, mapa, compito);
    }

    boolean puedeSumar(JSONObject k, String yo) {
        // En una competicion, cada uno solo se suma a si mismo: hace falta participar.
        if (Competicion.es(k)) return compito.contains(k.optString("id"));
        boolean sinCreador = k.isNull("creador");
        String creador = sinCreador ? "" : k.optString("creador");
        if (yo.equals(creador) || (sinCreador && admin)) return true;
        String vis = k.optString("visibilidad");
        if ("grupo".equals(vis)) return "sumar".equals(k.optString("grupo_permiso"));
        return "personas".equals(vis) && "sumar".equals(miembro.get(k.optString("id")));
    }
}
