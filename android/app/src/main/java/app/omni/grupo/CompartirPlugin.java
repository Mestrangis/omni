package app.omni.grupo;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;

/** Abre el menu de compartir del movil con una imagen (ver web/js/core/compartir.js): el WebView no sabe. No pide permisos. */
@CapacitorPlugin(name = "Compartir")
public class CompartirPlugin extends Plugin {

    @PluginMethod
    public void imagen(PluginCall call) {
        String datos = call.getString("datos");
        if (datos == null) { call.reject("Falta la imagen"); return; }
        try {
            // Siempre el mismo archivo: no se acumulan. Quien lo recibe solo puede leer ese.
            File carpeta = new File(getContext().getCacheDir(), "compartir");
            carpeta.mkdirs();
            File f = new File(carpeta, "putedex.jpg");
            try (FileOutputStream s = new FileOutputStream(f)) { s.write(Base64.decode(datos, Base64.DEFAULT)); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent i = new Intent(Intent.ACTION_SEND).setType("image/jpeg").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newRawUri("", uri));
            getActivity().runOnUiThread(() -> {
                try { getActivity().startActivity(Intent.createChooser(i, null)); call.resolve(); }
                catch (Exception e) { call.reject("No se ha podido abrir el menú de compartir", e); }
            });
        } catch (Exception e) { call.reject("No se ha podido preparar la imagen", e); }
    }
}
