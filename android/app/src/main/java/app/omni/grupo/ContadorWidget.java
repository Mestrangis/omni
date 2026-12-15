package app.omni.grupo;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

/** Widget de Contadores (pequeno y mediano comparten todo; solo cambia el dibujo). */
public abstract class ContadorWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) Widgets.pintar(c, id);
        Trabajos.periodico(c);
        if (Widgets.viejos(c)) Trabajos.refrescar(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle opciones) {
        Widgets.pintar(c, id);
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        for (int id : ids) Widgets.olvidar(c, id);
    }

    @Override
    public void onDisabled(Context c) {
        if (Widgets.ids(c).length == 0) Trabajos.cancelar(c);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        if (Widgets.ACCION_SUMAR.equals(i.getAction())) {
            Widgets.sumar(c, i.getIntExtra(Widgets.EXTRA_WIDGET, AppWidgetManager.INVALID_APPWIDGET_ID));
            return;
        }
        super.onReceive(c, i);
    }
}
