package app.omni.grupo;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.IOException;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Al anadir un widget: elegir uno de mis contadores (los que puedo ver). */
public class ConfigurarWidget extends Activity {
    private int widget = AppWidgetManager.INVALID_APPWIDGET_ID;
    private LinearLayout lista;
    private TextView estado;
    private final ExecutorService hilo = Executors.newSingleThreadExecutor();
    private boolean ocupado = false;

    private int dp(float v) { return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics())); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        setResult(RESULT_CANCELED);
        Bundle extras = getIntent().getExtras();
        if (extras != null) widget = extras.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (widget == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return; }

        getWindow().setStatusBarColor(0xFF0A0A0B);
        getWindow().setNavigationBarColor(0xFF0A0A0B);
        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setBackgroundColor(0xFF0A0A0B);
        raiz.setPadding(dp(20), dp(28), dp(20), dp(12));
        raiz.setFitsSystemWindows(true);

        TextView titulo = new TextView(this);
        titulo.setText("Elige un contador");
        titulo.setTextColor(0xFFF5F2EA);
        titulo.setTextSize(26);
        titulo.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        raiz.addView(titulo);

        estado = new TextView(this);
        estado.setTextColor(0xFFA0A0A6);
        estado.setTextSize(14);
        estado.setPadding(0, dp(6), 0, dp(14));
        estado.setText("Cargando tus contadores…");
        raiz.addView(estado);

        ScrollView sv = new ScrollView(this);
        lista = new LinearLayout(this);
        lista.setOrientation(LinearLayout.VERTICAL);
        sv.addView(lista);
        raiz.addView(sv, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(raiz);
        cargar();
    }

    private void cargar() {
        hilo.execute(() -> {
            Nube n = Nube.de(this);
            if (n == null || Nube.sesion(this) == null) { mostrar(null, "Abre Putedex y entra con tu nombre y código. Después vuelve a añadir el widget."); return; }
            try {
                Nube.Respuesta r = n.pedir("GET", "/rest/v1/contadores?select=*&archivado=eq.false&order=creado_en.desc", null, null);
                if (!r.bien()) { mostrar(null, "No se han podido cargar los contadores. Prueba otra vez."); return; }
                JSONArray l = new JSONArray(r.cuerpo);
                mostrar(l, l.length() == 0 ? "Aún no ves ningún contador. Crea uno en Putedex." : "Se verá en la pantalla de inicio. Puedes poner varios widgets con contadores distintos.");
            } catch (IOException e) {
                mostrar(null, "No hay conexión. Prueba otra vez cuando la tengas.");
            } catch (Nube.SinSesion e) {
                mostrar(null, "La sesión ha caducado. Abre Putedex para volver a entrar.");
            } catch (JSONException e) {
                mostrar(null, "No se han podido leer los contadores.");
            }
        });
    }

    private static final String[] TIPOS = { "contador", "Contador", "tiempo", "Tiempo desde", "cuenta", "Cuenta atrás", "competicion", "Competición" };

    private void mostrar(JSONArray l, String texto) {
        runOnUiThread(() -> {
            if (isFinishing()) return;
            estado.setText(texto);
            lista.removeAllViews();
            if (l == null) return;
            for (int i = 0; i < l.length(); i++) {
                JSONObject k = l.optJSONObject(i);
                if (k != null) lista.addView(fila(k));
            }
        });
    }

    private View fila(JSONObject k) {
        LinearLayout f = new LinearLayout(this);
        f.setOrientation(LinearLayout.VERTICAL);
        f.setPadding(dp(16), dp(14), dp(16), dp(14));
        GradientDrawable fondo = new GradientDrawable();
        fondo.setColor(Pintor.color(k.optString("color_fondo"), 0xFF2A2A2E));
        fondo.setCornerRadius(dp(16));
        f.setBackground(fondo);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.bottomMargin = dp(10);
        f.setLayoutParams(lp);

        String letra = k.optString("tipografia", "cartel");
        TextView t = new TextView(this);
        String titulo = k.optString("titulo");
        t.setText(Pintor.mayusculas(letra) ? titulo.toUpperCase(new Locale("es", "ES")) : titulo);
        t.setTypeface(Pintor.letra(this, letra));
        t.setTextSize(22);
        t.setTextColor(Pintor.color(k.optString("color_numero"), Color.WHITE));
        t.setMaxLines(2);
        t.setEllipsize(TextUtils.TruncateAt.END);
        f.addView(t);

        TextView sub = new TextView(this);
        String tipo = k.optString("tipo");
        String nombreTipo = tipo;
        for (int i = 0; i < TIPOS.length; i += 2) if (TIPOS[i].equals(tipo)) nombreTipo = TIPOS[i + 1];
        String[] cif = Pintor.cifras(k, k.optInt("valor"), System.currentTimeMillis());
        sub.setText(nombreTipo + " · " + cif[0] + (cif[1].isEmpty() ? "" : " " + cif[1]));
        sub.setTextColor(0xCCF5F2EA);
        sub.setTextSize(13);
        sub.setPadding(0, dp(4), 0, 0);
        f.addView(sub);

        f.setGravity(Gravity.CENTER_VERTICAL);
        f.setClickable(true);
        f.setFocusable(true);
        f.setContentDescription(titulo + ", " + nombreTipo);
        f.setOnClickListener(v -> elegir(k));
        return f;
    }

    private void elegir(JSONObject k) {
        if (ocupado) return;
        ocupado = true;
        estado.setText("Preparando el widget…");
        hilo.execute(() -> {
            boolean puede = false;
            Nube n = Nube.de(this);
            String yo = Nube.miId(this);
            try {
                if (n != null && yo != null) {
                    puede = Permisos.traer(n, yo).puedeSumar(k, yo);
                    Competicion.completar(n, yo, java.util.Collections.singletonList(k));
                }
            } catch (IOException | Nube.SinSesion | JSONException ignorada) { }
            Widgets.asignar(this, widget, k, puede);
            try { Widgets.bajarImagen(this, k); } catch (IOException ignorada) { }
            Widgets.prefs(this).edit().putLong("ultima", System.currentTimeMillis()).apply();
            Widgets.pintar(this, widget);
            Trabajos.periodico(this);
            runOnUiThread(() -> {
                setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widget));
                finish();
            });
        });
    }

    @Override
    protected void onDestroy() {
        hilo.shutdown();
        super.onDestroy();
    }
}
