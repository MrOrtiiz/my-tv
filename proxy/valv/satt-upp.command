#!/bin/bash
# O.R.T.I.-valvet – sätter upp valvet (Cloudflare Worker + KV-lagring) från en Mac. Körs i Terminal:
#
#   GREN=webb bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/webb/proxy/valv/satt-upp.command)
#
# Hämtar worker.js och wrangler.toml från repot, loggar in hos Cloudflare (webbläsaren), skapar lagringen (KV) om den
# saknas, lägger upp valvet och provar det. Inga nycklar här: de läggs i valvet från My TV, krypterade med din huvudfras.
# Kan köras igen: samma lagring används, inget i valvet försvinner.

set -u
R=https://raw.githubusercontent.com/MrOrtiiz/my-tv/${GREN:-main}/proxy/valv   # GREN=webb före merge till main
W="npx -y wrangler@4"
say() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m%s\033[0m\n' "$*"; exit 1; }

say "O.R.T.I.-valvet för My TV på webben"

D=$(mktemp -d /tmp/orti-valv.XXXXXX) || fail "Kunde inte skapa en tillfällig mapp."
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

curl -fsSL "$R/worker.js" -o worker.js && curl -fsSL "$R/wrangler.toml" -o wrangler.toml || fail "Kunde inte hämta valvet från GitHub."

say "1/4  Logga in hos Cloudflare (webbläsaren öppnas om det behövs)"
$W whoami 2>/dev/null | grep -qi "logged in" || $W login || fail "Inloggningen hos Cloudflare blev inte klar."

say "2/4  Lagringen (KV)"
# Finns den redan (från en tidigare körning) används den; annars skapas den.
LIST=$($W kv namespace list 2>/dev/null)
KV=$(printf '%s' "$LIST" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const l=JSON.parse(s.slice(s.indexOf("[")));const n=l.find(x=>/orti-valv/i.test(x.title)||x.title==="VALV");process.stdout.write(n?n.id:"")}catch(e){}})')
if [ -z "$KV" ]; then
  OUT=$($W kv namespace create orti-valv 2>&1) || { echo "$OUT"; fail "Kunde inte skapa lagringen."; }
  KV=$(printf '%s' "$OUT" | grep -oE '[0-9a-f]{32}' | head -1)
fi
[ -n "$KV" ] || fail "Hittade ingen lagring (KV) hos Cloudflare."
printf '\n[[kv_namespaces]]\nbinding = "VALV"\nid = "%s"\n' "$KV" >> wrangler.toml
echo "Lagringen: $KV"

say "3/4  Lägger upp valvet"
script -q "$D/deploy.log" $W deploy
URL=$(grep -o 'https://[A-Za-z0-9.-]*\.workers\.dev' "$D/deploy.log" | head -1)
[ -n "$URL" ] || fail "Hittade ingen adress i svaret från Cloudflare (se ovan)."

say "4/4  Provar valvet"
ok=0
for i in 1 2 3 4 5; do
  sleep 4
  if curl -fsS "$URL/" | grep -q '"valv":1'; then ok=1; break; fi
done

printf '%s' "$URL" | pbcopy
say "Klart"
echo "Valvets adress (ligger också i urklipp):"
echo
echo "  $URL"
echo
echo "Öppna My TV → Mer → O.R.T.I.-valvet, välj en huvudfras och tryck Skapa valv."
echo "Är adressen en annan än https://orti-valv.ynafcop90.workers.dev: klistra in den under Valvets adress."
[ $ok = 1 ] || echo "Valvet svarade inte ännu. Vänta en minut innan du provar i My TV."
