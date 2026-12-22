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
 * Trabajo en segundo plano de los widgets con WorkManager, que agrupa y espacia las ejecuciones segun las reglas de bateria
 * de Android: enviar los +1 (cuando haya red) y traer los datos.
 */
final class Trabajos {
    private Trabajos() {}

    private static Constraints conRed() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }

    /** espera (ms): el plazo de deshacer o, con lo de la app, lo que tarda ella en mandarlo si puede. */
    static void enviar(Context c, long espera) {
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(Enviar.class)
            .setConstraints(conRed())
            .setInitialDelay(espera, TimeUnit.MILLISECONDS)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build();
        WorkManager.getInstance(c).enqueueUniqueWork("widget-enviar", ExistingWorkPolicy.REPLACE, r);
    }

    static void refrescar(Context c, long espera) {
        OneTimeWorkRequest r = new OneTimeWorkRequest.Builder(Refrescar.class).setConstraints(conRed()).setInitialDelay(espera, TimeUnit.MILLISECONDS).build();
        WorkManager.getInstance(c).enqueueUniqueWork("widget-refrescar", ExistingWorkPolicy.REPLACE, r);
    }

    /** Cada 15 minutos (lo minimo que deja Android) si hay contadores a la vista; si solo hay cartas o accesos, cada 6 horas. */
    static void periodico(Context c) {
        boolean contadores = !Widgets.contadoresEnUso(c).isEmpty();
        PeriodicWorkRequest r = new PeriodicWorkRequest.Builder(Periodico.class, contadores ? 15 : 360, TimeUnit.MINUTES).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("widget-periodico", ExistingPeriodicWorkPolicy.UPDATE, r);
    }

    static void cancelar(Context c) {
        WorkManager.getInstance(c).cancelUniqueWork("widget-periodico");
    }

    public static class Enviar extends Worker {
        public Enviar(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }
        @NonNull @Override public Result doWork() {
            Context c = getApplicationContext();
            Widgets.pintarContadores(c); // se acabo el plazo de deshacer
            return Cola.enviar(c) ? Result.success() : Result.retry();
        }
    }

    public static class Refrescar extends Worker {
        public Refrescar(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }
        @NonNull @Override public Result doWork() {
            Context c = getApplicationContext();
            Cola.enviar(c);
            return Widgets.refrescarRed(c) ? Result.success() : Result.retry();
        }
    }

    public static class Periodico extends Worker {
        public Periodico(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }
        @NonNull @Override public Result doWork() {
            Context c = getApplicationContext();
            if (!Widgets.hay(c)) { cancelar(c); Widgets.refrescarRed(c); return Result.success(); }
            Cola.enviar(c);
            Widgets.refrescarRed(c); // sin red no pasa nada: repinta con lo guardado
            return Result.success();
        }
    }
}
