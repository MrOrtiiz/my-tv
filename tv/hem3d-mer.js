/*
 * O.R.T.I. Hem, stilen Ljus 3D: tio tillägg (Yuri 2026-12-30: "2,5,6,7,9,10,11,14,16,20" ur listan med förslag). ES5.
 * Laddas av hemstyr.js före hem3d.js, som skapar det med Hem3DMer(T). T = verktygen därifrån (el, knapp, ikon, visaVy …).
 * Går filen inte att hämta fungerar Ljus 3D som förut, utan det här:
 *
 *   kontakt    (2) lägenheten står kvar när Home Assistant tappas, med bandet "Ingen kontakt, försöker igen"
 *   folk       (5) vilka som är hemma på startsidan, och (9) Hemma som hel sida
 *   mys        (6) en scen på sidan Ljus
 *   kalender, kameror  (9) hela sidor
 *   fart       (10) mäter hur fort plattan ritar (Anpassa → Mät farten)
 *   ropa       (11) säger en text i Google-högtalarna (tts.speak, som i tools/ha/orti-paminnelse.yaml) och på TV:arna (tv/ropa.js)
 *   stada      (14) dammsugaren i valda rum (vacuum.clean_area)
 *   musik      välj var Spotify ska spela, och starta det (Spotcast i Home Assistant), även med röst ("spela jazz i köket")
 *   lista      (16) Hemmalistan: samma inköpslista som i telefonen, med röst ("lägg till mjölk på listan")
 *   sparade    (20) flera inredningar att byta mellan (Prefs 'hus.sparade', i valvet)
 */
var Hem3DMer = function (T) {
  'use strict';
  var el = T.el, knapp = T.knapp, ikon = T.ikon, tom = T.tom, txt = T.txt, tva = T.tva, n = T.n, sist = {};
  function H() { return T.H(); }
  function pill(ic, namn, fn, cls) { var b = knapp('h3-pill h3-glas' + (cls ? ' ' + cls : ''), '', fn, namn); if (ic) b.appendChild(ikon(ic)); b.appendChild(el('span', '', namn)); return b; }
  function chip(namn, vald, fn) { return knapp('h3-scen' + (vald ? ' vald' : ''), namn, fn, namn); }
  function hel(e, cls) { var k = el('div', 'h3-glas s3-hoger m3-hel' + (cls ? ' ' + cls : '')); e.appendChild(k); return k; }   // sidan i hela bredden
  function hoger(e) { var k = el('div', 'h3-glas s3-hoger'), l = el('div', 's3-lista'); k.appendChild(l); e.appendChild(k); return l; }
  function rubrik(l, t) { l.appendChild(el('div', 's3-grupp', t)); }
  function las(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function spara(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // MARK: - 2. Ingen kontakt

  var kon = {sedan: 0, t: 0, nyss: 0};
  function ritaKontakt() {
    var ok = H().kontakt();
    if (ok) { kon.sedan = 0; clearTimeout(kon.t); kon.t = 0; if (sist.band) { sist.band = ''; n.band.style.display = 'none'; } return; }
    if (!kon.sedan) kon.sedan = Date.now();
    var gatt = Date.now() - kon.sedan;
    if (gatt < 4000) { if (!kon.t) kon.t = setTimeout(function () { kon.t = 0; T.rita(); }, 4100 - gatt); return; }   // en kort hicka (och varje start) syns inte
    var d = new Date(kon.sedan), k = 'b' + kon.sedan;
    if (k === sist.band) return;
    sist.band = k; tom(n.band); n.band.style.display = '';
    n.band.appendChild(ikon('wifi'));
    n.band.appendChild(el('span', '', 'Ingen kontakt sedan ' + tva(d.getHours()) + ':' + tva(d.getMinutes()) + ', försöker igen'));
    n.band.appendChild(knapp('h3-scen m3-koppla', 'Koppla', function () { H().koppla(); }, 'Skriv in kopplingen till Home Assistant på nytt'));
  }
  /** Någon tryckte på något fast kontakten är borta: bandet blinkar till i stället för att trycket försvinner tyst. */
  function utan() {
    kon.sedan = kon.sedan || Date.now() - 4000; if (Date.now() - kon.sedan < 4000) kon.sedan = Date.now() - 4000;
    ritaKontakt(); n.band.className = 'h3-glas m3-band'; void n.band.offsetWidth; n.band.className = 'h3-glas m3-band m3-puff';
  }

  // MARK: - 5 och 9. Vilka som är hemma

  var FARG = ['#C96F4A', '#4F7690', '#7A6AA8', '#4E8A6B', '#B5863A', '#A8577E', '#5C7061', '#3F6FA8'];
  /** Initialerna: en bokstav, två när flera börjar likadant. */
  function initial(p, alla) { var a = p.n.charAt(0), i, l = 0; for (i = 0; i < alla.length; i++) if (alla[i].n.charAt(0) === a) l++; return l > 1 ? p.n.slice(0, 2) : a; }
  /** En profilbild som inte gick att hämta (Home Assistant startade om, wifi hickade) prövas igen: efter 30 s, sedan allt glesare, som mest var tionde minut. */
  var omBild = {n: 0, t: 0, vanta: 30000};
  function bildFel() { if (!omBild.t) omBild.t = setTimeout(function () { omBild.t = 0; omBild.n++; omBild.vanta = Math.min(omBild.vanta * 2, 600000); T.rita(); }, window.HEM3D_BILDOM || omBild.vanta); }
  function ansikte(p, alla, cls) {
    var f = el('div', 'm3-ansikte' + (cls ? ' ' + cls : '') + (p.hemma ? ' hemma' : '')), t = el('span', '', initial(p, alla)), s = 0, i, im;
    for (i = 0; i < p.id.length; i++) s = (s * 31 + p.id.charCodeAt(i)) % 997;
    f.style.backgroundColor = FARG[s % FARG.length]; f.appendChild(t);
    if (p.bild) { im = el('img'); im.alt = ''; im.onload = function () { f.className += ' foto'; omBild.vanta = 30000; }; H().hassBild(p.bild, im, bildFel); f.appendChild(im); }
    return f;
  }
  function folk() { return H().folk().sort(function (a, b) { return a.hemma === b.hemma ? a.n.localeCompare(b.n, 'sv') : a.hemma ? -1 : 1; }); }
  function vyHemma() {
    var l = folk();
    return {k: JSON.stringify(l) + omBild.n, rita: function (e) {
      var s = el('div', 's3-lista m3-folksida'); hel(e).appendChild(s);
      if (!l.length) s.appendChild(el('div', 'h3-under', 'Inga personer i Home Assistant än.'));
      l.forEach(function (p) {
        var c = el('div', 'm3-kort' + (p.hemma ? '' : ' borta'));
        c.appendChild(ansikte(p, l, 'stor'));
        c.appendChild(el('div', 'm3-kortnamn', p.n));
        c.appendChild(el('div', 'h3-under', p.plats + (p.batteri !== null ? ', mobilen ' + p.batteri + ' %' : '')));
        c.appendChild(knapp('h3-scen', p.ringer > 0 ? 'Ringer …' : p.ringer < 0 ? 'Går inte' : 'Ring telefonen', function () { H().ring(p.id); }, 'Spela ljud på ' + p.n + 's telefon'));
        s.appendChild(c);
      });
    }};
  }

  // MARK: - 6. Mys

  var GEMENSAMT = ['vardagsrum', 'kok', 'matsal'];
  function mysScen() { var l = H().scener(), i; for (i = 0; i < l.length; i++) if (/^scene\./.test(l[i].entity_id) && /mys/i.test(H().name(l[i]) + l[i].entity_id)) return l[i]; return null; }
  /** Husets egen scen som heter något med mys. Finns ingen: lamporna i vardagsrum, kök och matsal på 30 %, varma. */
  function mysLampor() {
    var l = [], i, all;
    for (i = 0; i < GEMENSAMT.length; i++) l = l.concat(T.lampor(GEMENSAMT[i]));
    if (l.length) return l;
    all = H().grupper().light || [];
    return all.filter(function (s) { return s.state === 'on'; });   // rummen är inte uppdelade i Home Assistant: det som är tänt dämpas
  }
  function mys() {
    var s = mysScen(), l, varm, ovr;
    if (s) { H().call('scene', 'turn_on', {entity_id: s.entity_id}); return; }
    l = mysLampor();
    varm = l.filter(function (x) { return ((x.attributes || {}).supported_color_modes || []).indexOf('color_temp') >= 0; });
    ovr = l.filter(function (x) { return varm.indexOf(x) < 0; });
    if (varm.length) H().call('light', 'turn_on', {entity_id: T.ids(varm), brightness_pct: 30, color_temp_kelvin: 2700});
    if (ovr.length) H().call('light', 'turn_on', {entity_id: T.ids(ovr), brightness_pct: 30});
  }
  /** Knappen Mys på sidan Ljus (Yuri 2026-12-31: bort från startsidan, "jag ska komma åt de via kalendern och ljus"): [namn, scenens id, kör], eller null utan lampor. */
  function mysKnapp() { var s = mysScen(); return s || mysLampor().length ? [s ? H().name(s) : 'Mys', s ? s.entity_id : '', mys] : null; }
  /** Ropa: bara när det finns högtalare. */
  function ritaRopa() { n.ropa.style.display = hogtalare().length ? '' : 'none'; }

  // MARK: - 9. Kalendern, en vecka i taget

  var kal = {vecka: 0, k: ''};
  function dagnyckel(d) { return d.getFullYear() + '-' + tva(d.getMonth() + 1) + '-' + tva(d.getDate()); }
  function dagen(i) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); return d; }
  function klock(s) { var d = new Date(s); return isNaN(d.getTime()) ? '' : tva(d.getHours()) + ':' + tva(d.getMinutes()); }
  /** Dagens händelser: [{t: tid, n: namn, f: färg, p: plats, slut}]. En händelse över flera dagar står på varje dag. */
  function dagens(evs, key) {
    var ut = [], i;
    for (i = 0; i < evs.length; i++) {
      var ev = evs[i], s = String(ev.start || ''), e = String(ev.end || ''), hel1 = s.length <= 10, a = s.slice(0, 10), b = e.slice(0, 10), t, x = new Date(e);
      if (!hel1) { a = dagnyckel(new Date(s)); if (!isNaN(x.getTime())) b = dagnyckel(new Date(Math.max(new Date(s).getTime(), x.getTime() - 1000))); }
      if (key < a || (hel1 ? key >= b && key !== a : key > b)) continue;   // heldagens slut är dagen efter
      t = hel1 ? 'Heldag' : a === b ? klock(s) + '–' + klock(e) : key === a ? 'Från ' + klock(s) : key === b ? 'Till ' + klock(e) : 'Hela dagen';
      ut.push({t: t, n: ev.summary || 'Händelse', f: ev._farg, p: ev.location || '', kal: ev._cal, slut: !hel1 && x.getTime() < Date.now()});
    }
    return ut;
  }
  /** Veckans nummer (ISO, som i svenska almanackor): veckan hör till året där torsdagen ligger. */
  function veckonr(d) {
    var t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12), a;
    t.setDate(t.getDate() + 3 - (t.getDay() + 6) % 7);
    a = new Date(t.getFullYear(), 0, 1, 12);
    return 1 + Math.floor(Math.round((t - a) / 86400000) / 7);
  }
  /** Ett långt ord (Trettondagsafton) blir lite mindre i stället för att brytas mitt i. */
  function ordstorlek(t) { var m = 0; t.split(/[\s-]+/).forEach(function (o) { if (o.length > m) m = o.length; }); return m > 14 ? Math.max(17, Math.floor(23 * 14 / m)) : 0; }
  function vyKalender() {
    H().hamtaKal();
    var d = H().kal(), evs = d.evs || [], dag = [], i, maxV = Math.floor((d.dagar - 1) / 7);
    for (i = 0; i < 7; i++) dag.push([dagen(kal.vecka * 7 + i), dagens(evs, dagnyckel(dagen(kal.vecka * 7 + i))), kal.vecka * 7 + i]);
    return {k: JSON.stringify([kal.vecka, !!d.evs, d.err, d.inga, dag]), rita: function (e) {
      var s = hel(e, 'm3-kal'), topp = el('div', 'm3-ktopp'), v = el('div', 'm3-vecka'), namn = [], fg = el('div', 'm3-kfarger'), f = dag[0][0], l = dag[6][0], nr = 0, grupp, rad;
      evs.forEach(function (x) { if (x._cal && namn.indexOf(x._cal) < 0 && namn.length < 6) { namn.push(x._cal); var q = el('div', 'm3-kfarg'), p = el('i'); p.style.background = x._farg; q.appendChild(p); q.appendChild(el('span', '', x._cal)); fg.appendChild(q); } });
      var bak = knapp('h3-scen m3-pil' + (kal.vecka ? '' : ' av'), '', function () { if (kal.vecka) { kal.vecka--; T.rita(); } }, 'Veckan före'), fram = knapp('h3-scen m3-pil' + (kal.vecka < maxV ? '' : ' av'), '', function () { if (kal.vecka < maxV) { kal.vecka++; T.rita(); } }, 'Veckan efter');
      bak.appendChild(ikon('prev')); fram.appendChild(ikon('next'));
      topp.appendChild(bak); topp.appendChild(el('div', 'm3-ktitel', f.getDate() + (f.getMonth() === l.getMonth() ? '' : ' ' + T.MAN[f.getMonth()]) + ' till ' + l.getDate() + ' ' + T.MAN[l.getMonth()])); topp.appendChild(fram); topp.appendChild(fg);
      topp.appendChild(knapp('h3-scen m3-kvalj', 'Välj kalendrar', function () { H().valjKal(); }, 'Välj vilka kalendrar som ska visas'));
      s.appendChild(topp); s.appendChild(v);
      dag.forEach(function (x) {
        if (veckonr(x[0]) !== nr) {   // en ny vecka: egen rubrik över sina dagar (Yuri 2026-12-31: "Visa mig veckorna också")
          nr = veckonr(x[0]); grupp = el('div', 'm3-kgrupp'); rad = el('div', 'm3-krad');
          grupp.appendChild(el('div', 'm3-kvnr', 'Vecka ' + nr)); grupp.appendChild(rad); v.appendChild(grupp);
        }
        var c = el('div', 'm3-dag' + (x[2] === 0 ? ' idag' : '')), li = el('div', 'm3-handelser');
        c.appendChild(el('div', 'm3-dnamn', x[2] === 0 ? 'I dag' : x[2] === 1 ? 'I morgon' : T.DAGAR[x[0].getDay()])); c.appendChild(el('div', 'm3-dtal', String(x[0].getDate())));
        x[1].forEach(function (h) {
          var r = el('div', 'm3-handelse' + (h.slut ? ' slut' : ''));
          r.style.borderLeftColor = h.f || '#4F7690'; r.appendChild(el('div', 'm3-htid', h.t)); var hn = el('div', 'm3-hnamn', h.n), st = ordstorlek(h.n); if (st) hn.style.fontSize = st + 'px'; r.appendChild(hn); if (h.p) r.appendChild(el('div', 'm3-htid', h.p.split(/[\n,]/)[0]));
          li.appendChild(r);
        });
        if (!x[1].length && d.evs && !d.inga) li.appendChild(el('div', 'h3-under', 'Inget'));
        c.appendChild(li); rad.appendChild(c); grupp.style.flexGrow = rad.childNodes.length;
      });
      if (d.inga) v.appendChild(el('div', 'm3-kinfo h3-under', 'Inga kalendrar är valda. Tryck på Välj kalendrar.'));
      else if (!d.evs || (d.err && !evs.length)) v.appendChild(el('div', 'm3-kinfo h3-under', d.err ? 'Kalendern gick inte att hämta. Försöker igen om en stund.' : 'Hämtar kalendern …'));
    }};
  }

  // MARK: - 9. Kamerorna

  var kam = {val: ''};
  function vyKameror() {
    var l = H().grupper().camera || [], s = l[0], i;
    for (i = 0; i < l.length; i++) if (l[i].entity_id === kam.val) s = l[i];
    return {k: (s ? s.entity_id : '') + l.map(function (x) { return x.entity_id; }).join(), rita: function (e) {
      var k = hel(e, 'm3-kam' + (l.length > 1 ? ' flera' : '')), st = el('div', 'm3-kstor'), rad = el('div', 'm3-ksma');
      if (!s) { k.appendChild(el('div', 'm3-kinfo h3-under', 'Inga kameror i Home Assistant.')); return; }
      st.appendChild(H().kameraRuta(s.entity_id)); k.appendChild(st);
      if (l.length < 2) return;
      l.forEach(function (x) {
        if (x === s) return;
        var r = el('div', 'm3-kliten'); r.appendChild(H().kameraRuta(x.entity_id));
        r.appendChild(knapp('m3-lock', '', function () { kam.val = x.entity_id; T.rita(); }, 'Visa ' + H().name(x) + ' stort')); rad.appendChild(r);
      });
      k.appendChild(rad);
    }, upp: function () { l.forEach(function (x) { H().kameraRuta(x.entity_id); }); }};
  }

  // MARK: - 11. Ropa i hela huset

  var FRASER = ['Maten är klar', 'Kom till köket', 'Dags att gå', 'Dags att borsta tänderna', 'Läggdags'], rop = {av: {}, tv: 'alla', text: '', svar: '', fel: false, vantar: false, ruta: null, bryt: false};
  try { rop.bryt = localStorage.getItem('hem3d.ropabryt') === '1'; } catch (e) {}
  /** Högtalarna som kan prata: inte tv-apparater, inte Spotify, och bara de som svarar. */
  function hogtalare() {
    return (H().grupper().media_player || []).filter(function (s) { return H().kind(s) === 'speaker' && s.state !== 'unavailable' && !/^media_player\.spotify/.test(s.entity_id); });
  }
  function rosten() { var t = 'tts.home_assistant_link', all, i; if (H().state(t)) return t; all = H().all(); for (i = 0; i < all.length; i++) if (/^tts\./.test(all[i].entity_id)) return all[i].entity_id; return t; }
  // TV:arna (2026-12-31, Yuri: "ropa ut på tv i alla rum"): där My TV är framme visas och läses ropet upp av tv/ropa.js,
  // utan att det som visas stannar. De andra som är på nämns i svaret; med "Avbryt det som visas" får de som kan
  // spela en ljudfil (SPELAR, enligt Home Assistants kod) ropet direkt. En avstängd tv slås aldrig på.
  var tvr = {lyssnar: 0, svar: {}, pl: null, appar: [], fragad: 0}, SPELAR = {samsungtv_smart: 1, cast: 1, dlna_dmr: 1};
  /**
   * TV:arna man kan välja (2026-12-31, Yuri: "välja vilken tv aparat som jag ska ropa ut på"): de i Home Assistant och de där
   * My TV är framme och har svarat (tvFraga). [{id, namn, s, app}], s = null om den bara finns som My TV.
   */
  function tvLista() {
    var ut = (H().grupper().media_player || []).filter(function (s) { return H().kind(s) === 'tv'; }).map(function (s) { return {id: s.entity_id, namn: H().name(s), s: s, app: ''}; });
    tvr.appar.forEach(function (n) {
      var lika = ut.filter(function (t) { return sammaTv(n, t.namn); });
      if (lika.length) lika.forEach(function (t) { t.app = n; }); else ut.push({id: 'app:' + n, namn: n, s: null, app: n});
    });
    return ut;
  }
  function tvAr(t) { return !!t.s && /^(off|standby|unavailable|unknown)$/.test(t.s.state) ? 'av' : 'på'; }
  function tvValda() { return tvLista().filter(function (t) { return rop.tv === 'alla' || rop.tv[t.id]; }); }
  /** Frågar tyst vilka TV:ar som har My TV framme (inget syns eller hörs på dem), högst en gång i halvminuten. */
  function tvFraga() {
    var nu = new Date().getTime(), id = 'fraga' + nu;
    if (nu - tvr.fragad < 30000 || !tvr.lyssnar) return;
    tvr.fragad = nu; tvr.svar[id] = [];
    H().request({type: 'fire_event', event_type: 'orti_ropa', event_data: {id: id, fraga: true}}, function () {
      setTimeout(function () { var l = tvr.svar[id]; delete tvr.svar[id]; l.forEach(function (n) { if (tvr.appar.indexOf(n) < 0) tvr.appar.push(n); }); if (l.length) T.rita(); }, 1500);
    });
  }
  /** Vilken integration varje enhet hör till (cast, samsungtv …): hämtas en gång, och på nytt efter ett fel eller när sidan Musik öppnas. */
  function plHamta(om) {
    if (!window.Hass || Hass.status() !== 'ok' || tvr.plVantar || (tvr.pl && !om) || Date.now() - (tvr.plT || 0) < 20000) return;
    tvr.plVantar = true; tvr.plT = Date.now();
    H().request({type: 'config/entity_registry/list_for_display'}, function (fel, r) {
      tvr.plVantar = false;
      if (fel || !r || !r.entities) return;
      var pl = {}; r.entities.forEach(function (x) { pl[x.ei] = x.pl; }); tvr.pl = pl; T.rita();
      H().request({type: 'config/device_registry/list'}, function (fel2, d) {   // högtalargrupperna: modellen heter Google Cast Group
        if (fel2 || !d) return;
        var g = {}, ut = {};
        d.forEach(function (x) { if (/cast group/i.test(x.model || '')) g[x.id] = 1; });
        r.entities.forEach(function (x) { if (x.pl === 'cast' && g[x.di]) ut[x.ei] = 1; });
        if (JSON.stringify(ut) !== JSON.stringify(tvr.grupp || {})) { tvr.grupp = ut; T.rita(); }
      });
    });
  }
  function tvLyssna() {
    if (!window.Hass || Hass.status() !== 'ok') return;
    if (!tvr.lyssnar) tvr.lyssnar = Hass.stream({type: 'subscribe_events', event_type: 'orti_ropa_svar'}, function (fel, ev) {
      if (fel) { tvr.lyssnar = 0; return; }
      var d = (ev && ev.data) || {}, l = tvr.svar[d.id]; if (l && d.namn && l.indexOf(d.namn) < 0) l.push(String(d.namn));
    }) || 0;
    plHamta();
  }
  /** Samma tv? "The Frame" och "The Frame Art", "Projektorn" och "Projektorn (Freestyle)". */
  function sammaTv(a, b) { a = a.toLowerCase(); b = b.toLowerCase(); return a === b || (Math.min(a.length, b.length) > 3 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0)); }
  function och(l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' och ' + l[l.length - 1]; }
  /** Ropar på TV:arna; val = 'alla' eller en del av tvLista(). klar(namn som svarade, på men inte nådda, avstängda) efter högst några sekunder. */
  function ropaTv(text, val, klar) {
    tvLyssna();
    var id = String(new Date().getTime()) + Math.floor(Math.random() * 1000), ja = tvr.svar[id] = [], varv = 0, d = {id: id, text: text, rost: rosten()}, mina = val === 'alla' ? tvLista() : val, av = [];
    if (val !== 'alla') { d.till = []; val.forEach(function (t) { d.till.push(t.namn); if (t.app && t.app !== t.namn) d.till.push(t.app); }); }
    function svarat(t) { return ja.some(function (x) { return x === t.app || sammaTv(x, t.namn); }); }
    // Med Alla räknas bara de som är på enligt Home Assistant; en vald tv ska alltid nämnas.
    function saknas() { return mina.filter(function (t) { return !svarat(t) && tvAr(t) === 'på' && (t.s || val !== 'alla'); }); }
    function namnen(l) { return l.map(function (t) { return t.namn; }); }
    H().request({type: 'fire_event', event_type: 'orti_ropa', event_data: d}, function (fel) {
      if (fel) { delete tvr.svar[id]; klar([], namnen(saknas()), av); return; }
      var ur = setInterval(function () {   // tills alla som är på har svarat, högst 2,4 s
        var kvar = saknas();
        if (++varv < 8 && (kvar.length || varv < 3)) return;
        clearInterval(ur); delete tvr.svar[id];
        ja.forEach(function (n) { if (tvr.appar.indexOf(n) < 0) tvr.appar.push(n); });
        if (val !== 'alla') av = namnen(mina.filter(function (t) { return !svarat(t) && tvAr(t) === 'av'; }));
        var kan = rop.bryt ? kvar.filter(function (t) { return t.s && SPELAR[(tvr.pl || {})[t.id]]; }) : [];
        if (!kan.length) { klar(ja, namnen(kvar), av); return; }
        tala(kan.map(function (t) { return t.id; }), text, function (fel2) {
          klar(fel2 ? ja : ja.concat(namnen(kan)), namnen(kvar.filter(function (t) { return fel2 || kan.indexOf(t) < 0; })), av);
        });
      }, 300);
    });
  }
  function tala(mal, text, klar) { musOppna(mal, function () { tala2(mal, text, klar); }); }   // ett rum som är tyst för musikens skull ska ändå höra ropet
  function tala2(mal, text, klar) { H().request({type: 'call_service', domain: 'tts', service: 'speak', target: {entity_id: rosten()}, service_data: {media_player_entity_id: mal, message: text, language: 'sv-SE'}}, klar); }
  function ropa(text, vilka, klar, tv) {
    text = String(text || '').trim();
    if (!text) return;
    var l = vilka || hogtalare().filter(function (s) { return !rop.av[s.entity_id]; }), mal = T.ids(l), tvn = tv === undefined ? (rop.tv === 'alla' ? 'alla' : tvValda()) : tv || [], medTv = false;
    medTv = tvn === 'alla' ? tvLista().length > 0 : tvn.length > 0;
    var kvar = (mal.length ? 1 : 0) + (medTv ? 1 : 0), felet = '', pa = [], inte = [], slackt = [], hogt = false, nr = rop.nr;
    function hogtNamn() { return l.length === 1 ? H().name(l[0]) : l.length + ' högtalare'; }
    function visa(fel, t) { if (nr !== rop.nr) return; rop.vantar = false; rop.fel = fel; rop.svar = t; T.rita(); }   // ett nyare rop äger rutan
    function slut(fel, t) { visa(fel, t); if (klar) klar(t); }
    function en() {
      if (--kvar) { if (hogt && !felet) visa(false, 'Ropade "' + text + '" i ' + hogtNamn() + '.'); return; }
      var d = (mal.length && !felet ? ['i ' + hogtNamn()] : []).concat(pa.length ? ['på ' + och(pa)] : []), t = '';
      if (d.length) t = 'Ropade "' + text + '" ' + d.join(' och ') + '.';
      if (felet) t += (t ? ' ' : '') + (d.length ? 'Högtalarna svarade inte. ' : 'Det gick inte att ropa. ') + felet;
      if (inte.length) t += (t ? ' ' : '') + och(inte) + ' är på men nåddes inte.';
      if (slackt.length) t += (t ? ' ' : '') + och(slackt) + (slackt.length > 1 ? ' är avstängda.' : ' är avstängd.');
      slut(!d.length, t || 'Ingen tv är på.');
    }
    if (!kvar) { slut(true, 'Välj minst en högtalare eller tv.'); return; }
    if (rop.vantar && rop.text === text) { if (klar) klar(rop.svar); return; }   // två tryck på samma
    nr = rop.nr = (rop.nr || 0) + 1; rop.text = text; rop.vantar = true; rop.fel = false; rop.svar = 'Ropar "' + text + '" …'; T.rita();
    if (medTv) ropaTv(text, tvn, function (a, b, c) { pa = a; inte = b; slackt = c; en(); });
    if (mal.length) tala(mal, text, function (fel) { felet = fel || ''; hogt = true; en(); });
  }
  function satBryt(v) { rop.bryt = v; rop.svar = ''; try { localStorage.setItem('hem3d.ropabryt', v ? '1' : ''); } catch (e) {} T.rita(); }
  function vyRopa() {
    var l = hogtalare(), tv = tvLista(), alla = rop.tv === 'alla', nagon = tvValda().length > 0;
    tvLyssna(); tvFraga();
    return {k: JSON.stringify([tv.map(function (t) { return [t.id, t.namn, tvAr(t)]; }), rop.tv, rop.bryt, rop.svar, rop.fel, rop.vantar, rop.av, l.map(function (s) { return [s.entity_id, H().name(s)]; })]), rita: function (e) {
      var li = hoger(e), p = el('div', 'm3-fraser'), r;
      rubrik(li, 'Tryck på det du vill ropa');
      FRASER.forEach(function (f) { p.appendChild(knapp('h3-scen m3-fras', f, function () { ropa(f); }, 'Ropa ' + f)); });
      li.appendChild(p);
      r = el('div', 'm3-skriv');
      if (!rop.ruta) rop.ruta = falt('Eller skriv något eget', function (v) { ropa(v); rop.ruta.value = ''; });
      r.appendChild(rop.ruta); r.appendChild(knapp('h3-scen vald', 'Ropa', function () { var v = rop.ruta.value; if (v.trim()) { ropa(v); rop.ruta.value = ''; } })); li.appendChild(r);
      if (rop.svar) li.appendChild(el('div', 'm3-svar' + (rop.fel ? ' fel' : ''), rop.svar));
      rubrik(li, 'I de här högtalarna');
      p = el('div', 's3-kallor');
      l.forEach(function (s) { var id = s.entity_id; p.appendChild(chip(H().name(s), !rop.av[id], function () { if (rop.av[id]) delete rop.av[id]; else rop.av[id] = 1; rop.svar = ''; T.rita(); })); });
      li.appendChild(p);
      if (tv.length) {   // Alla, eller en eller flera: första trycket på en tv väljer bara den
        rubrik(li, 'På de här tv-apparaterna'); p = el('div', 's3-kallor');
        p.appendChild(chip('Alla', alla, function () { rop.tv = alla ? {} : 'alla'; rop.svar = ''; T.rita(); }));
        tv.forEach(function (t) { p.appendChild(chip(t.namn + (tvAr(t) === 'av' ? ' (av)' : ''), !alla && !!rop.tv[t.id], function () {
          if (alla) rop.tv = {};
          if (rop.tv[t.id]) delete rop.tv[t.id]; else rop.tv[t.id] = 1;
          rop.svar = ''; T.rita();
        })); });
        li.appendChild(p);
      }
      if (nagon) {
        rubrik(li, 'Om tv:n visar något annat än My TV'); p = el('div', 's3-kallor');
        p.appendChild(chip('Låt den vara', !rop.bryt, function () { satBryt(false); })); p.appendChild(chip('Avbryt och ropa', rop.bryt, function () { satBryt(true); })); li.appendChild(p);
      }
      li.appendChild(el('div', 'h3-under', l.length ? 'Det gula är med. Musik som spelas i en högtalare kan stanna när du ropar. Du kan också säga: Hej ORTI, ropa att maten är klar.' : 'Inga högtalare svarar just nu.'));
    }};
  }
  /** Ett textfält som behåller sin text när sidan ritas om. */
  function falt(tips, klar, typ) {
    var i = el('input', 'm3-falt'); i.type = typ || 'text'; i.placeholder = tips; i.setAttribute('aria-label', tips); i.setAttribute('enterkeyhint', 'done'); i.setAttribute('autocomplete', 'off');
    i.onkeydown = function (ev) { if (ev.keyCode === 13) { ev.preventDefault(); if (i.value.trim()) klar(i.value.trim()); } else if (ev.keyCode !== 27) ev.stopPropagation(); };
    return i;
  }

  // MARK: - Välj var musiken ska spela
  // (Yuri 2026-12-31: "så att jag kan välja vilka enheter som ska spela musik"). Spotify startas av Home Assistants Spotcast, som väcker
  // en Google-högtalare fast inget spelas. Ett Spotify-konto spelar på en enhet i taget, men en högtalargrupp ur appen Google Home räknas
  // som en enhet och dyker upp här av sig själv. Telefoner och tv syns när Spotify är öppet på dem (Spotcasts egna enheter).

  var mus = {val: '', svar: '', fel: false, vantar: false, nr: 0, klarT: 0, svarT: 0, listor: null, fragad: 0, ruta: null};
  mus.val = las('hem3d.spelapa') || '';
  // Flera rum (Yuri 2027-01-01: "om jag väljer kök ska jag kunna välja matsal och vardagsrum"): gruppen spelar, och rummen som inte är valda
  // tystas var för sig (volume_mute). mus.rum = valda rum, mus.tysta = {g: gruppen, r: {id: 1}} som vi har tystat och ska öppna igen.
  mus.rum = las('hem3d.spelarum') || []; mus.tysta = las('hem3d.tysta') || null; mus.rumT = 0; mus.ropT = 0; mus.paus = 0;
  function musNamn(s) { return H().name(s).replace(/^Spotcast \(.*?\) - /, ''); }
  function musMal() {
    var pl = tvr.pl || {}, l = (H().grupper().media_player || []).filter(function (s) { return s.state !== 'unavailable' && (pl[s.entity_id] === 'cast' || pl[s.entity_id] === 'spotcast'); }), cast = {};
    l.forEach(function (s) { if (pl[s.entity_id] === 'cast') cast[musNamn(s).toLowerCase()] = 1; });
    return l.filter(function (s) { return pl[s.entity_id] === 'cast' || !cast[musNamn(s).toLowerCase()]; }).sort(function (a, b) { return musNamn(a).localeCompare(musNamn(b), 'sv'); });
  }
  function musVar(s) { var g = musAlla(); return g && g.entity_id === s.entity_id ? musVarRum(rumI(g)) : ((tvr.pl || {})[s.entity_id] === 'spotcast' ? 'på ' : 'i ') + musNamn(s); }   // i Matsal, på iPad
  /** Minns valet; bilden, knapparna och volymen till vänster följer med. */
  function musMinns(s) { mus.val = s.entity_id; spara('hem3d.spelapa', mus.val); if (mus.folj) mus.folj(mus.val); }
  function musHitta(id) { return musMal().filter(function (s) { return s.entity_id === id; })[0] || null; }
  /** Gruppen bakom valet Alla: den som heter något med alla, hela eller överallt, annars den enda som finns. */
  function musAlla() {
    var l = musMal().filter(function (s) { return (tvr.grupp || {})[s.entity_id]; }), n1 = l.filter(function (s) { return /alla|hela|överallt|huset/i.test(musNamn(s)); });
    return n1[0] || (l.length === 1 ? l[0] : null);
  }
  function musEnskilda() { return musMal().filter(function (s) { return (tvr.pl || {})[s.entity_id] === 'cast' && !(tvr.grupp || {})[s.entity_id]; }); }
  function musHjalp() { return 'Gör så här en gång: öppna appen Google Home på telefonen, tryck på Lägg till och sedan Högtalargrupp. Kryssa i ' + och(musEnskilda().map(musNamn)) + ' och döp gruppen till Alla. Sedan fungerar valet Alla här.'; }
  /**
   * Enheten där Spotify spelar just nu, annars null. Flera kan säga att de spelar (den förra en stund efter en flytt, och alla i en
   * grupp), så det man nyss valde här gäller först, sedan enheten Spotify själv uppger (den hämtas bara varje halvminut).
   */
  function musSpelar() {
    var l = musMal().filter(function (s) { return s.state === 'playing' && /spotify/i.test((s.attributes || {}).app_name || ''); }), min, sp, kalla, x;
    min = Date.now() - mus.klarT < 8000 && musHitta(mus.val);   // nyss startad här: lägena i Home Assistant släpar några sekunder
    if (min) return min;
    if (!l.length) return null;
    min = l.filter(function (s) { return s.entity_id === mus.val; })[0];
    if (min && Date.now() - mus.klarT < 45000) return min;
    sp = H().all().filter(function (s) { return /^media_player\.spotify/.test(s.entity_id) && s.state === 'playing'; })[0];
    kalla = sp ? String((sp.attributes || {}).source || '').toLowerCase() : '';
    x = kalla ? l.filter(function (s) { return musNamn(s).toLowerCase() === kalla || String((s.attributes || {}).friendly_name || '').toLowerCase() === kalla; }) : [];
    return x.filter(function (s) { return s.entity_id === mus.val; })[0] || x[0] || min || l[0];
  }
  function musVald() {
    var nu = mus.vantar ? null : musSpelar(), g = musAlla(), e;
    if (nu) return nu;
    if (g && mus.val === g.entity_id && !mus.vantar) { e = musEnskilda().filter(function (s) { return mus.rum.indexOf(s.entity_id) >= 0; }); if (e.length === 1) return e[0]; }   // ett rum behöver inte gruppen
    return musHitta(mus.val);
  }
  function ids(l) { return l.map(function (s) { return s.entity_id; }); }
  function arTyst(s) { return !!(s.attributes || {}).is_volume_muted; }
  function musVarRum(l) { return !l.length || l.length === musEnskilda().length ? 'i alla rum' : 'i ' + och(l.map(musNamn)); }
  /** Rummen som är valda: medan gruppen spelar de som inte är tysta på riktigt, annars de man kryssade i. */
  function musValda() {
    var v = musVald(), g = musAlla();
    return !v ? [] : g && v.entity_id === g.entity_id ? rumI(g) : [v];
  }
  /** Rummen gruppen g spelar i, eller ska spela i. */
  function rumI(g) {
    var e = musEnskilda(), nu = musSpelar(), l;
    if (nu && nu.entity_id === g.entity_id && !mus.vantar && Date.now() - mus.rumT > 6000) { l = e.filter(function (s) { return !arTyst(s); }); if (l.length) return l; }
    l = e.filter(function (s) { return mus.rum.indexOf(s.entity_id) >= 0; });
    return l.length ? l : e;
  }
  function musMinnsRum(l) { mus.rum = ids(l); mus.rumT = Date.now(); spara('hem3d.spelarum', mus.rum); }
  function tystna(l, pa, klar) {
    if (!l.length) { klar(''); return; }
    H().request({type: 'call_service', domain: 'media_player', service: 'volume_mute', target: {entity_id: l}, service_data: {is_volume_muted: pa}}, function (fel) { klar(fel ? (typeof fel === 'string' ? fel : fel.message || fel.code || 'okänt fel') : ''); });
  }
  function sparaTysta(t) { mus.tysta = t; spara('hem3d.tysta', t); }
  /** Bara rummen l ska höras när gruppen spelar. */
  function musTysta(l, klar) {   // en i taget, annars kan ett gammalt svar öppna fel rum
    if (mus.tystar) { if (mus.tystKo) mus.tystKo.klar(''); mus.tystKo = {l: l, klar: klar}; return; }
    mus.tystar = true;
    musTysta2(l, function (fel) { var k = mus.tystKo; mus.tystar = false; mus.tystKo = null; if (k) musTysta(k.l, function (f) { klar(f); k.klar(f); }); else klar(fel); });
  }
  function musTysta2(l, klar) {
    var g = musAlla(), e = musEnskilda(), val = ids(l), r = {}, x = [], o = [];
    e.forEach(function (s) {
      var id = s.entity_id, vart = mus.tysta && mus.tysta.r[id];
      if (val.indexOf(id) >= 0) { if (vart || arTyst(s)) o.push(id); } else { if (vart || !arTyst(s)) { r[id] = 1; x.push(id); } }
    });
    if (x.length) sparaTysta({g: g.entity_id, r: r});   // före anropet: avbryts det vet vi ändå vad som ska öppnas
    tystna(x, true, function (fel) {
      if (fel) { klar(fel); return; }
      tystna(o, false, function (fel2) { if (!fel2 && !x.length) sparaTysta(null); klar(fel2); });
    });
  }
  /** Rop i ett rum som är tyst: öppna det först. musVakta tystar det igen om musiken fortsätter. */
  function musOppna(mal, klar) {
    var l = mal.filter(function (id) { return mus.tysta && mus.tysta.r[id]; });
    if (!l.length) { klar(); return; }
    mus.ropT = Date.now(); tystna(l, false, function () { klar(); });
    setTimeout(function () { T.rita(); }, 21000);
  }
  /** Öppnar rummen igen när gruppen har slutat spela, så att ingen högtalare blir kvar tyst. Körs varje gång sidan ritas. */
  function musVakta() {
    var t = mus.tysta, s, l, nu = Date.now();
    if (!t || mus.vaktar || mus.vantar || nu - mus.klarT < 20000 || nu - mus.rumT < 20000 || !window.Hass || Hass.status() !== 'ok' || nu - (mus.vaktT || 0) < 10000) return;
    s = H().state(t.g); l = Object.keys(t.r).filter(function (id) { var x = H().state(id); return x && x.state !== 'unavailable'; });
    if (s && /playing|paused|buffering/.test(s.state)) {
      if (!mus.ropT || nu - mus.ropT < 20000) return;
      mus.ropT = 0; tystna(l, true, function () {}); return;
    }
    if (!l.length) return;
    mus.vaktar = true; mus.vaktT = nu;
    tystna(l, false, function (fel) {
      mus.vaktar = false;
      if (fel) return;   // försöker igen nästa gång
      var kvar = {}, n1 = 0; Object.keys(t.r).forEach(function (id) { if (l.indexOf(id) < 0) { kvar[id] = 1; n1++; } });
      sparaTysta(n1 ? {g: t.g, r: kvar} : null);
    });
  }
  /** Kör en av Spotcasts tjänster på enheten; klar(svar) när den är framme eller har misslyckats. */
  function musKor(tjanst, data, s, gor, klart, klar) {
    var nr = ++mus.nr, g = musAlla(), rum = g && g.entity_id === s.entity_id ? rumI(g) : [];
    data.media_player = {entity_id: [s.entity_id]};
    musMinns(s); mus.vantar = true; mus.fel = false; mus.svar = gor + ' …'; mus.svarT = Date.now(); T.rita();
    function slut(fel) {
      if (!fel) mus.paus = 0;
      var t = fel ? musFel(fel) : typeof klart === 'function' ? klart() : klart;   // rummen kan ha ändrats under tiden
      if (nr === mus.nr) { mus.vantar = false; mus.fel = !!fel; mus.svar = t; mus.svarT = Date.now(); if (!fel) mus.klarT = Date.now(); T.rita(); setTimeout(function () { T.rita(); }, 21000); }   // ett nyare val äger rutan; sedan musVakta
      if (klar) klar(t);
    }
    function kor(fel) { if (fel) slut(fel); else H().request({type: 'call_service', domain: 'spotcast', service: tjanst, service_data: data}, slut); }
    // Tysta först: annars hörs musiken en stund i rum som inte är valda.
    if (g && g.entity_id === s.entity_id) musTysta(rum, kor);
    else {
      // En annan grupp (Middag) kan ha rum som vi har tystat: öppna dem alla. Ett rum: bara det.
      var o = mus.tysta ? Object.keys(mus.tysta.r).filter(function (id) { return id === s.entity_id || (tvr.grupp || {})[s.entity_id]; }) : [];
      if (arTyst(s) && o.indexOf(s.entity_id) < 0) o.push(s.entity_id);
      tystna(o, false, function (fel) { if (!fel && mus.tysta) { o.forEach(function (id) { delete mus.tysta.r[id]; }); sparaTysta(mus.tysta); } kor(fel); });
    }
  }
  /** Flyttar det som spelas, eller fortsätter med det som spelades sist. */
  function musFlytta(s, klar) { musKor('transfer_playback', {}, s, musSpelar() ? (musAlla() && musAlla().entity_id === s.entity_id ? 'Startar musiken ' + musVar(s) : 'Flyttar musiken till ' + musNamn(s)) : 'Startar musiken ' + musVar(s), function () { return 'Musiken spelar ' + musVar(s) + '.'; }, klar); }
  function musValj(s) {
    H().ny();
    var nu = musSpelar();
    if (nu && nu.entity_id !== s.entity_id) { musFlytta(s); return; }
    musMinns(s); mus.svar = ''; T.rita();
  }
  /** Väljer precis rummen l: ett, flera (gruppen) eller alla. vidare(enheten) i stället för att flytta det som spelas. */
  function musRum(l, vidare, klar) {
    var g = musAlla(), nu = musSpelar(), s = g && (l.length > 1 || (nu && nu.entity_id === g.entity_id)) ? g : l[0];
    var pa = mus.vantar && g && s === g && mus.val === g.entity_id;   // gruppen är redan på väg: ändra bara rummen
    musMinnsRum(l); mus.val = s.entity_id;
    if (vidare) { vidare(s); return; }
    if (pa) { mus.svar = 'Startar musiken ' + musVarRum(l) + ' …'; T.rita(); musTysta(l, function (fel) { if (fel) { mus.fel = true; mus.svar = 'Det gick inte: ' + fel; T.rita(); } }); return; }
    if (!nu) { musMinns(s); mus.svar = ''; T.rita(); return; }
    if (nu.entity_id !== s.entity_id) { musFlytta(s, klar); return; }
    if (s !== g) { musMinns(s); mus.svar = ''; T.rita(); return; }
    var nr = ++mus.nr;
    mus.fel = false; mus.svar = ''; T.rita();   // gruppen spelar redan: bara öppna och tysta rum, låten fortsätter
    musTysta(l, function (fel) {
      var t = fel ? 'Det gick inte: ' + fel : 'Musiken spelar ' + musVarRum(l) + '.';
      if (nr === mus.nr) { mus.fel = !!fel; mus.svar = t; mus.svarT = Date.now(); if (fel) mus.rumT = 0; T.rita(); setTimeout(function () { T.rita(); }, 21000); }
      if (klar) klar(t);
    });
  }
  /** Ett tryck på ett rum: med eller inte med. */
  function musKryssa(s) {
    H().ny();   // lägena som de är nu
    var l = musValda(), e = ids(musEnskilda()), id = s.entity_id, ny;
    if (!musAlla()) { musValj(s); return; }
    l = l.filter(function (x) { return e.indexOf(x.entity_id) >= 0; });   // från en telefon eller tv: börja om med rummet
    ny = l.filter(function (x) { return x.entity_id !== id; });
    if (ny.length === l.length) ny = l.concat([s]);
    if (!ny.length) { mus.fel = false; mus.svar = 'Minst ett rum måste vara valt. Tryck på ett annat rum först, eller pausa musiken.'; mus.svarT = Date.now(); T.rita(); return; }
    musRum(musEnskilda().filter(function (x) { return ids(ny).indexOf(x.entity_id) >= 0; }));
  }
  /** Spelar vad = {uri, n} (en spellista) eller en text att söka på. */
  function musSpela(vad, s, vol, klar) {
    var n1 = vad.n || vad, d = vad.uri ? {spotify_uri: vad.uri} : {search_term: vad, item_types: ['playlist', 'artist', 'album', 'track']};
    if (!s) { mus.fel = true; mus.svar = 'Välj först var musiken ska spela.'; mus.svarT = Date.now(); T.rita(); return; }
    if (vol) d.data = {volume: vol};
    musKor(vad.uri ? 'play_media' : 'play_from_search', d, s, 'Startar ' + n1 + ' ' + musVar(s), function () { return 'Spelar ' + n1 + ' ' + musVar(s) + '.'; }, klar);
  }
  /**
   * Spellistorna sparas ett dygn på plattan, och efter en fråga utan svar väntar vi sex timmar. Skicka aldrig limit: har kontot färre listor
   * än så frågar Spotcast 6.6.12 Spotify om och om igen utan paus (_async_pager i dess paging.py), och då stänger Spotify av allt i timmar.
   */
  function musListor() {
    var c = las('hem3d.spellistor') || {}, nu = Date.now();
    if (!mus.listor && c.l) mus.listor = c.l;
    if (nu - (c.t || 0) < 864e5 || nu - (c.f || 0) < 216e5) return;   // t: hämtad, f: frågad
    c.f = nu; spara('hem3d.spellistor', c);
    H().request({type: 'spotcast/playlists'}, function (fel, r) {
      var m = fel && /rate limit.*?(\d+)\s*s\b/i.exec(typeof fel === 'string' ? fel : fel.message || '');
      if (m) { c.f = nu + m[1] * 1000 + 120000 - 216e5; spara('hem3d.spellistor', c); }   // pausen har ett slut: fråga en gång efter den
      if (fel || !r || !r.playlists) return;
      mus.listor = r.playlists.filter(function (x) { return x && x.uri && x.name; }).slice(0, 12).map(function (x) { return {uri: x.uri, n: x.name}; });
      spara('hem3d.spellistor', {t: Date.now(), l: mus.listor}); T.rita();
    });
  }
  /** Felet som en människa skulle säga det. */
  function musFel(fel) {
    var t = typeof fel === 'string' ? fel : fel.message || fel.code || 'okänt fel', m = /rate limit/i.test(t) && /(\d+)\s*s\b/.exec(t), d;
    if (!m) { mus.paus = 0; return 'Det gick inte: ' + t; }
    mus.paus = Date.now() + m[1] * 1000 + 60000; d = new Date(mus.paus);
    return 'Spotify tar en paus till klockan ' + d.getHours() + '.' + ('0' + d.getMinutes()).slice(-2) + ', för att Paddan har frågat för ofta. Prova igen då.';
  }
  function musNyckel() { var v = musVald(); return JSON.stringify([mus.svar, mus.fel, mus.vantar, mus.listor && mus.listor.length, v && v.entity_id, ids(musValda()), musMal().map(function (s) { return [s.entity_id, musNamn(s)]; }), tvr.grupp]); }
  /** Överst på sidan Musik. Utan Spotcast eller högtalare: inget. */
  function musRuta(li, folj) {   // folj(id): enheten som visas till vänster
    mus.folj = folj;
    plHamta(true);
    var g = musAlla(), l = musMal().filter(function (s) { return !g || s.entity_id !== g.entity_id; }), v = musVald(), valda = ids(musValda()), e = musEnskilda(), p, r;
    if (mus.svar && !mus.vantar && Date.now() - mus.svarT > 60000 && !(mus.fel && Date.now() < mus.paus)) mus.svar = '';   // gamla besked gäller inte längre
    if (!l.length) return;
    musListor();
    rubrik(li, 'Spela musiken på'); p = el('div', 's3-kallor');
    if (g || musEnskilda().length > 1) p.appendChild(chip('Alla', !!g && !!v && v.entity_id === g.entity_id && valda.length === e.length, function () {
      if (g) { H().ny(); musRum(e); return; }
      mus.fel = true; mus.svar = musHjalp(); mus.svarT = Date.now() + 240000; T.rita();   // står kvar i fem minuter
    }));
    l.forEach(function (s) { p.appendChild(chip(musNamn(s), valda.indexOf(s.entity_id) >= 0, function () { if (ids(e).indexOf(s.entity_id) >= 0) musKryssa(s); else musValj(s); })); });
    li.appendChild(p);
    if (e.length > 1 && !mus.svar) li.appendChild(el('div', 'h3-under', g ? 'Tryck på flera rum för att spela i dem samtidigt.' : 'Vill du spela i flera rum samtidigt? Tryck på Alla så visar jag hur.'));
    if (mus.svar) li.appendChild(el('div', 'm3-svar' + (mus.fel ? ' fel' : ''), mus.svar));
    r = el('div', 'm3-skriv');
    function sok(t) { musSpela(t, musVald(), 0); if (musVald()) mus.ruta.value = ''; }
    if (!mus.ruta) mus.ruta = falt('Artist, låt eller stämning', function (t) { mus.sok(t); });
    mus.sok = sok;
    r.appendChild(mus.ruta); r.appendChild(knapp('h3-scen vald', 'Spela', function () { var t = mus.ruta.value.trim(); if (t) sok(t); })); li.appendChild(r);
    if (mus.listor && mus.listor.length) {
      rubrik(li, 'Dina spellistor'); p = el('div', 's3-kallor');
      mus.listor.forEach(function (x) { p.appendChild(knapp('h3-scen', x.n, function () { musSpela(x, musVald(), 0); }, 'Spela ' + x.n)); });
      li.appendChild(p);
    }
  }
  var ALLA = /^(?:alla(?:\s+(?:rum|rummen|högtalare|högtalarna))?|hela\s+(?:huset|hemmet|lägenheten)|överallt)$/i;
  /** "köket", "matsalen", "högtalaren i vardagsrummet": enheten som menas. */
  function musNamnd(ord) {
    var x = ord.toLowerCase().replace(/^(?:högtalaren|högtalarna)\s+(?:i|på)\s+/, '');
    if (ALLA.test(x)) return musAlla();
    return musMal().filter(function (s) { var m = musNamn(s).toLowerCase(); return x.length > 2 && m.length > 2 && (x.indexOf(m) === 0 || m.indexOf(x) === 0); })[0] || null;
  }
  /** "köket och matsalen", "köket, matsalen och vardagsrummet": rummen, eller null om det inte är minst två kända rum. */
  function musFlera(ord) {
    var d = ord.split(/\s*,\s*|\s+och\s+(?:i\s+|på\s+)?/i), e = ids(musEnskilda()), l = d.map(musNamnd);
    return d.length > 1 && l.every(function (s, i) { return s && e.indexOf(s.entity_id) >= 0 && l.indexOf(s) === i; }) ? l : null;
  }
  function arRum(ord) { var x = ord.toLowerCase(); return H().RUM.some(function (r) { var m = T.rumNamn(r.a).toLowerCase(); return x.indexOf(m) === 0 || m.indexOf(x) === 0; }) || /rum(?:met)?$/.test(x); }
  /** "spela lugn jazz i köket på volym 20", "flytta musiken till matsalen". false = inget för musiken, då svarar Home Assistant. */
  function musTal(t, svara) {
    var vol = 0, m, s, vad, l;
    function till(s2, kor) { if (l) musRum(l, kor); else if (musAlla() && s2.entity_id === musAlla().entity_id) musRum(musEnskilda(), kor); else { if (ids(musEnskilda()).indexOf(s2.entity_id) >= 0) musMinnsRum([s2]); kor(s2); } }
    H().ny();   // lägena som de är nu, inte som när sidan senast ritades
    t = t.replace(/\s+(?:på|med)\s+volym(?:en)?\s+(\d+)\s*(?:%|procent)?$/i, function (a, b) { vol = Math.max(1, Math.min(60, +b)); return ''; }).replace(/\s+överallt$/i, ' i alla rum');
    m = /^(?:flytta|byt)\s+(?:musiken|låten)\s+(?:till|i)\s+(.+)$/i.exec(t);
    if (m && (l = musFlera(m[1]))) { if (musAlla()) musRum(l, function (x) { musFlytta(x, svara); }); else svara(musHjalp()); return true; }
    if (m) { s = musNamnd(m[1]); if (!s && ALLA.test(m[1]) && musEnskilda().length > 1) { svara(musHjalp()); return true; } if (s) till(s, function (x) { musFlytta(x, svara); }); return !!s; }
    m = /^spela\s+(?:upp\s+)?(.+)$/i.exec(t);
    if (!m || !musMal().length || /(?:^|\s)(?:tv\S*|teve\S*|film\S*|serie\S*|kanal\S*|netflix|youtube|viaplay|disney\S*|plex|ljudet)(?:\s|$)/i.test(m[1]) || /^(?:nästa|förra|föregående|vidare|igen|in|den här)(?:\s|$)/i.test(m[1])) return false;
    vad = m[1];
    m = /^(.+)\s+(?:i|på)\s+(.+?)$/i.exec(vad);
    l = m ? musFlera(m[2]) : null;
    if (l) { if (!musAlla()) { svara(musHjalp()); return true; } vad = m[1]; }
    else if (m && / och /i.test(m[2]) && m[2].split(/\s+och\s+/i).some(arRum)) return false;
    else if (m) { s = musNamnd(m[2]); if (s) vad = m[1]; else if (ALLA.test(m[2])) { if (musEnskilda().length < 2) return false; svara(musHjalp()); return true; } else if (arRum(m[2])) return false; }   // ett rum utan högtalare: hellre fråga än spela i fel rum
    function spela(x) { if (/^(?:lite\s+|min\s+)?musik(?:en)?$/i.test(vad)) musFlytta(x, svara); else musSpela(vad, x, vol, svara); }
    if (l || s) { till(s, spela); return true; }
    s = musVald();
    if (!s) return false;
    spela(s);
    return true;
  }

  // MARK: - 14. Städa valda rum

  var std = {val: {}, svar: '', fel: false};
  function stadRum() { return H().RUM.filter(function (r) { return r.a !== 'balkong' && H().omradeFinns(r.a); }); }
  function stadaVal(a) {
    var ok = stadRum().some(function (r) { return r.a === a; });
    if (!ok) return;
    if (std.val[a]) delete std.val[a]; else std.val[a] = 1;
    std.svar = ''; T.rita();
  }
  function stada(l) {
    var d = (H().grupper().vacuum || [])[0], namn = l.map(T.rumNamn).join(', ');
    if (!d || !l.length) return;
    std.fel = false; std.svar = 'Skickar dammsugaren till ' + namn + ' …'; T.rita();
    H().request({type: 'call_service', domain: 'vacuum', service: 'clean_area', target: {entity_id: d.entity_id}, service_data: {cleaning_area_id: l}}, function (fel) {
      std.fel = !!fel;
      std.svar = !fel ? 'Städar ' + namn + '.' : /kontakt|svar/.test(fel) ? 'Det gick inte: ' + fel + '.' : 'Dammsugaren kan inte städa rum för rum än. Dess rum måste först paras ihop med rummen i Home Assistant. (' + fel + ')';
      if (!fel) std.val = {};
      T.rita();
    });
  }
  function dammRum(li) {   // på dammsugarens sida, under knapparna
    var l = stadRum(), v = l.filter(function (r) { return std.val[r.a]; }).map(function (r) { return r.a; }), p = el('div', 's3-kallor');
    if (!l.length) return;
    rubrik(li, 'Bara några rum');
    l.forEach(function (r) { p.appendChild(chip(T.rumNamn(r.a), !!std.val[r.a], function () { stadaVal(r.a); })); });
    if (std.svar) li.appendChild(el('div', 'm3-svar' + (std.fel ? ' fel' : ''), std.svar));
    li.appendChild(p);
    if (v.length) li.appendChild(knapp('h3-scen vald m3-stada', 'Städa ' + (v.length === 1 ? T.rumNamn(v[0]) : v.length + ' rum'), function () { stada(v); }));
    else if (!std.svar) li.appendChild(el('div', 'h3-under', 'Tryck på rummen här eller i bilden.'));
  }
  function ritaStad() {   // de valda rummen lyser i bilden
    var a, s = '', k = T.vy() === 'stadning' ? Object.keys(std.val).sort().join() + T.sida() : '';
    if (k === sist.stad) return;
    sist.stad = k; tom(n.stad);
    if (!k) return;
    for (a in std.val) if (T.PLAN[a]) s += '<polygon points="' + T.PLAN[a].p.join(' ') + '"/>';
    if (s) { a = el('div', 'h3-elrum'); a.innerHTML = '<svg viewBox="0 0 1380 1136" width="1380" height="1136">' + s + '</svg>'; n.stad.appendChild(a); }
  }

  // MARK: - 16. Hemmalistan
  // Samma databas som appen Hemmalistan (hemmalistan.lovable.app). Adressen och den publika nyckeln kommer från android/padda.js (hemmalista),
  // eller från Prefs 'lista.url' och 'lista.key' (valvet) om de finns där. Man loggar in en gång på plattan med samma konto som i appen; inloggningen ligger bara här
  // (localStorage 'hemma.lista'), och databasens egna regler gör att bara det egna hushållets lista går att läsa.

  var lis = {varor: null, stat: null, fel: '', svar: '', laddar: 0, at: 0, ruta: null, epost: null, losen: null, vantar: false, fraga: false};
  var ENHET = {st: 'st', styck: 'st', stycken: 'st', gram: 'g', g: 'g', hekto: 'hg', hg: 'hg', kilo: 'kg', kg: 'kg', ml: 'ml', milliliter: 'ml', dl: 'dl', deciliter: 'dl', l: 'l', liter: 'l', 'förp': 'förp', paket: 'förp', 'förpackning': 'förp', 'förpackningar': 'förp', burk: 'förp', burkar: 'förp', 'påse': 'förp', 'påsar': 'förp'};
  var TAL = {en: 1, ett: 1, 'två': 2, tre: 3, fyra: 4, fem: 5, sex: 6, sju: 7, 'åtta': 8, nio: 9, tio: 10, ett_halvt: 0.5, ett_halv: 0.5, en_halv: 0.5};
  function lStandard(k) { return (window.CONFIG && CONFIG.hemmalista && CONFIG.hemmalista[k]) || ''; }
  function lUrl() { return String(H().pref('lista.url') || lStandard('url')).trim().replace(/\/+$/, ''); }
  function lKey() { return String(H().pref('lista.key') || lStandard('key')).trim(); }
  function lKonto() { return las('hemma.lista'); }
  /** Ett anrop till databasen. klar(fel, svar); en gammal inloggning förnyas en gång. */
  function lAnrop(metod, vag, data, klar, extra) {
    var k = lKonto(), x = new XMLHttpRequest(), igen = extra && extra.igen;
    if (k && k.till && Date.now() > k.till - 60000 && !igen) { lFornya(function (fel) { if (fel) klar(fel); else lAnrop(metod, vag, data, klar, {igen: true, pref: extra && extra.pref}); }); return; }
    x.open(metod, lUrl() + vag, true); x.timeout = 15000;
    x.setRequestHeader('apikey', lKey()); x.setRequestHeader('Content-Type', 'application/json');
    if (k && k.a) x.setRequestHeader('Authorization', 'Bearer ' + k.a);
    if (extra && extra.pref) x.setRequestHeader('Prefer', extra.pref);
    x.onload = function () {
      var r = null; try { r = x.responseText ? JSON.parse(x.responseText) : null; } catch (e) {}
      if (x.status >= 200 && x.status < 300) { klar('', r); return; }
      if (x.status === 401 && k && !igen) { lFornya(function (fel) { if (fel) klar(fel); else lAnrop(metod, vag, data, klar, {igen: true, pref: extra && extra.pref}); }); return; }
      klar('Listan svarade med fel ' + x.status);
    };
    x.onerror = function () { klar('Ingen kontakt med listan'); }; x.ontimeout = function () { klar('Listan svarar inte'); };
    x.send(data ? JSON.stringify(data) : null);
  }
  function lToken(vag, data, klar) {
    var x = new XMLHttpRequest();
    x.open('POST', lUrl() + '/auth/v1/token?grant_type=' + vag, true); x.timeout = 15000;
    x.setRequestHeader('apikey', lKey()); x.setRequestHeader('Content-Type', 'application/json');
    x.onload = function () { var r = null; try { r = JSON.parse(x.responseText); } catch (e) {} if (x.status === 200 && r && r.access_token) klar('', r); else klar(x.status === 400 || x.status === 401 ? 'fel' : 'Listan svarade med fel ' + x.status); };
    x.onerror = function () { klar('Ingen kontakt med listan'); }; x.ontimeout = function () { klar('Listan svarar inte'); };
    x.send(JSON.stringify(data));
  }
  function lSpar(r, h) { var g = lKonto() || {}; spara('hemma.lista', {a: r.access_token, r: r.refresh_token, till: Date.now() + (r.expires_in || 3600) * 1000, u: (r.user && r.user.id) || g.u, h: h || g.h}); }
  var fornyar = null;   // flera anrop samtidigt delar på en förnyelse (nyckeln går bara att använda en gång)
  function lFornya(klar) {
    var k = lKonto();
    if (!k) { klar('Logga in igen'); return; }
    if (fornyar) { fornyar.push(klar); return; }
    fornyar = [klar];
    lToken('refresh_token', {refresh_token: k.r}, function (fel, r) {
      var v = fornyar; fornyar = null;
      if (!fel) lSpar(r); else if (fel === 'fel') { spara('hemma.lista', null); lis.varor = null; fel = 'Logga in igen'; }
      v.forEach(function (f) { f(fel); });
    });
  }
  function lLoggaIn(epost, losen) {
    if (lis.vantar) return;
    lis.vantar = true; lis.fel = ''; T.rita();
    function slut(fel) { lis.vantar = false; lis.fel = fel; if (fel) spara('hemma.lista', null); else { lis.losen.value = ''; lHamta(true); } T.rita(); }
    lToken('password', {email: epost, password: losen}, function (fel, r) {
      if (fel) { slut(fel === 'fel' ? 'Fel e-post eller lösenord' : fel); return; }
      lSpar(r);
      lAnrop('GET', '/rest/v1/profiles?select=household_id&id=eq.' + encodeURIComponent(r.user.id), null, function (f2, p) {
        if (f2 || !p || !p[0] || !p[0].household_id) { slut(f2 || 'Kontot hör inte till något hushåll i Hemmalistan'); return; }
        lSpar(r, p[0].household_id); slut('');
      });
    });
  }
  function lHamta(nu, klar) {
    var k = lKonto();
    if (!k || !k.h || !lUrl() || (lis.laddar && Date.now() - lis.laddar < 20000) || (!nu && Date.now() - lis.at < 20000)) { if (klar) klar(); return; }
    lis.laddar = Date.now(); lis.at = Date.now();
    lAnrop('GET', '/rest/v1/items?select=id,name,amount,unit,category,checked&household_id=eq.' + k.h + '&order=created_at', null, function (fel, r) {
      lis.laddar = 0; lis.fel = fel; if (!fel && r) lis.varor = r; T.rita(); if (klar) klar(fel);
    });
    if (!lis.stat) lAnrop('GET', '/rest/v1/item_stats?select=name,category&household_id=eq.' + k.h + '&limit=1000', null, function (fel, r) { if (!fel && r) { lis.stat = {}; r.forEach(function (x) { lis.stat[x.name.toLowerCase()] = x.category; }); } });
  }
  /** "2 liter mjölk" → {name: 'Mjölk', amount: 2, unit: 'l'} */
  function tolka(t) {
    t = t.replace(/^\s*(?:lite|några|och)\s+/i, '').trim();
    var o = {amount: 1, unit: 'st'}, m = /^(\d+(?:[.,]\d+)?|en|ett|två|tre|fyra|fem|sex|sju|åtta|nio|tio)\s+(.+)$/i.exec(t), q;
    if (m) { o.amount = TAL[m[1].toLowerCase()] || parseFloat(m[1].replace(',', '.')) || 1; t = m[2]; q = /^(\S+)\s+(.+)$/.exec(t); if (q && ENHET[q[1].toLowerCase()]) { o.unit = ENHET[q[1].toLowerCase()]; t = q[2]; } }
    o.name = t.charAt(0).toUpperCase() + t.slice(1);
    return o;
  }
  function uuid() { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : r & 3 | 8).toString(16); }); }
  function lLagg(text, klar) {
    var k = lKonto(), l = text.split(/\s*,\s*|\s+och\s+/i).filter(function (x) { return x.trim(); }).map(tolka), rader, namn = l.map(function (x) { return x.name.toLowerCase(); }).join(' och ');
    if (!k || !l.length) return;
    rader = l.map(function (o) { return {id: uuid(), household_id: k.h, name: o.name.slice(0, 120), amount: o.amount, unit: o.unit, quantity: Math.max(1, Math.round(o.amount)), category: (lis.stat && lis.stat[o.name.toLowerCase()]) || 'Övrigt', checked: false, added_by: k.u, is_staple: false, created_at: new Date().toISOString()}; });
    lis.varor = (lis.varor || []).concat(rader); lis.fel = ''; T.rita();
    lAnrop('POST', '/rest/v1/items', rader, function (fel) {
      if (fel) { lis.varor = lis.varor.filter(function (x) { return !rader.some(function (y) { return y.id === x.id; }); }); lis.fel = fel + '. ' + namn.charAt(0).toUpperCase() + namn.slice(1) + ' kom inte med.'; T.rita(); }
      if (klar) klar(fel ? 'Det gick inte att lägga till ' + namn + '. ' + fel + '.' : 'Jag har lagt till ' + namn + ' på listan.');
    }, {pref: 'return=minimal'});
  }
  function lBocka(v) {
    v.checked = !v.checked; T.rita();
    lAnrop('PATCH', '/rest/v1/items?id=eq.' + v.id, {checked: v.checked}, function (fel) { if (fel) { v.checked = !v.checked; lis.fel = fel; T.rita(); } }, {pref: 'return=minimal'});
  }
  function mangd(v) { var a = +v.amount || 1, u = v.unit || 'st'; return a === 1 && u === 'st' ? '' : String(a).replace('.', ',') + ' ' + u; }
  function vyLista() {
    var kopplad = !!(lUrl() && lKey()), k = lKonto(), inne = kopplad && k && k.h, l = lis.varor || [];
    if (inne) lHamta(false);
    return {k: JSON.stringify([kopplad, !!inne, lis.fel, lis.vantar, !!lis.varor, lis.fraga, l.map(function (v) { return [v.id, v.name, v.amount, v.unit, v.category, v.checked]; })]), rita: function (e) {
      var s, r, kat = {}, ord = [];
      if (!inne) {
        s = hoger(e); rubrik(s, 'Hemmalistan');
        if (!kopplad) { s.appendChild(el('div', 'h3-under', 'Listan är inte kopplad till Paddan än. Den kopplas från O.R.T.I.-valvet.')); return; }
        s.appendChild(el('div', 'h3-under m3-luft', 'Logga in en gång med samma e-post och lösenord som i Hemmalistan i telefonen. Sedan är Paddan inloggad.'));
        if (!lis.epost) { lis.epost = falt('E-post', function () { lis.losen.focus(); }, 'email'); lis.losen = falt('Lösenord', function () { in1(); }, 'password'); }
        var in1 = function () { if (lis.epost.value.trim() && lis.losen.value) lLoggaIn(lis.epost.value.trim(), lis.losen.value); };
        s.appendChild(lis.epost); s.appendChild(lis.losen);
        s.appendChild(knapp('h3-scen vald m3-stada', lis.vantar ? 'Loggar in …' : 'Logga in', in1));
        if (lis.fel) s.appendChild(el('div', 'm3-svar fel', lis.fel));
        return;
      }
      s = hel(e, 'm3-listsida'); r = el('div', 'm3-skriv');
      if (!lis.ruta) lis.ruta = falt('Skriv en vara, till exempel 2 liter mjölk', function (v) { lLagg(v); lis.ruta.value = ''; });
      r.appendChild(lis.ruta); r.appendChild(knapp('h3-scen vald', 'Lägg till', function () { var v = lis.ruta.value.trim(); if (v) { lLagg(v); lis.ruta.value = ''; } })); s.appendChild(r);
      if (lis.fel) s.appendChild(el('div', 'm3-svar fel', lis.fel));
      var li = el('div', 's3-lista m3-varor'); s.appendChild(li);
      l.forEach(function (v) { var c = v.checked ? '~' : v.category || 'Övrigt'; if (!kat[c]) { kat[c] = []; ord.push(c); } kat[c].push(v); });
      ord.sort(function (a, b) { return a === '~' ? 1 : b === '~' ? -1 : a.localeCompare(b, 'sv'); });
      ord.forEach(function (c) {
        var b = el('div', 'm3-kat'); b.appendChild(el('div', 'm3-katnamn', c === '~' ? 'I vagnen' : c));
        kat[c].slice(0, c === '~' ? 12 : 200).forEach(function (v) {
          var x = knapp('m3-vara' + (v.checked ? ' klar' : ''), '', function () { lBocka(v); }, (v.checked ? 'Ta tillbaka ' : 'Bocka av ') + v.name);
          x.appendChild(el('i')); x.appendChild(el('span', 'm3-vnamn', v.name)); x.appendChild(el('span', 'h3-under', mangd(v))); b.appendChild(x);
        });
        li.appendChild(b);
      });
      if (!l.length) li.appendChild(el('div', 'h3-under', lis.varor ? 'Listan är tom. Skriv här ovanför, eller säg: Hej ORTI, lägg till mjölk på listan.' : 'Hämtar listan …'));
      r = el('div', 'm3-listfot'); r.appendChild(el('span', 'h3-under', 'Samma lista som i telefonen.'));
      r.appendChild(knapp('h3-under m3-ut', lis.fraga ? 'Tryck igen för att logga ut' : 'Logga ut', function () {
        if (!lis.fraga) { lis.fraga = true; setTimeout(function () { lis.fraga = false; T.rita(); }, 4000); T.rita(); return; }
        lis.fraga = false; spara('hemma.lista', null); lis.varor = null; T.rita();
      })); s.appendChild(r);
    }};
  }

  // MARK: - 11 och 16. Rösten: det som Paddan gör själv, utan att fråga Home Assistant

  /** Känner igen "lägg till … på listan" och "ropa att …". svara(text) säger och skriver svaret. true = det är omhändertaget. */
  function tal(text, svara) {
    var t = String(text || '').trim().replace(/[.!?]+$/, '').replace(/^(?:hej\s+orti[,.]?\s*)?(?:(?:kan du|snälla|var snäll och)\s+)*/i, ''), m, k = lKonto(), l;
    m = /^(?:lägg(?:a)?(?:\s+till)?|skriv(?:a)?(?:\s+upp)?|sätt(?:a)?(?:\s+upp)?)\s+(.+?)\s+(?:på|i|till)\s+(?:min\s+|vår\s+)?(?:inköps|handlings|handels|hemma|shopping|mat)?\s*(?:listan|lista)$/i.exec(t);
    if (m && lUrl() && lKey() && k && k.h) { lLagg(m[1], svara); return true; }
    if (musTal(t, svara)) return true;
    m = /^ropa\s+på\s+(?:alla\s+(?:tv|teve)\S*|tv(?::?n|:?arna)?)\s+att\s+(.+)$/i.exec(t);
    if (m && tvLista().length) { ropa(stor(m[1]), [], svara, 'alla'); return true; }
    m = /^ropa\s+(?:i|på)\s+(.+?)\s+att\s+(.+)$/i.exec(t);
    if (m && !/^(?:hela|alla)/i.test(m[1])) {
      l = hogtalare().filter(function (s) { var x = m[1].toLowerCase().slice(0, 3); return (H().name(s) + ' ' + T.rumNamn(H().omrade(s.entity_id) || '')).toLowerCase().indexOf(x) >= 0; });
      var tv = tvNamnd(m[1]);
      if (tv.length && (/tv/i.test(m[1]) || !l.length)) { ropa(stor(m[2]), [], svara, tv); return true; }
      if (/\btv/i.test(m[1])) { svara('Jag hittar ingen sådan tv.'); return true; }
      if (!l.length) { svara('Jag hittar ingen högtalare i ' + m[1] + '.'); return true; }
      ropa(stor(m[2]), l, svara, false); return true;
    }
    m = /^ropa(?:\s+ut)?(?:\s+(?:(?:i|på|till)\s+)?(?:hela huset|hela lägenheten|alla(?: rum| högtalare| tv)?))?(?:\s+att)?[:,]?\s+(.+)$/i.exec(t);
    if (m && hogtalare().length) { ropa(stor(m[1]), hogtalare(), svara, 'alla'); return true; }
    return false;
  }
  /** "The Frame", "tv:n i vardagsrummet", "Projektorn": de TV:ar som avses. */
  function tvNamnd(ord) {
    var x = ord.toLowerCase().replace(/^tv(?::?n)?\s+(?:i|på)\s+/, ''), rum = x !== ord.toLowerCase(), l = tvLista();
    if (!rum) return l.filter(function (t) { return sammaTv(x, t.namn); });
    return l.filter(function (t) { return (t.namn + ' ' + (t.s ? T.rumNamn(H().omrade(t.id) || '') : '')).toLowerCase().indexOf(x.slice(0, 3)) >= 0; });
  }
  function stor(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  // MARK: - 20. Flera inredningar

  var spa = {svar: '', bort: '', ruta: null, fran: ''};
  function sparade() { var l = H().pref('hus.sparade'); return l instanceof Array ? l.filter(function (x) { return x && x.n && x.m; }) : []; }
  function sparaLista(l) { H().sparaPref('hus.sparade', l); }
  function nuvarande() { return JSON.stringify(H().inredning()); }
  function beskrivInr(m) {
    var a = 0, v = 0, f = 0, k, i;
    for (i = 0; i < (m.extra || []).length; i++) if (m.extra[i] && !((m.andra || {})['x' + i] || {}).bort) a++;
    for (k in m.andra || {}) if (k.indexOf('vagg:') === 0) v++;
    for (k in m.rum || {}) if (m.rum[k] && (m.rum[k].vagg || m.rum[k].golv)) f++;
    return [a ? a + (a === 1 ? ' möbel' : ' möbler') : 'Inga möbler', f ? 'färg eller golv i ' + f + ' rum' : '', v ? (v === 1 ? 'en flyttad vägg' : v + ' flyttade väggar') : ''].filter(Boolean).join(', ');
  }
  function sparaSom(namn) {
    var l = sparade(), m = JSON.parse(nuvarande()), i, x = {id: String(Date.now()), n: namn.slice(0, 40), t: Date.now(), m: m};
    for (i = 0; i < l.length; i++) if (l[i].n.toLowerCase() === x.n.toLowerCase()) { l[i] = x; break; }
    if (i === l.length) { if (l.length >= 10) { spa.svar = 'Det finns redan tio sparade. Ta bort en först.'; T.rita(); return; } l.push(x); }
    sparaLista(l); spa.svar = 'Sparade "' + x.n + '".'; T.rita();
  }
  /** Byter till en sparad inredning. Det som stod framme och inte var sparat läggs undan som "Före bytet". */
  function hamta(x) {
    var nu = nuvarande(), l = sparade();
    if (nu === JSON.stringify(x.m)) return;
    if (!l.some(function (y) { return JSON.stringify(y.m) === nu; })) { l = l.filter(function (y) { return y.id !== 'fore'; }); l.push({id: 'fore', n: 'Före bytet', t: Date.now(), m: JSON.parse(nu)}); sparaLista(l); }
    spa.svar = 'Visar "' + x.n + '".'; T.bytInredning(x.m);
  }
  function nastaNamn() { var l = sparade(), i = 1; if (!l.length) return 'Nu'; while (l.some(function (x) { return x.n === 'Förslag ' + i; })) i++; return 'Förslag ' + i; }
  function vySparade() {
    var l = sparade(), nu = nuvarande();
    return {k: JSON.stringify([l.map(function (x) { return [x.id, x.n, x.t]; }), nu, spa.svar, spa.bort]), rita: function (e) {
      var li = hoger(e), r = el('div', 'm3-skriv'), f = el('div', 's3-scener');
      rubrik(li, 'Spara det som står framme nu');
      if (!spa.ruta) spa.ruta = falt('', function (v) { sparaSom(v); spa.ruta.value = ''; });
      spa.ruta.placeholder = 'Namn, till exempel ' + nastaNamn();
      r.appendChild(spa.ruta); r.appendChild(knapp('h3-scen vald', 'Spara', function () { sparaSom(spa.ruta.value.trim() || nastaNamn()); spa.ruta.value = ''; })); li.appendChild(r);
      if (spa.svar) li.appendChild(el('div', 'm3-svar', spa.svar));
      rubrik(li, 'Sparade inredningar');
      if (!l.length) li.appendChild(el('div', 'h3-under', 'Inget sparat än. Spara hur det ser ut nu, ändra möbler och färger, och spara det med ett annat namn. Sedan byter du med ett tryck.'));
      l.forEach(function (x) {
        var visas = JSON.stringify(x.m) === nu, b = knapp('s3-spelare m3-inr' + (visas ? ' vald' : ''), '', function () { hamta(x); }, 'Visa ' + x.n), o = el('div', 'h3-omslag'), t = el('div', 'h3-rumtx');
        o.appendChild(ikon(visas ? 'home' : 'brush')); b.appendChild(o); t.appendChild(el('div', 'h3-rumnamn', x.n)); t.appendChild(el('div', 'h3-under', visas ? 'Visas nu' : beskrivInr(x.m))); b.appendChild(t);
        b.appendChild(knapp('h3-scen', spa.bort === x.id ? 'Säker?' : 'Ta bort', function () {
          if (spa.bort !== x.id) { spa.bort = x.id; setTimeout(function () { if (spa.bort === x.id) { spa.bort = ''; T.rita(); } }, 4000); T.rita(); return; }
          spa.bort = ''; spa.svar = ''; sparaLista(sparade().filter(function (y) { return y.id !== x.id; })); T.rita();
        }, 'Ta bort ' + x.n)); li.appendChild(b);
      });
      f.appendChild(pill('', 'Klar', function () { tillbaka(); })); e.appendChild(f);
    }};
  }
  function tillbaka() { spa.svar = spa.bort = ''; T.visaVy(spa.fran || ''); }

  // MARK: - 10. Farten på plattan

  var far = {tider: [], kor: false, res: null};
  /** Varje omritning av startsidan tas tid på medan plattan används, så att mätningen visar vardagen och inte bara ett prov. */
  function tid(ms) { far.tider.push(ms); if (far.tider.length > 300) far.tider.shift(); }
  function nu() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function mitt(l) { var s = l.slice().sort(function (a, b) { return a - b; }); return s.length ? s[Math.floor(s.length / 2)] : 0; }
  function bilder(ms, klar) {   // hur många bilder i sekunden skärmen hinner med under ms, och den längsta hackningen
    var t0 = nu(), sl = t0, i = 0, varst = 0;
    function steg() { var t = nu(); if (i) varst = Math.max(varst, t - sl); sl = t; i++; if (t - t0 < ms) requestAnimationFrame(steg); else klar(Math.round((i - 1) / (t - t0) * 1000), Math.round(varst)); }
    requestAnimationFrame(steg);
  }
  function matFart() {
    if (far.kor) return;
    var r = {vardag: mitt(far.tider), antal: far.tider.length}, l = [], i, t;
    far.kor = true; far.res = null; T.rita();
    setTimeout(function () {
      for (i = 0; i < 5; i++) { T.glom(); t = nu(); T.rita(); l.push(nu() - t); }
      r.hela = mitt(l);
      bilder(1500, function (f) {
        var t1 = nu(), v = 0;
        r.stilla = f; T.snurra(1);
        v = setInterval(function () { if (nu() - t1 > 400 && n.hus.style.opacity !== '0' || nu() - t1 > 15000) { clearInterval(v); v = 0; r.visas = Math.round(nu() - t1); } }, 30);
        bilder(2600, function (f2, v2) {
          r.snurra = f2; r.hack = v2; hem();
          function hem() {   // vänta tills den nya sidan syns, snurra sedan tillbaka
            if (v) { setTimeout(hem, 100); return; }
            T.snurra(-1); setTimeout(slut, 1800);
          }
          function slut() {
            var m = window.performance && performance.memory, u = /Chrome\/(\d+)/.exec(navigator.userAgent);
            r.minne = m ? Math.round(m.usedJSHeapSize / 1048576) : 0; r.chrome = u ? u[1] : ''; r.karnor = navigator.hardwareConcurrency || 0; r.at = Date.now();
            far.kor = false; far.res = r; spara('hem3d.fart', r); T.rita();
          }
        });
      });
    }, 300);
  }
  function betyg(v, bra, ok, storst) { return (storst ? v >= bra : v <= bra) ? 'Bra' : (storst ? v >= ok : v <= ok) ? 'Okej' : 'Segt'; }
  function vyFart() {
    var r = far.res || (far.kor ? null : las('hem3d.fart'));
    return {k: JSON.stringify([far.kor, r]), rita: function (e) {
      var li = hoger(e), f = el('div', 's3-scener');
      function rad(namn, varde, b) { var x = el('div', 'm3-frad'); x.appendChild(el('span', '', namn)); x.appendChild(el('b', '', varde)); x.appendChild(el('span', 'm3-betyg ' + ({Bra: 'bra', Okej: 'ok', Segt: 'segt'}[b] || ''), b || '')); li.appendChild(x); }
      rubrik(li, 'Så snabb är Paddan');
      if (far.kor) li.appendChild(el('div', 'h3-under', 'Mäter i ungefär sju sekunder. Lägenheten snurrar till en gång. Rör inte skärmen.'));
      else if (!r) li.appendChild(el('div', 'h3-under', 'Tryck på Mät farten. Det tar ungefär sju sekunder.'));
      if (r) {
        if (r.antal > 4) rad('Uppdatera startsidan i vardagen', Math.round(r.vardag) + ' ms', betyg(r.vardag, 25, 60));
        rad('Rita om allt från början', Math.round(r.hela) + ' ms', betyg(r.hela, 60, 150));
        rad('Bilder i sekunden i vila', String(r.stilla), betyg(r.stilla, 50, 30, true));
        rad('Bilder i sekunden när den snurrar', String(r.snurra), betyg(r.snurra, 45, 24, true));
        if (r.visas) rad('Tills den nya sidan syns', String(Math.round(r.visas / 100) / 10).replace('.', ',') + ' s', betyg(r.visas, 1500, 3500));
        rad('Längsta hacket', r.hack + ' ms', betyg(r.hack, 60, 200));
        if (r.minne) rad('Minne som används', r.minne + ' MB', betyg(r.minne, 120, 250));
        var d = new Date(r.at);
        li.appendChild(el('div', 'h3-under m3-luft', 'Mätt ' + d.getDate() + ' ' + T.MAN[d.getMonth()] + ' ' + tva(d.getHours()) + ':' + tva(d.getMinutes()) + (r.chrome ? ', webbläsare ' + r.chrome : '') + (r.karnor ? ', ' + r.karnor + ' kärnor' : '') + '. Ta ett foto av rutan och skicka till Claude, så går det att se vad som är tungt.'));
      }
      if (!far.kor) f.appendChild(pill('restart', r ? 'Mät igen' : 'Mät farten', matFart));
      e.appendChild(f);
    }};
  }

  // MARK: - Ihop med hem3d.js

  return {
    VYER: {kalender: 'Kalender', kameror: 'Kameror', hemma: 'Hemma', ropa: 'Ropa i huset', lista: 'Inköpslistan', sparade: 'Inredningar', fart: 'Farten'},
    BRED: {kalender: 1, kameror: 1, hemma: 1, lista: 1},   // sidor i hela bredden, utan lägenheten
    vyer: {kalender: vyKalender, kameror: vyKameror, hemma: vyHemma, ropa: vyRopa, lista: vyLista, sparade: vySparade, fart: vyFart},
    bred: function (v) { return v === 'lista' ? !!(lKonto() && lKonto().h && lUrl()) : !!this.BRED[v]; },
    bygg: function () {
      n.band = el('div', 'h3-glas m3-band'); n.band.style.display = 'none'; n.band.setAttribute('role', 'status'); n.band.onclick = function () { H().forsok(); }; n.yta.appendChild(n.band);
      n.ropa = knapp('h3-pill h3-glas', '', function () { rop.svar = ''; T.visaVy('ropa'); }, 'Ropa i huset');
      n.ropa.appendChild(ikon('ropa')); n.ropa.appendChild(el('span', '', 'Ropa')); n.botten.appendChild(n.ropa);
      n.stad = el('div', 'h3-elp'); n.hus.appendChild(n.stad);
    },
    mys: mysKnapp,
    // till rutorna på startsidan (hem3d-start.js)
    ansikte: ansikte, folk: folk, bildVarv: function () { return omBild.n; }, inkop: function () { var k = lKonto(); if (!k || !k.h || !lUrl()) return null; if (Date.now() - lis.at > 120000) lHamta(); return lis.varor || []; },
    rita: function () { var b = this.bred(T.vy()); if (b !== sist.bred) { sist.bred = b; T.klass(); } ritaKontakt(); ritaRopa(); ritaStad(); plHamta(); musVakta(); },
    lamnar: function (v) { if (v === 'stadning') { std.val = {}; std.svar = ''; } if (v === 'kalender') kal.vecka = 0; if (v === 'sparade') spa.svar = ''; if (v === 'media') { if (!(mus.fel && Date.now() < mus.paus)) mus.svar = ''; mus.vantar = false; mus.nr++; if (mus.folj) mus.folj(''); } },
    bakat: function (v) { if (v === 'sparade') { tillbaka(); return true; } return false; },
    visaKamera: function (id) { kam.val = id; T.visaVy('kameror'); },
    inredningar: function (fran) { spa.fran = fran; T.visaVy('sparade'); }, antalSparade: function () { return sparade().length; },
    stadaVal: stadaVal, dammRum: dammRum, dammNyckel: function () { return JSON.stringify([std, stadRum().length]); }, stadaRum: function (a) { std.val = {}; T.visaVy('stadning'); stada([a]); }, kanStada: function (a) { return !!(H().grupper().vacuum || []).length && stadRum().some(function (r) { return r.a === a; }); },
    musSpelar: function () { var s = tvr.pl ? musSpelar() : null; return s ? s.entity_id : ''; }, musRumNamn: function (s) { var g = tvr.pl ? musAlla() : null, l; if (!g || g.entity_id !== s.entity_id) return ''; l = rumI(g); return !l.length || l.length === musEnskilda().length ? 'Alla rum' : och(l.map(musNamn)); }, musRuta: musRuta, musNyckel: musNyckel, musVald: function () { var s = musVald(); return s ? s.entity_id : ''; },
    utan: utan, tal: tal, tid: tid, nu: nu, ropa: ropa, pill: pill, _tolka: tolka
  };
};
