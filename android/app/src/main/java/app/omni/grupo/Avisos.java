package app.omni.grupo;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.service.notification.StatusBarNotification;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.IOException;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Notificaciones con la app cerrada. Sin servicio de push: WorkManager pregunta cada 15 minutos (el minimo de Android;
 * con el movil en reposo tarda mas) por los avisos de esta persona que aun no ha visto, con la misma sesion que la app.
 */
final class Avisos {
    private static final String CANAL = "cuentas", PREFS = "avisos", ULTIMO = "ultimo";

    private Avisos() {}

    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE); }

    static boolean permitidos(Context c) {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        return NotificationManagerCompat.from(c).areNotificationsEnabled();
    }

    static void programar(Context c) {
        PeriodicWorkRequest r = new PeriodicWorkRequest.Builder(Mirar.class, 15, TimeUnit.MINUTES)
            .setConstraints(new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("avisos", ExistingPeriodicWorkPolicy.KEEP, r);
    }

    /** Hasta este aviso (incluido) ya se ha ensenado. */
    static synchronized void alDia(Context c, long id) {
        if (id > prefs(c).getLong(ULTIMO, 0)) prefs(c).edit().putLong(ULTIMO, id).apply();
    }

    static void quitar(Context c, String origen) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        for (StatusBarNotification n : m.getActiveNotifications()) if (origen.equals(n.getTag())) m.cancel(n.getTag(), n.getId());
    }

    static void quitarTodas(Context c) { c.getSystemService(NotificationManager.class).cancelAll(); }

    /** false si no se ha podido preguntar (sin red): se intentara en la siguiente vuelta. */
    static boolean mirar(Context c) {
        if (!permitidos(c)) return true;
        Nube n = Nube.de(c);
        if (n == null || Nube.miId(c) == null) return true;
        long ultimo = prefs(c).getLong(ULTIMO, 0);
        try {
            Nube.Respuesta r = n.pedir("GET", "/rest/v1/avisos?select=id,titulo,texto,ruta,origen,creado_en&visto=eq.false&id=gt." + ultimo + "&order=id.desc&limit=8", null, null);
            if (!r.bien()) return false;
            JSONArray l = new JSONArray(r.cuerpo);
            for (int i = l.length() - 1; i >= 0; i--) {
                JSONObject a = l.getJSONObject(i);
                // Puede que la app los haya ensenado mientras llegaba la respuesta.
                if (a.getLong("id") <= prefs(c).getLong(ULTIMO, 0)) continue;
                mostrar(c, a);
                alDia(c, a.getLong("id"));
            }
            return true;
        } catch (Nube.SinSesion e) {
            return true;
        } catch (IOException | JSONException e) {
            return false;
        }
    }

    @SuppressLint("MissingPermission") // se mira en permitidos()
    private static void mostrar(Context c, JSONObject a) throws JSONException {
        NotificationChannel canal = new NotificationChannel(CANAL, "Avisos del grupo", NotificationManager.IMPORTANCE_DEFAULT);
        canal.setDescription("Cuentas, porras, tier lists y bingo");
        c.getSystemService(NotificationManager.class).createNotificationChannel(canal);
        Intent abrir = new Intent(Intent.ACTION_VIEW, Uri.parse("app.omni.grupo://abrir/" + a.getString("ruta").replaceFirst("^#/", "")), c, Principal.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int id = (int) a.getLong("id");
        Notification n = new NotificationCompat.Builder(c, CANAL)
            .setSmallIcon(R.drawable.aviso)
            .setColor(0xFFC2362B)
            .setContentTitle(a.getString("titulo"))
            .setContentText(a.getString("texto"))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(a.getString("texto")))
            .setContentIntent(PendingIntent.getActivity(c, id, abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true)
            .build();
        NotificationManagerCompat.from(c).notify(a.getString("origen"), id, n);
    }

    public static class Mirar extends Worker {
        public Mirar(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }
        @NonNull @Override public Result doWork() { mirar(getApplicationContext()); return Result.success(); }
    }
}
