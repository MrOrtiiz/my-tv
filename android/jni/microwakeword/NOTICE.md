# microWakeWord för Paddan

Koden i den här mappen kommer från Home Assistants Android-app,
[home-assistant/android](https://github.com/home-assistant/android) (mappen `microwakeword/src/main/cpp`),
licensierad under Apache License 2.0. Den bygger på microWakeWord (Kevin Ahrendt) och TensorFlow Lite Micro.

Ändringar: JNI-klassen heter `io/freemytv/projektor/WakeWord` (i `MicroWakeWord_jni.cpp`), och HWASan-delen i
`CMakeLists.txt` är borttagen. Allt annat är oförändrat.
