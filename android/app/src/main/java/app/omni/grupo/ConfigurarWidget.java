package app.omni.grupo;

import android.app.Activity;
import android.app.AlertDialog;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.RectF;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsetsController;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** La configuracion de los cuatro widgets, al ponerlos y cuando se quiera volver a ella. */
public class ConfigurarWidget extends Activity {
    private static final int MP = ViewGroup.LayoutParams.MATCH_PARENT, WC = ViewGroup.LayoutParams.WRAP_CONTENT;
    private static final String[] TIPOS = { "contador", "Contador", "tiempo", "Tiempo desde", "cuenta", "Cuenta atrás", "competicion", "Competición" };
    private static final String[] TEMAS = { "cubatas", "Cubatas", "humo", "Humo", "futbol", "Fútbol", "tiempo", "Tiempo sin", "gilipolleces", "Gilipolleces", "discoteca", "Discoteca", "fuego", "Fuego", "bote", "Bote", "resaca", "Resaca" };

    private final ExecutorService hilo = Executors.newSingleThreadExecutor();
    private int widget = AppWidgetManager.INVALID_APPWIDGET_ID;
    private String tipo;
    private JSONObject conf;
    private boolean oscuro, habia, cargado;
    private int fondo, caja, tinta, suave, raya;
    private LinearLayout cuerpo;
    private ImageView previa;
    private TextView listo;
    private String fallo;

    static Intent intencion(Context c, int widget) {
        return new Intent(c, ConfigurarWidget.class).setAction(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widget).setData(Uri.parse("putedex-widget://" + widget));
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        setResult(RESULT_CANCELED);
        widget = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        tipo = Widgets.tipo(this, widget);
        if (tipo == null) { finish(); return; }
        conf = Widgets.conf(this, widget);
        try { if (b != null && b.getString("conf") != null) conf = new JSONObject(b.getString("conf")); } catch (JSONException ignorada) { }
        habia = Widgets.prefs(this).contains("conf_" + widget) || Widgets.prefs(this).contains("w_" + widget);
        oscuro = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        fondo = oscuro ? 0xFF17181B : 0xFFF4F4F2; caja = oscuro ? 0xFF232529 : 0xFFFFFFFF; tinta = oscuro ? 0xFFF5F5F3 : 0xFF141518;
        suave = oscuro ? 0xFFB4B7BD : 0xFF6A6D75; raya = oscuro ? 0x1FFFFFFF : 0x14000000;

        LinearLayout raiz = columna();
        raiz.setBackgroundColor(fondo);
        raiz.setOnApplyWindowInsetsListener((v, i) -> { v.setPadding(0, i.getSystemWindowInsetTop(), 0, i.getSystemWindowInsetBottom()); return i; });
        barras();
        LinearLayout cabeza = new LinearLayout(this);
        cabeza.setGravity(Gravity.CENTER_VERTICAL);
        cabeza.setPadding(dp(16), dp(12), dp(16), dp(10));
        ImageView x = new ImageView(this);
        x.setImageResource(R.drawable.widget_cerrar);
        x.setColorFilter(tinta);
        x.setPadding(dp(12), dp(12), dp(12), dp(12));
        x.setBackground(pulsable(caja, 999));
        x.setContentDescription("Cerrar");
        x.setOnClickListener((v) -> finish());
        cabeza.addView(x, new LinearLayout.LayoutParams(dp(44), dp(44)));
        TextView t = texto(Widgets.CARRUSEL.equals(tipo) ? "Carrusel de cartas" : Widgets.CLASIFICACION.equals(tipo) ? "Clasificación" : Widgets.ACCESOS.equals(tipo) ? "Accesos" : "Contador", 20, tinta, true);
        LinearLayout.LayoutParams lt = new LinearLayout.LayoutParams(0, WC, 1);
        lt.leftMargin = dp(14);
        cabeza.addView(t, lt);
        raiz.addView(cabeza);

        ScrollView sv = new ScrollView(this);
        LinearLayout todo = columna();
        FrameLayout panel = new FrameLayout(this);
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, oscuro ? new int[] { 0xFF26303B, 0xFF2B2630, 0xFF3A2A26 } : new int[] { 0xFFD9E6F2, 0xFFEDE6DC, 0xFFF3DCCB });
        g.setCornerRadius(dp(24));
        panel.setBackground(g);
        previa = new ImageView(this);
        previa.setAdjustViewBounds(true);
        previa.setContentDescription("Así se verá");
        panel.setPadding(dp(16), dp(20), dp(16), dp(20));
        panel.addView(previa, new FrameLayout.LayoutParams(WC, WC, Gravity.CENTER));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(MP, WC);
        lp.setMargins(dp(16), dp(4), dp(16), dp(4));
        todo.addView(panel, lp);
        cuerpo = columna();
        cuerpo.setPadding(dp(16), 0, dp(16), dp(20));
        todo.addView(cuerpo);
        sv.addView(todo);
        raiz.addView(sv, new LinearLayout.LayoutParams(MP, 0, 1));

        listo = texto("", 16, oscuro ? 0xFF141518 : 0xFFFFFFFF, true);
        listo.setGravity(Gravity.CENTER);
        listo.setBackground(pulsable(tinta, 18));
        listo.setOnClickListener((v) -> guardar());
        LinearLayout.LayoutParams ll = new LinearLayout.LayoutParams(MP, dp(54));
        ll.setMargins(dp(16), dp(8), dp(16), dp(14));
        raiz.addView(listo, ll);
        setContentView(raiz);
        construir();
        cargar();
    }
    @SuppressWarnings("deprecation")
    private void barras() {
        getWindow().setStatusBarColor(fondo);
        getWindow().setNavigationBarColor(fondo);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            int k = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getDecorView().post(() -> { WindowInsetsController i = getWindow().getInsetsController(); if (i != null) i.setSystemBarsAppearance(oscuro ? 0 : k, k); });
        } else if (!oscuro) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); if (conf != null) b.putString("conf", conf.toString()); }
    @Override protected void onDestroy() { hilo.shutdown(); super.onDestroy(); }

    /** Lo ultimo del servidor, y las imagenes que hacen falta aqui. */
    private void cargar() {
        Context c = getApplicationContext();
        hilo.execute(() -> {
            Nube n = Nube.de(c);
            if (n == null || Nube.miId(c) == null) { poner("Abre Putedex y entra con tu nombre y tu código. Después vuelve aquí."); return; }
            try {
                boolean cartas = Widgets.CARRUSEL.equals(tipo) || !Widgets.ids(c, Widgets.CARRUSEL).isEmpty();
                if (!Widgets.pedir(c, n, Widgets.contadoresEnUso(c), cartas, null)) { poner("No se ha podido conectar. Prueba otra vez."); return; }
                poner(null);
                Set<String> nada = new HashSet<>();
                Datos d = Datos.de(c);
                if (d == null) return;
                if (Widgets.ACCESOS.equals(tipo)) for (JSONObject e : d.enlaces()) Widgets.bajarIcono(c, e, nada);
                else if (Widgets.CARRUSEL.equals(tipo)) { int i = 0; for (JSONObject k : Carrusel.cartas(d, conf, widget)) if (i++ < 3) Widgets.bajarCarta(c, d, k, nada); }
                else for (JSONObject k : d.contadores()) Widgets.bajarDe(c, d, k, Widgets.CLASIFICACION.equals(tipo), nada);
                poner(null);
            } catch (IOException e) { poner(Datos.de(c) == null ? "No hay conexión. Prueba otra vez cuando la tengas." : null); }
            catch (Nube.SinSesion e) { poner("La sesión ha caducado. Abre Putedex para volver a entrar."); }
            catch (JSONException e) { poner("No se han podido leer los datos. Prueba otra vez."); }
        });
    }
    private void poner(String mal) { runOnUiThread(() -> { if (isFinishing() || isDestroyed()) return; cargado = true; fallo = mal; construir(); }); }

    // --- Pantallas -------------------------------------------------------------------------------

    private void construir() {
        cuerpo.removeAllViews();
        Datos d = Datos.de(this);
        if (d == null || fallo != null) nota(fallo != null ? fallo : cargado ? "No se han podido leer los datos." : "Cargando…");
        if (d != null) {
            if (Widgets.CARRUSEL.equals(tipo)) carrusel(d);
            else if (Widgets.ACCESOS.equals(tipo)) accesos();
            else contadores(d, Widgets.CLASIFICACION.equals(tipo));
        }
        boolean vale = d != null && (Widgets.CARRUSEL.equals(tipo) || (Widgets.ACCESOS.equals(tipo) ? Accesos.ids(conf).length() > 0 : d.contador(conf.optString("contador")) != null));
        listo.setText(habia ? "Guardar" : "Añadir a la pantalla de inicio");
        listo.setEnabled(vale);
        listo.setAlpha(vale ? 1 : .35f);
        ver(d);
    }

    private void contadores(Datos d, boolean soloCompeticiones) {
        List<JSONObject> l = d.contadores();
        if (soloCompeticiones) l.removeIf((k) -> !Competicion.es(k));
        JSONObject k = d.contador(conf.optString("contador"));
        if (k == null && !l.isEmpty() && !habia) { k = l.get(0); cambia("contador", k.optString("id")); }
        rotulo(soloCompeticiones ? "Qué competición" : "Qué contador");
        if (habia && k == null) nota(soloCompeticiones ? "La que enseñaba ya no está. Elige otra." : "El que enseñaba ya no está. Elige otro.");
        if (l.isEmpty()) { nota(soloCompeticiones ? "Aún no hay ninguna competición. Créala en Contadores." : "Aún no ves ningún contador. Crea uno en Putedex."); return; }
        LinearLayout lista = grupo();
        for (JSONObject x : l) {
            String nombre = "", tema = Datos.cadena(x, "tema");
            for (int i = 0; i < TIPOS.length; i += 2) if (TIPOS[i].equals(x.optString("tipo"))) nombre = TIPOS[i + 1];
            for (int i = 0; i < TEMAS.length; i += 2) if (TEMAS[i].equals(tema)) nombre += " · tema " + TEMAS[i + 1];
            ImageView mini = new ImageView(this);
            mini.setImageBitmap(miniatura(x));
            fila(lista, mini, 52, x.optString("titulo"), nombre, x.optString("id").equals(conf.optString("contador")), () -> { cambia("contador", x.optString("id")); construir(); });
        }
        if (soloCompeticiones) {
            rotulo("Opciones");
            LinearLayout o = grupo();
            interruptor(o, "Enseñar siempre mi puesto", null, "puesto", true);
            opcion(o, "Al acabar la noche", "alacabar", "resultado", new String[] { "resultado", "historico" }, new String[] { "Dejar el resultado", "Pasar al histórico" });
            nota("Con el resultado puesto, el +1 vuelve cuando empieza la noche siguiente.");
        } else if (k != null && k.optBoolean("suma")) {
            rotulo("Opciones");
            LinearLayout o = grupo();
            interruptor(o, "Botón +1", "Suma sin abrir la app", "mas", true);
            if (conf.optBoolean("mas", true)) interruptor(o, "Pedir confirmación al sumar", "Hay que tocar dos veces", "confirmar", false);
        }
    }
    private Bitmap miniatura(JSONObject k) {
        Pintor.Lamina l = new Pintor.Lamina(52, 52, getResources().getDisplayMetrics().density, 12);
        Escena.Estilo e = Escena.estilo(k);
        Escena.pintar(this, l.cv, new RectF(0, 0, 52, 52), k, e, new RectF(0, 0, 0, 0), 38, null, Escena.Velo.ABAJO);
        String n = "contador".equals(k.optString("tipo")) ? Pintor.cifra(k.optInt("valor")) : Competicion.es(k) ? "1.º" : "D";
        android.text.TextPaint p = Pintor.tinta(this, e.letra, 24, e.numero);
        float m = p.measureText(n);
        if (m > 42) p.setTextSize(24 * 42 / m);
        Pintor.centrado(l.cv, n, p, new RectF(0, 0, 52, 52));
        return l.b;
    }

    private void carrusel(Datos d) {
        rotulo("Variante");
        LinearLayout v = grupo();
        fila(v, null, 0, "Una carta y sus datos", "Al lado, su rareza y sus estadísticas", !"B".equals(conf.optString("variante")), () -> { cambia("variante", "A"); construir(); });
        fila(v, null, 0, "Tres cartas", "La de en medio, delante", "B".equals(conf.optString("variante")), () -> { cambia("variante", "B"); construir(); });
        rotulo("Qué cartas");
        LinearLayout q = grupo();
        String[] ids = { "todas", "favoritas", "raras" }, nombres = { "Todas", "Favoritas", "Las más raras" }, de = { "Todas las que tienes", "Las que marcas con la estrella al abrirlas", "Épicas, legendarias y míticas" };
        for (int i = 0; i < 3; i++) {
            int j = i, n = 0;
            for (JSONObject k : d.cartas()) if (i == 0 || (i == 1 ? k.optBoolean("favorita") : Carta.rareza(k) >= 2)) n++;
            fila(q, null, 0, nombres[i] + " (" + n + ")", de[i], conf.optString("que", "todas").equals(ids[i]), () -> { cambia("que", ids[j]); construir(); cargar(); });
        }
        rotulo("Opciones");
        LinearLayout o = grupo();
        opcion(o, "Pasar sola", "cada", 10, new Object[] { 0, 5, 10, 20, 30, 60 }, new String[] { "No, solo con la flecha", "Cada 5 segundos", "Cada 10 segundos", "Cada 20 segundos", "Cada 30 segundos", "Cada minuto" });
        opcion(o, "Orden", "orden", "azar", new String[] { "azar", "recientes", "numero", "rareza" }, new String[] { "Al azar", "Las últimas primero", "Por número", "De más a menos rara" });
        opcion(o, "Fondo", "fondo", "sistema", new String[] { "sistema", "claro", "oscuro" }, new String[] { "Como el sistema", "Claro", "Oscuro" });
        nota("Solo pasa mientras se ve la pantalla de inicio. En el tamaño pequeño sale la carta sola.");
    }

    private void accesos() {
        List<JSONObject> l = Accesos.todas(this);
        List<String> van = new ArrayList<>();
        for (JSONObject h : Accesos.elegidas(this, conf)) van.add(h.optString("id"));
        rotulo("Elige cuatro · " + van.size() + " de 4");
        LinearLayout fila = null;
        for (int i = 0; i < l.size(); i++) {
            if (i % 4 == 0) { fila = new LinearLayout(this); cuerpo.addView(fila, new LinearLayout.LayoutParams(MP, WC)); }
            JSONObject h = l.get(i);
            String id = h.optString("id");
            int puesto = van.indexOf(id);
            LinearLayout celda = columna();
            celda.setGravity(Gravity.CENTER_HORIZONTAL);
            celda.setPadding(dp(4), dp(10), dp(4), dp(10));
            celda.setBackground(pulsable(puesto >= 0 ? caja : fondo, 18));
            ImageView im = new ImageView(this);
            float e = getResources().getDisplayMetrics().density;
            Bitmap b = Bitmap.createBitmap(Math.round(66 * e), Math.round(62 * e), Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(b);
            cv.scale(e, e);
            Accesos.baldosa(this, cv, h, new RectF(5, 6, 61, 62), oscuro);
            if (puesto >= 0) {
                cv.drawCircle(56, 10, 10, Pintor.liso(tinta));
                Pintor.centrado(cv, String.valueOf(puesto + 1), Pintor.tinta(this, "negrita", 12, caja), new RectF(46, 0, 66, 20));
            }
            im.setImageBitmap(b);
            celda.addView(im);
            TextView t = texto(h.optString("nombre"), 12, tinta, false);
            t.setMaxLines(1);
            t.setGravity(Gravity.CENTER);
            t.setPadding(0, dp(6), 0, 0);
            celda.addView(t);
            celda.setContentDescription(h.optString("nombre") + (puesto >= 0 ? ", elegida, la " + (puesto + 1) : ""));
            celda.setOnClickListener((v) -> {
                if (puesto >= 0) van.remove(id); else if (van.size() < 4) van.add(id); else return;
                cambia("ids", new JSONArray(van));
                construir();
            });
            fila.addView(celda, new LinearLayout.LayoutParams(0, WC, 1));
        }
        for (int i = l.size(); i % 4 != 0; i++) fila.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
        nota("Salen en el orden en que las eliges. En fila o en cuadro, según el tamaño que le des al widget.");
    }

    private void ver(Datos d) {
        int[] m = Widgets.medidas(this, widget);
        int w = m[0], h = m[1];
        float e = getResources().getDisplayMetrics().density, sitio = getResources().getDisplayMetrics().widthPixels / e - 64;
        if (w > sitio) { e *= sitio / w; }
        Bitmap b = null;
        JSONObject k = d == null ? null : d.contador(conf.optString("contador"));
        if (Widgets.CARRUSEL.equals(tipo)) {
            boolean o = "oscuro".equals(conf.optString("fondo")) || (oscuro && !"claro".equals(conf.optString("fondo")));
            List<JSONObject> l = d == null ? new ArrayList<>() : Carrusel.cartas(d, conf, widget);
            String modo = Carrusel.modo(w, h, conf);
            Pintor.Lamina f = new Pintor.Lamina(w, h, e, 24);
            if (!"sola".equals(modo) || l.isEmpty()) f.cv.drawColor(o ? 0xFF1E2023 : 0xFFFFFFFF);
            Bitmap c = l.isEmpty() ? Carrusel.vacio(this, w, h, e, "Ninguna carta", "Con lo que has elegido no sale ninguna.", o)
                : Carrusel.pintar(this, d, l.get(0), l.size() > 2 ? l.get(l.size() - 1) : null, l.size() > 1 ? l.get(1) : null, modo, w, h, 0, l.size(), o, e);
            f.cv.drawBitmap(c, null, new RectF(0, 0, w, h), Pintor.liso(0xFFFFFFFF));
            b = f.b;
        } else if (Widgets.ACCESOS.equals(tipo)) {
            List<JSONObject> l = Accesos.elegidas(this, conf);
            b = l.isEmpty() ? Marcador.aviso(this, w, h, e, "Elige tus accesos", "Hasta cuatro", oscuro) : Accesos.pintar(this, l, w, h, e, w >= h * 1.7f, oscuro);
        } else b = k == null ? Marcador.aviso(this, w, h, e, Widgets.CLASIFICACION.equals(tipo) ? "Elige una competición" : "Elige un contador", "Aquí verás cómo queda", true)
            : Marcador.previa(this, k, conf, Widgets.CLASIFICACION.equals(tipo), w, h, e);
        previa.setImageBitmap(b);
    }

    private void guardar() {
        listo.setEnabled(false);
        Context c = getApplicationContext();
        Widgets.configurar(c, widget, conf);
        Widgets.HILO.execute(() -> { Widgets.pintar(c, widget); Trabajos.periodico(c); Trabajos.refrescar(c, 0); });
        setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widget));
        finish();
    }
    private void cambia(String k, Object v) { try { conf.put(k, v); } catch (JSONException ignorada) { } }

    // --- Piezas ----------------------------------------------------------------------------------

    private LinearLayout columna() { LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); return l; }
    private TextView texto(String s, float tam, int color, boolean fuerte) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(tam); t.setTextColor(color);
        t.setTypeface(Pintor.letra(this, fuerte ? "negrita" : "texto"));
        return t;
    }
    private RippleDrawable pulsable(int color, float radio) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color); g.setCornerRadius(dp(radio));
        return new RippleDrawable(ColorStateList.valueOf(0x33888888), g, g);
    }
    private void rotulo(String s) {
        TextView t = texto(Pintor.mayus(s), 11.5f, suave, true);
        t.setLetterSpacing(.08f);
        t.setPadding(dp(4), dp(22), 0, dp(8));
        cuerpo.addView(t);
    }
    private void nota(String s) {
        TextView t = texto(s, 13, suave, false);
        t.setPadding(dp(4), dp(10), dp(4), 0);
        t.setLineSpacing(0, 1.15f);
        cuerpo.addView(t);
    }
    private LinearLayout grupo() {
        LinearLayout l = columna();
        GradientDrawable g = new GradientDrawable();
        g.setColor(caja); g.setCornerRadius(dp(20));
        l.setBackground(g);
        l.setClipToOutline(true);
        cuerpo.addView(l, new LinearLayout.LayoutParams(MP, WC));
        return l;
    }
    private LinearLayout base(LinearLayout en, String titulo, String sub, View delante, int lado, Runnable alTocar) {
        if (en.getChildCount() > 0) { View r = new View(this); r.setBackgroundColor(raya); LinearLayout.LayoutParams lr = new LinearLayout.LayoutParams(MP, 1); lr.leftMargin = dp(16); en.addView(r, lr); }
        LinearLayout f = new LinearLayout(this);
        f.setGravity(Gravity.CENTER_VERTICAL);
        f.setMinimumHeight(dp(60));
        f.setPadding(dp(16), dp(9), dp(16), dp(9));
        f.setBackground(pulsable(caja, 0));
        if (delante != null) { LinearLayout.LayoutParams ld = new LinearLayout.LayoutParams(dp(lado), dp(lado)); ld.rightMargin = dp(12); f.addView(delante, ld); }
        LinearLayout t = columna();
        TextView a = texto(titulo, 15, tinta, true);
        a.setMaxLines(2);
        t.addView(a);
        if (sub != null) { TextView b = texto(sub, 12.5f, suave, false); b.setPadding(0, dp(3), 0, 0); t.addView(b); }
        f.addView(t, new LinearLayout.LayoutParams(0, WC, 1));
        f.setOnClickListener((v) -> alTocar.run());
        en.addView(f, new LinearLayout.LayoutParams(MP, WC));
        return f;
    }
    private void fila(LinearLayout en, View delante, int lado, String titulo, String sub, boolean elegida, Runnable alTocar) {
        LinearLayout f = base(en, titulo, sub, delante, lado, alTocar);
        View r = new View(this);
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.OVAL);
        g.setStroke(dp(elegida ? 7 : 2), elegida ? tinta : suave);
        r.setBackground(g);
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(dp(22), dp(22));
        l.leftMargin = dp(12);
        f.addView(r, l);
        f.setContentDescription(titulo + (sub == null ? "" : ", " + sub) + (elegida ? ", elegido" : ""));
    }
    private void interruptor(LinearLayout en, String titulo, String sub, String clave, boolean defecto) {
        boolean si = conf.optBoolean(clave, defecto);
        LinearLayout f = base(en, titulo, sub, null, 0, () -> { cambia(clave, !si); construir(); });
        FrameLayout s = new FrameLayout(this);
        GradientDrawable g = new GradientDrawable(), b = new GradientDrawable();
        g.setColor(si ? tinta : oscuro ? 0xFF4A4D54 : 0xFFD0D0CC); g.setCornerRadius(dp(14));
        b.setColor(si ? caja : 0xFFFFFFFF); b.setShape(GradientDrawable.OVAL);
        s.setBackground(g);
        View p = new View(this);
        p.setBackground(b);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(dp(22), dp(22), Gravity.CENTER_VERTICAL | (si ? Gravity.END : Gravity.START));
        lp.setMargins(dp(3), 0, dp(3), 0);
        s.addView(p, lp);
        LinearLayout.LayoutParams l = new LinearLayout.LayoutParams(dp(46), dp(28));
        l.leftMargin = dp(12);
        f.addView(s, l);
        f.setContentDescription(titulo + (si ? ", activado" : ", desactivado"));
    }
    private void opcion(LinearLayout en, String titulo, String clave, Object defecto, Object[] valores, String[] nombres) {
        Object v = conf.has(clave) ? conf.opt(clave) : defecto;
        int i = 0;
        for (int j = 0; j < valores.length; j++) if (valores[j].equals(v)) i = j;
        int actual = i;
        LinearLayout f = base(en, titulo, null, null, 0, () -> new AlertDialog.Builder(this).setTitle(titulo)
            .setSingleChoiceItems(nombres, actual, (d, cual) -> { cambia(clave, valores[cual]); d.dismiss(); construir(); }).show());
        TextView t = texto(nombres[i], 14, suave, false);
        t.setPadding(dp(12), 0, 0, 0);
        f.addView(t);
    }
}
