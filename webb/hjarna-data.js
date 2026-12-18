/*
 * O.R.T.I.:s hjärna: områdena och det som bara står här (delas av hjarna.html och neural-universe-test.html).
 * Vanliga globala const (klassiskt skript). Laddas efter roadmap-data.js.
 *   REG        områdena (tio plus kärnan): namn, text och sfärens lobposition p
 *   KAT_REG    kopplingar.json-kategori → område;  ID_REG  undantag per koppling
 *   ALIAS      kopplingskartans noder som redan finns i kopplingar.json (så att de inte blir två)
 *   ZONE_REG, N_REG, STAGE_REG   kartans zoner, noder och etapperna → område
 *   KROCK_REL  vilka delar varje krock gäller (efter rubriken i roadmap-data.js)
 *   EXTRA      arbetslistan i Drive, krockar som inte står i roadmapen än och förslagen
 *   BORN       födelsedatum ur git-historiken
 */
// MARK: - Områdena (loberna): var i hjärnan delarna bor. x framåt, y upp, z åt sidan.

const REG={
  core:{n:'O.R.T.I.',p:[0,0.12,0],t:'Mitten av hjärnan. Allt annat hänger på den.'},
  skarmar:{n:'Skärmar och appar',p:[1.0,0.45,-0.55],t:'TV:arna, Paddan, webben, Connect och Studio.'},
  ai:{n:'AI och röst',p:[1.0,0.42,0.6],t:'Claude, rösterna och kopplingarna i Claude.'},
  moln:{n:'Molnet',p:[-0.15,0.85,-0.45],t:'Valvet, reläet, strömproxyn och de andra egna servrarna på Cloudflare.'},
  hem:{n:'Hemma',p:[-0.15,0.85,0.5],t:'Home Assistant, PC:n och allt i huset.'},
  media:{n:'Film, TV och musik',p:[0.15,-0.05,-1.02],t:'IPTV, Plex, Spotify, TMDB och resten.'},
  data:{n:'Sport, väder och bilen',p:[0.15,-0.05,1.02],t:'Barça, vädret, trafiken och bilarna.'},
  jobb:{n:'SELMA',p:[-1.12,0.22,-0.6],t:'Allt som rör jobbet hör till S.E.L.M.A sedan 18 dec 2026: jobbstickan, årshjulet, kalendern, lagerkartan och SELMA-agenten. Här syns bara en sammanfattning; detaljerna finns i SELMA-hjärnan.'},
  drift:{n:'Kod och drift',p:[-1.12,0.22,0.6],t:'GitHub, konton, backup och allt som håller igång resten.'},
  framtid:{n:'Mac mini och Core',p:[-1.0,-0.58,0],t:'Det som kommer med Mac minin: Core, minnet och den lokala AI:n.'},
  familj:{n:'Familjen',p:[1.12,-0.45,0],t:'iPhone-appen, familjens moln, resläget och det som kommer för hela familjen.'}
};
const KAT_REG={server:'moln',ai:'ai',claude:'ai',jobb:'jobb',media:'media',data:'data',bil:'data',drift:'drift',hem:'hem',planerat:'framtid'};
const ID_REG={paddan:'skarmar',budget:'familj',bilservern:'data',kalender:'jobb','egna-kalendrar':'data'};

// Kopplingskartans noder som redan finns i kopplingar.json (så att de inte blir två prickar)
const ALIAS={valv:'k:valvet',relay:'k:relay',strom:'k:strom',hemrela:'k:hemrela',github:'k:github',cdn:'k:jsdelivr',konto:'k:orti-konto',backup:'k:nattlig-backup',claude:'k:claude-api',ha:'k:homeassistant',padda:'k:paddan',mac:'k:server'};
const ZONE_REG=['skarmar','skarmar','moln','hem','drift'];
const N_REG={ios:'familj',pc:'hem',mac:'framtid',moln:'ai',data:'data',rost:'ai',voice:'hem'};
const STAGE_REG={'0a':'drift','0':'drift','1':'skarmar','2':'framtid','3':'hem','4':'familj','5':'familj','B':'familj'};

// Vilka delar varje krock gäller (efter rubriken i roadmap-data.js; okända hamnar i mitten)
const KROCK_REL=[
  [/PC:n och Mac minin/,['pc','mac','ha','k:hemrela']],
  [/Home Assistant ska bo/,['ha','pc','mac']],
  [/GitHub-konton/,['github','stick','k:claude-github']],
  [/Lösenord/,['valv','konto']],
  [/HA-nyckeln/,['ha','voice','k:ha-claude']],
  [/grenar/,['github']],
  [/Laddarna/,['github','cdn','frame','lg','stick']],
  [/jsDelivr/,['cdn','stick']],
  [/Testerna/,['github','stick','connect']],
  [/kompis/,['kompis']],
  [/Paddans/,['padda']],
  [/Ugglan/,['frame','webb','voice','connect']],
  [/röster/,['moln','rost','hemrela']],
  [/Jira/,['stick','k:kalender']],
  [/Två AI/,['github','k:claude-github','k:gpt-github']]
];

// MARK: - Det som inte står i roadmap-data.js än: arbetslistan i Drive, en ny krock och förslagen

const EXTRA=[
  // Kommer: från ORTI 2.0-arbetslistan i Drive (inte på webbens roadmap än)
  {cat:'kommer',reg:'ai',n:'Chattkanal i Telegram',t:'Skriv till O.R.T.I. som i en vanlig chatt. Telegram i stället för WhatsApp, eftersom Metas regler för AI-bottar ändras hela tiden.',d:'2027-01-31',rel:['k:claude-api','relay']},
  {cat:'kommer',reg:'framtid',n:'Minnesmappen med CLAUDE.md',t:'O.R.T.I.:s minne som vanliga markdown-filer med en CLAUDE.md som säger var allt ska ligga. Hålls helt skild från det krypterade valvet.',d:'2027-03-14',rel:['mac','valv']},
  {cat:'kommer',reg:'framtid',n:'Egna skills för dagen',t:'Planera i dag, morgonöversikten och planera i morgon, som färdiga rutiner O.R.T.I. kan köra själv.',d:'2027-03-14',rel:['k:claude-kalender','frame']},
  {cat:'kommer',reg:'jobb',n:'Jira-fönstret',t:'Ett fönster som visar vilka Jira-ärenden på jobbet som uppdaterats, så att inget missas.',d:'2027-01-31',rel:['stick']},
  {cat:'kommer',reg:'familj',n:'Halo-glasögonen (övervägs)',t:'O.R.T.I. i Brilliant Labs Halo med iPhonen. Testat i emulatorn (orti-halo-demo) innan ett eventuellt köp.',d:'2027-04-25',rel:['k:claude-api','ios']},
  // Krock och lösning som inte står i roadmapen
  {cat:'krock',reg:'jobb',id:'x:jira',n:'Jira-fönstret mot regeln om jobbdata',t:'Jira-fönstret visar jobbets ärenden, men regeln är att inga jobbdata får finnas i den privata O.R.T.I. Jira togs också bort ur registret i städningen.',d:'2026-12-10',
   fix:'Jira-fönstret byggs bara i jobbets O.R.T.I. (kontor/ på jobbstickan och fliken Jobbet på webben), aldrig i tv/ eller i Core. Det loggas i registret som en jobbkoppling när det byggs.',when:'När Jira-fönstret byggs'},
  {cat:'krock',reg:'drift',id:'x:tvaai',n:'Två AI i samma repo',t:'Både Claude och ChatGPT kan nu ändra MrOrtiiz/my-tv. TV:arna laddar koden direkt från repot, så två ändringar samtidigt kan skriva över varandra eller lämna en skärm med halv kod.',d:'2026-12-10',
   fix:'GPT gör sina ändringar i egna grenar (gpt/…) och pushar aldrig direkt till main eller webb (AGENTS.md). Claude hämtar alltid före push och för in en gpt-gren bara när Yuri ber om det, efter att ha läst diffen och kört testerna.',when:'Gäller från 10 dec'},
  // Förslag: nya saker vi kan ha
  {cat:'forslag',reg:'skarmar',n:'Hjärnan som skärmsläckare',t:'Samma hjärna på The Frame. 3D-koden finns redan i orti3d.js (WebGL 1, ES5), så den kan bli ett fjärde val bredvid O.R.T.I., Neural och Barça.',rel:['frame']},
  {cat:'forslag',reg:'moln',n:'Hjärnan lyser rött live',t:'Valvet, reläet, strömproxyn, hemreläet och HA kollas var 5:e minut. Ligger något nere blir pricken röd här och en notis går via ntfy.',rel:['valv','relay','strom','k:hemrela','ha','k:ntfy']},
  {cat:'forslag',reg:'drift',n:'Nyckelvakt i repot',t:'Repot är publikt. En kontroll vid varje push som stoppar commiten om något liknar en nyckel, ett lösenord eller en IPTV-länk.',rel:['github']},
  {cat:'forslag',reg:'drift',n:'Senast kontrollerad i registret',t:'Varje koppling får ett datum för när den senast fungerade, så att gamla kopplingar som tyst slutat fungera syns på Valvet-sidan.',rel:['valv','github']},
  {cat:'forslag',reg:'ai',n:'”O.R.T.I., tyst”',t:'Ett röstkommando som avbryter talet direkt, på TV:arna och i HA Voice.',rel:['rost','voice','moln']},
  {cat:'forslag',reg:'ai',n:'Veckans hjärna',t:'På söndagskvällen läser O.R.T.I. upp vad som tillkommit i veckan: nya kopplingar, lösta krockar och vad som är nästa steg.',rel:['frame','padda']},
  {cat:'forslag',reg:'hem',n:'Strömavbrottsläget',t:'När UPS:en går på batteri skickar HA en notis, stänger av Mac minin snyggt och startar allt i rätt ordning när strömmen kommer tillbaka.',rel:['ha','mac','pc']},
  {cat:'forslag',reg:'data',n:'Motorvärmaren från Paddan',t:'En knapp i O.R.T.I.-bilen som slår på motorvärmaren när det är minusgrader och morgonen börjar.',rel:['k:bilservern','padda']},
  {cat:'forslag',reg:'data',n:'Barça-läget i hjärnan',t:'På matchdag byter hjärnan till blått, granatrött och guld, som de andra skärmarna.',rel:['k:espn']}
];

// Födelsedatum ur repots git-historik (första commit som rör komponentens filer, annars första commit-meddelande som nämner den;
// planerade behåller registreringsdagen). Uträknat 2026-12-10 ur 714 commits på main och webb.
const BORN = {"k:valvet": "2026-12-03", "k:relay": "2026-12-01", "k:ntfy": "2026-11-30", "k:strom": "2026-12-02", "k:hemrela": "2026-12-03", "k:fishproxy": "2026-11-30", "k:claude-api": "2026-11-06", "k:azure": "2026-11-27", "k:fish": "2026-11-30", "k:kalender": "2026-11-30", "k:budget": "2026-12-03", "k:egna-kalendrar": "2026-12-02", "k:arshjul": "2026-12-02", "k:mission": "2026-11-27", "k:spotify": "2026-11-30", "k:iptv": "2026-11-06", "k:tmdb": "2026-11-06", "k:justwatch": "2026-12-06", "k:plex": "2026-11-06", "k:stremio": "2026-11-06", "k:fria": "2026-11-05", "k:epg": "2026-11-06", "k:youtube": "2026-11-06", "k:espn": "2026-11-05", "k:vader": "2026-11-05", "k:tomtom": "2026-11-27", "k:github": "2026-11-05", "k:jsdelivr": "2026-11-27", "k:cloudflare": "2026-11-30", "k:dansgolvet": "2026-11-14", "k:claude-github": "2026-12-03", "k:claude-drive": "2026-12-03", "k:claude-kalender": "2026-12-03", "k:claude-spotify": "2026-12-03", "k:gpt-github": "2026-12-10", "k:bilservern": "2026-12-04", "k:mypeugeot": "2026-12-04", "k:mytoyota": "2026-12-04", "k:openstreetmap": "2026-12-04", "k:kodlaset": "2026-11-27", "k:homekeyservice": "2026-11-21", "k:ankomst": "2026-11-27", "k:genvagar-iphone": "2026-11-30", "k:supabase": "2026-12-06", "k:samsung-cert": "2026-12-05", "k:lg-devmode": "2026-11-07", "k:levande-mappen": "2026-12-05", "k:nattlig-backup": "2026-11-30", "k:orti-konto": "2026-12-04", "k:mappkartan": "2026-12-04", "k:homeassistant": "2026-12-01", "k:ha-claude": "2026-12-08", "k:ha-google": "2026-12-08", "k:ha-dirigera": "2026-12-08", "k:ha-samsungtv": "2026-12-08", "k:ha-roborock": "2026-12-08", "k:ha-cast": "2026-12-08", "k:ha-smhi": "2026-12-08", "k:ha-mobilappen": "2026-12-08", "k:paddan": "2026-11-21", "k:server": "2026-12-03", "frame": "2026-11-05", "lg": "2026-11-07", "stick": "2026-11-27", "kompis": "2026-11-27", "webb": "2026-12-02", "connect": "2026-11-30", "studio": "2026-12-05", "rost": "2026-12-09", "moln": "2026-11-27"};
