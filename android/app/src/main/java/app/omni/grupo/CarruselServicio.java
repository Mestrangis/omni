package app.omni.grupo;

import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import org.json.JSONArray;
import org.json.JSONObject;

/** Las cartas del carrusel hasta Android 11. Desde el 12 van con el propio widget (Carrusel.vista). */
public class CarruselServicio extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent i) { return new Fabrica(getApplicationContext(), i.getIntExtra(Widgets.EXTRA_WIDGET, 0)); }

    private static final class Fabrica implements RemoteViewsFactory {
        private final Context c;
        private final int widget;
        private String pase;
        private JSONArray ids = new JSONArray();

        Fabrica(Context c, int widget) { this.c = c; this.widget = widget; }
        @Override public void onCreate() { onDataSetChanged(); }
        @Override public void onDataSetChanged() {
            pase = Carrusel.ultimoPase(c, widget);
            JSONObject p = pase == null ? null : Carrusel.pase(c, pase);
            ids = p == null || p.optJSONArray("ids") == null ? new JSONArray() : p.optJSONArray("ids");
        }
        @Override public void onDestroy() { }
        @Override public int getCount() { return ids.length(); }
        @Override public RemoteViews getViewAt(int i) {
            Datos d = Datos.de(c);
            JSONObject k = d == null ? null : d.carta(ids.optString(i));
            return k == null ? null : Carrusel.pieza(c, pase, i, k, Widgets.conf(c, widget).optString("fondo", "sistema"));
        }
        @Override public RemoteViews getLoadingView() { return new RemoteViews(c.getPackageName(), R.layout.widget_carta); }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int i) { return ids.optString(i).hashCode(); }
        @Override public boolean hasStableIds() { return true; }
    }
}
