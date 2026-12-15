# O.R.T.I. som iPhone-app (`ios/`)

En riktig app med egen ikon som öppnar My TV:s mobilvy (`webb/mobil.html` på grenen `webb`) i helskärm.
Allt innehåll kommer fortfarande från `webb/`, så en ändring där syns i appen nästa gång den startar, utan att appen
behöver byggas om. Appen behöver byggas om bara när något i `ios/` ändras.

## Vad appen gör utöver hemskärmsgenvägen

- Egen app med O.R.T.I.-ikonen, utan Safaris ramar. Startar direkt i mobilvyn.
- Mikrofonen (Hej ORTI, musiken) godkänns en gång för appen och frågar sedan inte igen.
- Länkar öppnar rätt app: Kalender, Outlook, Påminnelser, Kartor, Hemmalistan, Spotify, claude.ai. Spotify-inloggningen
  sker inne i appen så att den kommer tillbaka hit.
- Ljudet blandas med andra appar (Spotify fortsätter) och IPTV hörs även när ljudet är avstängt på sidan.
- `alert`/`confirm` fungerar, och nedladdningar (budgetens export) öppnar Dela-arket.
- Ingen kontakt: en sida med "Försök igen". Har appen legat i bakgrunden i över 4 timmar laddas senaste versionen.
- Sidorna ser att de körs i appen: `window.ORTI_APP = {plattform: 'ios', version}` och klassen `orti-app` på `<html>`.
  Det är kroken för det som bara appen kan göra senare (t.ex. rapportera telefonen till Home Assistant).

## Första gången: installera på iPhonen (Macen med Xcode)

1. Hämta grenen på Macen och öppna `ios/ORTI.xcodeproj` i Xcode (Xcode 16 eller senare).
2. Klicka på projektet **ORTI** → fliken **Signing & Capabilities** → **Team**: välj ditt Apple-ID
   (Add Account… om det inte finns). Säger Xcode att `se.mrortiiz.orti` är upptaget: byt Bundle Identifier till
   något eget, t.ex. `se.mrortiiz.orti2`.
3. Koppla iPhonen med kabel, välj den uppe i Xcode och tryck **▶︎ Run**.
4. Första gången på iPhonen: **Inställningar → Allmänt → VPN och enhetshantering** → lita på ditt utvecklarkonto, och
   slå på **Utvecklarläge** (Inställningar → Integritet och säkerhet) om iPhonen ber om det.
5. Öppna appen och skriv in **valvets huvudfras** en gång: appen har egen lagring, skild från Safari och genvägen.

Med ett gratis Apple-ID slutar appen fungera efter 7 dagar (kör ▶︎ Run igen). Med ett betalt utvecklarkonto håller den
ett år och kan delas till familjens telefoner via TestFlight utan App Store.

## Felsöka

Safari på Macen → Utvecklare → [iPhonen] → O.R.T.I. visar konsolen för sidan i appen (`isInspectable`).

## Filer

- `ORTI/ORTIApp.swift` – appen och ljudet.
- `ORTI/ORTIView.swift` – webbvyn: startadressen, vilka sidor som visas i appen, länkar, mikrofon, dialoger, nedladdningar.
- `ORTI/Assets.xcassets` – ikonen (från `webb/ikoner/mytv-maskable-512.png`) och bakgrundsfärgen.
- `Info.plist` – namnet O.R.T.I., texterna när appen ber om mikrofon, kamera och plats.
