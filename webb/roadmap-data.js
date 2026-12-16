/*
 * O.R.T.I. 2.0: planens data, delad av roadmap.html (tidslinjen, kartan, krockarna) och hjarna.html (O.R.T.I.:s hjärna).
 * Ändra planen här, så följer båda sidorna med. Vanliga globala const (klassiskt skript, inga moduler).
 *   D, T0, T1, TODAY  datum (UTC-millisekunder); TODAY är dagen planen senast stämdes av
 *   STAGES            etapperna: k, n (namn), s/e (start/slut), p (procent), ok (gjort), no (kvar), dec (beslutsdagar)
 *   ZONES, N, E       kopplingskartan: noderna [id, zon, namn, akt|temp|plan, text] och kanterna [id, id]
 *   C                 krockarna: [hi|mid|lo, rubrik, problemet, så löser vi det, när]
 *   WK, DC            veckoplanen och de öppna besluten
 */
const D=(m,d,y=2026)=>Date.UTC(y,m-1,d);
const T0=D(12,1),T1=D(8,20,2027),TODAY=D(12,10);

const STAGES=[
{k:'0a',n:'Eget O.R.T.I.-konto',s:D(12,4),e:D(12,13),p:55,
 ok:['Google-kontot för O.R.T.I. skapat','Mappkartan installerad och aktiv','Kopplingsboken i valvet har alla fyra GitHub-kontona','HA-backup och Chrome Fjärrskrivbord på O.R.T.I.-kontot','Beslut 10 dec: tjänstekontona stannar på MrOrtiiz (ingen e-postflytt) och lösenorden ligger i Apples Lösenord på Yuris iCloud'],
 no:['Lösenorden in i Apples Lösenord (iCloud)','E-post för MrOrtiiz, Samhul-tech och ortiquantum-sketch i boken']},
{k:'0',n:'Städa och säkra',s:D(12,7),e:D(12,20),p:70,
 ok:['Webb ihop med main','Registret rättat (Jira bort, 8 nya poster)','Kontrollrum v2/v3 och games/ borttagna','Bara v5 installerat överallt utom Paddan','Nattliga backupen påslagen igen','Beslut 10 dec: Home Assistant bor på PC:n, EliteDesk behövs inte'],
 no:['Marvel-fönstret bort efter 16 dec','Städa 28 gamla grenar','Flytta backupen till O.R.T.I.-kontots Drive','Rätta registret: hemreläet och servern']},
{k:'1',n:'Gemensam kod',s:D(12,21),e:D(1,31,2027),p:15,
 ok:['shared/ steg 1: 7 filer delas av tv/ och kontor/','Ugglan och lägesfärgen ligger i shared/ och main'],
 no:['Steg 2: CSS som laddas med namn','Resten av de 23 dubblettfilerna','Funktion 1–11 (enhetsstatus, kvotvakt, kanaler, teman m.m.)']},
{k:'2',n:'Mac mini och Core',s:D(2,1,2027),e:D(3,14,2027),p:10,dec:[D(2,12,2027)],
 ok:['Hemreläet kör redan (på PC:n), IPTV spelar på webben'],
 no:['Välja och köpa Mac mini senast 12 feb','Core: minne, nycklar, händelsebuss, AI-router','Flytta jobb från PC:n enligt rollfördelningen','Disk 4 TB och UPS']},
{k:'3',n:'AI och röst hemma',s:D(3,15,2027),e:D(4,25,2027),p:25,
 ok:['Home Assistant i VM på PC:n','Claude som samtalsagent i HA','Whisper och Piper på svenska','Ugglans sju lägen och lägesfärger','Röst på Paddan som standard'],
 no:['Koppla in de 3 HA Voice','Lampor, scener och dörrklockan','Lokal AI och minne (Mac minin)','Home Command']},
{k:'4',n:'Familjen och iPhone',s:D(4,26,2027),e:D(5,30,2027),p:10,dec:[D(4,26,2027)],
 ok:['iOS-appen: skalet byggt 15–16 dec (ios/, PR #20): mobilvyn som riktig app, start utan nät, skärmen tänd, IPTV-ljud med låst skärm. Väntar på första bygget i Xcode'],
 no:['Apple Developer Program senast 26 apr','Appen: Face ID för valvet (huvudfrasen i nyckelringen)','Appen: telefonen till Home Assistant (hemma/borta, batteri, Välkommen hem)','Appen: Hej Siri, ORTI och Action-knappen (ersätter genvägen)','Appen: Dela till O.R.T.I. (film till bevakningslistan, vara till Hemmalistan, idé till roadmapen)','Appen: widgets (nästa Barça-match, väder, HA-knappar)','Appen: Barça live på låsskärmen och i Dynamic Island','Appen: knappar i Kontrollcenter (tänd/släck, scener, Starta Hej ORTI)','Appen: hitta TV:arna på wifi (i stället för QR-koden i Connect)','Appen: notiser (Barça-mål, Jira, Mission Control, dörrklockan). Kräver Developer Program','Familjekonton och Familjen-kontot','Godkänn i telefonen, hemmalistan, Apple Watch']},
{k:'5',n:'Eget moln och resläge',s:D(6,1,2027),e:D(6,20,2027),p:0,
 ok:[],no:['Familjens moln: foton, filer, viktiga papper','Resläget']},
{k:'B',n:'Buffert',s:D(6,21,2027),e:D(8,15,2027),p:0,buf:1,
 ok:[],no:['Madrid 25–28 juni','Det som blev efter']}
];
STAGES[1].dec=[D(12,16)];

const ZONES=['Skärmar','Appar','Molnet','Hemma','Konton och tjänster'];
const N=[
['frame',0,'The Frame','akt','ORTI HOME FRAME, hemmets huvudskärm. Laddar koden från GitHub via jsDelivr, får meddelanden via reläet. Har ugglan, lägesfärgen och O.R.T.I.-rösten (slås på under Hemskärm).'],
['lg',0,'Barnens LG','akt','ORTI HOME LG. Kör via LG Developer Mode, laddar samma kod som The Frame. Läggdags-funktionen kommer i v2–3.'],
['padda',0,'Paddan','akt','Husets hjärta. Behåller det lätta utseendet (undantag från bara v5) och har rösten på som standard.'],
['stick',0,'Jobbstickan','akt','ORTI COMMAND PANEL, jobbets O.R.T.I. Läser main vid appstart. Ugglan med alla sju lägen är fullt inkopplad här.'],
['kompis',0,'Kompisens projektor','akt','My TV för andra, ligger utanför O.R.T.I. Mappen kompis/ är orörd och får inte v5, ugglan eller shared/.'],
['webb',1,'Webben','akt','Hemma- och Jobbet-flikarna i webbläsaren. Spelar IPTV via strömproxyn och hemreläet. Saknar tv/orti.js, så ugglan har inga riktiga händelser här.'],
['connect',1,'Connect','akt','Kopplar TV:arna till valvet och reläet, och delar nycklar (Azure, Fish, Spotify) till skärmarna.'],
['studio',1,'Studio','akt','Prova ändringar i webben och få en färdig prompt till Claude. Inbyggd under Mer.'],
['ios',1,'iOS-appen','plan','Skalet byggt 16 dec (ios/, PR #20): mobilvyn som riktig app med start utan nät, skärmen tänd och IPTV-ljud med låst skärm. Nästa: Face ID för valvet och telefonen till Home Assistant, sedan Hej Siri, Dela till O.R.T.I., widgets, Barça live, Kontrollcenter, hitta TV:arna och notiser (notiserna kräver Apple Developer Program, beslut senast 26 apr).'],
['github',2,'GitHub my-tv','akt','MrOrtiiz/my-tv, all kod. Alla laddare har adressen inbyggd. Claude pushar via kontot ortiquantum-sketch.'],
['cdn',2,'jsDelivr och githack','akt','Levererar koden till TV:arna och webben. Cachar, så en ändring kan dröja innan den syns.'],
['relay',2,'Reläet','akt','orti-relay på Cloudflare: meddelanden mellan Connect, webben och TV:arna. ntfy.sh är reserv.'],
['valv',2,'Valvet','akt','orti-valv på Cloudflare: krypterade nycklar och kopplingsboken (vilket konto, vilken e-post). Budgeten ligger här tills Core finns.'],
['strom',2,'Strömproxyn','akt','orti-strom på Cloudflare. Skickar IPTV-strömmar vidare till hemreläet på PC:n.'],
['pc',3,'PC:n','temp','Lenovo M75q, 8 GB, 192.168.86.33. Tillfällig hemserver och permanent komplement till Mac minin. Startar allt själv efter omstart, nås via Chrome Fjärrskrivbord.'],
['ha',3,'Home Assistant','temp','HA OS i Hyper-V på PC:n (2 GB RAM), http://192.168.86.44. 16 av 146 entiteter exponerade. HA-nyckeln som Claude använder är ogiltig sedan nycklarna rensades.'],
['hemrela',3,'Hemreläet','temp','Igång sedan 8 dec på PC:n som schemalagd uppgift. Gör att IPTV spelar på webben. I registret står det fortfarande som planerat på Mac minin.'],
['rost',3,'Röst lokalt','temp','Whisper (tal till text) och Piper (svensk röst) i HA, med Claude som agent. Svar på 7–8 sekunder.'],
['voice',3,'3 × HA Voice','plan','Finns hemma men är inte inkopplade. Nästa steg i vecka 51.'],
['mac',3,'Mac mini: Core','plan','Etapp 2. Core, lokal AI, minne, nycklar, familjens moln, budget och viktiga papper. Modell beslutas senast 12 feb.'],
['konto',4,'O.R.T.I.-kontot','akt','Google-kontot för allt O.R.T.I.: mappkartan, HA-backup, Chrome Fjärrskrivbord. Tjänstekontona ligger kvar på MrOrtiiz och lösenorden i Apples Lösenord (beslut 10 dec).'],
['backup',4,'Nattlig backup','akt','Buntar repot varje natt 00:00. Ligger ännu i yuri@ortiz.se:s Drive, ska flytta till O.R.T.I.-kontot.'],
['claude',4,'Claude','akt','Claude API för O.R.T.I.:s svar på TV:arna och som samtalsagent i Home Assistant.'],
['moln',4,'Azure och Fish','akt','O.R.T.I.-rösten på TV:arna. En annan röst än Piper i Home Assistant.'],
['data',4,'Datatjänster','akt','ESPN (Barça), Open-Meteo, TomTom, TMDB, Spotify, EPG, bilarna.']
];
const E=[['github','cdn'],['cdn','frame'],['cdn','lg'],['cdn','padda'],['cdn','stick'],['cdn','kompis'],['cdn','webb'],['github','backup'],['webb','studio'],
['connect','relay'],['relay','frame'],['relay','lg'],['relay','padda'],['relay','stick'],['webb','relay'],['connect','valv'],['webb','valv'],
['webb','strom'],['strom','hemrela'],['hemrela','pc'],['ha','pc'],['rost','ha'],['voice','ha'],['ha','claude'],['mac','pc'],['mac','ha'],['ios','mac'],['ios','relay'],['ios','webb'],['ios','valv'],['ios','ha'],
['frame','moln'],['stick','moln'],['padda','moln'],['stick','claude'],['frame','claude'],['konto','pc'],['ha','konto'],['backup','konto'],['data','frame'],['data','stick'],['data','webb'],['valv','konto']];

const C=[
['hi','PC:n och Mac minin gör samma jobb','PC:n kör HA, hemreläet och rösten nu. Mac minin ska ta Core och den lokala AI:n. Utan tydlig fördelning blir det dubbelt arbete och en flytt mitt i allt. PC:n har bara 8 GB, så HA-maskinen kan inte få mer än 2 GB.','Lås rollerna som Yuri beslutade 8 dec: PC:n = Home Assistant, hemreläet, backup av Mac minin. Mac minin = Core, lokal AI, minne, nycklar, familjens moln. Whisper/Piper stannar i HA på PC:n. Köp 16 GB RAM till PC:n (cirka 400 kr) så HA får 4 GB. Inget flyttas förrän Core är igång.','Nu, och flyttlista i etapp 2 vecka 1'],
['lo','Var Home Assistant ska bo: PC:n eller EliteDesk','Beslut 5 stod öppet till 31 jan, men HA kör redan på PC:n och PC:n har tagit EliteDeskens roll.','Beslutat 10 dec: Home Assistant bor på PC:n. EliteDesk är struken ur planen och registret.','Klart 10 dec'],
['hi','Två O.R.T.I. och fyra GitHub-konton','MrOrtiiz äger koden, Samhul-tech är jobbets, ortiquantum-sketch är Claudes nyckel och familjenortizgarcia-gif är tomt. Jobbets O.R.T.I. (kontor/) ligger i samma repo som den privata. Lätt att blanda ihop vem som gör vad.','En regel per konto i kopplingsboken: MrOrtiiz = ägare och tjänstekontonas konto (2FA, återställningskoder i nödpärmen), ortiquantum-sketch = Claude, Samhul-tech = bara jobbet (HUL-lagerkartan). Radera det tomma kontot. Inga jobbdata i den privata O.R.T.I.; kontor/ får vara kvar som den är.','Vecka 50'],
['lo','Lösenord: valvet eller lösenordsappen','Både valvet och en lösenordshanterare kan hålla hemligheter. Ligger samma lösenord på två ställen glöms det ena bort när det byts.','Beslutat 10 dec: lösenord bara i Apples Lösenord på Yuris iCloud-konto. Valvet håller API-nycklarna som TV:arna behöver och kopplingsboken (vilket konto, vilken e-post), aldrig lösenord.','Vecka 50'],
['mid','HA-nyckeln är ogiltig','Claudes nyckel till Home Assistant slutade fungera när nycklarna rensades. Utan den går det inte att koppla HA Voice, lampor eller dörrklockan i vecka 51.','Yuri skapar en ny långlivad nyckel i HA (Profil, Säkerhet) och lägger den i valvet. Claude sparar den krypterat på PC:n igen.','Före vecka 51'],
['mid','28 gamla grenar väntar','Grenar som jarvis-hemma och lagesfarg är redan ersatta av nyare kod i main. Kvar blir de förvirrande och någon kan råka installera en gammal.','Claude listar varje gren med "ersatt" eller "behövs", sparar dem som arkiv-taggar (så inget försvinner) och tar bort grenarna efter Yuris ja. Kvar blir main, webb och sport-data.','Vecka 51'],
['mid','Laddarna är fastlödda i MrOrtiiz/my-tv','Alla TV:ar, kompisens projektor och drygt 20 filer har adressen inbyggd. Blir kontot låst igen, som 5 dec, står alla skärmar still.','Repot stannar där det är. Säkra MrOrtiiz med 2FA i vecka 50, eftersom också tjänstekontona hänger på det (beslut 10 dec). På sikt en egen adress på Cloudflare som pekar på repot, och den läggs in nästa gång en TV ändå installeras om.','Vecka 50, adressen i etapp 2'],
['lo','jsDelivr visar gammal kod','Efter en ändring kan en TV ladda den gamla versionen en stund. Jobbstickan läser bara ny kod vid appstart.','Förvärmningen efter varje push behålls. Funktion 4 "Kanaler stabil/beta" (vecka 52–1) ger varje skärm en tydlig kanal och en knapp för att hämta nytt.','Vecka 52–1'],
['mid','Testerna faller redan före ändringar','Office har 1 fel (Mission Control-räknaren), hemma 3 fel (HA-nyckeln) och Connect kräver en låtsasserver. Riktiga fel kan gömma sig bland de kända.','Laga Mission Control-testet, låt hemmatesterna använda låtsas-HA, och gör ett enda kommando som kör allt. Grönt från noll innan shared/ steg 2.','Vecka 50'],
['lo','kompis/ står still','My TV för andra får varken v5, ugglan eller shared/, men har egna kopior av samma filer (sök, Barça, dansgolvet). Fel som lagas i O.R.T.I. lagas inte där.','Behåll beslutet: kompis/ är en egen produkt utanför O.R.T.I. Ge den en egen stabil version och kopiera in rättningar medvetet, en gång per månad, i stället för att länka till shared/.','Efter etapp 1'],
['lo','Paddans lätta utseende mot bara v5','Allt annat kör v5, men Paddan behåller standardutseendet via ett undantag i koden. Undantag glöms bort när koden städas.','Gör det lätta utseendet till ett v5-tema när Teman (funktion 5) byggs i vecka 4–5. Då är Paddan v5 och undantaget kan tas bort.','Vecka 4–5'],
['mid','Ugglan är bara delvis inkopplad','Jobbstickan har alla sju lägen. Hemma visas Redo och rösten, men webben, mobilen och Connect saknar riktiga händelser. HA Voice har ingen väg till ugglan alls.','I vecka 51 skickar HA lägena Lyssnar, Tänker och Pratar via reläet, så ugglan på The Frame följer rösten. När Core finns går alla händelser genom händelsebussen.','Vecka 51, sedan etapp 2'],
['lo','Två röster och fel i registret','TV:arna pratar med Azure/Fish, HA pratar med Piper. Registret säger att hemreläet är planerat på Mac minin, fast det kör på PC:n.','Rätta registret i vecka 50. Välj en röst åt O.R.T.I. i etapp 3 (AI-routern i Core bestämmer), till dess är skillnaden okej.','Vecka 50 och etapp 3']
];

const WK=[
['Vecka 50','7–13 dec','Grund: lösenorden i Apples Lösenord, registret, testerna, säkra MrOrtiiz, flytta backupen.',1],
['Vecka 51','14–20 dec','HA Voice, lampor och dörrklockan via PC:n. Ny HA-nyckel. Marvel bort efter 16 dec.'],
['Vecka 52–1','21 dec–10 jan','Enhetsstatus, kvotvakt, kanaler stabil/beta.'],
['Vecka 2–3','11–24 jan','Matchnotiser, dags att åka, elbilens kostnad, läggdags på barnens LG, IPTV på webben.'],
['Vecka 4–5','25 jan–7 feb','Teman, Levande på The Frame, Ö-ruset med mobilerna, shared/ steg 2.']
];

const DC=[
['Nu','Godkänna planen','Ja. Fas 1 går helt utan Mac minin och mycket är redan gjort.'],
['Senast 12 feb','Mac mini 32/256 eller 24/512','32 GB och 256 GB, plus 4 TB extern disk. Mer minne betyder mer för lokal AI än intern disk.'],
['Senast 26 apr','Apple Developer Program','Ja, cirka 80 kr i månaden. Behövs för iOS-appen i etapp 4.']
];
