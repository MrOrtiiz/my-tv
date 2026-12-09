package io.freemytv.projektor;

import java.nio.ByteBuffer;

/**
 * Väckordsmotorn (microWakeWord): ljudets kännetecken, TFLite Micro och glidande fönster i ett C++-bibliotek
 * (android/jni/microwakeword, från Home Assistants Android-app, Apache-2.0). Bara i Paddans app (libmicrowakeword.so).
 * Ljudet: 16-bitars PCM, mono, 16 kHz. Inte trådsäker: en instans per tråd.
 */
final class WakeWord {
    private static boolean loaded;
    private long handle;

    /** Finns biblioteket i appen? (Bara Paddan har det.) */
    static synchronized boolean available() {
        if (loaded) return true;
        try { System.loadLibrary("microwakeword"); loaded = true; } catch (Throwable t) { loaded = false; }
        return loaded;
    }

    WakeWord(ByteBuffer model, int featureStepMs, float cutoff, int window) {
        if (!available()) throw new IllegalStateException("libmicrowakeword saknas");
        if (!model.isDirect()) throw new IllegalArgumentException("modellen måste ligga i en direkt ByteBuffer");
        handle = nativeCreate(model, 16000, featureStepMs, cutoff, window);
        if (handle == 0) throw new IllegalStateException("modellen gick inte att läsa");
    }

    /** Matar in ljud; true när väckordet hörts. */
    boolean process(short[] samples) { return handle != 0 && nativeProcessAudio(handle, samples); }

    void reset() { if (handle != 0) nativeReset(handle); }

    void close() { if (handle != 0) { nativeDestroy(handle); handle = 0; } }

    private static native long nativeCreate(ByteBuffer model, int sampleRate, int featureStepSizeMs, float probabilityCutoff, int slidingWindowSize);
    private static native boolean nativeProcessAudio(long handle, short[] samples);
    private static native void nativeReset(long handle);
    private static native void nativeDestroy(long handle);
}
