package app.omni.grupo;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Sirve a la pantalla de inicio las laminas del carrusel, una a una: con muchas cartas, mandarlas todas de golpe no cabe en un
 * widget. Solo lectura, y con una llave en la direccion que ninguna otra app conoce.
 * content://app.omni.grupo.laminas/<llave>/<pase>/<posicion>/<c|o>
 */
public class Laminas extends ContentProvider {
    private static final ExecutorService PREVIO = Executors.newSingleThreadExecutor((r) -> { Thread t = new Thread(r, "laminas"); t.setPriority(Thread.MIN_PRIORITY); return t; });

    static Uri uri(Context c, String pase, int i, boolean oscuro) {
        return Uri.parse("content://" + c.getPackageName() + ".laminas/" + Carrusel.llave(c) + "/" + pase + "/" + i + "/" + (oscuro ? "o" : "c"));
    }

    @Override public boolean onCreate() { return true; }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String modo) throws FileNotFoundException {
        List<String> p = uri.getPathSegments();
        Context c = getContext();
        if (c == null || !"r".equals(modo) || p.size() != 4 || !p.get(0).equals(Carrusel.llave(c)) || !p.get(1).matches("\\d+-[0-9a-f]+") || !p.get(2).matches("\\d{1,4}")) throw new FileNotFoundException();
        int i = Integer.parseInt(p.get(2));
        boolean o = "o".equals(p.get(3));
        try {
            File f = Carrusel.lamina(c, p.get(1), i, o);
            // La siguiente, ya preparada para cuando toque.
            PREVIO.execute(() -> { try { Carrusel.lamina(c, p.get(1), i + 1, o); } catch (IOException | RuntimeException ignorada) { } });
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
        } catch (IOException | RuntimeException e) { throw new FileNotFoundException(String.valueOf(e.getMessage())); }
    }

    @Override public String getType(Uri uri) { return "image/webp"; }
    @Override public Cursor query(Uri u, String[] a, String b, String[] c, String d) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
