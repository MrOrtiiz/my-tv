package io.freemytv.projektor;

import android.accessibilityservice.AccessibilityService;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;

/**
 * Hem-knappen till Free My TV när enhetens egen startskärm ligger kvar (Xiaomi-stickan på jobbet: Google TV:s startsida
 * är på, så att knappen "Google TV" i Kontor kan öppna den, men Hem ska gå till Kontor). En tillgänglighetstjänst som
 * bara läser tangenterna: Hem öppnar den här appen i stället för startskärmen. Den öppnar också appen när enheten har
 * startat (tjänsten kopplas in) och när skärmen vaknar. Gör inget förrän den slås på, med adb:
 *   settings put secure enabled_accessibility_services <paket>/io.freemytv.projektor.HomeKeyService
 *   settings put secure accessibility_enabled 1
 *
 * Reserv där Hem-knappen inte når tjänsten (Xiaomi-stickan, 2026-11-29: Google TV tog knappen ändå): när Google TV:s
 * startsida kommer fram (fönsterbyte, bara paketnamnet läses) öppnas appen igen, utom när man själv har valt den med
 * knappen Google TV i appen (allowLauncher, MainActivity.stockHome). Det valet gäller tills appen syns igen eller en
 * annan app öppnas. Inget innehåll på skärmen läses.
 *
 * Kodlåset (jobbets TV, kontor/kodlas.js, 2026-12-03): medan sidan säger att låset är på (FMTVAndroid.setLock, förnyas
 * var femte sekund) går bara pilarna, OK, Tillbaka, volymen och strömmen fram. Hem, Google TV, appknapparna,
 * inställningarna och röstknappen öppnar Kontor i stället, och en annan app som ändå kommer fram byts mot Kontor.
 * Har sidan inte hörts av på två minuter släpper låset här, så att stickan aldrig fastnar om sidan har kraschat.
 */
public class HomeKeyService extends AccessibilityService {
    static final String LAUNCHER = "com.google.android.apps.tv.launcherx";
    /** Startsidan öppnad med knappen Google TV: får synas (sätts av MainActivity.stockHome). */
    static volatile boolean allowLauncher = false;
    /** Kodlåset: senast sidan sa att det är på (0 = av). */
    static volatile long lockSeen = 0;
    static void setLock(boolean on) { lockSeen = on ? System.currentTimeMillis() : 0; }
    static boolean locked() { return lockSeen > 0 && System.currentTimeMillis() - lockSeen < 120000; }
    /** Knappar som går fram medan låset är på: koden skrivs med pilarna och OK; volym och ström som vanligt. */
    static boolean lockAllows(int k) {
        switch (k) {
            case KeyEvent.KEYCODE_DPAD_UP: case KeyEvent.KEYCODE_DPAD_DOWN: case KeyEvent.KEYCODE_DPAD_LEFT:
            case KeyEvent.KEYCODE_DPAD_RIGHT: case KeyEvent.KEYCODE_DPAD_CENTER: case KeyEvent.KEYCODE_ENTER:
            case KeyEvent.KEYCODE_NUMPAD_ENTER: case KeyEvent.KEYCODE_BACK: case KeyEvent.KEYCODE_ESCAPE:
            case KeyEvent.KEYCODE_VOLUME_UP: case KeyEvent.KEYCODE_VOLUME_DOWN: case KeyEvent.KEYCODE_VOLUME_MUTE:
            case KeyEvent.KEYCODE_POWER: case KeyEvent.KEYCODE_SLEEP: case KeyEvent.KEYCODE_WAKEUP:
                return true;
            default:
                return false;
        }
    }
    private BroadcastReceiver screenOn;
    private long openedAt = 0;

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        screenOn = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) { openApp(); }
        };
        try { registerReceiver(screenOn, new IntentFilter(Intent.ACTION_SCREEN_ON)); } catch (Exception e) { }
        openApp();   // efter start (och när tjänsten slås på)
    }

    @Override
    protected boolean onKeyEvent(KeyEvent e) {
        if (locked() && !lockAllows(e.getKeyCode())) {   // kodlåset: knappen stoppas, Kontor fram
            if (e.getAction() == KeyEvent.ACTION_UP) openApp();
            return true;
        }
        if (e.getKeyCode() != KeyEvent.KEYCODE_HOME) return false;
        if (e.getAction() == KeyEvent.ACTION_UP) openApp();
        return true;   // startskärmen får inte knappen
    }

    private void openApp() {
        allowLauncher = false;
        long now = System.currentTimeMillis();
        if (now - openedAt < 800) return;   // en gång per knapptryck
        openedAt = now;
        try {
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(i);
        } catch (Exception e) { }
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
        CharSequence p = event.getPackageName();
        if (p == null) return;
        String pkg = p.toString();
        if (pkg.equals(getPackageName())) { allowLauncher = false; return; }
        // Kodlåset: ingen annan app får ligga framme (systemets egna lager, som volymen och tangentbordet, får det).
        if (locked() && !pkg.equals("com.android.systemui") && !pkg.equals("android") && !pkg.startsWith("com.google.android.inputmethod")) {
            openApp();
            return;
        }
        if (pkg.equals(LAUNCHER) || pkg.equals("com.google.android.tungsten.setupwraith")) {
            if (!allowLauncher) openApp();
            return;
        }
        // En annan app öppnades (inte systemets egna lager): valet att visa Google TV gäller inte längre.
        if (!pkg.equals("com.android.systemui") && !pkg.equals("android") && !pkg.startsWith("com.google.android.inputmethod")
                && !pkg.startsWith("com.google.android.katniss") && !pkg.startsWith("com.google.android.tvrecommendations")) {
            allowLauncher = false;
        }
    }

    @Override
    public void onInterrupt() { }

    @Override
    public void onDestroy() {
        if (screenOn != null) { try { unregisterReceiver(screenOn); } catch (Exception e) { } }
        super.onDestroy();
    }
}
