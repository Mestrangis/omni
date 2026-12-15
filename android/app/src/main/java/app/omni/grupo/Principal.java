package app.omni.grupo;

import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class Principal extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(IconoPlugin.class);
        registerPlugin(SesionPlugin.class);
        registerPlugin(WidgetsPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // El WebView no deja bajar de 8 px: las cartas pequenas escalan el texto por debajo de eso
        // y, con el minimo, no cabia y salian puntos suspensivos donde no hacian falta.
        WebSettings ajustes = getBridge().getWebView().getSettings();
        ajustes.setMinimumFontSize(1);
        ajustes.setMinimumLogicalFontSize(1);
    }
}
