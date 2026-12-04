#!/bin/bash
# O.R.T.I.-bilen – sätter upp bilservern (Cloudflare Worker + KV-lagring + schema var 15:e minut) från en Mac. I Terminal:
#
#   GREN=webb bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/webb/proxy/bil/satt-upp.command)
#
# Hämtar worker.js och wrangler.toml från repot, loggar in hos Cloudflare (webbläsaren), skapar lagringen (KV) om den
# saknas, lägger upp servern och sätter tre hemligheter:
#   BIL_KEY      serverns egen krypteringsnyckel (skapas en gång och behålls; byts den kan servern inte läsa det sparade)
#   PEUGEOT_APP  MyPeugeot-appens id för Sverige, hämtat från det öppna Home Assistant-projektet Stellantis Vehicles
#   TOYOTA_APP   MyToyota-appens nyckel, hämtad från det öppna projektet pytoyoda
# Inga av dem hamnar i repot. Kan köras igen (t.ex. om Peugeot eller Toyota byter appnyckel): inget sparat försvinner.

set -u
R=https://raw.githubusercontent.com/MrOrtiiz/my-tv/${GREN:-main}/proxy/bil   # GREN=webb före merge till main
PSA=https://raw.githubusercontent.com/andreadegiovine/homeassistant-stellantis-vehicles/master/custom_components/stellantis_vehicles/client/psa/configs.json
TOY=https://raw.githubusercontent.com/pytoyoda/pytoyoda/main/pytoyoda
W="npx -y wrangler@4"
say() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m%s\033[0m\n' "$*"; exit 1; }

say "O.R.T.I.-bilen för fliken Garage i webbversionen"

D=$(mktemp -d /tmp/orti-bil.XXXXXX) || fail "Kunde inte skapa en tillfällig mapp."
trap 'rm -rf "$D"' EXIT
cd "$D" || exit 1

# Node behövs för Cloudflares verktyg (wrangler). Saknas det hämtas en tillfällig Node (kontrollsumman provas); den
# försvinner när skriptet är klart. Inget installeras.
if ! command -v npx >/dev/null 2>&1; then
  say "Node saknas på Macen – hämtar en tillfällig Node (tas bort när skriptet är klart)"
  case "$(uname -m)" in arm64) ARCH=darwin-arm64 ;; *) ARCH=darwin-x64 ;; esac
  N=https://nodejs.org/dist/latest-v24.x
  SUMS=$(curl -fsSL "$N/SHASUMS256.txt") || fail "Kunde inte nå nodejs.org."
  LINE=$(printf '%s\n' "$SUMS" | grep -E " node-v[0-9.]+-$ARCH\.tar\.gz$" | head -1)
  [ -n "$LINE" ] || fail "Hittade ingen Node för $ARCH på nodejs.org."
  F=${LINE##* }
  curl -fSL --progress-bar "$N/$F" -o "$D/node.tar.gz" || fail "Kunde inte hämta Node."
  printf '%s\n' "${LINE%% *}  $D/node.tar.gz" | shasum -a 256 -c - >/dev/null 2>&1 || fail "Nodes kontrollsumma stämde inte – avbryter."
  tar -xzf "$D/node.tar.gz" -C "$D" || fail "Kunde inte packa upp Node."
  export PATH="$D/${F%.tar.gz}/bin:$PATH"
  export npm_config_cache="$D/npm-cache"
  command -v npx >/dev/null 2>&1 || fail "Den tillfälliga Node startade inte."
  echo "Node $(node -v) är redo."
fi

curl -fsSL "$R/worker.js" -o worker.js && curl -fsSL "$R/wrangler.toml" -o wrangler.toml || fail "Kunde inte hämta bilservern från GitHub."

say "1/6  Appernas uppgifter (från de öppna Home Assistant-projekten)"
PAPP=$(curl -fsSL "$PSA" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const c=JSON.parse(s).MyPeugeot.configs.SE;if(!c.client_id||!c.client_secret)throw 0;process.stdout.write(JSON.stringify({client_id:c.client_id,client_secret:c.client_secret}))}catch(e){}})')
[ -n "$PAPP" ] || fail "Hittade inte MyPeugeots uppgifter för Sverige (Stellantis Vehicles kan ha flyttat filen)."
TKEY=$(curl -fsSL "$TOY/controller.py" | grep -oE '"x-api-key": *"[A-Za-z0-9]+"' | head -1 | grep -oE '"[A-Za-z0-9]+"$' | tr -d '"')
TVER=$(curl -fsSL "$TOY/const.py" | grep -oE '^CLIENT_VERSION *= *"[0-9.]+"' | grep -oE '[0-9.]+' | head -1)
[ -n "$TKEY" ] || fail "Hittade inte MyToyotas nyckel (pytoyoda kan ha flyttat den)."
TAPP=$(printf '{"api_key":"%s","version":"%s"}' "$TKEY" "${TVER:-2.14.0}")
echo "MyPeugeot (Sverige) och MyToyota ${TVER:-} hittade."

say "2/6  Logga in hos Cloudflare (webbläsaren öppnas om det behövs)"
$W whoami 2>/dev/null | grep -qi "logged in" || $W login || fail "Inloggningen hos Cloudflare blev inte klar."

say "3/6  Lagringen (KV)"
LIST=$($W kv namespace list 2>/dev/null)
KV=$(printf '%s' "$LIST" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const l=JSON.parse(s.slice(s.indexOf("[")));const n=l.find(x=>/orti-bil/i.test(x.title)||x.title==="BIL");process.stdout.write(n?n.id:"")}catch(e){}})')
if [ -z "$KV" ]; then
  OUT=$($W kv namespace create orti-bil 2>&1) || { echo "$OUT"; fail "Kunde inte skapa lagringen."; }
  KV=$(printf '%s' "$OUT" | grep -oE '[0-9a-f]{32}' | head -1)
fi
[ -n "$KV" ] || fail "Hittade ingen lagring (KV) hos Cloudflare."
printf '\n[[kv_namespaces]]\nbinding = "BIL"\nid = "%s"\n' "$KV" >> wrangler.toml
echo "Lagringen: $KV"

say "4/6  Lägger upp bilservern"
script -q "$D/deploy.log" $W deploy
URL=$(grep -o 'https://[A-Za-z0-9.-]*\.workers\.dev' "$D/deploy.log" | head -1)
[ -n "$URL" ] || fail "Hittade ingen adress i svaret från Cloudflare (se ovan)."

say "5/6  Hemligheterna"
SECRETS=$($W secret list 2>/dev/null)
if printf '%s' "$SECRETS" | grep -q '"BIL_KEY"'; then
  echo "BIL_KEY finns redan – behålls."
else
  openssl rand -hex 32 | tr -d '\n' | $W secret put BIL_KEY >/dev/null || fail "Kunde inte spara BIL_KEY."
  echo "BIL_KEY skapad."
fi
printf '%s' "$PAPP" | $W secret put PEUGEOT_APP >/dev/null || fail "Kunde inte spara PEUGEOT_APP."
printf '%s' "$TAPP" | $W secret put TOYOTA_APP >/dev/null || fail "Kunde inte spara TOYOTA_APP."
echo "PEUGEOT_APP och TOYOTA_APP sparade."

say "6/6  Provar bilservern"
ok=0
for i in 1 2 3 4 5; do
  sleep 4
  if curl -fsS "$URL/" | grep -q '"bil":1'; then ok=1; break; fi
done

printf '%s' "$URL" | pbcopy
say "Klart"
echo "Bilserverns adress (ligger också i urklipp):"
echo
echo "  $URL"
echo
echo "Öppna O.R.T.I. på webben → fliken Garage → Lägg till bil."
echo "Är adressen en annan än https://orti-bil.ynafcop90.workers.dev: klistra in den under Bilserverns adress där."
[ $ok = 1 ] || echo "Servern svarade inte ännu. Vänta en minut innan du provar."
