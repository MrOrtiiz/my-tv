#!/bin/bash
# My TV på webben – sätter upp strömproxyn (Cloudflare Worker) från en Mac. Körs i Terminal:
#
#   bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/strom/satt-upp.command)
#
# Hämtar worker.js och wrangler.toml från repot till en tillfällig mapp, loggar in hos Cloudflare (webbläsaren), lägger
# upp proxyn, skapar en hemlighet första gången (sedan behålls den; NY=1 ger en ny), provar proxyn och visar raden till My TV
# (Inställningar → Strömproxy för IPTV). Hemligheten sparas bara hos Cloudflare och i urklipp.

set -u
R=https://raw.githubusercontent.com/MrOrtiiz/my-tv/${GREN:-main}/proxy/strom   # GREN=webb före merge till main
W="npx -y wrangler@4"
say() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m%s\033[0m\n' "$*"; exit 1; }

say "My TV – strömproxyn för IPTV i webbläsaren"

D=$(mktemp -d /tmp/mytv-strom.XXXXXX) || fail "Kunde inte skapa en tillfällig mapp."
trap 'rm -rf "$D"' EXIT
cd "$D" || exit 1

# Node behövs för Cloudflares verktyg (wrangler). Finns det inte på Macen hämtas en tillfällig Node från nodejs.org
# (kontrollsumman provas) till den tillfälliga mappen; den försvinner när skriptet är klart. Inget installeras.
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
curl -fsSL "$R/worker.js" -o worker.js && curl -fsSL "$R/wrangler.toml" -o wrangler.toml || fail "Kunde inte hämta proxyn från GitHub."

say "1/4  Logga in hos Cloudflare (webbläsaren öppnas; godkänn där och kom tillbaka hit)"
$W whoami 2>/dev/null | grep -qi "logged in" || $W login || fail "Inloggningen hos Cloudflare blev inte klar."

say "2/4  Lägger upp proxyn"
# Finns hemreläets lagring (proxy/hem/satt-upp.command har skapat den) följer den med, annars tappar proxyn reläet.
HEMKV=$($W kv namespace list 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const l=JSON.parse(s.slice(s.indexOf("[")));const n=l.find(x=>/orti-strom-hem$/.test(x.title));process.stdout.write(n?n.id:"")}catch(e){}})')
if [ -n "$HEMKV" ]; then
  printf '\n[[kv_namespaces]]\nbinding = "HEM"\nid = "%s"\n' "$HEMKV" >> wrangler.toml
  echo "Hemreläets lagring följer med."
fi
script -q "$D/deploy.log" $W deploy
URL=$(grep -o 'https://[A-Za-z0-9.-]*\.workers\.dev' "$D/deploy.log" | head -1)
[ -n "$URL" ] || fail "Hittade ingen adress i svaret från Cloudflare (se ovan)."

say "3/4  Hemligheten"
# Finns den redan behålls den (samma rad som förut fungerar), om du inte ber om en ny: NY=1 före kommandot.
HAS=$($W secret list 2>/dev/null | grep -c '"SECRET"')
if [ "${NY:-0}" != "1" ] && [ "$HAS" -gt 0 ]; then
  S=""
  echo "Hemligheten är kvar – raden du redan har i My TV gäller fortfarande."
else
  S=$(openssl rand -hex 24)
  printf '%s' "$S" | $W secret put SECRET >/dev/null || fail "Kunde inte spara hemligheten hos Cloudflare."
fi

if [ -z "$S" ]; then
  say "Klart – proxyn är uppdaterad"
  echo "Inget behöver ändras i My TV. Ladda om sidan."
  exit 0
fi

say "4/4  Provar proxyn"
ok=0
for i in 1 2 3 4 5; do
  sleep 4
  if curl -fsS "$URL/$S/" | grep -q '"ok":true'; then ok=1; break; fi
done

LINE="$URL#$S"
printf '%s' "$LINE" | pbcopy
say "Klart"
echo "Raden till My TV (ligger också i urklipp):"
echo
echo "  $LINE"
echo
echo "Öppna My TV → Inställningar (reglagen uppe till höger) → Strömproxy för IPTV → klistra in → Spara."
echo "Gör det i varje webbläsare du använder (Macen, mobilen); raden sparas bara i den webbläsaren."
[ $ok = 1 ] || echo "Proxyn svarade inte ännu. Vänta en minut och tryck Spara i My TV, eller kör raden igen."
