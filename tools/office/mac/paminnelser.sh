#!/bin/zsh
# O.R.T.I. Office: skickar en lista i Påminnelser på Macen till Mission Control på jobbets TV (kontor/uppdrag.js).
#
# Installera (en gång), i Terminal:
#   curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/tools/office/mac/paminnelser.sh | zsh -s -- "Listans namn" "<adressen som TV:n visar>/orti-rem-…"
# Adressen är TV:ns egen (O.R.T.I. Connect → O.R.T.I. → Office Control → Arbetsuppgifter, eller Hemskärm →
# Påminnelser (iPhone)); den står aldrig i repot.
#
# Lägger skriptet i ~/Library/Application Support/ORTI och en LaunchAgent (se.orti.uppdrag) som kör var 5:e minut när
# Macen är vaken. Listan skickas bara när den har ändrats, och annars varannan timme. Bara läsning: Påminnelser ändras
# aldrig. Stäng av: launchctl bootout gui/$(id -u)/se.orti.uppdrag
set -u
LISTA="${1:-}"
URL="${2:-}"
DIR="$HOME/Library/Application Support/ORTI"
PLIST="$HOME/Library/LaunchAgents/se.orti.uppdrag.plist"

if [[ -z "$LISTA" || ! "$URL" =~ '^https://[A-Za-z0-9.-]+/orti-rem-[a-z0-9]+$' ]]; then
  print "Användning: … | zsh -s -- \"Listans namn\" \"https://<servern>/orti-rem-…\" (adressen som TV:n visar)"
  exit 1
fi

mkdir -p "$DIR" "$HOME/Library/LaunchAgents"
print -r -- "$LISTA" > "$DIR/lista.txt"
print -r -- "$URL" > "$DIR/adress.txt"

cat > "$DIR/uppdrag.js" <<'EOF'
// Läser en lista i Påminnelser: öppna påminnelser och dem som bockats av i dag, en rad per påminnelse:
// titel|förfallodatum (ISO 8601)|prioritet|flaggad|slutförd|slutförandedatum
function run(argv) {
  var R = Application('Reminders'), name = argv[0] || '';
  var l = R.lists.byName(name);
  try { l.name(); } catch (e) { return 'SAKNAS|' + R.lists.name().join('|'); }
  var start = new Date(); start.setHours(0, 0, 0, 0);
  var lines = ['ORTI|' + name];
  function iso(d) { return d ? d.toISOString() : ''; }
  function prio(p) { return p >= 1 && p <= 4 ? 'Hög' : p === 5 ? 'Medel' : p >= 6 ? 'Låg' : 'Ingen'; }
  function clean(s) { return String(s || '').replace(/[|\r\n]+/g, ' ').trim(); }
  var open = l.reminders.whose({completed: false});
  var n = open.name(), due = open.dueDate(), pr = open.priority(), fl = [];
  try { fl = open.flagged(); } catch (e) { fl = []; }
  for (var i = 0; i < n.length && lines.length < 45; i++) {
    lines.push([clean(n[i]), iso(due[i]), prio(pr[i]), fl[i] ? 'Ja' : 'Nej', 'Nej', ''].join('|'));
  }
  try {
    var done = l.reminders.whose({completed: true, completionDate: {_greaterThan: start}});
    var dn = done.name(), dd = done.completionDate();
    for (var j = 0; j < dn.length && lines.length < 60; j++) lines.push([clean(dn[j]), '', 'Ingen', 'Nej', 'Ja', iso(dd[j])].join('|'));
  } catch (e) {}
  return lines.join('\n');
}
EOF

cat > "$DIR/uppdrag.sh" <<'EOF'
#!/bin/zsh
# Körs av LaunchAgent se.orti.uppdrag var 5:e minut. "nu" som argument: skicka även om inget ändrats.
DIR="$HOME/Library/Application Support/ORTI"
URL="$(cat "$DIR/adress.txt")"
TXT="$(/usr/bin/osascript -l JavaScript "$DIR/uppdrag.js" "$(cat "$DIR/lista.txt")" 2>>"$DIR/logg.txt")" || { print "Kunde inte läsa Påminnelser (se $DIR/logg.txt)."; exit 1; }
if [[ "$TXT" == SAKNAS* ]]; then print "Listan finns inte. Listor: ${TXT#SAKNAS|}" | tee -a "$DIR/logg.txt"; exit 1; fi
SUM="$(print -r -- "$TXT" | /sbin/md5)"
AGE=$(( $(date +%s) - $(stat -f %m "$DIR/senast.txt" 2>/dev/null || echo 0) ))
if [[ "${1:-}" == nu || "$SUM" != "$(cat "$DIR/senast.txt" 2>/dev/null)" || $AGE -gt 7200 ]]; then
  if print -r -- "$TXT" | /usr/bin/curl -fs -m 20 --data-binary @- "$URL" >/dev/null; then
    print -r -- "$SUM" > "$DIR/senast.txt"
    print "Skickat till Mission Control: $(( $(print -r -- "$TXT" | wc -l) - 1 )) påminnelser ($(date +%H:%M))."
  else
    print "Kunde inte skicka till ntfy ($(date +%H:%M))." | tee -a "$DIR/logg.txt"
  fi
fi
EOF
chmod +x "$DIR/uppdrag.sh"

cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>se.orti.uppdrag</string>
<key>ProgramArguments</key><array><string>/bin/zsh</string><string>$DIR/uppdrag.sh</string></array>
<key>StartInterval</key><integer>300</integer>
<key>RunAtLoad</key><true/>
<key>StandardOutPath</key><string>$DIR/logg.txt</string>
<key>StandardErrorPath</key><string>$DIR/logg.txt</string>
</dict></plist>
EOF

print "Läser \"$LISTA\" (tillåt om Macen frågar om Påminnelser)…"
"$DIR/uppdrag.sh" nu || exit 1
print "Det här skickades (de första raderna):"
/usr/bin/osascript -l JavaScript "$DIR/uppdrag.js" "$LISTA" | head -6
launchctl bootout "gui/$(id -u)/se.orti.uppdrag" 2>/dev/null
launchctl bootstrap "gui/$(id -u)" "$PLIST" && print "Klart: listan skickas automatiskt var 5:e minut när Macen är vaken."
