// Los widgets de Android (WidgetsPlugin.java). null en la web, en el iPhone y en el PC. Con un APK anterior faltan
// metodos: quien llame tiene que contar con que fallen.
export const Widgets = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.registerPlugin('Widgets') : null;
export const refrescarWidgets = () => { Widgets?.refrescar().catch(() => {}); };
