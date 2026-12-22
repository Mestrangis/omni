package app.omni.grupo;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Almacen cifrado que comparten la app (la sesion de Supabase, a traves de SesionPlugin) y el widget.
 * Los valores se cifran con AES-GCM y una clave del Android Keystore que nunca sale del dispositivo.
 */
final class Almacen {
    private static final String ALIAS = "putedex_sesion";
    private static final String PREFS = "putedex_seguro";

    private static final java.util.Map<String, String[]> visto = new java.util.HashMap<>();

    private Almacen() {}

    private static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static SecretKey clave() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return ((KeyStore.SecretKeyEntry) ks.getEntry(ALIAS, null)).getSecretKey();
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return g.generateKey();
    }

    static synchronized String leer(Context c, String k) {
        String guardado = prefs(c).getString(k, null);
        if (guardado == null) return null;
        String[] v = visto.get(k);
        if (v != null && v[0].equals(guardado)) return v[1]; // descifrar cuesta, y los widgets lo miran a menudo
        try {
            byte[] todo = Base64.decode(guardado, Base64.NO_WRAP);
            Cipher ci = Cipher.getInstance("AES/GCM/NoPadding");
            ci.init(Cipher.DECRYPT_MODE, clave(), new GCMParameterSpec(128, todo, 0, 12));
            String claro = new String(ci.doFinal(todo, 12, todo.length - 12), StandardCharsets.UTF_8);
            visto.put(k, new String[] { guardado, claro });
            return claro;
        } catch (Exception e) {
            // Clave perdida (p. ej., copia restaurada en otro movil): el valor ya no sirve.
            prefs(c).edit().remove(k).apply();
            return null;
        }
    }

    static synchronized void poner(Context c, String k, String v) {
        if (v == null) { prefs(c).edit().remove(k).commit(); return; }
        try {
            Cipher ci = Cipher.getInstance("AES/GCM/NoPadding");
            ci.init(Cipher.ENCRYPT_MODE, clave());
            byte[] iv = ci.getIV(), ct = ci.doFinal(v.getBytes(StandardCharsets.UTF_8));
            byte[] todo = new byte[iv.length + ct.length];
            System.arraycopy(iv, 0, todo, 0, iv.length);
            System.arraycopy(ct, 0, todo, iv.length, ct.length);
            prefs(c).edit().putString(k, Base64.encodeToString(todo, Base64.NO_WRAP)).commit();
        } catch (Exception e) {
            prefs(c).edit().remove(k).commit();
        }
    }
}
