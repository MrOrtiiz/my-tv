#!/bin/bash
# O.R.T.I. hemreläet – tar bort reläet från Macen. Körs i Terminal:
#
#   bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/hem/ta-bort.command)
#
# Stoppar reläet (det avanmäler sig hos strömproxyn när det stängs), tar bort startfilen och mappen
# ~/Library/Application Support/ORTI-hemrela. Strömproxyn hos Cloudflare finns kvar och hämtar direkt som förut.

LABEL=se.orti.hemrela
DIR="$HOME/Library/Application Support/ORTI-hemrela"
PLIST="$HOME/Library/LaunchAgents/se.orti.hemrela.plist"
printf '\n\033[1;36m%s\033[0m\n' "O.R.T.I. hemreläet – tar bort"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null && echo "Reläet stoppat." || echo "Reläet var inte igång."
sleep 3
rm -f "$PLIST"
case "$DIR" in */ORTI-hemrela) rm -rf "$DIR" ;; esac
echo "Borta. Strömproxyn hämtar direkt igen (IPTV-servern nekar då strömmar på webben)."
