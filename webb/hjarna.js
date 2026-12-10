/*
 * O.R.T.I.:s hjärna, överst i O.R.T.I. Roadmap (webb/roadmap.html, avsnittet #hjarnan).
 * Hela O.R.T.I. som prickar i en roterande hjärna (Canvas 2D med egen 3D-projektion, inga bibliotek), i fem färger:
 * installerat, kommer, krockar, lösningar och förslag. Läser kopplingar.json och roadmap-data.js (samma data som
 * resten av sidan) plus listan EXTRA nedan. Prickarna länkar till etapperna, krockarna och kopplingskartan på sidan,
 * och sidan når hjärnan via window.OrtiHjarna.visa(id). Bara moderna webbläsare (webb/, inte ES5-kravet).
 */
{
'use strict';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// MARK: - Färgerna

const CATS={
  inst:{n:'Installerat',c:'#8FD3F0'},
  kommer:{n:'Kommer',c:'#E3AE4A'},
  krock:{n:'Krockar',c:'#FF5A5F'},
  losning:{n:'Lösningar',c:'#4ED6A0'},
  forslag:{n:'Förslag',c:'#B58CFF'}
};
const HUB='#FFF1CF';

// MARK: - Områdena (loberna): var i hjärnan delarna bor. x framåt, y upp, z åt sidan.

const REG={
  core:{n:'O.R.T.I.',p:[0,0.12,0],t:'Mitten av hjärnan. Allt annat hänger på den.'},
  skarmar:{n:'Skärmar och appar',p:[1.0,0.45,-0.55],t:'TV:arna, Paddan, webben, Connect och Studio.'},
  ai:{n:'AI och röst',p:[1.0,0.42,0.6],t:'Claude, rösterna och kopplingarna i Claude.'},
  moln:{n:'Molnet',p:[-0.15,0.85,-0.45],t:'Valvet, reläet, strömproxyn och de andra egna servrarna på Cloudflare.'},
  hem:{n:'Hemma',p:[-0.15,0.85,0.5],t:'Home Assistant, PC:n och allt i huset.'},
  media:{n:'Film, TV och musik',p:[0.15,-0.05,-1.02],t:'IPTV, Plex, Spotify, TMDB och resten.'},
  data:{n:'Sport, väder och bilen',p:[0.15,-0.05,1.02],t:'Barça, vädret, trafiken och bilarna.'},
  jobb:{n:'Jobbet',p:[-1.12,0.22,-0.6],t:'Jobbets O.R.T.I.: kalendern, årshjulet, Mission Control och genvägarna.'},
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

// MARK: - Bygga noderna

let seed=1;
const hash=s=>{let h=2166136261;for(const ch of String(s)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
const rnd=()=>{seed=Math.imul(seed^(seed>>>15),2246822507)+0x9E3779B9>>>0;seed^=seed>>>13;return (seed>>>0)/4294967296};
const gauss=()=>{let u=0,v=0;while(!u)u=rnd();while(!v)v=rnd();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)};
// Hjärnans form: två halvor (ellipsoider) med en fåra i mitten och lillhjärnan bak nertill
const A=1.6,B=1.05,CZ=1.25;
const inside=(x,y,z)=>{
  const yy=y<0?y/0.8:y;
  const e=(x/A)**2+(yy/B)**2+(z/CZ)**2;
  const cb=((x+1.05)/0.55)**2+((y+0.62)/0.32)**2+(z/0.75)**2;
  if(e>1&&cb>1)return false;
  if(Math.abs(z)<0.07&&y>0.25&&e<=1)return false;
  return true;
};
const toBrain=(p)=>{let [x,y,z]=p;for(let i=0;i<30&&!inside(x,y,z);i++){x*=0.95;y*=0.95;z*=0.95}return [x,y,z]};

const nodes=[],byId={},edges=[];
const add=(o)=>{if(byId[o.id])return byId[o.id];o.links=new Set();nodes.push(o);byId[o.id]=o;return o};
const link=(a,b)=>{const A1=byId[a],B1=byId[b];if(!A1||!B1||A1===B1||A1.links.has(b))return;A1.links.add(b);B1.links.add(a);edges.push([A1,B1])};
const day=s=>typeof s==='number'?s:Date.parse(s+'T00:00:00Z');
const place=(o,center,spread)=>{seed=hash(o.id);const c=center;o.p=toBrain([c[0]+gauss()*spread,c[1]+gauss()*spread*0.8,c[2]+gauss()*spread])};

function build(reg){
  for(const [k,r] of Object.entries(REG)){
    const o=add({id:'r:'+k,cat:'hub',n:r.n,t:r.t,reg:k,hub:true,d:0});o.p=k==='core'?r.p:toBrain(r.p);
    if(k!=='core')link('r:core','r:'+k);
  }
  // 1. Kopplingsregistret
  for(const k of (reg&&reg.kopplingar)||[]){
    const o=add({id:'k:'+k.id,cat:k.status==='aktiv'?'inst':'kommer',n:k.namn,t:k.vad||'',reg:ID_REG[k.id]||KAT_REG[k.kategori]||'drift',d:day(k.registrerad||'2026-12-03'),src:'Kopplingsregistret'});
    place(o,REG[o.reg].p,0.3);link(o.id,'r:'+o.reg);
  }
  // 2. Kopplingskartan (det som inte redan finns i registret)
  const nid=id=>ALIAS[id]&&byId[ALIAS[id]]?ALIAS[id]:id;
  for(const n of N){
    if(ALIAS[n[0]]&&byId[ALIAS[n[0]]])continue;
    const r=N_REG[n[0]]||ZONE_REG[n[1]];
    const o=add({id:n[0],cat:n[3]==='plan'?'kommer':'inst',n:n[2],t:(n[3]==='temp'?'Tillfälligt på PC:n. ':'')+n[4],reg:r,d:n[3]==='plan'?D(3,14,2027):D(12,3),src:'Kopplingskartan'});
    place(o,REG[r].p,0.28);link(o.id,'r:'+r);
  }
  for(const [a,b] of E)link(nid(a),nid(b));
  // alias även för hänvisningar längre ner
  const ref=id=>byId[id]?id:byId[nid(id)]?nid(id):null;
  // 3. Etapperna
  for(const s of STAGES){
    const r=STAGE_REG[s.k]||'familj',hid='s:'+s.k;
    const name=s.k==='B'?'Buffert':'Etapp '+s.k+': '+s.n;
    const h=add({id:hid,cat:s.p>=100?'inst':'kommer',n:name,t:`${s.p} % klart. ${fmt(s.s)} till ${fmt(s.e)}.`,reg:r,d:Math.min(s.s,TODAY),stage:true,src:'Roadmapen'});
    place(h,REG[r].p,0.18);link(hid,'r:'+r);
    s.ok.forEach((x,i)=>{const o=add({id:hid+':ok'+i,cat:'inst',n:x,t:'Gjort i '+name.toLowerCase()+'.',reg:r,d:Math.min(s.s,TODAY),src:'Roadmapen'});place(o,h.p,0.24);link(o.id,hid)});
    s.no.forEach((x,i)=>{const o=add({id:hid+':no'+i,cat:'kommer',n:x,t:'Kvar i '+name.toLowerCase()+'.',reg:r,d:s.e,src:'Roadmapen'});place(o,h.p,0.26);link(o.id,hid)});
  }
  // 4. Krockarna och lösningarna
  const krock=(id,title,text,fix,when,rel,regHint,d,src)=>{
    const ps=rel.map(ref).filter(Boolean).map(x=>byId[x].p);
    const c=ps.length?ps.reduce((a,p)=>[a[0]+p[0]/ps.length,a[1]+p[1]/ps.length,a[2]+p[2]/ps.length],[0,0,0]):REG[regHint||'core'].p;
    const k=add({id,cat:'krock',n:title,t:text,fix,when,reg:regHint||'core',d,src});place(k,c,0.12);
    rel.map(ref).filter(Boolean).forEach(x=>link(id,x));if(!ps.length)link(id,'r:core');
    const l=add({id:id+':fix',cat:'losning',n:'Lösning: '+title,t:fix,when,reg:k.reg,d,src,krock:id});place(l,k.p,0.14);link(id,l.id);
  };
  C.forEach((c,i)=>{const m=KROCK_REL.find(([re])=>re.test(c[1]));krock('c:'+i,c[1],c[2],c[3],c[4],m?m[1]:[],null,TODAY,'Roadmapen')});
  // 5. Extra: arbetslistan, ny krock, förslag
  EXTRA.forEach((x,i)=>{
    if(x.cat==='krock'){const m=KROCK_REL.find(([re])=>re.test(x.n));krock(x.id,x.n,x.t,x.fix,x.when,m?m[1]:[],x.reg,day(x.d),'Nytt från Claude 10 dec');return}
    const o=add({id:'x:'+i,cat:x.cat,n:x.n,t:x.t,reg:x.reg,d:x.d?day(x.d):day('2026-12-10'),src:x.cat==='forslag'?'Förslag från Claude 10 dec':'Arbetslistan i Drive'});
    const ps=(x.rel||[]).map(ref).filter(Boolean).map(id=>byId[id].p);
    const c=REG[x.reg].p;const m=ps.length?ps.reduce((a,p)=>[a[0]+(p[0]-c[0])*0.5/ps.length,a[1]+(p[1]-c[1])*0.5/ps.length,a[2]+(p[2]-c[2])*0.5/ps.length],c.slice()):c;
    place(o,m,0.2);link(o.id,'r:'+x.reg);(x.rel||[]).map(ref).filter(Boolean).forEach(id=>link(o.id,id));
  });
  // Neuronerna: små prickar som bara ger hjärnan form, med trådar till sina närmaste grannar
  seed=7;const deco=[];
  while(deco.length<950){const x=(rnd()*2-1)*A,y=(rnd()*2-1)*B*1.0-0.05,z=(rnd()*2-1)*CZ;if(!inside(x,y,z))continue;
    const r=Math.hypot(x/A,y/B,z/CZ);if(r<0.7&&rnd()<0.8)continue;deco.push({p:[x,y,z],s:0.6+rnd()*0.9,w:rnd()})}
  const dl=[];
  deco.forEach((a,i)=>{const near=deco.map((b,j)=>[j,(a.p[0]-b.p[0])**2+(a.p[1]-b.p[1])**2+(a.p[2]-b.p[2])**2]).filter(x=>x[0]!==i).sort((u,v)=>u[1]-v[1]).slice(0,3);near.forEach(([j,d2])=>{if(d2<0.07&&j>i)dl.push([i,j])})});
  // Varje riktig prick får en tråd till närmaste neuron, så att den sitter i väven
  nodes.forEach(o=>{if(o.hub)return;let best=-1,bd=9;deco.forEach((b,j)=>{const d2=(o.p[0]-b.p[0])**2+(o.p[1]-b.p[1])**2+(o.p[2]-b.p[2])**2;if(d2<bd){bd=d2;best=j}});o.deco=best});
  return {deco,dl};
}

// MARK: - Ritningen

const cv=document.getElementById('b-c'),g=cv.getContext('2d'),stage=document.getElementById('b-stage');
let W=0,H=0,DPR=1;
const resize=()=>{DPR=Math.min(2,window.devicePixelRatio||1);W=stage.clientWidth;H=stage.clientHeight;cv.width=W*DPR;cv.height=H*DPR;g.setTransform(DPR,0,0,DPR,0,0)};
new ResizeObserver(resize).observe(stage);
const sprite={};
const mkSprite=col=>{const s=document.createElement('canvas');s.width=s.height=64;const x=s.getContext('2d'),gr=x.createRadialGradient(32,32,0,32,32,32);
  gr.addColorStop(0,'#ffffff');gr.addColorStop(0.06,col);gr.addColorStop(0.22,col+'cc');gr.addColorStop(0.45,col+'44');gr.addColorStop(1,col+'00');x.fillStyle=gr;x.fillRect(0,0,64,64);return s};
for(const [k,v] of Object.entries(CATS))sprite[k]=mkSprite(v.c);sprite.hub=mkSprite(HUB);

const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let yaw=0.6,pitch=-0.32,zoom=1,spinV=reduce?0:0.07,lastT=0,idleAt=0;
let tYaw=null,cyK=0.5,szK=1,model=null,sel=null,query='',matches=null,maxDate=Infinity;
const on={inst:true,kommer:true,krock:true,losning:true,forslag:true};
const visible=o=>o.hub||(on[o.cat]&&o.d<=maxDate);

const proj=[];
function project(p){
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  let x=p[0]*cy+p[2]*sy,z=-p[0]*sy+p[2]*cy,y=p[1];
  const y2=y*cp-z*sp,z2=y*sp+z*cp;
  const dist=5.2,f=Math.min(W/3.35,H/2.9)*zoom*szK,s=dist/(dist-z2);
  return [W/2+x*s*f, H*cyK-y2*s*f, z2, s];
}

let seen=true;new IntersectionObserver(es=>{seen=es[0].isIntersecting}).observe(stage);
function frame(t){
  requestAnimationFrame(frame);
  if(!model||!W||!seen||document.hidden){lastT=t;return}
  const dt=Math.min(0.05,(t-lastT)/1000||0);lastT=t;
  if(tYaw!==null){let d=((tYaw-yaw+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;yaw+=d*Math.min(1,dt*4);if(Math.abs(d)<0.002)tYaw=null}
  else if(!dragging&&!reduce&&t>idleAt)yaw+=spinV*dt;
  const small=!panelEl.hidden&&W<900;cyK+=((small?0.3:0.5)-cyK)*Math.min(1,dt*5);szK+=((small?0.72:1)-szK)*Math.min(1,dt*5);
  g.clearRect(0,0,W,H);
  const {deco,dl}=model,tt=t/1000;
  const dp=deco.map(d=>project(d.p));
  // neuronernas trådar
  g.lineWidth=0.6;g.strokeStyle='rgba(160,205,228,0.16)';g.beginPath();
  for(const [i,j] of dl){g.moveTo(dp[i][0],dp[i][1]);g.lineTo(dp[j][0],dp[j][1])}
  for(const o of nodes){if(o.hub||!visible(o)||o.deco<0)continue;const a=project(o.p),b=dp[o.deco];g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1])}
  g.stroke();
  // neuronerna
  for(let i=0;i<deco.length;i++){const p=dp[i],d=deco[i];const a=Math.max(0.08,Math.min(0.75,0.32+p[2]*0.28))*(0.75+0.25*Math.sin(tt*1.3+d.w*20));
    g.fillStyle=`rgba(210,232,245,${a.toFixed(3)})`;const r=d.s*p[3];g.fillRect(p[0]-r/2,p[1]-r/2,r,r)}
  // de riktiga noderna
  for(const o of nodes)o.q=project(o.p);
  const focus=sel?new Set([sel.id,...sel.links]):matches;
  g.globalCompositeOperation='lighter';
  for(const [a,b] of edges){
    if(!visible(a)||!visible(b))continue;
    const hot=sel&&(a===sel||b===sel),dimmed=focus&&!(focus.has(a.id)&&focus.has(b.id));
    const hubLine=a.hub&&b.hub;if(hubLine&&!hot)continue;
    const len=Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1],a.p[2]-b.p[2]),far=len>1.0&&!hot;
    const col=(a.hub?CATS[b.cat]||{c:HUB}:CATS[a.cat]||{c:HUB}).c;
    const depth=Math.max(0.25,Math.min(1,0.55+(a.q[2]+b.q[2])*0.2));
    g.strokeStyle=col;g.globalAlpha=(hot?0.95:dimmed?0.03:far?0.05:0.3)*depth;g.lineWidth=hot?1.6:0.9;
    g.beginPath();g.moveTo(a.q[0],a.q[1]);g.lineTo(b.q[0],b.q[1]);g.stroke();
  }
  const order=nodes.filter(visible).sort((a,b)=>a.q[2]-b.q[2]);
  for(const o of order){
    const q=o.q,base=o.hub?(o.id==='r:core'?13:8):o.stage?6.5:o.cat==='krock'?6.4:o.cat==='inst'||o.cat==='kommer'?4.4:5.4;
    const pulse=o.cat==='krock'?1+0.18*Math.sin(tt*3.2+o.p[0]*5):1+0.06*Math.sin(tt*1.7+o.p[2]*7);
    let r=base*q[3]*pulse*(W<600?1:1.15)*Math.sqrt(zoom);
    const dimmed=focus&&!focus.has(o.id);
    g.globalAlpha=dimmed?0.13:Math.max(0.35,Math.min(1,0.62+q[2]*0.3));
    if(sel===o)r*=1.6;
    g.drawImage(sprite[o.hub?'hub':o.cat],q[0]-r*2.4,q[1]-r*2.4,r*4.8,r*4.8);
  }
  g.globalCompositeOperation='source-over';g.globalAlpha=1;
  // ring runt den valda
  if(sel&&visible(sel)){const q=sel.q,r=14+3*Math.sin(tt*4);g.strokeStyle=sel.hub?HUB:CATS[sel.cat].c;g.lineWidth=1.5;g.beginPath();g.arc(q[0],q[1],r,0,Math.PI*2);g.stroke()}
  // namn: områdena (svagt, bara framsidan) och den valdas grannar
  g.font='600 11px -apple-system,system-ui,sans-serif';g.textAlign='center';
  for(const o of nodes){
    let show=false,alpha=0;
    if(sel){if(o===sel||(sel.links.has(o.id)&&(W>=900||sel.links.size<=4))){show=visible(o);alpha=o===sel?1:0.85}}
    else if(o.hub&&o.id!=='r:core'){show=o.q[2]>-0.1;alpha=Math.min(0.7,0.25+o.q[2]*0.6)}
    if(!show)continue;
    const txt=o.n.length>34?o.n.slice(0,32)+'…':o.n,y=o.q[1]-(o.hub?16:12);
    g.globalAlpha=alpha;g.fillStyle='#02060Dcc';const w=g.measureText(txt).width+10,lx=Math.max(w/2+4,Math.min(W-w/2-4,o.q[0]));g.fillRect(lx-w/2,y-11,w,15);
    g.fillStyle=o===sel?'#FFF1CF':o.hub?'#E9D9B0':'#C4E4F2';g.fillText(txt,lx,y);
  }
  g.globalAlpha=1;
}
requestAnimationFrame(frame);

// MARK: - Panelen

const panelEl=document.getElementById('b-panel');
const fmt=t=>{const d=new Date(t);return d.getUTCDate()+' '+['jan','feb','mar','apr','maj','jun','jul','aug','sep','okt','nov','dec'][d.getUTCMonth()]+' '+d.getUTCFullYear()};
const catName=o=>o.hub?'Område':o.stage?'Etapp':CATS[o.cat].n;
const catCol=o=>o.hub?HUB:CATS[o.cat].c;
function select(o){
  sel=o||null;
  if(!o){panelEl.hidden=true;return}
  const links=[...o.links].map(id=>byId[id]).filter(x=>x&&visible(x)).sort((a,b)=>(a.hub-b.hub)||a.n.localeCompare(b.n,'sv'));
  let body=`<p>${esc(o.t)}</p>`;
  if(o.hub){const cnt={};for(const id of o.links){const x=byId[id];if(x&&!x.hub&&visible(x))cnt[x.cat]=(cnt[x.cat]||0)+1}
    body+=`<p class="when">${Object.entries(cnt).map(([k,v])=>`${v} ${CATS[k].n.toLowerCase()}`).join(' · ')||'Inget här ännu'}</p>`}
  if(o.cat==='krock'){const l=byId[o.id+':fix'];body+=`<div class="fix"><div class="lbl">Så löser vi det</div><p>${esc(o.fix)}</p><div class="when">När: ${esc(o.when)}</div></div>`}
  if(o.cat==='losning')body+=`<p class="when">När: ${esc(o.when)}</p>`;
  if(!o.hub&&!o.stage&&o.d)body+=`<p class="when">${o.cat==='inst'?'Sedan':o.cat==='kommer'?'Planerat till':'Från'} ${fmt(o.d)} · ${esc(o.src||'')}</p>`;
  const rm=roadmapLink(o);
  if(rm)body+=`<p><button class="rmlink" type="button" data-rm="${esc(rm[0])}">${esc(rm[1])} ›</button></p>`;
  panelEl.innerHTML=`<button class="close" type="button" aria-label="Stäng">×</button><div class="cat" style="color:${catCol(o)}"><span class="dot"></span>${esc(catName(o))}</div><h2>${esc(o.n)}</h2>${body}${links.length?`<div class="lk">Kopplad till</div><ul>${links.slice(0,24).map(x=>`<li><button type="button" data-go="${esc(x.id)}"><span class="dot" style="color:${catCol(x)}"></span>${esc(x.n.length>40?x.n.slice(0,38)+'…':x.n)}</button></li>`).join('')}</ul>`:''}`;
  panelEl.hidden=false;panelEl.scrollTop=0;
  // vrid så att pricken hamnar framåt (mot kameran)
  if(!o.hub||o.id!=='r:core'){tYaw=Math.atan2(-o.p[0],o.p[2]);idleAt=performance.now()+8000}
}
panelEl.addEventListener('click',e=>{if(e.target.closest('.close')){select(null);return}const rb=e.target.closest('[data-rm]');if(rb){goRoadmap(rb.dataset.rm);return}const b=e.target.closest('[data-go]');if(b)select(byId[b.dataset.go])});


// MARK: - Kopplingen till resten av roadmapen (samma sida)

const UNALIAS=Object.fromEntries(Object.entries(ALIAS).map(([k,v])=>[v,k]));
const NIDS=new Set(N.map(n=>n[0]));
/** Var i roadmapen en prick finns: [mål, knapptext] eller null. */
function roadmapLink(o){
  let m=/^s:([^:]+)/.exec(o.id);if(m&&m[1]!=='B')return ['#etapp-'+m[1],'Visa etappen i roadmapen'];
  m=/^c:(\d+)/.exec(o.id);if(m)return ['#krock-'+m[1],'Visa krocken i roadmapen'];
  const nid=NIDS.has(o.id)?o.id:UNALIAS[o.id];if(nid)return ['karta:'+nid,'Visa på kopplingskartan'];
  return null;
}
function goRoadmap(target){
  if(target.startsWith('karta:')){dispatchEvent(new CustomEvent('orti:karta',{detail:target.slice(6)}));return}
  const el=document.querySelector(target);if(!el)return;
  el.scrollIntoView({behavior:reduce?'auto':'smooth',block:'center'});
  el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash');
}
/** Från roadmapen: välj en prick (id i hjärnan, eller kopplingskartans id) och visa hjärnan. */
window.OrtiHjarna={visa(id){
  const o=byId[id]||byId[ALIAS[id]];if(!o)return false;
  if(!visible(o)){for(const k in on)on[k]=true;tEl.value=1000;setTime()}
  stage.scrollIntoView({behavior:reduce?'auto':'smooth',block:'center'});select(o);return true;
}};

// MARK: - Vrida, zooma, trycka

let dragging=false,moved=0,px=0,py=0;const pts=new Map();let pinch0=0,zoom0=1;
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);dragging=true;moved=0;px=e.clientX;py=e.clientY;cv.classList.add('drag');hideNote();
  if(pts.size===2){const [a,b]=[...pts.values()];pinch0=Math.hypot(a[0]-b[0],a[1]-b[1]);zoom0=zoom}});
cv.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,[e.clientX,e.clientY]);
  if(pts.size===2){const [a,b]=[...pts.values()];const d=Math.hypot(a[0]-b[0],a[1]-b[1]);zoom=Math.max(0.6,Math.min(3.2,zoom0*d/pinch0));moved=99;return}
  const dx=e.clientX-px,dy=e.clientY-py;px=e.clientX;py=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);
  yaw+=dx*0.008;pitch=Math.max(-1.3,Math.min(1.3,pitch+dy*0.006))});
const up=e=>{pts.delete(e.pointerId);if(pts.size)return;dragging=false;cv.classList.remove('drag');idleAt=performance.now()+4000;
  if(moved<8){const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let best=null,bd=(W<600?26:20)**2;
    for(const o of nodes){if(!visible(o)||!o.q)continue;const d2=(o.q[0]-x)**2+(o.q[1]-y)**2-(o.q[2]*40);if(d2<bd){bd=d2;best=o}}select(best)}};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('wheel',e=>{if(!e.ctrlKey)return;e.preventDefault();zoom=Math.max(0.6,Math.min(3.2,zoom*Math.exp(-e.deltaY*0.0015)));hideNote()},{passive:false});
const note=document.getElementById('b-note');let noteGone=false;const hideNote=()=>{if(noteGone)return;noteGone=true;note.style.opacity=0};setTimeout(hideNote,7000);
addEventListener('keydown',e=>{if(e.key==='Escape'&&(sel||query)){select(null);setQuery('')}});
document.getElementById('b-zoom').addEventListener('click',e=>{const b=e.target.closest('[data-z]');if(!b)return;zoom=Math.max(0.6,Math.min(3.2,zoom*(b.dataset.z==='+'?1.25:0.8)));hideNote()});

// MARK: - Färgknapparna, sökningen och tiden

const chips=document.getElementById('b-chips');
function drawChips(){
  const n={};for(const o of nodes)if(!o.hub&&o.d<=maxDate)n[o.cat]=(n[o.cat]||0)+1;
  chips.innerHTML=Object.entries(CATS).map(([k,v])=>`<button class="chip" type="button" data-cat="${k}" aria-pressed="${on[k]}"><span class="dot" style="color:${v.c}"></span>${v.n} <b>${n[k]||0}</b></button>`).join('');
}
chips.addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;const k=b.dataset.cat;
  // första trycket: visa bara den färgen; sedan av och på
  const all=Object.values(on).every(Boolean);if(all){for(const x in on)on[x]=x===k}else{on[k]=!on[k];if(!Object.values(on).some(Boolean))for(const x in on)on[x]=true}
  if(sel&&!visible(sel))select(null);drawChips()});

const qEl=document.getElementById('b-q'),hits=document.getElementById('b-hits');
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
function setQuery(v){
  query=v;qEl.value=v;
  if(!v.trim()){matches=null;hits.hidden=true;return}
  const w=norm(v).split(/\s+/).filter(Boolean);
  const res=nodes.filter(o=>visible(o)&&w.every(x=>norm(o.n+' '+o.t).includes(x)));
  matches=new Set(res.map(o=>o.id));
  res.sort((a,b)=>(norm(b.n).includes(w[0])-norm(a.n).includes(w[0])));
  hits.innerHTML=res.slice(0,6).map(o=>`<button type="button" data-go="${esc(o.id)}"><span class="dot" style="color:${catCol(o)}"></span>${esc(o.n)}</button>`).join('')||'<button type="button" disabled>Inget hittades</button>';
  hits.hidden=false;
}
qEl.addEventListener('input',()=>setQuery(qEl.value));
qEl.addEventListener('keydown',e=>{if(e.key==='Enter'){const b=hits.querySelector('[data-go]');if(b){b.click()}}});
hits.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;const o=byId[b.dataset.go];setQuery('');qEl.blur();select(o)});

const T_MIN=D(12,3),T_MAX=T1,tEl=document.getElementById('b-t'),tOut=document.getElementById('b-tv');
function setTime(){
  const v=+tEl.value;maxDate=v>=1000?Infinity:T_MIN+(T_MAX-T_MIN)*v/1000;
  const today=Date.UTC(new Date().getUTCFullYear(),new Date().getUTCMonth(),new Date().getUTCDate());
  tOut.textContent=v>=1000?'Allt planerat':fmt(maxDate)+(Math.abs(maxDate-today)<86400000?' (i dag)':'');
  if(sel&&!visible(sel))select(null);drawChips();if(query)setQuery(query);
}
tEl.addEventListener('input',setTime);

// MARK: - Start

const go=reg=>{
  model=build(reg);setTime();
  const real=nodes.filter(o=>!o.hub).length;
  document.getElementById('b-sub').textContent=`${real} delar av O.R.T.I. · ${reg?'registret uppdaterat '+(reg.uppdaterad||''):'registret kunde inte läsas'}`;
};
fetch('kopplingar.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null).then(go);
}
