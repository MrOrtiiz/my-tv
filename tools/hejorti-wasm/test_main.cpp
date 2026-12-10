// Testprogram (vanlig dator): kör en WAV (16 kHz mono 16 bit) genom motorn i 10 ms-bitar som Paddan (HejOrti.java CHUNK 160).
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include <vector>
extern "C" {
void* mww_create(const uint8_t*, size_t, float, int, int);
int mww_process(void*, const int16_t*, size_t);
int mww_last_prob(void*);
}
static std::vector<uint8_t> readAll(const char* p) { FILE* f = fopen(p, "rb"); std::vector<uint8_t> b; if (!f) return b; fseek(f, 0, SEEK_END); b.resize(ftell(f)); fseek(f, 0, SEEK_SET); fread(b.data(), 1, b.size(), f); fclose(f); return b; }
int main(int argc, char** argv) {
  if (argc < 3) { fprintf(stderr, "usage: model.tflite file.wav [cutoff]\n"); return 2; }
  auto model = readAll(argv[1]); auto wav = readAll(argv[2]);
  float cutoff = argc > 3 ? atof(argv[3]) : 0.94f;
  void* e = mww_create(model.data(), model.size(), cutoff, 5, 10);
  if (!e) { fprintf(stderr, "init failed\n"); return 1; }
  size_t off = 44; const int16_t* s = (const int16_t*)(wav.data() + off); size_t n = (wav.size() - off) / 2;
  int maxp = 0; long hits = 0;
  for (size_t i = 0; i + 160 <= n; i += 160) {
    int d = mww_process(e, s + i, 160); int p = mww_last_prob(e); if (p > maxp) maxp = p;
    if (d) { printf("DETECT %.2f s\n", i / 16000.0); hits++; }
    if (getenv("PROBS")) printf("%zu %d\n", i, p);
  }
  printf("maxprob %d (%.3f) hits %ld\n", maxp, maxp / 255.0, hits);
}
