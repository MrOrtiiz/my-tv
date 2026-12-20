package io.freemytv.projektor;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.role.RoleManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.media.tv.TvContract;
import android.media.tv.TvInputInfo;
import android.media.tv.TvInputManager;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.util.Log;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/**
 * Free My TV på kompisens projektor (HY300 Pro+, Android 14): ett WebView med samma hemskärm som The Frame och LG
 * (tv/ i MrOrtiiz/my-tv). Laddaren (assets/index.html) hämtar den senaste koden från GitHub vid varje start; utan
 * internet visas den inbyggda kopian (assets/app/). Sidan och apparnas ikoner serveras från appen själv under
 * https://appassets.androidplatform.net/ (Androids adress för just det), så sidan har ett fast ursprung och sin lagring.
 * Hemskärmen når projektorn genom bryggan window.FMTVAndroid (Bridge nedan): apparna, öppna en app, ingångar,
 * inställningar, YouTube, info. Tillbaka-knappen skickas till sidan som tangent 461, som på LG.
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String START = "https://" + HOST + "/index.html";
    static final int BACK_KEY = 461;
    static final int ASK_HOME = 7;
    /** Paketet för IPTV-appen (PROFILE=iptv i android/build.sh): samma app, som visar iptv/ i stället för hemskärmen. */
    static final String IPTV_PKG = "io.freemytv.iptv";

    /** IPTV-appen (iptv/ från GitHub, android/iptv.js): Samsungs tangentkoder, ingen fråga om startskärmen. */
    boolean iptvApp() { return getPackageName().endsWith(".iptv"); }

    private FrameLayout root;
    private WebView web;
    private MediaBridge media;   // Kontor: Spotify (kontor/spotify.js)

    private MediaBridge media() { if (media == null) media = new MediaBridge(this); return media; }
    private SharedPreferences prefs;
    private OrtiVoice orti;
    private HejOrti hej;          // Paddan: "Hej ORTI" (HejOrti.java), på när sidan ber om det
    private boolean hejWanted;    // sidan vill lyssna; pausas när appen inte syns
    private float hejCutoff = -1f;
    private static final int REQ_MIC = 71;
    private static final int REQ_CAM = 72;

    // Paddan: rörelsevakten (Rorelse.java). Efter dimMs utan rörelse eller tryck blir skärmen svart och nästan släckt
    // (fönstret håller den ändå på, så den låser sig inte); rörelse framför kameran, ett tryck eller "Hej ORTI" väcker.
    // Rörelsen blir också binary_sensor.paddan_rorelse i Home Assistant (REST, /api/states), om sidan gett adress och token.
    private Rorelse rorelse;
    private boolean rorelseWanted, dimmed, swallow;
    // Kameran i vakten (2026-12-20, Yuri: "inaktivera rörelsevakten och låt oss ha bara aktivering vid touch"): av =
    // skärmen blir svart efter dimMs utan tryck och väcks bara av ett tryck eller "Hej ORTI", kameran används inte.
    private boolean kameraWanted = true;
    // Nattläget (2026-12-19, Yuri: batteriet tog slut över natten): kameran och "Hej ORTI" av, skärmen svart med lägsta
    // ljuset och sidan osynlig (ritas inte). Ett tryck väcker en minut i taget. Sidan (android/padda.js) slår på och av.
    private boolean natt;
    private static final long NATT_VAKEN_MS = 60000L;
    private long dimMs = 5 * 60000L;
    private View curtain;
    private String haUrl = "", haToken = "";
    private boolean haMotion;
    private final java.util.concurrent.ExecutorService haPool = java.util.concurrent.Executors.newSingleThreadExecutor();
    private static final long HA_OFF_MS = 60000L;   // sensorn går till "off" en minut efter senaste rörelsen
    private final Runnable dimTask = new Runnable() { public void run() { dim(); } };
    private final Runnable haOffTask = new Runnable() { public void run() { haMotion = false; haPost("off"); } };

    /** O.R.T.I.:s röst (OrtiVoice): skapas första gången sidan ber om den; händelserna går till window.Orti._native. */
    private synchronized OrtiVoice orti() {
        if (orti == null) orti = new OrtiVoice(this, new OrtiVoice.Sink() {
            public void send(final String json) {
                runOnUiThread(new Runnable() { public void run() {
                    if (web != null) web.evaluateJavascript("window.Orti&&Orti._native(" + json + ")", null);
                } });
            }
        });
        return orti;
    }

    /** "Hej ORTI" (HejOrti.java): skapas första gången; händelserna går till window.HejOrti._native. */
    private synchronized HejOrti hej() {
        if (hej == null) hej = new HejOrti(this, new HejOrti.Sink() {
            public void send(final String json) {
                runOnUiThread(new Runnable() { public void run() {
                    if (json.indexOf("\"ev\":\"wake\"") >= 0) awake();   // väckordet väcker också skärmen
                    if (web != null) web.evaluateJavascript("window.HejOrti&&HejOrti._native(" + json + ")", null);
                } });
            }
        });
        return hej;
    }

    private boolean micAllowed() {
        return Build.VERSION.SDK_INT < 23 || checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    /** Startar lyssnandet om sidan vill och appen syns: "ok", "perm" (frågar om mikrofonen), "nolib", "nomodel". */
    private String hejStart() {
        if (!hejWanted) return "off";
        if (natt) return "natt";
        if (!micAllowed()) {
            if (Build.VERSION.SDK_INT >= 23) runOnUiThread(new Runnable() { public void run() {
                requestPermissions(new String[] {android.Manifest.permission.RECORD_AUDIO}, REQ_MIC);
            } });
            return "perm";
        }
        return hej().start(hejCutoff);
    }

    // MARK: - Rörelsevakten (Paddan)

    private boolean camAllowed() {
        return Build.VERSION.SDK_INT < 23 || checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    private void rorelseEvent(String ev) {
        if (web != null) web.evaluateJavascript("window.Rorelse&&Rorelse._native({ev:'" + ev + "'})", null);
    }

    /** Startar kameran om sidan vill: "ok", "perm" (frågar om kameran), "nocam", "error", "off". */
    private String rorelseStart() {
        if (!rorelseWanted) return "off";
        if (!kameraWanted) { if (rorelse != null) rorelse.stop(); return "ok"; }   // bara tryck väcker
        if (!camAllowed()) {
            if (Build.VERSION.SDK_INT >= 23) runOnUiThread(new Runnable() { public void run() {
                requestPermissions(new String[] {android.Manifest.permission.CAMERA}, REQ_CAM);
            } });
            return "perm";
        }
        if (rorelse == null) rorelse = new Rorelse(new Rorelse.Sink() { public void motion() { onMotion(); } });
        return rorelse.start();
    }

    private void rorelseStop() {
        if (rorelse != null) rorelse.stop();
        if (root != null) root.removeCallbacks(dimTask);
        undim();
    }

    /** Någon rör sig framför plattan: väck, vänta om med att dimma, och tala om det för Home Assistant. */
    private void onMotion() {
        awake();
        if (root != null) { root.removeCallbacks(haOffTask); root.postDelayed(haOffTask, HA_OFF_MS); }
        if (!haMotion) { haMotion = true; haPost("on"); }
    }

    /** Vaken: bort med det svarta och räkna om tiden till nästa dimning (rörelse, tryck, väckordet). */
    private void awake() {
        if ((!rorelseWanted && !natt) || root == null) return;
        boolean was = dimmed;
        undim();
        root.removeCallbacks(dimTask);
        root.postDelayed(dimTask, natt ? NATT_VAKEN_MS : dimMs);
        if (was) rorelseEvent("vaken");
    }

    private void dim() {
        if ((!rorelseWanted && !natt) || dimmed || root == null) return;
        dimmed = true;
        if (curtain == null) { curtain = new View(this); curtain.setBackgroundColor(0xFF000000); }
        if (curtain.getParent() == null) root.addView(curtain, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = natt ? 0f : 0.01f;   // 0 = så mörkt plattan kan
        getWindow().setAttributes(lp);
        if (web != null) web.setVisibility(View.INVISIBLE);   // bakom det svarta ritas ingenting (ugglan, bilderna)
        rorelseEvent("vila");
    }

    private void undim() {
        if (!dimmed) return;
        dimmed = false;
        if (curtain != null && curtain.getParent() != null) root.removeView(curtain);
        if (web != null) web.setVisibility(View.VISIBLE);
        WindowManager.LayoutParams lp = getWindow().getAttributes();
        lp.screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE;
        getWindow().setAttributes(lp);
    }

    /** binary_sensor.paddan_rorelse i Home Assistant (POST /api/states), i bakgrunden; fel tystas. */
    private void haPost(final String state) {
        final String url = haUrl, token = haToken;
        if (url.length() == 0 || token.length() == 0) return;
        haPool.execute(new Runnable() { public void run() {
            java.net.HttpURLConnection c = null;
            try {
                c = (java.net.HttpURLConnection) new java.net.URL(url + "/api/states/binary_sensor.paddan_rorelse").openConnection();
                c.setConnectTimeout(5000);
                c.setReadTimeout(5000);
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setRequestProperty("Authorization", "Bearer " + token);
                c.setRequestProperty("Content-Type", "application/json");
                JSONObject attr = new JSONObject().put("friendly_name", "Rörelse vid Paddan").put("device_class", "motion")
                        .put("icon", state.equals("on") ? "mdi:motion-sensor" : "mdi:motion-sensor-off");
                byte[] body = new JSONObject().put("state", state).put("attributes", attr).toString().getBytes("UTF-8");
                c.getOutputStream().write(body);
                c.getResponseCode();
            } catch (Exception e) {
                Log.w("FMTV", "rörelsen till Home Assistant: " + e);
            } finally {
                if (c != null) c.disconnect();
            }
        } });
    }

    @Override
    public boolean dispatchTouchEvent(android.view.MotionEvent e) {
        int a = e.getActionMasked();
        if ((rorelseWanted || natt) && dimmed && a == android.view.MotionEvent.ACTION_DOWN) { swallow = true; awake(); }   // första trycket bara väcker
        if (swallow) {
            if (a == android.view.MotionEvent.ACTION_UP || a == android.view.MotionEvent.ACTION_CANCEL) swallow = false;
            return true;
        }
        if ((rorelseWanted || natt) && a == android.view.MotionEvent.ACTION_DOWN) awake();
        return super.dispatchTouchEvent(e);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == REQ_CAM) {
            final String r = camAllowed() ? rorelseStart() : "denied";
            if (web != null) web.evaluateJavascript("window.Rorelse&&Rorelse._native({ev:'perm',result:'" + r + "'})", null);
            return;
        }
        if (code != REQ_MIC) return;
        final String r = micAllowed() ? hejStart() : "denied";
        if (web != null) web.evaluateJavascript("window.HejOrti&&HejOrti._native({ev:'perm',result:'" + r + "'})", null);
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("fmtv", MODE_PRIVATE);
        root = new FrameLayout(this);
        root.setBackgroundColor(0xFF0B0B0D);
        setContentView(root);
        immersive();
        makeWeb();
        // Första starten: fråga om Free My TV får bli startskärmen (en gång; sedan under Genvägar).
        if (!iptvApp() && !isHome() && !prefs.getBoolean("askedHome", false)) {
            prefs.edit().putBoolean("askedHome", true).apply();
            root.postDelayed(new Runnable() { public void run() { askHome(); } }, 4000);
        }
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    private void makeWeb() {
        // Paddan (io.freemytv.padda): sidan går att felsöka från Chrome på Macen (chrome://inspect) via USB.
        if (getPackageName().endsWith(".padda")) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0B0B0D);
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);          // sidan är 1920 × 1080 (viewport) och skalas till projektorns 1280 × 720
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setAllowFileAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);   // IPTV- och Plex-adresser är ofta http
        // Sidans console.log och JavaScript-fel i loggen (adb logcat -s FMTV-JS), för felsökning på gamla WebView.
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.i("FMTV-JS", m.messageLevel() + " " + m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }
        });
        web.setWebViewClient(new Client());
        web.addJavascriptInterface(new Bridge(), "FMTVAndroid");
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.requestFocus();
        web.loadUrl(START);
    }

    /** Sidans process dog (minnet tog slut): ett nytt WebView i stället för att hela appen stängs. */
    private void remakeWeb() {
        if (web != null) {
            root.removeView(web);
            try { web.destroy(); } catch (Exception e) { }
        }
        makeWeb();
    }

    // MARK: - Tangenter

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if (k == KeyEvent.KEYCODE_BACK || k == KeyEvent.KEYCODE_ESCAPE) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && web != null) key(iptvApp() ? 10009 : BACK_KEY);
            return true;
        }
        // IPTV-appen (iptv/app.js) väntar sig Samsungs koder för kanal- och mediaknapparna.
        int tz = iptvApp() ? tizenKey(k) : 0;
        if (tz != 0) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && web != null) key(tz);
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    static int tizenKey(int k) {
        switch (k) {
            case KeyEvent.KEYCODE_CHANNEL_UP: case KeyEvent.KEYCODE_PAGE_UP: return 427;
            case KeyEvent.KEYCODE_CHANNEL_DOWN: case KeyEvent.KEYCODE_PAGE_DOWN: return 428;
            case KeyEvent.KEYCODE_MEDIA_PLAY: return 415;
            case KeyEvent.KEYCODE_MEDIA_PAUSE: return 19;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: return 10252;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: return 417;
            case KeyEvent.KEYCODE_MEDIA_REWIND: return 412;
            case KeyEvent.KEYCODE_MEDIA_STOP: return 413;
            default: return 0;
        }
    }

    /** En tangent till sidan, som om fjärrkontrollen skickat den (keyCode går inte att sätta på ett vanligt KeyboardEvent). */
    private void key(int code) {
        web.evaluateJavascript("(function(){var e=document.createEvent('Event');e.initEvent('keydown',true,true);"
                + "Object.defineProperty(e,'keyCode',{get:function(){return " + code + "}});"
                + "Object.defineProperty(e,'which',{get:function(){return " + code + "}});"
                + "(document.activeElement||document).dispatchEvent(e);})()", null);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        // IPTV-appen öppnad igen av Free My TV (ny länk, en match att spela): som Samsungs appcontrol-händelse.
        if (iptvApp() && web != null) web.evaluateJavascript("window.dispatchEvent(new Event('appcontrol'))", null);
        // Kodkanalen från adb (--es ref <gren>, jobbets TV): laddaren läser den, så appen startar om sidan.
        else if (web != null && intent != null && intent.getStringExtra("ref") != null) web.loadUrl(START);
    }

    /**
     * Det Free My TV skickade med när IPTV-appen öppnades: {link, play} (som Samsungs appcontrol-data). På jobbets TV
     * också {ref}: kodkanalen från adb (android/index.html), som bara lämnas ut en gång.
     */
    String intentData() {
        JSONObject o = new JSONObject();
        Intent i = getIntent();
        try {
            if (i != null) for (String k : new String[]{"link", "play", "ref"}) {
                String v = i.getStringExtra(k);
                if (v != null) o.put(k, v);
            }
            if (i != null && i.hasExtra("ref")) i.removeExtra("ref");
        } catch (Exception e) { }
        return o.toString();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) { web.onPause(); web.pauseTimers(); }
        if (hej != null) hej.stop();   // andra appar får mikrofonen   // inget som rör sig bakom Netflix (1 GB minne)
        if (media != null) media.stop();   // ljudmätaren bara när Kontor syns (spotify.js startar den igen)
        if (rorelseWanted) rorelseStop();  // kameran bara när My TV syns
    }

    @Override
    protected void onResume() {
        super.onResume();
        immersive();
        if (web != null) { web.onResume(); web.resumeTimers(); web.requestFocus(); }
        if (hejWanted && micAllowed()) hejStart();
        if (rorelseWanted && !natt && camAllowed()) { rorelseStart(); awake(); }
        else if (natt) awake();
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) immersive();
    }

    @Override
    protected void onDestroy() {
        if (orti != null) orti.shutdown();
        if (hej != null) hej.stop();
        if (media != null) media.stop();
        if (rorelse != null) rorelse.stop();
        haPool.shutdownNow();
        if (web != null) { root.removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }

    // MARK: - Startskärmen

    boolean isHome() {
        try {
            ResolveInfo ri = getPackageManager().resolveActivity(
                    new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY);
            return ri != null && ri.activityInfo != null && getPackageName().equals(ri.activityInfo.packageName);
        } catch (Exception e) {
            return false;
        }
    }

    /** Ber Android göra Free My TV till startskärmen: rollfrågan (Android 10+), annars inställningen för startskärm. */
    boolean askHome() {
        if (Build.VERSION.SDK_INT >= 29) {
            try {
                RoleManager rm = getSystemService(RoleManager.class);
                if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_HOME) && !rm.isRoleHeld(RoleManager.ROLE_HOME)) {
                    startActivityForResult(rm.createRequestRoleIntent(RoleManager.ROLE_HOME), ASK_HOME);
                    return true;
                }
            } catch (Exception e) { }
        }
        return start(new Intent(Settings.ACTION_HOME_SETTINGS));
    }

    /** Enhetens egen startskärm (projektorn: skärpa, keystone och projektionsläge; stickan: Google TV): den andra appen som
     *  är startskärm. Google TV:s startsida först; Googles reservskärm (setupwraith) och inställningarnas aldrig. */
    boolean stockHome() {
        PackageManager pm = getPackageManager();
        HomeKeyService.allowLauncher = true;   // knappen Google TV: tjänsten låter startsidan synas
        Intent gtv = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage("com.google.android.apps.tv.launcherx");
        try { if (pm.resolveActivity(gtv, 0) != null && start(gtv)) return true; } catch (Exception e) { }
        List<ResolveInfo> list = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), 0);
        for (ResolveInfo ri : list) {
            String pkg = ri.activityInfo.packageName;
            if (pkg.equals(getPackageName()) || pkg.equals("com.android.settings") || pkg.startsWith("com.android.tv.settings")
                    || pkg.equals("com.android.provision") || pkg.equals("com.google.android.tungsten.setupwraith")) continue;
            Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
                    .setComponent(new ComponentName(pkg, ri.activityInfo.name));
            if (start(i)) return true;
        }
        return false;
    }

    // MARK: - Öppna saker

    boolean start(Intent i) {
        if (i == null) return false;
        final Intent intent = i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            if (intent.getComponent() == null && getPackageManager().resolveActivity(intent, 0) == null) return false;
        } catch (Exception e) {
            return false;
        }
        runOnUiThread(new Runnable() {
            public void run() {
                try { startActivity(intent); } catch (Exception e) { }
            }
        });
        return true;
    }

    boolean installed(String pkg) {
        try { getPackageManager().getPackageInfo(pkg, 0); return true; } catch (Exception e) { return false; }
    }

    // MARK: - Sidan och ikonerna, från appen själv

    private static final Map<String, String> TYPES = new HashMap<String, String>();
    static {
        TYPES.put("html", "text/html"); TYPES.put("js", "application/javascript"); TYPES.put("css", "text/css");
        TYPES.put("json", "application/json"); TYPES.put("png", "image/png"); TYPES.put("svg", "image/svg+xml");
        TYPES.put("jpg", "image/jpeg"); TYPES.put("jpeg", "image/jpeg"); TYPES.put("webp", "image/webp");
        TYPES.put("gif", "image/gif"); TYPES.put("woff2", "font/woff2"); TYPES.put("woff", "font/woff");
        TYPES.put("ttf", "font/ttf"); TYPES.put("otf", "font/otf"); TYPES.put("txt", "text/plain");
        TYPES.put("mp3", "audio/mpeg"); TYPES.put("mp4", "video/mp4");
    }

    private WebResourceResponse respond(String type, int status, InputStream data) {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Access-Control-Allow-Origin", "*");
        h.put("Cache-Control", "no-cache");
        boolean text = type.startsWith("text/") || type.endsWith("javascript") || type.endsWith("json") || type.endsWith("svg+xml");
        return new WebResourceResponse(type, text ? "utf-8" : null, status, status == 200 ? "OK" : "Not Found", h,
                data != null ? data : new ByteArrayInputStream(new byte[0]));
    }

    private WebResourceResponse serve(Uri url) {
        String path = url.getPath();
        if (path == null || path.equals("/") || path.isEmpty()) path = "/index.html";
        if (path.startsWith("/icon/")) return icon(path.substring(6));
        if (path.contains("..")) return respond("text/plain", 404, null);
        String name = path.substring(1), ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
        String type = TYPES.containsKey(ext) ? TYPES.get(ext) : "application/octet-stream";
        try {
            return respond(type, 200, getAssets().open(name));
        } catch (Exception e) {
            return respond("text/plain", 404, null);
        }
    }

    /** En apps ikon som PNG (192 × 192): Android TV-appars banner är bred, så appens vanliga ikon. */
    private WebResourceResponse icon(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            Drawable d = pm.getApplicationIcon(pkg);
            Bitmap b = Bitmap.createBitmap(192, 192, Bitmap.Config.ARGB_8888);
            Canvas c = new Canvas(b);
            d.setBounds(0, 0, 192, 192);
            d.draw(c);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            b.compress(Bitmap.CompressFormat.PNG, 100, out);
            b.recycle();
            WebResourceResponse r = respond("image/png", 200, new ByteArrayInputStream(out.toByteArray()));
            Map<String, String> h = r.getResponseHeaders();
            h.put("Cache-Control", "max-age=86400");
            r.setResponseHeaders(h);
            return r;
        } catch (Exception e) {
            return respond("text/plain", 404, null);
        }
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            return u != null && HOST.equals(u.getHost()) ? serve(u) : null;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            return u == null || !HOST.equals(u.getHost());   // sidan lämnar aldrig appen
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (view == web) {
                web = null;
                root.post(new Runnable() { public void run() { remakeWeb(); } });
            }
            return true;
        }
    }

    // MARK: - Bryggan (window.FMTVAndroid i tv/tv.js)

    private class Bridge {
        /** Kontor (kontor/spotify.js): det Spotify spelar, omslaget, spela/pausa/nästa och musikens ljudnivå. */
        @JavascriptInterface public String mediaState() { return media().state(); }
        @JavascriptInterface public String mediaCover() { return media().cover(); }
        @JavascriptInterface public boolean mediaControl(String action) { return media().control(action); }
        @JavascriptInterface public String musicMeter(boolean on) { return media().meter(on); }
        @JavascriptInterface public String musicLevels() { return media().levels(); }

        /** Kontor: håll skärmen vaken medan appen syns (FLAG_KEEP_SCREEN_ON), så att stickans skärmsläckare (Ambient mode)
         *  och viloläge inte startar ovanpå Kontors egen skärmsläckare. Flaggan gäller bara när fönstret syns. */
        @JavascriptInterface
        public void keepScreenOn(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        /** Apparna: [{id: paket, title}], Android TV-apparna (leanback) först, sedan de vanliga. */
        /** Kodlåset på jobbets TV (kontor/kodlas.js): på/av, förnyas var femte sekund (HomeKeyService.locked). */
        @JavascriptInterface
        public void setLock(boolean on) { HomeKeyService.setLock(on); }

        @JavascriptInterface
        public String apps() {
            PackageManager pm = getPackageManager();
            Map<String, String> found = new LinkedHashMap<String, String>();
            String[] cats = {Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER};
            for (String cat : cats) {
                List<ResolveInfo> list;
                try { list = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(cat), 0); }
                catch (Exception e) { continue; }
                for (ResolveInfo ri : list) {
                    String pkg = ri.activityInfo.packageName;
                    if (pkg.equals(getPackageName()) || found.containsKey(pkg)) continue;
                    CharSequence label = ri.loadLabel(pm);
                    found.put(pkg, label != null ? label.toString() : pkg);
                }
            }
            JSONArray out = new JSONArray();
            try {
                for (Map.Entry<String, String> e : found.entrySet()) out.put(new JSONObject().put("id", e.getKey()).put("title", e.getValue()));
            } catch (Exception e) { }
            return out.toString();
        }

        @JavascriptInterface
        public boolean launch(String pkg) {
            if ("stockhome".equals(pkg)) return stockHome();
            PackageManager pm = getPackageManager();
            Intent i = null;
            try { i = pm.getLeanbackLaunchIntentForPackage(pkg); } catch (Exception e) { }
            if (i == null) { try { i = pm.getLaunchIntentForPackage(pkg); } catch (Exception e) { } }
            if (i == null) return false;
            i.addFlags(Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            return start(i);
        }

        /** Ingångarna (HDMI) som Android känner till och som något kan öppna: [{id, label}]. */
        @JavascriptInterface
        public String inputs() {
            JSONArray out = new JSONArray();
            try {
                TvInputManager tim = (TvInputManager) getSystemService(TV_INPUT_SERVICE);
                if (tim == null) return "[]";
                for (TvInputInfo info : tim.getTvInputList()) {
                    if (!info.isPassthroughInput() || info.getParentId() != null) continue;
                    Intent v = new Intent(Intent.ACTION_VIEW, TvContract.buildChannelUriForPassthroughInput(info.getId()));
                    if (getPackageManager().resolveActivity(v, 0) == null) continue;
                    CharSequence label = info.loadLabel(MainActivity.this);
                    out.put(new JSONObject().put("id", info.getId()).put("label", label != null ? label.toString() : ""));
                }
            } catch (Exception e) { }
            return out.toString();
        }

        @JavascriptInterface
        public boolean openInput(String id) {
            return start(new Intent(Intent.ACTION_VIEW, TvContract.buildChannelUriForPassthroughInput(id)));
        }

        /** Projektorns inställningar: den vanliga, annars Android TV:s egen, annars projektorns startskärm. */
        @JavascriptInterface
        public boolean settings() {
            if (start(new Intent(Settings.ACTION_SETTINGS))) return true;
            Intent tv = new Intent().setComponent(new ComponentName("com.android.tv.settings", "com.android.tv.settings.MainSettings"));
            if (installed("com.android.tv.settings") && start(tv)) return true;
            return stockHome();
        }

        @JavascriptInterface
        public boolean youtube(String video) {
            String[] pkgs = {"com.google.android.youtube.tv", "com.google.android.youtube", null};
            for (String pkg : pkgs) {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/watch?v=" + Uri.encode(video)));
                if (pkg != null) { if (!installed(pkg)) continue; i.setPackage(pkg); }
                if (start(i)) return true;
            }
            return false;
        }

        @JavascriptInterface
        public String about() {
            JSONObject o = new JSONObject();
            try {
                String version = "";
                try { version = getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { }
                o.put("model", (Build.MANUFACTURER + " " + Build.MODEL).trim());
                o.put("firmware", Build.DISPLAY);
                o.put("system", "Android " + Build.VERSION.RELEASE);
                o.put("version", version);
                o.put("ip", ip());
            } catch (Exception e) { }
            return o.toString();
        }

        /**
         * Nätet just nu (kontorets Neural Intelligence): {type: wifi|ethernet|other|none, ssid, rssi (dBm), level (0–4),
         * mhz, mbps, loc (platsbehörigheten finns: Android visar bara nätets namn med den)}. Kräver ACCESS_WIFI_STATE.
         */
        @JavascriptInterface
        public String network() {
            JSONObject o = new JSONObject();
            try {
                ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
                NetworkInfo ni = cm != null ? cm.getActiveNetworkInfo() : null;
                String type = ni == null || !ni.isConnected() ? "none" : ni.getType() == ConnectivityManager.TYPE_WIFI ? "wifi"
                    : ni.getType() == ConnectivityManager.TYPE_ETHERNET ? "ethernet" : "other";
                o.put("type", type);
                o.put("ip", ip());
                if ("wifi".equals(type)) {
                    WifiManager wm = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
                    WifiInfo wi = wm != null ? wm.getConnectionInfo() : null;
                    if (wi != null) {
                        String ssid = wi.getSSID() == null ? "" : wi.getSSID();
                        if (ssid.length() > 1 && ssid.startsWith("\"") && ssid.endsWith("\"")) ssid = ssid.substring(1, ssid.length() - 1);
                        if ("<unknown ssid>".equals(ssid) || "0x".equals(ssid)) ssid = "";
                        o.put("ssid", ssid);
                        o.put("rssi", wi.getRssi());
                        o.put("level", WifiManager.calculateSignalLevel(wi.getRssi(), 5));
                        o.put("mhz", wi.getFrequency());
                        o.put("mbps", wi.getLinkSpeed());
                    }
                }
                o.put("loc", Build.VERSION.SDK_INT < 23 || checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED);
            } catch (Throwable e) {
                try { o.put("error", String.valueOf(e.getMessage())); } catch (Exception x) { }
            }
            return o.toString();
        }

        /** Litet minne (HY300 Pro+: 1 GB): hemskärmens lätta läge, utan skuggor och glas. */
        @JavascriptInterface
        public boolean lowRam() {
            try {
                ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
                ActivityManager.MemoryInfo m = new ActivityManager.MemoryInfo();
                am.getMemoryInfo(m);
                return am.isLowRamDevice() || m.totalMem < 1700L * 1024 * 1024;
            } catch (Exception e) {
                return true;
            }
        }

        @JavascriptInterface
        public String zone() {
            return TimeZone.getDefault().getID();
        }

        @JavascriptInterface
        public boolean isHome() {
            return MainActivity.this.isHome();
        }

        @JavascriptInterface
        public boolean makeHome() {
            runOnUiThread(new Runnable() { public void run() { askHome(); } });
            return true;
        }

        // MARK: O.R.T.I.:s röst (kontor/orti.js)

        /** De svenska rösterna på enheten (JSON); {ready: false} medan talsyntesen startar. */
        @JavascriptInterface
        public String ortiVoices() { return orti().voices(); }

        /** Läser upp: {id, text eller ssml, engine, voice, rate, pitch, volume, key, region}; svaret kommer som händelser. */
        @JavascriptInterface
        public boolean ortiSpeak(String json) { orti().speak(json); return true; }

        @JavascriptInterface
        public void ortiStop() { orti().stop(); }

        // MARK: "Hej ORTI" (Paddan, HejOrti.java)

        /** Lyssna efter väckordet (on) eller sluta: "ok", "perm", "nolib" (appen saknar motorn), "nomodel", "off".
         *  cutoff: känsligheten (0–1, lägre = känsligare), eller 0 för modellens egen. */
        @JavascriptInterface
        public String hejOrti(boolean on, double cutoff) {
            hejWanted = on;
            hejCutoff = (float) cutoff;
            if (!on) { if (hej != null) hej.stop(); return "off"; }
            if (hej != null && hej.running() && hejCutoff != hej.cutoff()) hej.stop();   // ny känslighet: starta om
            return hejStart();
        }

        /** Talet är slut (Assist har hört klart): lyssna efter ordet igen. */
        @JavascriptInterface
        public void hejOrtiDone() { if (hej != null) hej.done(); }

        /** Lyssna nu utan väckordet (ett tryck på ugglan i O.R.T.I. Hem): true om lyssnandet startade. */
        @JavascriptInterface
        public boolean hejOrtiNow() { return hej != null && hej.now(); }

        // MARK: Rörelsevakten (Paddan, Rorelse.java)

        /** Vakten på eller av. minutes: tid utan rörelse innan skärmen blir svart. url/token: Home Assistant för
         *  sensorn (tomma = ingen sensor). Svarar "ok", "perm", "nocam", "error" eller "off". Går att anropa igen
         *  för att byta tid eller Home Assistant utan att kameran startas om. */
        @JavascriptInterface
        public String rorelse(final boolean on, double minutes, String url, String token) {
            dimMs = (long) (Math.max(0.5, Math.min(120, minutes > 0 ? minutes : 5)) * 60000);
            haUrl = url == null ? "" : url.trim().replaceAll("/+$", "");
            haToken = token == null ? "" : token.trim();
            final String[] r = {"off"};
            final java.util.concurrent.CountDownLatch done = new java.util.concurrent.CountDownLatch(1);
            runOnUiThread(new Runnable() { public void run() {
                try {
                    rorelseWanted = on;
                    if (natt) { if (rorelse != null) rorelse.stop(); r[0] = "natt"; return; }   // kameran väntar till morgonen
                    if (!on) rorelseStop();
                    else { r[0] = rorelseStart(); if ("ok".equals(r[0])) awake(); }
                } finally { done.countDown(); }
            } });
            try { done.await(3, java.util.concurrent.TimeUnit.SECONDS); } catch (InterruptedException e) { }
            return r[0];
        }

        /** Nattläget på eller av (android/padda.js efter schemat). På: kameran och "Hej ORTI" av, skärmen svart direkt.
         *  Av: allt tillbaka som sidan bett om, och skärmen vaken. Svarar "ok". */
        @JavascriptInterface
        public String natt(final boolean on) {
            runOnUiThread(new Runnable() { public void run() {
                if (natt == on) return;
                natt = on;
                if (on) {
                    if (rorelse != null) rorelse.stop();
                    if (hej != null) hej.stop();
                    if (root != null) root.removeCallbacks(dimTask);
                    dimmed = false;
                    dim();
                } else {
                    undim();
                    if (hejWanted && micAllowed()) hejStart();
                    if (rorelseWanted && camAllowed()) rorelseStart();
                    if (rorelseWanted) awake(); else if (root != null) root.removeCallbacks(dimTask);
                }
            } });
            return "ok";
        }

        /** Kameran i vakten på eller av (android/padda.js, Prefs 'rorelse.kamera'). Av: skärmen dimmas ändå efter
         *  tiden utan tryck, men bara ett tryck eller "Hej ORTI" väcker den. */
        @JavascriptInterface
        public void rorelseKamera(final boolean on) {
            runOnUiThread(new Runnable() { public void run() {
                if (kameraWanted == on) return;
                kameraWanted = on;
                if (!on) { if (rorelse != null) rorelse.stop(); }
                else if (rorelseWanted && !natt) rorelseStart();
            } });
        }

        /** Håll vaken (sidan har något på gång, t.ex. O.R.T.I. svarar). */
        @JavascriptInterface
        public void rorelseVaken() { runOnUiThread(new Runnable() { public void run() { awake(); } }); }

        /** Finns motorn i appen (bara Paddan)? */
        @JavascriptInterface
        public boolean hejOrtiAvailable() { return WakeWord.available(); }

        /** Öppnar en https-adress i enhetens webbläsare (Paddan: O.R.T.I. på webben under Appar, 2026-12-18). */
        @JavascriptInterface
        public boolean openUrl(String url) {
            if (url == null || !url.startsWith("https://")) return false;
            return start(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        }

        /** Finns appen på enheten (t.ex. IPTV-appen, io.freemytv.iptv)? */
        @JavascriptInterface
        public boolean installed(String pkg) { return MainActivity.this.installed(pkg); }

        /** Öppnar en app med text-extra (JSON {nyckel: text}), som Samsungs launchAppControl: IPTV-appen med länken och matchen. */
        @JavascriptInterface
        public boolean launchWith(String pkg, String json) {
            Intent i = null;
            try { i = getPackageManager().getLeanbackLaunchIntentForPackage(pkg); } catch (Exception e) { }
            if (i == null) { try { i = getPackageManager().getLaunchIntentForPackage(pkg); } catch (Exception e) { } }
            if (i == null) return false;
            try {
                JSONObject o = new JSONObject(json);
                java.util.Iterator<String> it = o.keys();
                while (it.hasNext()) { String k = it.next(); i.putExtra(k, o.optString(k)); }
            } catch (Exception e) { }
            i.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            return start(i);
        }

        /** IPTV-appen: det den öppnades med ({link, play}, JSON). */
        @JavascriptInterface
        public String intentData() { return MainActivity.this.intentData(); }

        /** IPTV-appen: tillbaka till Free My TV (Kontor på stickan, annars startskärmen) och stäng sig själv. */
        @JavascriptInterface
        public void exitHome() {
            if (!launch("io.freemytv.kontor")) start(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME));
            runOnUiThread(new Runnable() { public void run() { finish(); } });
        }

        /** IPTV-appen: stäng (Samsungs getCurrentApplication().exit()). */
        @JavascriptInterface
        public void finishApp() {
            runOnUiThread(new Runnable() { public void run() { finish(); } });
        }

        /** Tillbaka på hemskärmens första sida: inget när Free My TV är startskärmen, annars dit man kom ifrån. */
        @JavascriptInterface
        public void back() {
            // Kontor på stickan är alltid hemskärmen (Hem-knappen via HomeKeyService), också när Google TV är startskärm.
            if (MainActivity.this.isHome() || getPackageName().endsWith(".kontor")) return;
            runOnUiThread(new Runnable() { public void run() { moveTaskToBack(true); } });
        }
    }

    static String ip() {
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) {
                    if (a instanceof Inet4Address && !a.isLoopbackAddress()) return a.getHostAddress();
                }
            }
        } catch (Exception e) { }
        return "";
    }
}
