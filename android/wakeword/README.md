# Väckordet på Paddan

- `hej_orti.tflite` + `hej_orti.json`: "Hej ORTI", tränad i GitHub Actions (`tools/hejorti/train.py`,
  `.github/workflows/hejorti.yml`), läggs här av träningen. `resultat.txt` är träningens testresultat.
- `okay_nabu.tflite` + `okay_nabu.json`: reserven ("Okay Nabu", Kevin Ahrendt, från Home Assistants Android-app,
  Apache-2.0) som används tills `hej_orti` finns.

Appen (android/build.sh, bara Paddan) packar filerna i `assets/wakeword/`; `HejOrti.java` tar `hej_orti` först.
Modellen är bara för personligt bruk (träningsdatat har blandade licenser).
