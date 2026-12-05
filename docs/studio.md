# O.R.T.I. Studio (`webb/studio.html`)

Yuris verktyg för att prova ändringar i O.R.T.I. och få en färdig prompt till Claude (som Admin-redigeraren i HUL
Lagerkarta: ändra, se resultatet direkt, spara).

Inbyggd i webben sedan 2026-12-05 (Yuri: "baka in studio i webbversionen"): **Mer → O.R.T.I. Studio** i mobilvyn
(`mobil.js`) och i TV-vyn (`mer-tv.js`). Adress: https://raw.githack.com/MrOrtiiz/my-tv/webb/webb/studio.html
(`?vy=mobil|frame|jobbet|webb|connect`, `?gren=` för att förhandsgranska en annan gren). Filerna: `studio.html`,
`studio.js`, `studio.css`, `studio-ikoner.js`. Sidan laddar `pin.js` som Valvet; ramen visar samma gren som adressen.
"‹ My TV" går tillbaka (mobilvyn på iPhone/iPad).

- **Förhandsvisningen är den riktiga O.R.T.I.**: grenen `webb` (samma som Yuris genväg) i en ram på samma värd,
  `webb/mobil.html`, `webb/ram.html?flik=hemma|jobbet` eller `webb/index.html`. Studion når ramens innehåll eftersom
  allt ligger på raw.githack.com.
- **Färger**: utgå från ett tema i `data/orti-teman.js`, ändra de sju färgerna per läge, hörnradie och typsnitt. Läggs
  på ramen som utseende.js gör (variablerna på `<html>` i webben, Kontrollrummets variabler i tv/ och kontor/), utan
  `OrtiUtseende.set` (som skulle spara och synka via valvet). Matchdagens Barça-läge går före.
- **Vald del**: "Välj en del" och klicka i O.R.T.I.: ändra text, textstorlek, färg, bakgrund, dölj, flytta, och
  beskriv med egna ord. Delen hittas igen med en väljare om O.R.T.I. ritar om den.
- **Rutor**: flytta och dölj hela rutor ([data-ruta] i webben, grupperade per flik). På TV:arna: spalt (Vänster/Auto/Höger)
  och ordning för Rutor-modulens rutor (tv/rutor.js), provat genom att byta `Prefs.rutor` i ramens minne och köra `Rutor.apply()`.
- **Vila**: skärmsläckare (namnen från webb/vila.js), tid, intro och när det visas; Visa/Spela i Mobilen och Webben.
  vila.js visar inget i en ram, så studion döljer `frameElement` under själva anropet. "Ta med i prompten" gör valen till standard.
- **Barça-färger på matchdag** (Färger): av bara i studion (`OrtiUtseende.matchdag(false)`, på TV:n läses Barça-läget som av).
- **Del** har också Storlek och avstånd (bredd, höjd, marginal, padding, hörn), **Ikon** (ikoner.js: egna ritningar i
  SF Symbols-stil med SF-namnen, som prompten nämner) och **Lägg till** (ny ruta eller knapp efter den valda, som platshållare).
- **Connect** är en egen vy (phone/index.html).
- **Prompt → Skapa prompt**: en svensk prompt med var ändringen ska gälla (tv/, webb/, kontor/, phone/), temats
  värden före → efter, delarna med text, ruta och väljare, och reglerna i CLAUDE.md.
- **Ser ut som en Apple-app** (Yuris regel för O.R.T.I. 2.0, 2026-12-05): systemtypsnittet, verktygsfält av material,
  segmentreglage, grupperade listor i inspektören; O.R.T.I.:s färger med champagneguld som tint. Prompterna tar med regeln.
- Studion sparar bara sitt utkast (`studio.utkast`) i webbläsaren, inget i O.R.T.I.:s inställningar.
- Den första versionen låg på grenen `studio` (`studio/index.html`); den sidan skickar nu hit.
