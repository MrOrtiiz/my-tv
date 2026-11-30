package io.freemytv.projektor;

import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.media.MediaMetadata;
import android.media.audiofx.Visualizer;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.SystemClock;
import android.util.Base64;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.List;

/**
 * Kontor: det Spotify spelar på stickan (kontor/spotify.js). Tre delar:
 *  - state(): titel, artist, album, omslag, spelar/pausad och position ur Spotifys mediasession (kräver att MediaListener
 *    är påslagen med adb; annars perm:false).
 *  - control(): spela, pausa, nästa, föregående (O.R.T.I. pausar för mötespåminnelser och fortsätter efteråt).
 *  - meter()/levels(): musikens frekvensband ur Androids Visualizer på ljudutgången (session 0), så att ringen kan följa
 *    musiken. Kräver RECORD_AUDIO (pm grant) och MODIFY_AUDIO_SETTINGS. Inget spelas in eller sparas: bara banden just nu.
 */
final class MediaBridge {
    private static final int BANDS = 24;
    private final Context ctx;
    private Visualizer vis;
    private final float[] bands = new float[BANDS];
    private volatile float level;
    private volatile long levelAt;
    private String artKey = "";
    private String artData = "";

    MediaBridge(Context c) { ctx = c.getApplicationContext(); }

    // MARK: - Mediasessionen

    /** Spotifys session (paketnamnet innehåller "spotify"); den som spelar går före. SecurityException utan behörighet. */
    private MediaController pick() {
        MediaSessionManager m = (MediaSessionManager) ctx.getSystemService(Context.MEDIA_SESSION_SERVICE);
        if (m == null) return null;
        List<MediaController> list = m.getActiveSessions(new ComponentName(ctx, MediaListener.class));
        MediaController best = null;
        for (MediaController c : list) {
            String p = c.getPackageName();
            if (p == null || p.toLowerCase().indexOf("spotify") < 0) continue;
            PlaybackState s = c.getPlaybackState();
            boolean playing = s != null && s.getState() == PlaybackState.STATE_PLAYING;
            if (best == null || playing) best = c;
        }
        return best;
    }

    private static String text(MediaMetadata md, String key, String alt) {
        CharSequence v = md.getText(key);
        if ((v == null || v.length() == 0) && alt != null) v = md.getText(alt);
        return v == null ? "" : v.toString();
    }

    /** Omslaget som en liten JPEG (data-URL), eller adressen när Spotify bara ger en länk. */
    private static String cover(MediaMetadata md) {
        Bitmap b = md.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
        if (b == null) b = md.getBitmap(MediaMetadata.METADATA_KEY_ART);
        if (b == null) b = md.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON);
        if (b != null) {
            try {
                int w = b.getWidth(), h = b.getHeight(), max = 240;
                if (w > max || h > max) {
                    float k = Math.min(max / (float) w, max / (float) h);
                    b = Bitmap.createScaledBitmap(b, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), true);
                }
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                b.compress(Bitmap.CompressFormat.JPEG, 82, out);
                return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
            } catch (Exception e) { }
        }
        String uri = md.getString(MediaMetadata.METADATA_KEY_ALBUM_ART_URI);
        if (uri == null) uri = md.getString(MediaMetadata.METADATA_KEY_ART_URI);
        return uri != null && uri.startsWith("https://") ? uri : "";
    }

    String state() {
        JSONObject o = new JSONObject();
        try {
            MediaController c;
            try { c = pick(); } catch (SecurityException e) { o.put("perm", false); return o.toString(); }
            o.put("perm", true);
            if (c == null) { o.put("active", false); return o.toString(); }
            o.put("active", true);
            o.put("pkg", c.getPackageName());
            PlaybackState s = c.getPlaybackState();
            int st = s == null ? PlaybackState.STATE_NONE : s.getState();
            o.put("state", st);
            o.put("playing", st == PlaybackState.STATE_PLAYING || st == PlaybackState.STATE_BUFFERING);
            MediaMetadata md = c.getMetadata();
            if (md != null) {
                String title = text(md, MediaMetadata.METADATA_KEY_TITLE, MediaMetadata.METADATA_KEY_DISPLAY_TITLE);
                String artist = text(md, MediaMetadata.METADATA_KEY_ARTIST, MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE);
                String album = text(md, MediaMetadata.METADATA_KEY_ALBUM, null);
                o.put("title", title);
                o.put("artist", artist);
                o.put("album", album);
                o.put("duration", md.getLong(MediaMetadata.METADATA_KEY_DURATION));
                String key = title + "|" + artist + "|" + album;
                if (!key.equals(artKey)) { artKey = key; artData = cover(md); }
                o.put("artKey", Integer.toHexString(key.hashCode()) + (artData.length() > 0 ? "" : "-"));
            }
            if (s != null) {
                long pos = s.getPosition();
                if (st == PlaybackState.STATE_PLAYING && s.getLastPositionUpdateTime() > 0) {
                    pos += (long) ((SystemClock.elapsedRealtime() - s.getLastPositionUpdateTime()) * s.getPlaybackSpeed());
                }
                o.put("position", pos);
            }
        } catch (Exception e) {
            try { o.put("error", String.valueOf(e.getMessage())); } catch (Exception x) { }
        }
        return o.toString();
    }

    /** Omslaget för spåret som state() senast såg (stort, därför ett eget anrop när artKey byts). */
    String cover() { return artData; }

    boolean control(String action) {
        MediaController c;
        try { c = pick(); } catch (SecurityException e) { return false; }
        if (c == null) return false;
        MediaController.TransportControls t = c.getTransportControls();
        if ("pause".equals(action)) t.pause();
        else if ("play".equals(action)) t.play();
        else if ("next".equals(action)) t.skipToNext();
        else if ("prev".equals(action)) t.skipToPrevious();
        else return false;
        return true;
    }

    // MARK: - Ljudnivån (Visualizer)

    /** Startar eller stoppar mätaren: "ok", "off", "perm" (RECORD_AUDIO saknas) eller "error:…". */
    synchronized String meter(boolean on) {
        if (!on) { release(); return "off"; }
        if (vis != null) return "ok";
        if (Build.VERSION.SDK_INT >= 23 && ctx.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            return "perm";
        }
        try {
            vis = new Visualizer(0);
            vis.setEnabled(false);
            int[] range = Visualizer.getCaptureSizeRange();
            vis.setCaptureSize(Math.max(range[0], Math.min(512, range[1])));
            vis.setScalingMode(Visualizer.SCALING_MODE_NORMALIZED);
            vis.setDataCaptureListener(new Visualizer.OnDataCaptureListener() {
                @Override public void onWaveFormDataCapture(Visualizer v, byte[] wave, int rate) { }
                @Override public void onFftDataCapture(Visualizer v, byte[] fft, int rate) { analyse(fft); }
            }, Math.min(Visualizer.getMaxCaptureRate(), 25000), false, true);
            vis.setEnabled(true);
            return "ok";
        } catch (Throwable e) {
            release();
            return "error:" + e.getClass().getSimpleName() + (e.getMessage() != null ? " " + e.getMessage() : "");
        }
    }

    private void release() {
        if (vis != null) {
            try { vis.setEnabled(false); } catch (Throwable e) { }
            try { vis.release(); } catch (Throwable e) { }
        }
        vis = null;
        level = 0;
    }

    /** FFT-bytesen: [0] = DC, [1] = Nyquist, sedan (re, im) per frekvens. Logaritmiska band, 0–1. */
    private void analyse(byte[] fft) {
        int n = fft.length / 2;
        if (n < 4) return;
        float sum = 0, bass = 0;
        for (int b = 0; b < BANDS; b++) {
            int lo = Math.max(1, (int) Math.floor(Math.pow(n, b / (float) BANDS)));
            int hi = Math.max(lo + 1, (int) Math.floor(Math.pow(n, (b + 1) / (float) BANDS)));
            float peak = 0;
            for (int k = lo; k < hi && k < n; k++) {
                float re = fft[2 * k], im = fft[2 * k + 1];
                float mag = (float) Math.sqrt(re * re + im * im);
                if (mag > peak) peak = mag;
            }
            // 0–181 i bytes → dB → 0–1 (tyst under ungefär 6 dB)
            float db = peak > 0 ? (float) (20 * Math.log10(peak)) : 0;
            float v = Math.max(0, Math.min(1, (db - 6) / 36f));
            synchronized (bands) { bands[b] = v; }
            sum += v;
            if (b < 5) bass += v;
        }
        level = Math.min(1, 0.6f * (bass / 5) + 0.4f * (sum / BANDS));
        levelAt = SystemClock.elapsedRealtime();
    }

    /** {"age": ms sedan senaste mätningen, "l": nivå, "b": [band]} – eller tomt när mätaren är av. */
    String levels() {
        if (vis == null) return "";
        StringBuilder sb = new StringBuilder(160);
        sb.append("{\"age\":").append(levelAt == 0 ? -1 : SystemClock.elapsedRealtime() - levelAt);
        sb.append(",\"l\":").append(Math.round(level * 1000) / 1000f).append(",\"b\":[");
        synchronized (bands) {
            for (int i = 0; i < BANDS; i++) { if (i > 0) sb.append(','); sb.append(Math.round(bands[i] * 100) / 100f); }
        }
        return sb.append("]}").toString();
    }

    void stop() { meter(false); }
}
