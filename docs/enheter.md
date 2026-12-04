# O.R.T.I.:s enhetsnamn

Sedan 2026-12-04 (Yuris namn) heter enheterna likadant överallt i O.R.T.I.: på TV:arna, i My TV på webben, i
Valvet och kopplingar och i O.R.T.I. Connect. Namnen och beskrivningarna står på **ett** ställe:
`data/orti-enheter.js` (`OrtiEnheter`, ES5). Byt ett namn eller en beskrivning där, inte i koden som visar det.

| Id (ändras aldrig) | Namn | Beskrivning | Befintlig enhet | Läge |
|---|---|---|---|---|
| `home-lg` | ORTI HOME LG | Hemmets primära TV-skärm. | Barnens LG (webOS, `lg/` + `tv/`) | Bytt |
| `home-frame` | ORTI HOME FRAME | Hemmets bild- och visningsyta. | Samsung The Frame (Tizen, `tv/`) | Bytt |
| `home-webb` | ORTI HOME WEBB | Webbaserad kontroll för hemmets enheter. | My TV på webben, fliken Hemma | Bytt |
| `home-mobil` | ORTI HOME MOBIL | Mobil kontroll för hemmets enheter. | – | Väntar på bekräftelse |
| `command-panel` | ORTI COMMAND PANEL | Kontorets centrala visningspanel. | Free My TV Kontor på Xiaomi-stickan i RM40D (`kontor/`) | Bytt (standardnamnet) |
| `command-webb` | ORTI COMMAND WEBB | Webbaserad kontroll för kontorets enheter. | My TV på webben, fliken Jobbet | Bytt |
| `command-mobil` | ORTI COMMAND MOBIL | Mobil kontroll för kontorets enheter. | – | Väntar på bekräftelse |

## Var namnen används

- **TV:arna** säger sitt namn till mobilen (`Search.tvName()` i `tv/search.js` och `kontor/search.js`, `koppla.js`):
  The Frame → ORTI HOME FRAME, barnens LG → ORTI HOME LG, jobbstickan (Android) → ORTI COMMAND PANEL. Freestyle-
  projektorn heter fortfarande Projektorn och kompisens projektor rörs inte (de finns inte bland namnen).
  `index.html` i `tv/` och `kontor/` laddar `../data/orti-enheter.js`; varje ställe har en reserv med samma namn.
- **Webben**: flikarna heter ORTI HOME WEBB och ORTI COMMAND WEBB (`webb/connect-webb.js`, `CONFIG.tvName` i
  `webb/shim.js`, kopplingslänken i `webb/app.js`). Webbens egna enheter känns igen på `webb`-flaggan, inte på namnet.
- **O.R.T.I. Connect** (`phone/connect.js` 1.6.8) och **Valvet** visar beskrivningen som en diskret rad under namnet.

## Sparade namn

Tidigare namn i Connects lista byts när Connect eller webben startar (`OrtiEnheter.migrera`), också egna namn:
"The Frame", "My TV Hemma (webb)", "My TV Jobbet (webb)", "Control kontor (Webb)". Namn som TV:n själv gav (inte egna)
byts för barnens LG och jobbstickan. Id, ämnen, grupp, favorit och standardval ligger kvar. Felloggen och andra
historiska poster ändras inte.

## Väntar på bekräftelse

- **"Control kontor på Android"**: angivet som ORTI COMMAND MOBIL, men det enda O.R.T.I. på Android på kontoret är
  jobbstickan (Free My TV Kontor), som är kontorets panel (ORTI COMMAND PANEL). Namnet byts inte förrän Yuri har sagt
  vilken enhet det är. Står det kvar som eget namn på stickan i Connect visas det tills dess.
- **ORTI HOME MOBIL** och **ORTI COMMAND MOBIL**: ingen befintlig enhet i listorna är en mobil kontroll för bara hemmet
  eller bara kontoret (Connect och mobilvyn på webben styr båda grupperna). Inga enheter skapas för att fylla listan.
- **ORTI HOME LG**: barnens LG är den enda LG:n; beskrivningen "Hemmets primära TV-skärm" är Yuris.

När en koppling är bekräftad: lägg till det gamla namnet i `TIDIGARE` och fyll i `koppling` i `data/orti-enheter.js`.
