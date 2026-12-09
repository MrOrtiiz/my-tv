package io.freemytv.projektor;

import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.util.Base64;

import org.json.JSONObject;

import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Random;

/**
 * "Hej ORTI" på Paddan (2026-12-09): mikrofonen lyssnar hela tiden medan appen syns, och väckordsmotorn (WakeWord.java,
 * microWakeWord) letar efter ordet direkt på plattan. Inget ljud lämnar plattan förrän ordet hörts.
 *
 *   lyssna   AudioRecord 16 kHz mono, 10 ms i taget till motorn. Modellen: assets/wakeword/hej_orti.tflite med
 *            hej_orti.json (tränad i GitHub Actions, tools/hejorti/), annars reserven okay_nabu ("Okay Nabu").
 *   väckt    Sidan får {ev:'wake', word}. Sedan skickas ljudet till sidan ({ev:'audio', b64}, 100 ms i taget, PCM 16 kHz),
 *            som strömmar det till Home Assistants Assist (tv/hemstyr.js). Sidan säger till när talet är slut (done()),
 *            annars slutar strömmen efter 12 sekunder ({ev:'audio-end'}). Sedan lyssnar den efter ordet igen.
 *   paus     Stoppas när appen inte syns (onPause) och startas igen (onResume), så att andra appar får mikrofonen.
 */
final class HejOrti {
    interface Sink { void send(String json); }

    private static final int RATE = 16000, CHUNK = 160, STREAM_MAX_MS = 12000;
    private final Context ctx;
    private final Sink sink;
    private volatile boolean wanted, streaming;
    private volatile long streamStart;
    private Thread thread;
    private String word = "Hej ORTI";
    private float cutoff = -1f;

    HejOrti(Context ctx, Sink sink) { this.ctx = ctx; this.sink = sink; }

    /** Startar lyssnandet: "ok", "nolib" (inte Paddans app), "nomodel" eller "error:…". */
    synchronized String start(float cutoffOverride) {
        cutoff = cutoffOverride;
        if (!WakeWord.available()) return "nolib";
        if (thread != null && thread.isAlive()) { wanted = true; return "ok"; }
        if (modelName() == null) return "nomodel";
        wanted = true;
        thread = new Thread(new Runnable() { public void run() { loop(); } }, "HejOrti");
        thread.start();
        return "ok";
    }

    synchronized void stop() {
        wanted = false;
        streaming = false;
        Thread t = thread;
        thread = null;
        if (t != null) {
            t.interrupt();
            try { t.join(1500); } catch (InterruptedException e) { /* */ }   // mikrofonen släpps innan nästa start
        }
    }

    float cutoff() { return cutoff; }

    boolean running() { Thread t = thread; return t != null && t.isAlive(); }

    /** Sidan: talet är slut (Assist har hört klart), lyssna efter ordet igen. */
    void done() { streaming = false; }

    /** Sidan: lyssna nu utan väckordet (ett tryck på ugglan i O.R.T.I. Hem), som när ordet hörs. false = lyssnar inte. */
    boolean now() {
        if (!running() || streaming) return false;
        streamStart = System.currentTimeMillis();
        streaming = true;
        emit("wake", "word", word);
        return true;
    }

    String word() { return word; }

    private String modelName() {
        for (String n : new String[] {"hej_orti", "okay_nabu"}) {
            try { InputStream in = ctx.getAssets().open("wakeword/" + n + ".json"); in.close(); return n; } catch (Exception e) { /* nästa */ }
        }
        return null;
    }

    private static byte[] read(InputStream in) throws Exception {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        byte[] b = new byte[8192];
        int n;
        while ((n = in.read(b)) > 0) out.write(b, 0, n);
        in.close();
        return out.toByteArray();
    }

    private void emit(JSONObject o) { try { sink.send(o.toString()); } catch (Exception e) { /* sidan borta */ } }

    private void emit(String ev, String key, Object val) {
        try { JSONObject o = new JSONObject(); o.put("ev", ev); if (key != null) o.put(key, val); emit(o); } catch (Exception e) { /* */ }
    }

    private void loop() {
        WakeWord ww = null;
        AudioRecord rec = null;
        try {
            String name = modelName();
            JSONObject man = new JSONObject(new String(read(ctx.getAssets().open("wakeword/" + name + ".json")), "UTF-8"));
            JSONObject micro = man.getJSONObject("micro");
            byte[] bytes = read(ctx.getAssets().open("wakeword/" + man.optString("model", name + ".tflite")));
            ByteBuffer model = ByteBuffer.allocateDirect(bytes.length).order(ByteOrder.nativeOrder());
            model.put(bytes);
            model.rewind();
            word = man.optString("wake_word", name);
            float cut = cutoff > 0 && cutoff < 1 ? cutoff : (float) micro.optDouble("probability_cutoff", 0.9);
            ww = new WakeWord(model, micro.optInt("feature_step_size", 10), cut, micro.optInt("sliding_window_size", 5));
            warmUp(ww);

            int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            rec = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE * 2));
            if (rec.getState() != AudioRecord.STATE_INITIALIZED) { emit("error", "message", "Mikrofonen gick inte att öppna"); return; }
            rec.startRecording();
            emit("listening", "word", word);

            short[] chunk = new short[CHUNK];
            short[] block = new short[CHUNK * 10];   // 100 ms till sidan
            int inBlock = 0;
            boolean was = false;
            while (wanted && !Thread.currentThread().isInterrupted()) {
                int n = 0;
                while (n < CHUNK) {
                    int r = rec.read(chunk, n, CHUNK - n);
                    if (r <= 0) throw new IllegalStateException("mikrofonen svarar inte (" + r + ")");
                    n += r;
                }
                if (streaming) {
                    System.arraycopy(chunk, 0, block, inBlock, CHUNK);
                    inBlock += CHUNK;
                    if (inBlock == block.length) { sendAudio(block); inBlock = 0; }
                    if (System.currentTimeMillis() - streamStart > STREAM_MAX_MS) { streaming = false; emit("audio-end", null, null); }
                    was = true;
                    continue;
                }
                if (was) { was = false; inBlock = 0; ww.reset(); warmUp(ww); }   // efter ett kommando: börja om rent
                if (ww.process(chunk)) {
                    ww.reset();
                    streamStart = System.currentTimeMillis();
                    streaming = true;
                    inBlock = 0;
                    emit("wake", "word", word);
                }
            }
        } catch (Throwable t) {
            if (wanted) emit("error", "message", String.valueOf(t.getMessage()));
        } finally {
            streaming = false;
            if (rec != null) { try { rec.stop(); } catch (Exception e) { /* */ } rec.release(); }
            if (ww != null) ww.close();
            emit("stopped", null, null);
        }
    }

    /** Som Home Assistants app: 4 s svagt brus först, så att motorns brusfilter hittar sin nivå. */
    private static void warmUp(WakeWord ww) {
        Random r = new Random(7);
        short[] c = new short[CHUNK];
        for (int i = 0; i < 400; i++) {
            for (int j = 0; j < CHUNK; j++) c[j] = (short) (r.nextGaussian() * 25);
            ww.process(c);
        }
    }

    private void sendAudio(short[] pcm) {
        ByteBuffer b = ByteBuffer.allocate(pcm.length * 2).order(ByteOrder.LITTLE_ENDIAN);
        for (short s : pcm) b.putShort(s);
        emit("audio", "b64", Base64.encodeToString(b.array(), Base64.NO_WRAP));
    }
}
