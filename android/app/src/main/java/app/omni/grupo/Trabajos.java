package app.omni.grupo;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.util.concurrent.TimeUnit;

/**
 * Trabajo en segundo plano de los widgets con WorkManager, que agrupa y espacia las ejecuciones segun
 * las reglas de bateria de Android: enviar las sumas (cuando haya red) y refrescar cada hora.
 */
final class Trabajos {
    private Trabajos() {}

    private static Constraints conRed() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }

    static void enviar(Context c) {
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(Enviar.class)
            .setConstraints(conRed())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build();
        WorkManager.getInstance(c).enqueueUniqueWork("widget-enviar", ExistingWorkPolicy.APPEND_OR_REPLACE, r);
    }

    static void refrescar(Context c) {
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(Refrescar.class).setConstraints(conRed()).build();
        WorkManager.getInstance(c).enqueueUniqueWork("widget-refrescar", ExistingWorkPolicy.REPLACE, r);
    }

    /** Cada hora: repinta (dias y horas de los de tiempo) y, si hay red, trae los datos. */
    static void periodico(Context c) {
        PeriodicWorkRequest r = new PeriodicWorkRequest.Builder(Periodico.class, 1, TimeUnit.HOURS).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("widget-periodico", ExistingPeriodicWorkPolicy.KEEP, r);
    }

    static void cancelar(Context c) {
        WorkManager.getInstance(c).cancelUniqueWork("widget-periodico");
    }

    public static class Enviar extends Worker {
        public Enviar(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }
        @NonNull @Override public Result doWork() {
            return Widgets.enviarCola(getApplicationContext()) ? Result.success() : Result.retry();
        }
    }

    public static class Refrescar extends Worker {
        public Refrescar(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }
        @NonNull @Override public Result doWork() {
            Context c = getApplicationContext();
            if (Widgets.cola(c).length() > 0) Widgets.enviarCola(c);
            return Widgets.refrescarRed(c) ? Result.success() : Result.retry();
        }
    }

    public static class Periodico extends Worker {
        public Periodico(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }
        @NonNull @Override public Result doWork() {
            Context c = getApplicationContext();
            if (Widgets.ids(c).length == 0) { cancelar(c); return Result.success(); }
            if (Widgets.cola(c).length() > 0) Widgets.enviarCola(c);
            Widgets.refrescarRed(c); // sin red no pasa nada: repinta con lo guardado
            return Result.success();
        }
    }
}
