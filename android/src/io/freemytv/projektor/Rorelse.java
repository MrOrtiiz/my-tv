package io.freemytv.projektor;

import android.graphics.SurfaceTexture;
import android.hardware.Camera;
import android.os.SystemClock;

import java.util.List;

/**
 * Paddan: rörelsevakten (2026-12-18). Frontkameran visar en förhandsbild i lägsta upplösningen på en osynlig yta.
 * Ungefär tre bilder i sekunden delas in i 16 × 12 rutor; jämfört med förra bilden räknas rutorna vars ljus ändrats
 * mer än det som hela bilden ändrats (kamerans egen ljusreglering räknas bort). Många nog → sink.motion().
 * Ingen bild sparas eller skickas någonstans: bara rutornas medelljus finns i minnet, och bara till nästa bild.
 * Gamla Camera-API:t räcker (Android 10 på plattan) och har ingen extra beroende. Allt körs på huvudtråden: rutorna är
 * få och räknas på var fjärde bildpunkt.
 */
final class Rorelse implements Camera.PreviewCallback {
    interface Sink { void motion(); }

    private static final int GW = 16, GH = 12;
    private static final long EVERY_MS = 300;      // ~3 bilder/s
    private static final long SETTLE_MS = 2500;    // kameran ställer in ljuset efter start: ingen rörelse då
    private static final int CELL_DIFF = 14;       // ljusskillnad (0–255) för att en ruta ska räknas som ändrad
    private static final int MIN_CELLS = 5;        // så många ändrade rutor (av 192) = rörelse

    private final Sink sink;
    private Camera cam;
    private SurfaceTexture tex;
    private int w, h;
    private int[] prev;
    private long lastFrame, startedAt;

    Rorelse(Sink sink) { this.sink = sink; }

    boolean running() { return cam != null; }

    /** "ok", "nocam" (ingen kamera) eller "error" (upptagen eller nekad). */
    String start() {
        if (cam != null) return "ok";
        int n = Camera.getNumberOfCameras();
        if (n <= 0) return "nocam";
        int id = 0;
        Camera.CameraInfo info = new Camera.CameraInfo();
        for (int i = 0; i < n; i++) {
            Camera.getCameraInfo(i, info);
            if (info.facing == Camera.CameraInfo.CAMERA_FACING_FRONT) { id = i; break; }
        }
        try {
            cam = Camera.open(id);
            Camera.Parameters p = cam.getParameters();
            Camera.Size best = null;
            List<Camera.Size> sizes = p.getSupportedPreviewSizes();
            if (sizes != null) for (Camera.Size s : sizes) {
                if (s.width < 160) continue;
                if (best == null || s.width * s.height < best.width * best.height) best = s;
            }
            if (best != null) p.setPreviewSize(best.width, best.height);
            try {
                List<int[]> fps = p.getSupportedPreviewFpsRange();
                if (fps != null && !fps.isEmpty()) { int[] lo = fps.get(0); p.setPreviewFpsRange(lo[0], lo[1]); }
            } catch (Exception e) { }
            cam.setParameters(p);
            Camera.Size s = cam.getParameters().getPreviewSize();
            w = s.width; h = s.height;
            tex = new SurfaceTexture(42);
            cam.setPreviewTexture(tex);
            int bytes = w * h * 3 / 2;   // NV21
            cam.addCallbackBuffer(new byte[bytes]);
            cam.addCallbackBuffer(new byte[bytes]);
            cam.setPreviewCallbackWithBuffer(this);
            cam.startPreview();
            prev = null;
            startedAt = SystemClock.elapsedRealtime();
            return "ok";
        } catch (Exception e) {
            stop();
            return "error";
        }
    }

    void stop() {
        if (cam != null) {
            try { cam.setPreviewCallbackWithBuffer(null); } catch (Exception e) { }
            try { cam.stopPreview(); } catch (Exception e) { }
            try { cam.release(); } catch (Exception e) { }
            cam = null;
        }
        if (tex != null) { try { tex.release(); } catch (Exception e) { } tex = null; }
        prev = null;
    }

    @Override
    public void onPreviewFrame(byte[] data, Camera c) {
        try {
            long now = SystemClock.elapsedRealtime();
            if (data == null || now - lastFrame < EVERY_MS) return;
            lastFrame = now;
            int[] grid = grid(data);
            int[] old = prev;
            prev = grid;
            if (old == null || now - startedAt < SETTLE_MS) return;
            long shift = 0;
            for (int i = 0; i < grid.length; i++) shift += grid[i] - old[i];
            int mean = (int) (shift / grid.length);
            int changed = 0;
            for (int i = 0; i < grid.length; i++) if (Math.abs(grid[i] - old[i] - mean) > CELL_DIFF) changed++;
            if (changed >= MIN_CELLS) sink.motion();
        } finally {
            if (c != null && data != null) { try { c.addCallbackBuffer(data); } catch (Exception e) { } }
        }
    }

    /** Medelljuset (Y-planet i NV21) i 16 × 12 rutor, på var fjärde bildpunkt åt båda hållen. */
    private int[] grid(byte[] y) {
        int[] sum = new int[GW * GH], cnt = new int[GW * GH];
        for (int r = 0; r < h; r += 4) {
            int gy = r * GH / h, row = r * w;
            for (int x = 0; x < w; x += 4) {
                int g = gy * GW + x * GW / w;
                sum[g] += y[row + x] & 0xFF;
                cnt[g]++;
            }
        }
        for (int i = 0; i < sum.length; i++) sum[i] = cnt[i] > 0 ? sum[i] / cnt[i] : 0;
        return sum;
    }
}
