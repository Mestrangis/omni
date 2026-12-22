package app.omni.grupo;

import android.content.Context;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** La tabla de una competicion tal y como toca verla ahora: esta noche, el resultado de la ultima o el historico. */
final class Competicion {
    static final class Fila {
        String usuario, nombre, foto, color;
        int n, puesto; // puesto 0: aun no ha sumado
        long unido;
        boolean yo;
    }

    /** De mayor a menor, solo quien ha sumado. Con empate comparten puesto y el siguiente se salta (1, 1, 3). */
    final List<Fila> filas = new ArrayList<>();
    Fila mia;          // null si no participo
    boolean enCurso;   // la noche no ha terminado
    boolean suma;      // un +1 de ahora cambia lo que se ve
    String cuando;

    static boolean es(JSONObject k) { return k != null && "competicion".equals(k.optString("tipo")); }

    /** resultado: acabada la noche, se queda como termino; si no, se pasa al historico (como en la app). */
    static Competicion de(Context c, Datos d, JSONObject k, boolean resultado) {
        Competicion t = new Competicion();
        JSONObject a = k.optJSONObject("actual");
        long ahora = System.currentTimeMillis(), dia = 86400000L, desde = 0, hasta = 0;
        boolean pasada = false, porDia = "dia".equals(k.optString("periodo"));
        if (a != null) {
            desde = Datos.instante(a.optString("desde"));
            hasta = Datos.instante(a.optString("hasta"));
            long pasan = Math.max(0, (ahora - desde) / dia);
            if (pasan > 0) { desde += pasan * dia; hasta += pasan * dia; pasada = true; } // ha empezado otra y aun no hay datos nuevos
            t.enCurso = ahora < hasta;
        }
        boolean actual = a != null && (t.enCurso || resultado);
        t.suma = t.enCurso || !actual;
        t.cuando = !actual ? "Histórico" : t.enCurso ? (porDia ? "Hoy" : "Esta noche") : porDia ? "Ayer" : "Anoche";
        String yo = d.yo();
        JSONArray ps = k.optJSONArray("participantes");
        for (int i = 0; ps != null && i < ps.length(); i++) {
            JSONObject p = ps.optJSONObject(i), u = d.persona(p.optString("usuario"));
            Fila f = new Fila();
            f.usuario = p.optString("usuario");
            f.nombre = d.nombre(f.usuario);
            f.foto = Datos.cadena(u, "foto");
            f.color = u == null ? null : Datos.cadena(u, "color");
            f.n = actual ? (pasada ? 0 : p.optInt("actual")) : p.optInt("total");
            f.unido = Datos.instante(p.optString("unido_en"));
            f.yo = f.usuario.equals(yo);
            if (f.yo) { f.n = Math.max(0, f.n + Cola.pendientes(c, k.optString("id"), actual ? desde : 0, actual ? hasta : 0)); t.mia = f; }
            if (f.n > 0) t.filas.add(f);
        }
        t.filas.sort((x, y) -> x.n != y.n ? Integer.compare(y.n, x.n) : Long.compare(x.unido, y.unido));
        for (int i = 0; i < t.filas.size(); i++) t.filas.get(i).puesto = i > 0 && t.filas.get(i).n == t.filas.get(i - 1).n ? t.filas.get(i - 1).puesto : i + 1;
        return t;
    }

    /** Quien manda, en una linea. */
    String resumen() {
        if (filas.isEmpty()) return enCurso ? "Nadie ha sumado aún" : "Sin anotaciones";
        List<Fila> primeros = new ArrayList<>();
        for (Fila f : filas) if (f.puesto == 1) primeros.add(f);
        Fila p = primeros.get(0);
        boolean yo = mia != null && mia.puesto == 1;
        if (primeros.size() > 1) return yo ? "Empatas en el primer puesto" : "Empate a " + p.n + " en cabeza";
        return yo ? (enCurso || "Histórico".equals(cuando) ? "Vas primero" : "Ganaste") : (enCurso || "Histórico".equals(cuando) ? "Primero, " : "Ganó ") + p.nombre + " con " + p.n;
    }
}
