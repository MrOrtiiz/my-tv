#!/bin/bash
# O.R.T.I. hemreläet – sätter upp reläet på Macen (IPTV på webben via hemadressen). Körs i Terminal:
#
#   bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/hem/satt-upp.command)
#
# Lägger allt i en egen mapp (~/Library/Application Support/ORTI-hemrela): Node, cloudflared (Cloudflares tunnel,
# kontrollsummorna provas) och reläet hem.js. Uppdaterar strömproxyn hos Cloudflare (lagringen HEM och hemligheten
# HEM_SECRET) och startar reläet med launchd, så att det går igång av sig självt när du loggar in.
# Inget installeras utanför mappen, utom startfilen ~/Library/LaunchAgents/se.orti.hemrela.plist.
# Köra igen = uppdatera (hemligheten behålls). Ta bort: proxy/hem/ta-bort.command.

set -u
G=${GREN:-main}
R=https://raw.githubusercontent.com/MrOrtiiz/my-tv/$G/proxy
DIR="$HOME/Library/Application Support/ORTI-hemrela"
PLIST="$HOME/Library/LaunchAgents/se.orti.hemrela.plist"
LABEL=se.orti.hemrela
say() { printf '\n\033[1;36m%s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m%s\033[0m\n' "$*"; exit 1; }

say "O.R.T.I. hemreläet – IPTV på webben via hemadressen"
mkdir -p "$DIR" || fail "Kunde inte skapa mappen $DIR."
T=$(mktemp -d /tmp/orti-hem.XXXXXX) || fail "Kunde inte skapa en tillfällig mapp."
trap 'rm -rf "$T"' EXIT
case "$(uname -m)" in arm64) NA=darwin-arm64; CA=darwin-arm64 ;; *) NA=darwin-x64; CA=darwin-amd64 ;; esac

say "1/6  Node (i reläets mapp)"
if [ ! -x "$DIR/node/bin/node" ]; then
  N=https://nodejs.org/dist/latest-v24.x
  SUMS=$(curl -fsSL "$N/SHASUMS256.txt") || fail "Kunde inte nå nodejs.org."
  LINE=$(printf '%s\n' "$SUMS" | grep -E " node-v[0-9.]+-$NA\.tar\.gz$" | head -1)
  [ -n "$LINE" ] || fail "Hittade ingen Node för $NA."
  F=${LINE##* }
  curl -fSL --progress-bar "$N/$F" -o "$T/node.tar.gz" || fail "Kunde inte hämta Node."
  printf '%s\n' "${LINE%% *}  $T/node.tar.gz" | shasum -a 256 -c - >/dev/null 2>&1 || fail "Nodes kontrollsumma stämde inte – avbryter."
  tar -xzf "$T/node.tar.gz" -C "$T" || fail "Kunde inte packa upp Node."
  rm -rf "$DIR/node" && mv "$T/${F%.tar.gz}" "$DIR/node" || fail "Kunde inte flytta Node."
fi
export PATH="$DIR/node/bin:$PATH"
export npm_config_cache="$T/npm-cache"
echo "Node $(node -v)"
W="npx -y wrangler@4"

say "2/6  cloudflared (Cloudflares tunnel)"
REL=$(curl -fsSL https://api.github.com/repos/cloudflare/cloudflared/releases/latest) || fail "Kunde inte nå GitHub."
INFO=$(printf '%s' "$REL" | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);const n="cloudflared-'"$CA"'.tgz";
const a=(r.assets||[]).find(x=>x.name===n);if(!a)process.exit(1);
const d=(a.digest||"").replace(/^sha256:/,"");process.stdout.write(r.tag_name+" "+a.browser_download_url+" "+d)})') || fail "Hittade ingen cloudflared för $CA."
set -- $INFO; TAG=$1; URL=$2; SUM=${3:-}
if [ ! -x "$DIR/cloudflared" ] || [ "$(cat "$DIR/cloudflared.version" 2>/dev/null)" != "$TAG" ]; then
  curl -fSL --progress-bar "$URL" -o "$T/cf.tgz" || fail "Kunde inte hämta cloudflared."
  if [ -n "$SUM" ]; then
    printf '%s  %s\n' "$SUM" "$T/cf.tgz" | shasum -a 256 -c - >/dev/null 2>&1 || fail "cloudflareds kontrollsumma stämde inte – avbryter."
  else
    echo "(GitHub gav ingen kontrollsumma för filen; den hämtades direkt från Cloudflares sida på GitHub.)"
  fi
  tar -xzf "$T/cf.tgz" -C "$T" || fail "Kunde inte packa upp cloudflared."
  mv -f "$T/cloudflared" "$DIR/cloudflared" && chmod +x "$DIR/cloudflared" || fail "Kunde inte flytta cloudflared."
  printf '%s' "$TAG" > "$DIR/cloudflared.version"
fi
echo "cloudflared $TAG"

say "3/6  Reläet"
curl -fsSL "$R/hem/hem.js" -o "$T/hem.js" || fail "Kunde inte hämta reläet från GitHub."
node --check "$T/hem.js" || fail "Reläet gick inte att läsa."
mv -f "$T/hem.js" "$DIR/hem.js"

say "4/6  Strömproxyn hos Cloudflare (logga in i webbläsaren om den frågar)"
cd "$T" || exit 1
curl -fsSL "$R/strom/worker.js" -o worker.js && curl -fsSL "$R/strom/wrangler.toml" -o wrangler.toml || fail "Kunde inte hämta strömproxyn."
$W whoami 2>/dev/null | grep -qi "logged in" || $W login || fail "Inloggningen hos Cloudflare blev inte klar."
KVJ='let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const l=JSON.parse(s.slice(s.indexOf("[")));const n=l.find(x=>/orti-strom-hem$/.test(x.title));process.stdout.write(n?n.id:"")}catch(e){}})'
KV=$($W kv namespace list 2>/dev/null | node -e "$KVJ")
if [ -z "$KV" ]; then
  OUT=$($W kv namespace create orti-strom-hem 2>&1) || { echo "$OUT"; fail "Kunde inte skapa lagringen."; }
  KV=$(printf '%s' "$OUT" | grep -oE '[0-9a-f]{32}' | head -1)
fi
[ -n "$KV" ] || fail "Hittade ingen lagring (KV) hos Cloudflare."
printf '\n[[kv_namespaces]]\nbinding = "HEM"\nid = "%s"\n' "$KV" >> wrangler.toml
script -q "$T/deploy.log" $W deploy
WURL=$(grep -o 'https://[A-Za-z0-9.-]*\.workers\.dev' "$T/deploy.log" | head -1)
[ -n "$WURL" ] || fail "Hittade ingen adress i svaret från Cloudflare (se ovan)."

# Hemligheten mellan strömproxyn och reläet: behålls om reläet redan har en.
HS=$(node -e 'try{process.stdout.write(require(process.argv[1]).hemSecret||"")}catch(e){}' "$DIR/config.json")
NEWS=0
[ -n "$HS" ] || { HS=$(openssl rand -hex 24); NEWS=1; }
if [ $NEWS = 1 ] || ! $W secret list 2>/dev/null | grep -q '"HEM_SECRET"'; then
  printf '%s' "$HS" | $W secret put HEM_SECRET >/dev/null || fail "Kunde inte spara hemligheten hos Cloudflare."
fi
umask 077
node -e 'require("fs").writeFileSync(process.argv[1], JSON.stringify({port: 47801, hemSecret: process.argv[2], workerUrl: process.argv[3]}, null, 1))' "$DIR/config.json" "$HS" "$WURL"
chmod 600 "$DIR/config.json"
cd "$DIR" || exit 1

say "5/6  Startar reläet (och vid varje inloggning)"
mkdir -p "$HOME/Library/LaunchAgents"
# Loggen börjar om vid varje uppsättning (så att steg 6 bara ser den nya starten).
: > "$DIR/hem.log"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$DIR/node/bin/node</string>
    <string>$DIR/hem.js</string>
    <string>$DIR</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>15</integer>
  <key>StandardOutPath</key><string>$DIR/hem.log</string>
  <key>StandardErrorPath</key><string>$DIR/hem.log</string>
</dict>
</plist>
EOF
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null; sleep 2
launchctl bootstrap "gui/$(id -u)" "$PLIST" || fail "launchd startade inte reläet."

say "6/6  Väntar på tunneln"
ok=0
for i in $(seq 1 30); do
  sleep 2
  if grep -q "anmälan tunneln 200" "$DIR/hem.log" 2>/dev/null; then ok=1; break; fi
done
tail -5 "$DIR/hem.log" 2>/dev/null
if [ $ok = 1 ]; then
  say "Klart – hemreläet är igång"
  echo "IPTV på webben hämtar nu via din hemadress när Macen är vaken. Inget behöver ändras i My TV: ladda om sidan."
  echo "Sover Macen hämtar strömproxyn direkt igen (och då nekar IPTV-servern strömmarna)."
else
  echo
  echo "Reläet startade men tunneln hann inte anmäla sig. Vänta en minut och ladda om My TV;"
  echo "loggen finns i: $DIR/hem.log"
fi
