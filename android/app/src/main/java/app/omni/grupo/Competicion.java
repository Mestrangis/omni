package app.omni.grupo;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Competiciones en el widget: el numero es mi cuenta (esta noche o el historico) y la etiqueta dice quien va primero. */
final class Competicion {
    private Competicion() { }

    static boolean es(JSONObject k) { return k != null && "competicion".equals(k.optString("tipo")); }

    /** Pone en cada competicion mi cuenta, si participo y el lider, con el estado que calcula el servidor. */
    static void completar(Nube n, String yo, List<JSONObject> lista) throws IOException, Nube.SinSesion, JSONException {
        List<JSONObject> ks = new ArrayList<>();
        JSONArray ids = new JSONArray();
        for (JSONObject k : lista) if (es(k)) { ks.add(k); ids.put(k.optString("id")); }
        if (ks.isEmpty()) return;
        Nube.Respuesta r = n.pedir("POST", "/rest/v1/rpc/competiciones_estado", new JSONObject().put("ids", ids).toString(), null);
        if (!r.bien()) return;
        JSONObject todo = new JSONObject(r.cuerpo);
        Set<String> lideres = new HashSet<>();
        for (JSONObject k : ks) {
            JSONObject e = todo.optJSONObject(k.optString("id"));
            if (e == null) continue;
            JSONObject act = e.optJSONObject("actual");
            boolean actual = act != null && act.optBoolean("en_curso") && !"ninguno".equals(k.optString("periodo"));
            String campo = actual ? "actual" : "total";
            JSONArray ps = e.optJSONArray("participantes");
            int mia = 0, max = 0;
            boolean participo = false;
            String lider = null;
            for (int i = 0; ps != null && i < ps.length(); i++) {
                JSONObject p = ps.getJSONObject(i);
                String u = p.optString("usuario");
                int v = p.optInt(campo, 0);
                if (u.equals(yo)) { participo = true; mia = v; }
                if (v > max) { max = v; lider = u; }
            }
            k.put("valor", mia).put("participo", participo).put("vista", campo)
                .put("clave", act == null || act.isNull("clave") ? JSONObject.NULL : act.optString("clave"))
                .put("lider_id", lider == null ? JSONObject.NULL : lider).put("lider_valor", max).put("lider_soy_yo", yo.equals(lider));
            if (lider != null) lideres.add(lider);
        }
        if (lideres.isEmpty()) return;
        Nube.Respuesta u = n.pedir("GET", "/rest/v1/usuarios?select=id,nombre&id=in.(" + String.join(",", lideres) + ")", null, null);
        if (!u.bien()) return;
        JSONArray l = new JSONArray(u.cuerpo);
        Map<String, String> nombres = new HashMap<>();
        for (int i = 0; i < l.length(); i++) nombres.put(l.getJSONObject(i).optString("id"), l.getJSONObject(i).optString("nombre"));
        for (JSONObject k : ks) if (!k.isNull("lider_id")) k.put("lider_nombre", nombres.getOrDefault(k.optString("lider_id"), ""));
    }

    /** Tras un +1 desde el widget: sube mi cuenta si cuenta en lo que se ve, y quiza paso a ir primero. */
    static void sumado(JSONObject k, JSONObject entrada) throws JSONException {
        String periodo = entrada.isNull("periodo") ? null : entrada.optString("periodo");
        boolean cuenta = "total".equals(k.optString("vista")) || (periodo != null && periodo.equals(k.optString("clave")));
        if (!cuenta) return;
        int v = k.optInt("valor", 0) + 1;
        k.put("valor", v);
        if (v > k.optInt("lider_valor", 0)) k.put("lider_valor", v).put("lider_soy_yo", true);
    }

    /** Etiqueta pequena del widget: quien va primero. */
    static String etiqueta(JSONObject k, int valor) {
        int lv = k.optInt("lider_valor", 0);
        boolean yoPrimero = k.optBoolean("lider_soy_yo", false);
        String nombre = k.isNull("lider_nombre") ? "" : k.optString("lider_nombre", "");
        if (lv <= 0 && valor <= 0) return "Nadie ha sumado aún";
        if (!k.optBoolean("participo", false)) return "Lidera " + nombre + " · " + lv;
        if (yoPrimero || valor > lv) return "Vas primero";
        if (valor == lv) return "Empatas con " + nombre;
        return "Lidera " + nombre + " · " + lv;
    }
}
