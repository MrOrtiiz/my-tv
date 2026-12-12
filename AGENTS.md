# my-tv: regler för GPT (och andra AI-agenter)

Läs `CLAUDE.md` först. Alla regler där gäller dig också: de tre grupperna och mapparna, ES5 på TV:arna, inga nycklar
i repot (det är publikt) och att varje ny koppling loggas i `webb/kopplingar.json`. `README.md` visar hur repot hänger
ihop, och `docs/` har detaljerna.

## Två AI i samma repo

Claude jobbar också i det här repot och pushar till `webb` och `main`. TV:arna laddar koden direkt härifrån, så en
krock syns på skärmarna hemma och på jobbet.

- Gör dina ändringar i en egen gren, `gpt/<kort-namn>`, från den gren du ändrar (`webb` för `webb/`, annars `main`).
- Pusha aldrig direkt till `main` eller `webb`. Force-pusha aldrig, och ta aldrig bort en gren (särskilt inte `webb`,
  som Yuris genväg på iPhone, iPad och Mac laddar).
- Hämta senaste versionen innan du börjar, och håll ändringarna små och avgränsade.
- Skriv commit-meddelandet på svenska: vad som ändrats och varför, och vilka enheter det påverkar.
- Den nya roadmapen, ORTI 3.0, och dess projektstatus ligger i `webb/orti3-status.json` (se `docs/orti3.md`). Den
  äldre planen för O.R.T.I. 2.0 ligger kvar som historik i `webb/roadmap-data.js` och visas på `webb/roadmap.html`.

## Code Review Rules

Regler för Codex när den granskar en pull request (`@codex review` eller automatisk granskning).

- P0: Nycklar, lösenord, e-postadresser, IPTV-länkar eller annat hemligt i ändringen. Repot är publikt.
- P0: Något som tar bort eller döper om grenen `webb`, eller som gör att `webb/index.html` eller `webb/pin.js` inte
  laddar längre. Yuris genväg på iPhone, iPad och Mac måste alltid fungera.
- P1: Kod som inte är ES5 i `tv/`, `kompis/`, `kontor/`, `lg/` eller `android/index.html` (till exempel `let`,
  `const`, pilfunktioner, mallsträngar, klasser, `async`/`await`, spread). Det körs på gamla TV:ar.
- P1: En ny koppling (API, tjänst, konto, server eller nyckel) utan en post i `webb/kopplingar.json` i samma ändring.
- P1: Ändringar i en grupps mapp (`tv/`, `kompis/` eller `kontor/`) som pull requesten inte säger att den gäller.
  Mapparna får skilja sig åt, och de ska inte göras lika "för säkerhets skull".
- P1: Ändringar i `data/` eller `phone/` som inte säger att de påverkar alla grupper.
- P1: Planen ändrad någon annanstans än i `webb/roadmap-data.js` (roadmapen och hjärnan läser den).
- P1: ORTI 3.0-statusen (`webb/orti3-status.json`) ändrad utan att `node tools/orti3/test.mjs` går igenom, eller en
  uppgift satt till `klar` utan verifiering med underlag. Inget från det privata Nexus-repot utöver ID, namn, status och
  beslut (se `docs/orti3.md`).
