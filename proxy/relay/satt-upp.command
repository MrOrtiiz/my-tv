#!/bin/bash
# O.R.T.I. – lägger upp den egna meddelandeservern (Cloudflare Worker) som ersätter ntfy.sh. Körs i Terminal:
#
#   bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/relay/satt-upp.command)
#
# Hämtar worker.js och wrangler.toml från repot till en tillfällig mapp, loggar in hos Cloudflare (webbläsaren),
# lägger upp servern på ditt konto (gratisplanen), provar att ett meddelande går fram och visar adressen.
# Finns inte Node på datorn laddas en tillfällig kopia ner från nodejs.org (tas bort när skriptet är klart).
# Inga nycklar behövs och inget sparas i repot. Kör samma rad igen för att uppdatera servern.

set -u
R=https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/relay
say() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m%s\033[0m\n' "$*"; exit 1; }

say "O.R.T.I. – egen meddelandeserver (i stället för ntfy.sh)"
D=$(mktemp -d /tmp/orti-relay.XXXXXX) || fail "Kunde inte skapa en tillfällig mapp."
trap 'rm -rf "$D"' EXIT
cd "$D" || exit 1
curl -fsSL "$R/worker.js" -o worker.js && curl -fsSL "$R/wrangler.toml" -o wrangler.toml || fail "Kunde inte hämta servern från GitHub."

if ! command -v npx >/dev/null 2>&1; then
  say "Node saknas: laddar ner en tillfällig kopia från nodejs.org"
  case "$(uname -m)" in arm64) A=arm64;; *) A=x64;; esac
  F=$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | grep -o "node-v[0-9.]*-darwin-$A.tar.gz" | head -1)
  [ -n "$F" ] || fail "Hittade ingen Node för den här Macen. Installera Node (LTS) från https://nodejs.org och kör raden igen."
  curl -fsSL "https://nodejs.org/dist/latest-v22.x/$F" | tar -xz -C "$D" || fail "Kunde inte ladda ner Node."
  export PATH="$D/${F%.tar.gz}/bin:$PATH"
fi
W="npx -y wrangler@4"

say "1/3  Logga in hos Cloudflare (webbläsaren öppnas; godkänn där och kom tillbaka hit)"
$W whoami 2>/dev/null | grep -qi "logged in" || $W login || fail "Inloggningen hos Cloudflare blev inte klar."

say "2/3  Lägger upp servern (första gången kan Cloudflare fråga vilket workers.dev-namn du vill ha)"
script -q "$D/deploy.log" $W deploy
URL=$(grep -o 'https://[A-Za-z0-9.-]*\.workers\.dev' "$D/deploy.log" | head -1)
[ -n "$URL" ] || fail "Hittade ingen adress i svaret från Cloudflare (se ovan)."

say "3/3  Provar servern"
ok=0
for i in 1 2 3 4 5 6; do
  curl -fs -m 10 "$URL/v1/health" | grep -q healthy && { ok=1; break; }
  sleep 5   # en ny server syns på workers.dev efter några sekunder
done
[ $ok = 1 ] || fail "Servern svarar inte på $URL ännu. Vänta en minut och kör raden igen."
T="fmtv-prov-$(openssl rand -hex 6)"
(curl -sN -m 8 "$URL/$T/json" > "$D/svar.txt" &)
sleep 2
curl -fs -m 10 -d "hej från Macen" "$URL/$T?cache=no" >/dev/null || fail "Kunde inte skicka ett provmeddelande."
sleep 4
if grep -q "hej från Macen" "$D/svar.txt"; then echo "Ett meddelande gick fram: OK"; else fail "Provmeddelandet kom inte fram. Kör raden igen om en minut."; fi

printf '%s/' "$URL" | pbcopy
say "Klart"
echo "Serverns adress (ligger också i urklipp):"
echo
echo "  $URL/"
echo
echo "Skicka adressen till Claude, så kopplas alla TV:ar och O.R.T.I. Connect om till den."
echo "Adressen är inte hemlig (som ntfy.sh). Ämnena är det som är hemligt, som förut."
echo
read -r -p "Logga ut från Cloudflare på den här datorn? (t.ex. en jobbdator) [j/N] " LO
case "$LO" in j|J|ja|Ja) $W logout && echo "Utloggad. Servern fortsätter att fungera.";; esac
