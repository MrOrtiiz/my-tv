// Tunt C-gränssnitt runt Paddans väckordsmotor (MicroWakeWordEngine, oförändrad) för WebAssembly och testprogrammet.
// Motorn läses bara (sista sannolikheten via en kopia av medlemmarna); inget i dess logik ändras.
#include <array>
#include <algorithm>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <functional>
#include <limits>
#include <memory>
#include <new>
#include <sstream>
#include <string>
#include <type_traits>
#include <utility>
#include <vector>
#include "tensorflow/lite/micro/micro_interpreter.h"
#include "tensorflow/lite/micro/micro_mutable_op_resolver.h"
#include "MicroFrontendWrapper.h"
#define private public
#include "MicroWakeWordEngine.h"
#undef private
#include <cstdlib>

#define EXPORT(n) extern "C" __attribute__((export_name(n), visibility("default")))

EXPORT("mww_create") void* mww_create(const uint8_t* model, size_t size, float cutoff, int window, int stepMs) {
  auto* e = new MicroWakeWordEngine(model, size, 16000, stepMs, cutoff, window);
  if (!e->isInitialized()) { delete e; return nullptr; }
  return e;
}
EXPORT("mww_process") int mww_process(void* e, const int16_t* samples, size_t n) {
  return static_cast<MicroWakeWordEngine*>(e)->processAudio(samples, n) ? 1 : 0;
}
EXPORT("mww_reset") void mww_reset(void* e) { static_cast<MicroWakeWordEngine*>(e)->reset(); }
EXPORT("mww_last_prob") int mww_last_prob(void* e) {
  auto* m = static_cast<MicroWakeWordEngine*>(e);
  return m->recentProbabilities_[m->lastNIndex_];
}
EXPORT("mww_destroy") void mww_destroy(void* e) { delete static_cast<MicroWakeWordEngine*>(e); }
EXPORT("mww_alloc") void* mww_alloc(size_t n) { return malloc(n); }
EXPORT("mww_free") void mww_free(void* p) { free(p); }
