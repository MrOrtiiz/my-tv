#!/bin/bash
# My TV på webben – sätter upp strömproxyn (Cloudflare Worker) från en Mac. Körs i Terminal:
#
#   bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/strom/satt-upp.command)
#
# Hämtar worker.js och wrangler.toml från repot till en tillfällig mapp, loggar in hos Cloudflare (webbläsaren), lägger
# upp proxyn, skapar en ny hemlighet (en tidigare slutar gälla), provar proxyn och visar raden till My TV
# (Inställningar → Strömproxy för IPTV). Hemligheten sparas bara hos Cloudflare och i urklipp.

set -u
R=https://raw.githubusercontent.com/MrOrtiiz/my-tv/${GREN:-main}/proxy/strom   # GREN=webb före merge till main
W="npx -y wrangler@4"
say() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m%s\033[0m\n' "$*"; exit 1; }

say "My TV – strömproxyn för IPTV i webbläsaren"
command -v npx >/dev/null 2>&1 || fail "Node saknas. Installera Node (LTS) från https://nodejs.org och kör raden igen."

D=$(mktemp -d /tmp/mytv-strom.XXXXXX) || fail "Kunde inte skapa en tillfällig mapp."
trap 'rm -rf "$D"' EXIT
cd "$D" || exit 1
curl -fsSL "$R/worker.js" -o worker.js && curl -fsSL "$R/wrangler.toml" -o wrangler.toml || fail "Kunde inte hämta proxyn från GitHub."

say "1/4  Logga in hos Cloudflare (webbläsaren öppnas; godkänn där och kom tillbaka hit)"
$W whoami 2>/dev/null | grep -qi "logged in" || $W login || fail "Inloggningen hos Cloudflare blev inte klar."

say "2/4  Lägger upp proxyn"
script -q "$D/deploy.log" $W deploy
URL=$(grep -o 'https://[A-Za-z0-9.-]*\.workers\.dev' "$D/deploy.log" | head -1)
[ -n "$URL" ] || fail "Hittade ingen adress i svaret från Cloudflare (se ovan)."

say "3/4  Ny hemlighet"
S=$(openssl rand -hex 24)
printf '%s' "$S" | $W secret put SECRET >/dev/null || fail "Kunde inte spara hemligheten hos Cloudflare."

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
