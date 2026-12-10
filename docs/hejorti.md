# Hej ORTI i mobilen

Två vägar, för olika lägen:

| | Hej ORTI i My TV (webben) | "Hej Siri, ORTI" (genväg) |
|---|---|---|
| När | Medan My TV är öppen och syns | Alltid, även med låst skärm |
| Väckord | Hej ORTI (samma modell som Paddan) | Hej Siri + genvägens namn |
| Tal till text | Home Assistant (Assist) | Siri (Diktera text) |
| Svaret | Home Assistants röst + bubblan i My TV | Siri läser upp |
| Kärnan/ugglan | Visar läget med färg | – |

iPhone låter inga webbsidor eller appar utom Siri lyssna efter ett eget väckord i bakgrunden eller med låst skärm.
Därför båda.

## 1. Hej ORTI i My TV

Filer: `webb/hejorti.js`, `webb/hejorti/` (motorn `hejorti.wasm`, modellen, `worklet.js`), raderna i Mer i
`webb/mobil.js`. Motorn är Paddans egen, byggd till WebAssembly (`tools/hejorti-wasm/README.md`).

Ställa in (en gång per mobil):

1. Home Assistant → Inställningar → Home Assistant Cloud → Fjärråtkomst: kopiera adressen (`https://….ui.nabu.casa`).
2. My TV i mobilen → Mer → **Home Assistant utifrån** → klistra in → Spara. Den läggs i valvet (`hemma.hass.fjarr`),
   så de andra webbläsarna får den också. Token är samma som TV:arna har (`hemma.hass.token`).
3. Mer → **Hej ORTI** → tryck så att det står *Lyssnar*. Tillåt mikrofonen.

Sedan: säg "Hej ORTI" och vad du vill. Ringen blir blå (lyssnar), isvit (tänker), bärnsten (pratar), rödorange (fel).
Bubblan längst ned visar vad du sa och svaret.

Bra att veta:

- Lyssnar bara medan My TV syns. Byter du app eller låser skärmen slutar den, och börjar igen när du kommer tillbaka.
- Den orange pricken uppe i hörnet syns medan mikrofonen är på (iOS visar alltid den).
- Safari kan vilja ha ett tryck på skärmen efter att appen startats innan mikrofonen och ljudet startar.
- Svaret läses med Home Assistants röst (pipelinens text till tal). Saknas den läser mobilens egen röst upp.
- Samtalet fortsätter i 5 minuter (samma `conversation_id`), som på Paddan.

## 2. "Hej Siri, ORTI" (Genvägar)

Kräver Home Assistant-appen i mobilen (den finns redan, kopplingen `ha-mobilappen`).

1. Öppna **Genvägar** → **+** (ny genväg). Döp den till **ORTI**.
2. Lägg till **Diktera text**. Tryck på pilen och välj språket **Svenska**. Stoppa lyssnandet: *Efter paus*.
3. Lägg till **Home Assistant → Assist** (sök "Home Assistant"). Välj servern hemma. Som text: *Dikterad text*.
   Välj pipelinen där Claude är samtalsagent om du får välja.
4. Lägg till **Läs upp text** (Speak Text) med Assists svar som text. (Eller **Visa resultat**: då läser Siri upp det.)
5. Klart. Säg **"Hej Siri, ORTI"**, vänta på tonen och säg till exempel "tänd lamporna i köket".

Fungerar med låst skärm, i AirPods och i bilen. Vill du även ha en knapp: Inställningar → Åtgärdsknappen → Genväg →
ORTI, eller lägg genvägen på hemskärmen.

