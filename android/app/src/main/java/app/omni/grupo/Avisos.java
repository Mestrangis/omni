package app.omni.grupo;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.annotation.Keep;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.work.WorkManager;
import com.onesignal.OneSignal;
import com.onesignal.notifications.INotification;
import com.onesignal.notifications.INotificationReceivedEvent;
import com.onesignal.notifications.INotificationServiceExtension;
import com.onesignal.user.subscriptions.IPushSubscription;
import org.json.JSONObject;

/**
 * Notificaciones push con OneSignal. No arranca hasta que la persona las activa; el id de la app llega del servidor.
 * Quien recibe que lo decide siempre el servidor: aqui solo se da de alta el movil y se abre lo que se toca.
 */
final class Avisos {
    static final String CANAL = "avisos";
    private static final String PREFS = "avisos", APP = "app", DE = "de-";

    interface Toque { void ruta(String ruta); }
    static volatile Toque alTocar;
    static volatile String viendo = "";
    private static String arrancada;

    private Avisos() {}

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static boolean permitidos(Context c) {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        return NotificationManagerCompat.from(c).areNotificationsEnabled();
    }

    static void preparar(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        NotificationChannel canal = new NotificationChannel(CANAL, "Avisos del grupo", NotificationManager.IMPORTANCE_HIGH);
        canal.setDescription("Lo que eliges en Perfil > Notificaciones");
        m.createNotificationChannel(canal);
        // Lo de antes: preguntar cada 15 minutos.
        m.deleteNotificationChannel("cuentas");
        WorkManager.getInstance(c).cancelUniqueWork("avisos");
    }

    /** Con app null, la que se activo la ultima vez (si se activo). */
    static synchronized boolean arrancar(Context contexto, String app) {
        Context c = contexto.getApplicationContext();
        if (app == null) app = prefs(c).getString(APP, null);
        if (app == null) return false;
        if (app.equals(arrancada)) return true;
        boolean primera = arrancada == null;
        OneSignal.initWithContext(c, app);
        arrancada = app;
        if (!primera) return true;
        OneSignal.getNotifications().addClickListener((e) -> {
            Toque t = alTocar;
            String ruta = dato(e.getNotification(), "ruta");
            if (t != null && ruta != null) t.ruta(ruta);
        });
        OneSignal.getNotifications().addForegroundLifecycleListener((e) -> {
            // Con la app abierta, los que tienen origen ya salen en un cartel dentro; el resto, salvo que se este viendo eso mismo.
            if (dato(e.getNotification(), "origen") != null || viendo.equals(dato(e.getNotification(), "ruta"))) e.preventDefault();
        });
        return true;
    }

    /** Id de este movil en OneSignal, o null si en 20 segundos no ha habido manera. */
    static String activar(Context c, String app) {
        try {
            arrancar(c, app);
            prefs(c).edit().putString(APP, app).apply();
            IPushSubscription s = OneSignal.getUser().getPushSubscription();
            s.optIn();
            for (int i = 0; i < 100; i++) {
                if (!s.getId().isEmpty() && !s.getToken().isEmpty()) return s.getId();
                Thread.sleep(200);
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (RuntimeException e) {
            android.util.Log.w("Avisos", e);
        }
        return null;
    }

    /** El id con el que me conoce el servidor, si estan activadas. Los widgets lo dicen para que les avise de los cambios. */
    static String dispositivo(Context c) {
        try {
            if (!permitidos(c) || !arrancar(c, null)) return null;
            String id = OneSignal.getUser().getPushSubscription().getId();
            return id == null || !id.matches("[0-9a-f-]{36}") ? null : id;
        } catch (RuntimeException e) { return null; }
    }

    static void desactivar(Context c) {
        try {
            if (arrancar(c, null)) {
                OneSignal.getUser().getPushSubscription().optOut();
                OneSignal.getNotifications().clearAllNotifications();
            }
        } catch (RuntimeException e) { android.util.Log.w("Avisos", e); }
        prefs(c).edit().clear().apply();
    }

    /** Las de algo que ya se ha visto en la app. */
    static void quitar(Context c, String origen) {
        String ids = prefs(c).getString(DE + origen, null);
        if (ids == null) return;
        prefs(c).edit().remove(DE + origen).apply();
        try {
            if (arrancar(c, null)) for (String id : ids.split(",")) OneSignal.getNotifications().removeNotification(Integer.parseInt(id));
        } catch (RuntimeException e) { android.util.Log.w("Avisos", e); }
    }

    private static String dato(INotification n, String clave) {
        JSONObject d = n.getAdditionalData();
        return d == null || d.isNull(clave) ? null : d.optString(clave);
    }

    /** OneSignal la crea al llegar cada aviso (AndroidManifest): se apunta de que va, para poder quitarlo luego. */
    @Keep
    public static class Llegada implements INotificationServiceExtension {
        @Override
        public void onNotificationReceived(@NonNull INotificationReceivedEvent e) {
            // Aviso silencioso para los widgets: no se ensena nada.
            if (dato(e.getNotification(), "widgets") != null) {
                e.preventDefault();
                Context c = e.getContext().getApplicationContext();
                if (Widgets.hay(c)) { Cola.enviar(c); if (!Widgets.refrescarRed(c)) Trabajos.refrescar(c, 0); }
                return;
            }
            String origen = dato(e.getNotification(), "origen");
            if (origen == null) return;
            SharedPreferences p = prefs(e.getContext());
            String antes = p.getString(DE + origen, null), id = String.valueOf(e.getNotification().getAndroidNotificationId());
            p.edit().putString(DE + origen, antes == null ? id : antes + "," + id).apply();
        }
    }
}
