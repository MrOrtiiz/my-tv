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
- **Startar utan nät** (2026-12-16): `webb/sw.js` sparar det som laddats, som i Safari. I en app-webbvy fungerar det bara
  för domäner i `WKAppBoundDomains` (Info.plist, högst 10) med `limitsNavigationsToAppBoundDomains`. Därför visas bara
  de domänerna (`ORTI.hemma` + `ORTI.inloggning` i `ORTIView.swift`, ska vara samma lista) i appen, allt annat öppnas i
  Safari eller sin app. Appen måste ha öppnats med nät en gång. Är inget sparat: en sida med "Försök igen".
- **Håller skärmen tänd** (Jobbet, Vila → Håll skärmen tänd): `navigator.wakeLock` går via appen (`AppSkript.swift`),
  så `vila.js` och `tv-web.js` är oförändrade.
- **IPTV hörs när skärmen är låst** (bakgrundsljud): medan en lång video eller ljud spelar blir ljudsessionen `playback`
  i stället för sidans `ambient`, sedan tillbaka. Då pausas Spotify när du startar en kanal, som i andra TV-appar.
  Hej ORTI (`play-and-record`) går alltid före. Bilden fortsätter inte i bakgrunden, bara ljudet.
- Har appen legat i bakgrunden i över 4 timmar laddas senaste versionen (inte medan IPTV spelar).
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
- `ORTI/ORTIView.swift` – webbvyn: startadressen, vilka sidor som visas i appen, länkar, mikrofon, dialoger, nedladdningar,
  skärmlåset och meddelandena från sidan (`webkit.messageHandlers.orti`: `vaken`, `ljud`).
- `ORTI/AppSkript.swift` – JavaScript som appen lägger in i sidorna: `window.ORTI_APP`, `navigator.wakeLock` och ljudsessionen.
- `ORTI/Assets.xcassets` – ikonen (från `webb/ikoner/mytv-maskable-512.png`) och bakgrundsfärgen.
- `Info.plist` – namnet O.R.T.I., texterna när appen ber om mikrofon, kamera, plats och taligenkänning,
  bakgrundsljudet och `WKAppBoundDomains`.
