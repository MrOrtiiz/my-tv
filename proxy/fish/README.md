# O.R.T.I. – Fish Audio-mellanservern

En liten Cloudflare Worker som gör O.R.T.I.:s svar till tal hos [Fish Audio](https://docs.fish.audio/).
TV:n (Free My TV Kontor) skickar texten hit, och servern lägger till Fish Audio-nyckeln. Nyckeln finns bara
som hemlig variabel i Cloudflare, aldrig på TV:n eller i det här (publika) repot.

- `POST /tts` med headern `X-Device-Key` och JSON `{text, reference_id, model: "free"|"pro", speed, language}`
  → MP3 som strömmas medan Fish skapar ljudet.
- `GET /health` → `{ok, pro}`.
- Bara `s2.1-pro-free` som standard. Den betalda `s2.1-pro` nekas om inte `ALLOW_PRO = "1"` (wrangler.toml).
  Modellen skickas alltid uttryckligen: Fish Audio använder annars den betalda modellen.
- Personnummer, telefonnummer, e-post, långa sifferserier och nyckelliknande strängar tas bort innan texten
  skickas, och texten kortas till `MAX_CHARS` (600).
- Vid 429 eller serverfel hos Fish provas anropet igen två gånger (400 och 800 ms).

## Sätta upp (en gång)

**Enklast, från en Mac (hemma eller på jobbet, servern ligger på internet):** öppna Terminal och kör

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/fish/satt-upp.command)
```

Skriptet loggar in hos Cloudflare, lägger upp servern, tar emot Fish-nyckeln (syns inte, sparas bara hos Cloudflare),
skapar enhetsnyckeln, provar rösten på engelska och svenska i Macens högtalare och lägger raden till TV:n i urklipp.
Kräver Node. Stegen nedan är samma sak för hand.

1. **Fish Audio:** skapa en API-nyckel på <https://fish.audio/app/api-keys>. Välj eller skapa en röst
   (Voice Library eller Voice Design) och kopiera dess id (`reference_id`).
2. **Cloudflare:** skapa ett gratiskonto på <https://dash.cloudflare.com>.
3. På en dator med Node:
   ```bash
   cd proxy/fish
   npx wrangler login
   npx wrangler secret put FISH_API_KEY          # klistra in Fish-nyckeln
   npx wrangler secret put DEVICE_KEYS           # t.ex. kontor:<lång slumpad nyckel>
   npx wrangler deploy
   ```
   Adressen blir `https://orti-fish.<ditt-namn>.workers.dev`.
   En enhetsnyckel kan skapas med `openssl rand -hex 24`.
4. **På TV:n:** Inställningar → Hemskärm → Röstleverantör: Fish Audio. Bladet Fish-server vill ha adressen, ett `#`
   och enhetsnyckeln på en rad, t.ex. `https://orti-fish.<namn>.workers.dev#<enhetsnyckel>`; den provas innan den sparas.
   Röst-ID (Fish) tar `reference_id`. Enklast att klistra in från mobilen via knappen Mobilen.
   Testa rösten under O.R.T.I.; kommer inget ljud tar den vanliga rösten över (Automatisk fallback).

## Testa

```bash
curl -s https://orti-fish.<namn>.workers.dev/health
curl -s -X POST https://orti-fish.<namn>.workers.dev/tts -H 'x-device-key: <nyckel>' \
  -H 'content-type: application/json' -d '{"text":"God kväll, Sir.","language":"sv"}' -o test.mp3
```
