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
 * Läser inget innehåll på skärmen: tillgänglighetshändelserna används inte.
 */
public class HomeKeyService extends AccessibilityService {
    private BroadcastReceiver screenOn;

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
        if (e.getKeyCode() != KeyEvent.KEYCODE_HOME) return false;
        if (e.getAction() == KeyEvent.ACTION_UP) openApp();
        return true;   // startskärmen får inte knappen
    }

    private void openApp() {
        try {
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(i);
        } catch (Exception e) { }
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) { }

    @Override
    public void onInterrupt() { }

    @Override
    public void onDestroy() {
        if (screenOn != null) { try { unregisterReceiver(screenOn); } catch (Exception e) { } }
        super.onDestroy();
    }
}
