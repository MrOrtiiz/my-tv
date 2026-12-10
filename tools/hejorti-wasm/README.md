# Hej ORTI på webben (hejorti.wasm)

`webb/hejorti/hejorti.wasm` är **samma** väckordsmotor som Paddan kör (`android/jni/microwakeword/` på `main`:
MicroWakeWordEngine + TFLite Micro + micro frontend), byggd till WebAssembly. Modellen `webb/hejorti/hej_orti.tflite`
är en kopia av `android/wakeword/hej_orti.tflite` (samma fil, samma tröskel 0,94, fönster 5, steg 10 ms).

## Bygga om

`SRC` är en mapp med motorns filer från `android/jni/microwakeword/` (från `main`) och beroendena på de commits som
`CMakeLists.txt` där anger:

| Mapp | Repo | Commit |
|---|---|---|
| `tflm` | tensorflow/tflite-micro | `2747abd` |
| `flatbuffers` | google/flatbuffers | `0100f6a` |
| `gemmlowp` | google/gemmlowp | `fda83bd` |
| `ruy` | google/ruy | `54774a7` |
| `kissfft` | mborgerding/kissfft | `7bce415` |

```
sudo apt install clang lld wasi-libc libc++-18-dev-wasm32 libc++abi-18-dev-wasm32 libclang-rt-18-dev-wasm32
SRC=/väg/till/src ./build.sh wasm      # → out/hejorti.wasm
SRC=/väg/till/src ./build.sh native    # → out/mww_test (samma motor på datorn)
```

## Kontroll

`parity.js` kör en WAV (16 kHz, mono, 16 bit) genom wasm-motorn och skriver samma rader som `mww_test`:

```
PROBS=1 ./out/mww_test hej_orti.tflite klipp.wav | md5sum
PROBS=1 node parity.js out/hejorti.wasm hej_orti.tflite klipp.wav | md5sum
```

2026-12-10: 15 klipp (positiva, negativa, långa med 3 s tystnad först) gav exakt samma sannolikhet i varje steg och
samma träffar i båda (t.ex. "hey orty" hittat vid 4,96 s och 8,53 s; negativa högst 0,04).

`mww_api.cpp` är ett tunt C-gränssnitt (`mww_create`, `mww_process`, `mww_reset`, `mww_last_prob`, `mww_destroy`,
`mww_alloc`, `mww_free`); motorns logik ändras inte. `wasm_stubs.c`: webben har inga C++-undantag.

Licens: motorn kommer från Home Assistants Android-app (Apache-2.0), se `android/jni/microwakeword/NOTICE.md` på `main`.
