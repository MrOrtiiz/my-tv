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
- Planen för O.R.T.I. (etapper, krockar, beslut) ligger i `webb/roadmap-data.js` och visas på `webb/roadmap.html`.
