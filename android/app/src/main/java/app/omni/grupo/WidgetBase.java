package app.omni.grupo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

/** Lo que recibe del sistema cualquiera de los widgets. Cada uno solo cambia en lo que dibuja (Widgets.pintar). */
public abstract class WidgetBase extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        Context app = c.getApplicationContext();
        fuera(() -> { for (int id : ids) Widgets.pintar(app, id); });
        Trabajos.periodico(c);
        if (Widgets.viejos(c)) Trabajos.refrescar(c, 0);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle opciones) {
        Context app = c.getApplicationContext();
        fuera(() -> Widgets.pintar(app, id));
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        for (int id : ids) Widgets.olvidar(c, id);
        Trabajos.refrescar(c, 5000); // para que el servidor sepa que ese ya no hace falta avisarlo
    }

    @Override
    public void onDisabled(Context c) {
        if (!Widgets.hay(c)) Trabajos.cancelar(c); else Trabajos.periodico(c);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        String a = String.valueOf(i.getAction()), k = i.getStringExtra(Widgets.EXTRA_CONTADOR);
        int w = i.getIntExtra(Widgets.EXTRA_WIDGET, AppWidgetManager.INVALID_APPWIDGET_ID);
        Context app = c.getApplicationContext();
        switch (a) {
            case Widgets.ACCION_SUMAR: if (k != null) fuera(() -> Widgets.sumar(app, w, k)); break;
            case Widgets.ACCION_DESHACER: { String id = i.getStringExtra(Widgets.EXTRA_ID); if (k != null && id != null) fuera(() -> Widgets.deshacer(app, k, id)); break; }
            case Widgets.ACCION_PASAR: Carrusel.pasar(app, w, i.getIntExtra(Widgets.EXTRA_PASO, 1)); break;
            default: super.onReceive(c, i);
        }
    }

    /** Fuera del hilo principal, y Android no cierra la app hasta que acabe. */
    private void fuera(Runnable r) {
        PendingResult p = goAsync();
        Widgets.HILO.execute(() -> { try { r.run(); } catch (RuntimeException e) { android.util.Log.w("Widgets", e); } finally { if (p != null) p.finish(); } });
    }
}
