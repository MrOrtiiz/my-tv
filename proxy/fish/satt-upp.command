#!/bin/bash
# O.R.T.I. – sätter upp Fish-servern (Cloudflare Worker) från en Mac. Körs i Terminal:
#
#   bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/fish/satt-upp.command)
#
# Hämtar worker.js och wrangler.toml från repot till en tillfällig mapp, loggar in hos Cloudflare (webbläsaren),
# lägger upp servern, lägger in Fish-nyckeln och en ny enhetsnyckel som hemligheter hos Cloudflare, provar rösten
# i Macens högtalare och visar raden till TV:n. Ingen nyckel sparas i repot eller på Macen; Cloudflare-inloggningen
# finns kvar på datorn tills du loggar ut (skriptet frågar på slutet).
# Servern ligger på internet, så den fungerar likadant hemma och på kontoret.

set -u
R=https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/fish
W="npx -y wrangler@4"
say() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m%s\033[0m\n' "$*"; exit 1; }

say "O.R.T.I. – Fish Audio-servern"
command -v npx >/dev/null 2>&1 || fail "Node saknas. Installera Node (LTS) från https://nodejs.org och kör raden igen."

D=$(mktemp -d /tmp/orti-fish.XXXXXX) || fail "Kunde inte skapa en tillfällig mapp."
trap 'rm -rf "$D"' EXIT
cd "$D" || exit 1
curl -fsSL "$R/worker.js" -o worker.js && curl -fsSL "$R/wrangler.toml" -o wrangler.toml || fail "Kunde inte hämta servern från GitHub."

say "1/5  Logga in hos Cloudflare (webbläsaren öppnas; godkänn där och kom tillbaka hit)"
$W whoami 2>/dev/null | grep -qi "logged in" || $W login || fail "Inloggningen hos Cloudflare blev inte klar."

say "2/5  Lägger upp servern (första gången frågar Cloudflare vilket workers.dev-namn du vill ha)"
# script(1) behåller terminalen (wrangler frågar bara då) och sparar utskriften, så att adressen kan läsas av.
script -q "$D/deploy.log" $W deploy
URL=$(grep -o 'https://[A-Za-z0-9.-]*\.workers\.dev' "$D/deploy.log" | head -1)
[ -n "$URL" ] || fail "Hittade ingen adress i svaret från Cloudflare (se ovan)."

say "3/5  Fish Audio-nyckeln (från https://fish.audio/app/api-keys). Den syns inte när du klistrar in."
FK=""
while [ -z "$FK" ]; do read -r -s -p "Fish-nyckel: " FK; echo; done
printf '%s' "$FK" | $W secret put FISH_API_KEY >/dev/null || fail "Kunde inte spara Fish-nyckeln hos Cloudflare."
unset FK

DK=$(openssl rand -hex 24)
printf '%s' "kontor:$DK" | $W secret put DEVICE_KEYS >/dev/null || fail "Kunde inte spara enhetsnyckeln hos Cloudflare."
echo "En ny enhetsnyckel är skapad (en tidigare slutar gälla)."

say "4/5  Röst-ID från fish.audio (rösten → Copy ID). Enter = Fish standardröst."
VID=""
while :; do
  read -r -p "Röst-ID: " VID
  [ -z "$VID" ] || printf '%s' "$VID" | grep -Eq '^[A-Za-z0-9_-]{8,64}$' && break
  echo "Det ser inte ut som ett röst-ID (bokstäver och siffror, oftast 32 tecken)."
done

say "5/5  Provar rösten i Macens högtalare"
sleep 6   # hemligheterna når servern på några sekunder
try() {   # $1 språk, $2 text
  local rid=""
  [ -n "$VID" ] && rid=",\"reference_id\":\"$VID\""
  local code
  code=$(curl -s -o "$D/test.mp3" -w '%{http_code}' -X POST "$URL/tts" -H "x-device-key: $DK" \
    -H 'content-type: application/json' -d "{\"text\":\"$2\",\"model\":\"free\",\"language\":\"$1\"$rid}")
  if [ "$code" = "200" ]; then echo "$1: OK"; afplay "$D/test.mp3"; return 0; fi
  echo "$1: fel $code – $(head -c 200 "$D/test.mp3")"; return 1
}
ok=0
for i in 1 2 3; do try en "Good evening, Sir. O.R.T.I. is online, and the voice systems are operational." && { ok=1; break; }; sleep 5; done
[ $ok = 1 ] && try sv "God kväll, Sir. Det här är O.R.T.I. på svenska."

LINE="$URL#$DK"
printf '%s' "$LINE" | pbcopy
say "Klart"
echo "Raden till TV:n (ligger också i urklipp):"
echo
echo "  $LINE"
[ -n "$VID" ] && echo "  Röst-ID: $VID"
echo
echo "Från mobilen: O.R.T.I. Connect → välj jobbets TV → System → Integrationer → Skicka Fish Audio:"
echo "klistra in raden (och röst-ID:t). TV:n provar servern och säger en testreplik."
echo "Eller på TV:n: Hemskärm → Röstleverantör: Fish Audio → Fish-server och Röst-ID (Fish)."
echo "Spara raden i din lösenordshanterare om du vill ha den kvar; den finns inte sparad någon annanstans."
[ $ok = 1 ] || echo "Rösten svarade inte. Kontrollera Fish-nyckeln och kör raden igen."
echo
read -r -p "Logga ut från Cloudflare på den här datorn? (t.ex. en jobbdator) [j/N] " LO
case "$LO" in j|J|ja|Ja) $W logout && echo "Utloggad. Servern fortsätter att fungera.";; esac
