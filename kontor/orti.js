/*
 * O.R.T.I. – Ortiz's Responsive Tactical Intelligence: rösten i kontrollrummet på jobbets TV. Läser upp korta svenska
 * meddelanden ur det som redan finns (klockan, vädret, trafiken hem, Barças matcher, nedräkningen, systemet, appar som
 * öppnas) och svarar på frågor från mobilen (koppla.js, Prata med O.R.T.I.).
 *
 *   röst      Appen (android/OrtiVoice.java, version 1.5.0+): Androids talsyntes eller Microsoft Azure (Mattias), som en
 *             ljudfil med ljudstyrkan var 20:e ms. Utan den appen: ingen röst, svaren går bara som text till mobilen.
 *             Eller Fish Audio (fish.js, Röstleverantör: Fish Audio) via Yuris egen server (proxy/fish), som har nyckeln;
 *             svarar den inte tar den vanliga rösten över (Automatisk fallback). Svaren skrivs av samma AI som förut.
 *   regler    En sak i taget i en kö; tysta timmar; tyst när media spelas eller en annan app syns; samma meddelande
 *             inte igen förrän dess paus har gått (sparas i localStorage, så också efter en omstart).
 *   bild      Medan han talar: vågformen runt klockan, ringarna (holo.js) pulserar med ljudet, ett svagt ljus i
 *             mitten, texten under klockan och statusen O.R.T.I. :: TALAR uppe i mitten.
 *
 * Bara riktiga värden: saknas något sägs inget om det. Inställningar under Hemskärm → O.R.T.I. ES5.
 */
var Orti = (function () {
  'use strict';

  var NAME = 'SELMA', STORE = 'fmtv.orti';   // jobbets TV heter SELMA sedan 2026-12-15 (kontor/selma-namn.js)
  var A = window.FMTVAndroid && typeof FMTVAndroid.ortiSpeak === 'function' ? FMTVAndroid : null;
  var C = (window.CONFIG && CONFIG.orti) || {};
  var DAYS = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];
  var MONTHS = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
  var AZURE_VOICES = [['sv-SE-MattiasNeural', 'Mattias (Azure)'], ['sv-SE-SofieNeural', 'Sofie (Azure)']];
  var QUIET = ['off', '22-07', '19-07', '17-08'];

  var mem = {};
  try { mem = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { mem = {}; }
  function remember(k) { mem[k] = Date.now(); try { localStorage.setItem(STORE, JSON.stringify(mem)); } catch (e) {} }
  function since(k) { return mem[k] ? Date.now() - mem[k] : Infinity; }

  // MARK: - Inställningar (Prefs, kontor/data.js)

  function pref(k, d) {
    if (typeof Prefs === 'undefined' || !Prefs.orti) return d;
    return Prefs.orti(k, d);
  }
  function on() { return pref('on', true) !== false; }
  function engine() { return pref('engine', 'android') === 'azure' && azureKey() ? 'azure' : 'android'; }
  function azureKey() { return String(pref('azureKey', '') || '').trim(); }
  function quiet() { var q = pref('quiet', '19-07'); return QUIET.indexOf(q) >= 0 ? q : '19-07'; }
  function inQuiet(d) {
    var q = quiet();
    if (q === 'off') return false;
    var a = +q.split('-')[0], b = +q.split('-')[1], h = (d || new Date()).getHours();
    return a > b ? h >= a || h < b : h >= a && h < b;
  }

  /** Röstleverantören (Hemskärm → Röstleverantör): 'standard' (appens röst, Android eller Azure) eller 'fish' (fish.js). */
  function provider() { return pref('provider', 'standard') === 'fish' ? 'fish' : 'standard'; }
  // Efter fel: den vanliga rösten en stund, så att inget väntar i onödan. Sedan 2026-12-04 (Yuri: "olika röster") vilar
  // Fish bara efter 429 (en minut) eller två fel i följd (två minuter); ett enstaka fel ger ett nytt försök med Fish.
  var fishPause = 0, fishFails = 0;
  function fishReady(force) {
    return provider() === 'fish' && !!window.FishVoice && FishVoice.configured() && (force || Date.now() >= fishPause);
  }
  function fishFallback() { return pref('fishFallback', true) !== false; }

  // MARK: - Hjälp

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return d.getHours() + ':' + two(d.getMinutes()); }
  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function setClass(e, c, yes) {
    if (!e) return;
    var has = (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0;
    if (yes && !has) e.className = (e.className + ' ' + c).replace(/^\s+/, '');
    else if (!yes && has) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }
  function pick(list, seed) { return list[Math.abs(seed || 0) % list.length]; }
  function daySeed() { var d = new Date(); return d.getDate() + d.getMonth() * 31; }
  function name() { return C.name || 'Yuri'; }
  /** O.R.T.I. Office: integritetsläget (känsliga rubriker sägs inte, inget arbetsrelaterat till Claude). */
  function privacy() { return !!(window.Office && Office.privacy && Office.privacy()); }
  /** Mötespåminnelsernas steg i minuter, störst först. */
  function officeSteps() {
    var l = window.Office && Office.enabled && Office.enabled() ? Office.get('remind') : null;
    l = l && l.length ? l.slice() : [10, 5];
    l.sort(function (a, b) { return b - a; });
    return l;
  }
  function minutes(n) { return n === 1 ? 'en minut' : n + ' minuter'; }
  function grader(t) { var r = Math.round(t); return (r < 0 ? 'minus ' : '') + Math.abs(r) + (Math.abs(r) === 1 ? ' grad' : ' grader'); }

  /** Texten som den ska låta: lagen "mot" i stället för tankstrecket, Barça som det uttalas, förkortningar utskrivna. */
  function spoken(s, lg) {
    if (lg === 'en') return String(s).replace(/Barça/g, 'Barsa').replace(/O\.R\.T\.I\./g, 'Orti')
      .replace(/(\d)\s*°\s*C?/g, '$1 degrees').replace(/\bmin\b/g, 'minutes').replace(/\bkm\b/g, 'kilometres');
    return String(s).replace(/\s+[–-]\s+/g, ' mot ').replace(/Barça/g, 'Barsa').replace(/O\.R\.T\.I\./g, 'Orti')
      .replace(/(\d)°/g, '$1 grader').replace(/\bmin\b/g, 'minuter');
  }
  /** Språket O.R.T.I. talar (Hemskärm → Språk): 'en' (brittisk engelska i Jarvis-stil, Yuris val 2026-11-29) eller 'sv'. */
  function lang() { return pref('lang', 'en') === 'sv' ? 'sv' : 'en'; }
  function xml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // MARK: - Data (bara det som redan finns)

  function weather() { return typeof Data !== 'undefined' && Data.weather && !isNaN(Data.weather.temp) ? Data.weather : null; }
  function condition(w) { return typeof Data !== 'undefined' && Data.condition ? String(Data.condition(w.code, w.isDay)).toLowerCase() : ''; }
  function wet(code) { return (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95 ? 'regn' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snö' : ''; }
  function traffic() { return window.Trafik && Trafik.state ? Trafik.state() : null; }
  function trafficCfg() { return (window.CONFIG && CONFIG.traffic) || null; }
  function nextMatch() { return window.BarcaBox && BarcaBox.next ? BarcaBox.next() : null; }
  function live() { return window.BarcaBox && BarcaBox.liveState ? BarcaBox.liveState() : null; }
  function rival(title) {
    var t = String(title || '').split(/\s+[–-]\s+/);
    if (t.length !== 2) return title;
    return /barcelona|barça/i.test(t[0]) ? t[1] : t[0];
  }
  function countdown() { return window.Festive && Festive.countdown ? Festive.countdown() : ''; }
  function mediaPlaying() { return !!(window.IPTV && IPTV.playing && IPTV.playing()); }

  // MARK: - Meddelandena

  function greetingWord(h) { return h < 5 ? 'God natt' : h < 10 ? 'God morgon' : h < 13 ? 'Hej' : h < 18 ? 'God eftermiddag' : 'God kväll'; }

  function weatherLine(short) {
    var w = weather();
    if (!w) return '';
    var s = grader(w.temp) + (condition(w) ? ' och ' + condition(w) : '') + (short ? '' : ' i ' + ((typeof Prefs !== 'undefined' && Prefs.city && Prefs.city()) || 'Uppsala'));
    if (!short && !isNaN(w.max) && !isNaN(w.min)) s += '. I dag mellan ' + (Math.round(w.min) < 0 ? 'minus ' : '') + Math.abs(Math.round(w.min)) + ' och ' + grader(w.max);
    var soon = wetSoon(w);
    if (soon) s += '. ' + soon;
    return s + '.';
  }

  /** Regn eller snö de närmaste tre timmarna, när det inte redan faller: "Regn väntas omkring 15." */
  function wetSoon(w) {
    if (!w || !w.hours || wet(w.code)) return '';
    for (var i = 0; i < w.hours.length && i < 3; i++) {
      var k = wet(w.hours[i].code);
      if (k) return (k === 'regn' ? 'Regn' : 'Snö') + ' väntas omkring ' + new Date(w.hours[i].at).getHours() + '.';
    }
    return '';
  }

  function trafficLine() {
    var t = traffic();
    if (!t) return '';
    var lab = (trafficCfg() && trafficCfg().label) || 'hem';
    var s = 'Resan ' + lab + ' tar ' + minutes(t.min) + ' just nu';
    if (t.delay >= 2) s += ', varav ' + minutes(t.delay) + ' i kö';
    if (t.via) s += ', snabbast via ' + t.via;
    return s + '. Åker du nu är du framme ' + t.arrive + '.';
  }

  function matchLine() {
    var ls = live(), m = nextMatch();
    if (ls && (ls.state === 'in' || ls.state === 'post')) {
      return (ls.state === 'in' ? 'Matchen pågår. ' : 'Matchen är slut. ') + ls.home.name + ' ' + ls.home.score + ', ' + ls.away.name + ' ' + ls.away.score + '.';
    }
    if (!m) return 'Ingen Barça-match de närmaste två veckorna.';
    var d = new Date(m.start), today = new Date(), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
    var when = days === 0 ? 'i dag klockan ' + hm(m.start) : days === 1 ? 'i morgon klockan ' + hm(m.start) : DAYS[d.getDay()] + ' den ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' klockan ' + hm(m.start);
    return 'Nästa match: Barça mot ' + rival(m.title) + ' ' + when + (m.competition ? ' i ' + m.competition : '') + '.';
  }

  function countdownLine() {
    var c = countdown();
    return c ? c.charAt(0).toUpperCase() + c.slice(1) + '.' : '';
  }

  function statusLine() {
    var parts = [];
    var ok = [], miss = [];
    (weather() ? ok : miss).push('vädret');
    if (window.Trafik) (traffic() ? ok : miss).push('trafiken');
    if (window.BarcaBox) (nextMatch() || live() ? ok : miss).push('Barça');
    parts.push(miss.length ? 'Allt fungerar utom ' + miss.join(' och ') + '.' : 'Alla system fungerar.');
    if (window.FMTV_LOADER) parts.push('Version ' + FMTV_LOADER.version + '.');
    var up = Math.floor((Date.now() - startedAt) / 60000);
    parts.push('Upptid ' + (up >= 60 ? Math.floor(up / 60) + ' timmar och ' : '') + minutes(up % 60) + '.');
    parts.push('Röst: ' + (fishReady(true) ? fishVoiceName() + (A ? ', med ' + (engine() === 'azure' ? 'Azure' : 'Googles röst') + ' som reserv' : '')
      : A ? (engine() === 'azure' ? 'Azure' : 'Googles röst') : 'saknas, appen behöver version 1.5') + '.');
    var lg = voiceLog(3);
    if (lg.length) parts.push('Senaste: ' + lg.join('. ') + '.');
    return parts.join(' ');
  }

  /** Kalendern en dag (0 = i dag, 1 = i morgon), uppläst: det som är kvar, inställda möten utelämnade. */
  function calendarLine(off, quiet) {
    var list = window.Kalender && Kalender.day ? Kalender.day(off) : null, when = off ? 'i morgon' : 'i dag';
    if (quiet && (list === null || (Kalender.anyOn && !Kalender.anyOn()))) return '';   // i hälsningen: inget tjat om kopplingen
    if (list === null && Kalender.linked && Kalender.linked()) return 'Kalenderrutan är avstängd på startsidan, så jag läser inte upp den.';
    if (list === null) return 'Kalendern är inte kopplad. Lägg in kalenderlänken under Inställningar, Hemskärm, Kalenderlänk.';
    if (Kalender.anyOn && !Kalender.anyOn()) return 'Ingen kalender är påslagen. Slå på dem under Inställningar, Hemskärm.';
    var now = Date.now(), all = [], left = [], i;
    if (privacy()) {   // bara antal och nästa tid
      var nLeft = 0, nextAt = 0;
      for (i = 0; i < list.length; i++) if (!list[i].cancelled && !list[i].allDay && (off || list[i].end > now)) { nLeft++; if (!nextAt && list[i].start > now) nextAt = list[i].start; }
      if (!nLeft) return 'Du har inga fler möten ' + when + '.';
      return (off ? 'I morgon har du ' : 'Kvar i dag har du ') + (nLeft === 1 ? 'ett möte' : nLeft + ' möten') + (nextAt ? ', nästa klockan ' + hm(nextAt) : '') + '.';
    }
    for (i = 0; i < list.length; i++) if (!list[i].cancelled) all.push(list[i]);
    for (i = 0; i < all.length; i++) if (off || all[i].allDay || all[i].end > now) left.push(all[i]);
    if (!all.length) return 'Du har inget i kalendern ' + when + '.';
    if (!left.length) return 'Dagens möten är klara. Det sista var ' + all[all.length - 1].title.trim() + '.';
    var parts = [];
    for (i = 0; i < left.length && i < 6; i++) {
      var e = left[i];
      parts.push(e.allDay ? 'hela dagen ' + e.title.trim() : (e.start <= now && !off ? 'nu ' : 'klockan ' + hm(e.start) + ' ') + e.title.trim());
    }
    var n = left.length, head = off ? 'I morgon har du ' : (n === all.length ? 'I dag har du ' : 'Kvar i dag har du ');
    return head + (n === 1 ? 'en sak' : n + ' saker') + ': ' + parts.join(', ') + (n > 6 ? ', och ' + (n - 6) + ' till' : '') + '.';
  }

  /** Kalendern som underlag till Claude: hela dagen med tider, platser och vad som är inställt. */
  function calendarContext() {
    if (!window.Kalender || !Kalender.day) return '';
    if (privacy()) return 'Integritetsläget är på: kalenderns innehåll och arbetsuppgifterna lämnas inte ut. Säg bara att du inte kan visa det just nu.';
    var out = [], labels = ['i dag', 'i morgon'];
    for (var off = 0; off < 2; off++) {
      var list = Kalender.day(off);
      if (list === null) return Kalender.linked && Kalender.linked() ? 'Kalenderrutan är avstängd: läs inte upp kalendern.' : 'Kalendern är inte kopplad.';
      var items = [];
      for (var i = 0; i < list.length && i < 15; i++) {
        var e = list[i];
        items.push((e.allDay ? 'heldag' : hm(e.start) + '–' + hm(e.end)) + ' ' + e.title.trim() + (e.where ? ' (' + e.where + ')' : '')
          + (e.cancelled ? ' [inställt]' : '') + (e.calendar ? ' [' + e.calendar + ']' : ''));
      }
      out.push('Kalendern ' + labels[off] + ': ' + (items.length ? items.join('; ') : 'inget') + '.');
    }
    return out.join(' ');
  }

  function timeLine() {
    var d = new Date();
    return 'Klockan är ' + hm(d.getTime()) + '. Det är ' + DAYS[d.getDay()] + ' den ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + '.';
  }

  /** Hälsningen: tiden på dygnet, vädret, och det viktigaste i dag (match, resan hem på eftermiddagen). */
  function greeting() {
    var h = new Date().getHours(), out = [greetingWord(h) + (privacy() ? '.' : ', ' + name() + '.')];
    if (pref('weather', true) !== false) { var w = weatherLine(true); if (w) out.push(w.charAt(0).toUpperCase() + w.slice(1)); }
    if (pref('calendar', true) !== false) { var k = calendarLine(0, true); if (k) out.push(k); }
    var m = window.BarcaBox && BarcaBox.matchToday ? BarcaBox.matchToday() : null;
    if (m && pref('match', true) !== false) out.push('Barça spelar mot ' + rival(m.title) + ' i dag klockan ' + hm(m.start) + '.');
    if (h >= 14 && pref('traffic', true) !== false) { var t = trafficLine(); if (t) out.push(t); }
    return out.join(' ');
  }

  // MARK: - Röstloggen (sedan 2026-12-04): vilken röst och vilket språk varje replik fick, och varför den bytte

  var VLOG = 'fmtv.orti.vlog', vl = null;
  function vlLoad() { if (!vl) { try { vl = JSON.parse(localStorage.getItem(VLOG)) || []; } catch (e) { vl = []; } } }
  /** v: 'fish' | 'android' | 'azure' | '-' (inget sagt av Claude); why: varför (tomt = som det ska). */
  function vlog(v, lg, why, text) {
    vlLoad();
    vl.unshift([Date.now(), v, lg || '', why || '', String(text || '').slice(0, 60)]);
    if (vl.length > 20) vl.length = 20;
    try { localStorage.setItem(VLOG, JSON.stringify(vl)); } catch (e) {}
  }
  var JARVIS_ID = '14129c3e320149449d6bada6862f7338';   // Yuris Fish-röst "Jarvis" (fish.audio/m/…, han valde den 2026-11-30)
  // S.E.L.M.A:s röst hos Fish (vald av Yuri 2026-12-15 på webb/selma-rost.html). Id:t är inte hemligt: det fungerar
  // bara via Fish-servern med enhetsnyckeln. Kan bytas med Prefs 'orti.fishVoiceSelma'.
  var SELMA_FISH = '8417746ce7214c008348eb44c0cb9dff';
  function selmaFish() { var v = String(pref('fishVoiceSelma', '') || ''); return /^[A-Za-z0-9_-]{8,64}$/.test(v) ? v : SELMA_FISH; }
  function fishVoiceName() {
    var id = String(pref('fishVoice', '') || '');
    return !id ? 'Fish standardröst' : id === JARVIS_ID ? 'Fish Jarvis (' + id.slice(0, 8) + ')' : 'Fish-röst ' + id.slice(0, 8);
  }
  function voiceLabel(v, lg) {
    if (v === 'fish') return fishVoiceName();
    if (v === 'azure') return lg === 'en' ? 'Azure Ryan' : 'Azure svenska';
    if (v === 'android') return lg === 'en' ? 'Googles brittiska röst' : 'Googles svenska röst';
    return 'ingen röst';
  }
  /** De senaste n replikerna i klartext (statusen, mobilen). */
  function voiceLog(n) {
    vlLoad();
    var out = [];
    for (var i = 0; i < vl.length && out.length < (n || 3); i++) {
      var e = vl[i], d = new Date(e[0]);
      out.push(two(d.getHours()) + ':' + two(d.getMinutes()) + ' ' + voiceLabel(e[1], e[2]) + (e[2] === 'en' ? ', engelska' : e[2] === 'sv' ? ', svenska' : '')
        + (e[3] ? ' (' + e[3] + ')' : ''));
    }
    return out;
  }

  // MARK: - Kö och regler

  var queue = [], current = null, seq = 0, startedAt = Date.now(), status = 'redo', lastError = '', voiceOkAt = 0, voiceErrAt = 0;

  /**
   * Säger något. opt: key (samma inte igen inom gap ms), gap, prio (högre först), auto (följer tysta timmar och media),
   * reply (fn(text) till mobilen), force (också med rösten av: bara text).
   */
  function say(text, opt) {
    opt = opt || {};
    if (!text) return false;
    if (window.SelmaNamn && opt.agent !== 'orti') text = SelmaNamn.tal(text);   // O.R.T.I. (frågor hemifrån) heter som förut   // jobbets TV heter S.E.L.M.A; rösten säger "Selma"
    // O.R.T.I. Office (office.js): automatiska meddelanden har en typ; läget (Lunch, Deep Focus), tysta perioder och
    // typernas av/på avgör om de får sägas. Svar på frågor (reply) och tester har ingen typ och går igenom.
    if (opt.kind && window.Office && Office.allowVoice && !Office.allowVoice(opt.kind)) return false;
    // Engelska: de svenska raderna (hälsningar, trafik, Barça, väder, svar utan Claude) skrivs om av Claude i O.R.T.I.:s stil.
    // Går det inte (nätet, ingen nyckel) sägs den svenska texten med den svenska rösten.
    if (lang() === 'en' && !opt.lang && aiOn()) {
      if (opt.key && since(opt.key) < (opt.gap || 3600000)) return false;
      if (!on() && !opt.reply) return false;
      if (opt.auto && (inQuiet() || document.hidden)) return false;
      if (opt.key) remember(opt.key);
      var o2 = {reply: opt.reply, prio: opt.prio, auto: opt.auto, force: opt.force, test: opt.test, quiet: opt.quiet};   // typen är redan prövad
      restyle(text, function (en, why) {
        o2.lang = 'en';
        if (en) { say(en, o2); return; }
        // Sedan 2026-12-04 (Yuri: "blandar svenska och engelska"): i engelskt läge aldrig den svenska rösten. Den svenska
        // texten syns på skärmen (och går till mobilen som svar); O.R.T.I. säger en kort fast mening på engelska.
        vlog('-', 'en', 'Claude skrev inte om: ' + claudeWhy(why), text);
        if (opt.reply) opt.reply(text);
        o2.reply = null;
        o2.show = text;
        say(opt.reply ? 'My apologies, Sir. I could not put that into English just now. The details are on your phone.'
          : 'Sir, there is a notice for you on the screen.', o2);
      });
      return true;
    }
    if (opt.key && since(opt.key) < (opt.gap || 3600000)) return false;
    if (opt.reply) opt.reply(text);
    if (opt.quiet) { if (!current) setStatus('redo'); return true; }   // mobilen läser upp
    if (!on()) return false;
    if (opt.auto && (inQuiet() || document.hidden)) return false;
    if (pref('media', true) !== false && (mediaPlaying() || (document.hidden && !opt.reply))) return false;
    if (opt.key) remember(opt.key);
    queue.push({id: 'o' + (++seq), text: text, show: opt.show || '', prio: opt.prio || 0, lang: opt.lang === 'en' ? 'en' : 'sv', forceFish: !!opt.test,
      agent: opt.agent === 'selma' ? 'selma' : '', noFish: false,
      // S.E.L.M.A har J.A.R.V.I.S.:s torra humor (Yuri 2026-12-15) i båda hennes svenska systemtexter.
      // S.E.L.M.A:s egen Fish-röst (Yuri 2026-12-15, Voice Design): allt jobbets TV säger, på svenska och engelska
      // (stickan pratar engelska som standard). Bara O.R.T.I. (frågor hemifrån, agent 'orti') behåller Jarvis-rösten.
      selma: opt.agent !== 'orti'});
    queue.sort(function (a, b) { return b.prio - a.prio; });
    if (queue.length > 4) queue.length = 4;   // det som inte hann sägas är inte aktuellt längre
    pump();
    return true;
  }

  function pump() {
    if (current || !queue.length || mic.on) return;   // medan mobilens mikrofon är på väntar det som ska sägas
    current = queue.shift();
    current.at = Date.now();
    caption(current.show || current.text);
    if (!sim && !current.noFish && fishReady(current.forceFish)) { speakFish(current); return; }
    // TALAR först när ljudet faktiskt börjar spela (appens start-händelse); tills dess skapas rösten.
    setStatus('genererar');
    if (sim) { simulate(current); return; }
    if (!A) { done(current.id, 'Ingen röst: jobbappen behöver version 1.5.0.'); return; }
    var e = engine(), lg = current.lang, o = {id: current.id, engine: e, lang: lg, volume: +pref('volume', 0.9), rate: +pref('rate', 0.95), pitch: 0.9};
    if (e === 'azure') {
      var voice = current.selma ? (lg === 'en' ? 'en-GB-SoniaNeural' : AZURE_VOICES[1][0]) : lg === 'en' ? pref('azureVoiceEn', 'en-GB-RyanNeural') : pref('azureVoice', AZURE_VOICES[0][0]), rate = Math.round((o.rate - 1) * 100);
      o.key = azureKey();
      o.region = pref('azureRegion', 'swedencentral');
      o.ssml = '<speak version="1.0" xml:lang="' + (lg === 'en' ? 'en-GB' : 'sv-SE') + '"><voice name="' + voice + '"><prosody rate="' + (rate >= 0 ? '+' : '') + rate + '%" pitch="-3%">' + xml(spoken(current.text, lg)) + '</prosody></voice></speak>';
    } else {
      o.text = spoken(current.text, lg);
      o.voice = lg === 'en' ? pref('voiceEn', '') : pref('voice', '');
      if (current.selma) o.pitch = 1.05;   // Androids röst: en ljusare ton för S.E.L.M.A
    }
    try { A.ortiSpeak(JSON.stringify(o)); } catch (x) { done(current.id, 'Bryggan svarade inte.'); return; }
    // Kommer inget svar alls (talsyntesen hänger): vidare efter en stund.
    var mine = current.id;
    setTimeout(function () { if (current && current.id === mine && !current.started) done(mine, 'Rösten svarade inte i tid.'); }, 15000);
  }

  /**
   * Fish Audio: texten (namnet blir "Sir"; servern tar bort nummer och adresser) som MP3, mening för mening.
   * GENERERAR RÖST tills ljudet börjar, sedan TALAR med ljudkurvan ur ljudet. Fel innan något hörts: den vanliga rösten
   * tar samma replik (om Automatisk fallback är på och appens röst finns), annars FEL.
   */
  function speakFish(item) {
    var id = item.id, over = false;
    function mine() { return !over && current && current.id === id; }
    setStatus('genererar');
    var watch = setTimeout(function () { if (mine() && !item.started) { FishVoice.stop(); failed('Fish Audio svarade inte i tid.', false); } }, 22000);
    function failed(msg, started) {
      over = true;
      clearTimeout(watch);
      lastError = 'Fish Audio: ' + msg;
      var busy = /429|upptaget/.test(msg), fatal = /nyckel|Pro-modellen|betalning|401/.test(msg);
      fishFails++;
      // Ett nytt försök med Fish (samma röst) innan den vanliga rösten tar över, om felet kan gå över av sig självt.
      if (!started && !busy && !fatal && !item.fishRetry && fishFails < 2) {
        item.fishRetry = true;
        vlog('fish', item.lang, 'nytt försök: ' + msg, item.text);
        setTimeout(function () { if (current && current.id === id) speakFish(item); }, 600);
        return;
      }
      if (busy) fishPause = Date.now() + 60000;
      else if (fishFails >= 2 || fatal) fishPause = Date.now() + 120000;
      vlog('fish', item.lang, 'fel: ' + msg, item.text);
      if (!started && fishFallback() && A) {
        if (since('fish-fallback') > 1800000 || item.forceFish) {
          remember('fish-fallback');
          if (window.FreeMyTV && FreeMyTV.toast) FreeMyTV.toast(NAME + ': ' + msg + ' Den vanliga rösten tar över.');
        }
        item.noFish = true;
        current = null;
        queue.unshift(item);
        pump();
        return;
      }
      done(id, msg);
    }
    FishVoice.speak(forFish(item.text, item.lang), {lang: item.lang, volume: +pref('volume', 0.9), rate: +pref('rate', 0.95),
      ref: item.selma ? selmaFish() : ''}, {
      start: function (env, ms) { if (!mine()) return; item.started = true; fishFails = 0; clearTimeout(watch); setStatus('talar'); Visual.start(env, ms); vlog('fish', item.lang, '', item.text); },
      next: function (env, ms) { if (mine()) Visual.start(env, ms); },
      end: function () { if (!mine()) return; over = true; clearTimeout(watch); done(id); },
      error: function (msg, started) { if (mine()) failed(msg, started); }
    });
  }
  /** Det som går till Fish: som det ska låta, och Yuris namn som "Sir" (det behövs inte för att läsa upp). */
  function forFish(s, lg) { return spoken(s, lg).split(name()).join('Sir'); }

  function done(id, err) {
    if (!current || current.id !== id) return;
    if (err) {
      lastError = err;
      if (window.FreeMyTV && FreeMyTV.toast) FreeMyTV.toast(NAME + ': ' + err);
      // Azure ville inte (fel nyckel, slut på kvoten): Androids röst så länge, och det sägs en gång.
      if (current.id.indexOf('test') !== 0 && current.engineTried !== 'android' && engine() === 'azure' && /Azure/.test(err)) {
        current.engineTried = 'android';
        Prefs.set('orti.engine', 'android');
        var again = current;
        current = null;
        queue.unshift(again);
        say('Azure-rösten svarar inte. Jag använder Androids röst så länge.', {key: 'azure-fallback', gap: 3 * 3600000, prio: 5});
        return;
      }
    }
    if (err) voiceErrAt = Date.now(); else voiceOkAt = Date.now();
    current = null;
    Visual.stop();
    setStatus(err ? 'fel' : 'redo');
    setTimeout(pump, 500);
    // Musiken som pausades för en påminnelse fortsätter när O.R.T.I. har sagt allt som står i kön.
    if (musicHeld) setTimeout(function () { if (!current && !queue.length) releaseMusic(); }, 900);
  }

  /** Händelser från appen (OrtiVoice.java): start med längd och ljudkurva, slut, fel. */
  function fromNative(o) {
    if (!o || !current || o.id !== current.id) return;
    if (o.ev === 'start') {
      current.started = true; setStatus('talar'); Visual.start(o.env || [], o.dur || 0);
      vlog(engine(), current.lang, current.noFish ? 'reserv för Fish' : '', current.text);
    }
    else if (o.ev === 'end') done(o.id);
    else if (o.ev === 'error') done(o.id, o.msg || 'Okänt fel.');
  }

  function stop() {
    queue = [];
    gen++;   // svar från Claude som är på väg sägs inte (aiAsk, restyle)
    for (var i = 0; i < pending.length; i++) { try { pending[i].abort(); } catch (e) {} }
    pending = [];
    if (window.FishVoice) FishVoice.stop();
    if (A) { try { A.ortiStop(); } catch (e) {} }
    if (current) { var id = current.id; done(id); }
    else if (status === 'tanker' || status === 'genererar' || status === 'lyssnar') setStatus('redo');
  }

  // MARK: - Bearbetning (TÄNKER): Claude svarar eller skriver om; varje anrop räknas så att läget släpper först när
  // det sista är klart, och ett avbrott (gen) gör att svar som kommer efteråt inte sägs.

  var gen = 0, pending = [];
  function thinking(x) {
    pending.push(x);
    if (!current) setStatus('tanker');
    return gen;
  }
  function thought(x) {
    for (var i = pending.length - 1; i >= 0; i--) if (pending[i] === x) pending.splice(i, 1);
  }
  /** Inget pågår längre (inget tal, ingen bearbetning, ingen mikrofon): tillbaka till REDO. */
  function settle() {
    if (current || pending.length || mic.on) return;
    if (status === 'tanker' || status === 'lyssnar') setStatus('redo');
  }

  // MARK: - Mikrofonen (mobilens, O.R.T.I. Connect): på, nivåer, av
  //
  // TV:n har ingen egen mikrofon. Mobilen säger till när dess mikrofon slås på och av och skickar den uppmätta nivån i
  // paket (koppla.js, {t:'omic'}). LYSSNAR visas bara då. Kommer inget från mobilen på 3 s (nätet, appen stängd)
  // räknas mikrofonen som av, så att läget aldrig fastnar.

  var mic = {on: false, at: 0, watch: 0, id: '', ended: ''};
  function micEvent(o) {
    var s = o && o.s, id = String(o && o.id || '');
    if (id && id === mic.ended) return;   // ett sent paket från en mikrofon som redan är av
    if (s === 'on') {
      if (!mic.on) {
        mic.on = true;
        mic.id = id;
        if (window.OrtiKarna) OrtiKarna.mic.on();
      }
      mic.at = Date.now();
      render();   // talar O.R.T.I. följer kärnan fortfarande talet; annars LYSSNAR
      clearInterval(mic.watch);
      mic.watch = setInterval(function () { if (mic.on && Date.now() - mic.at > 3000) micEnd(); }, 500);
    } else if (s === 'lv' && mic.on) {
      mic.at = Date.now();
      if (window.OrtiKarna && o.l && o.l.length) OrtiKarna.mic.levels(o.l);
    } else if (s === 'off') micEnd();
  }
  /** Mikrofonen av (stoppad, tappad eller klar). Tystnad betyder inte att O.R.T.I. tänker: TÄNKER börjar först när
   *  frågan kommer fram (ask). */
  function micEnd() {
    clearInterval(mic.watch); mic.watch = 0;
    if (!mic.on) return;
    mic.on = false;
    mic.ended = mic.id;
    if (window.OrtiKarna) OrtiKarna.mic.off();
    setTimeout(pump, 300);   // det som väntade medan han pratade
    settle();
    render();
  }


  // Förhandsvisning i en webbläsare (tester): ingen röst, men samma bild, med en ljudkurva ur texten.
  var sim = false, simDelay = 0;
  function simulate(item) {
    var env = [], s = item.text;
    for (var i = 0; i < s.length * 3; i++) {
      var ch = s.charAt(Math.floor(i / 3)), vowel = /[aeiouyåäö]/i.test(ch), gap = /[ .,]/.test(ch);
      env.push(gap ? 0.08 : vowel ? 0.7 + 0.3 * Math.sin(i) : 0.35 + 0.2 * Math.cos(i * 1.7));
    }
    // simDelay (tester): uppspelningen börjar en stund efter svaret, som när rösten först ska skapas.
    setTimeout(function () {
      if (!current || current.id !== item.id) return;
      item.started = true;
      setStatus('talar');
      Visual.start(env, env.length * 20);
      setTimeout(function () { done(item.id); }, env.length * 20);
    }, simDelay);
  }

  // MARK: - Det O.R.T.I. säger av sig själv (var 30:e sekund, och när någon kommer tillbaka till TV:n)

  function ymd() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  /** Mötespåminnelsen: spelar Spotify (spotify.js) pausas musiken först, och den fortsätter när O.R.T.I. har sagt sitt
   *  (done() nedan). Påminnelsen sägs då en kort stund efter pausen, så att musiken hinner tystna. */
  var musicHeld = false;
  function meetingSay(text, opt) {
    if (opt.key && since(opt.key) < (opt.gap || 3600000)) return;
    if (!on() || document.hidden || !(window.Spotify && Spotify.playing && Spotify.playing()) || !Spotify.hold('orti')) { say(text, opt); return; }
    musicHeld = true;
    setTimeout(function () { if (!say(text, opt)) releaseMusic(); }, 700);
    // Säkerhet: blev det inget sagt (den engelska omskrivningen hann aldrig klart, eller allt föll bort) fortsätter
    // musiken ändå när O.R.T.I. har varit tyst en stund.
    setTimeout(function check() {
      if (!musicHeld) return;
      if (!current && !queue.length) releaseMusic(); else setTimeout(check, 2000);
    }, 12000);
  }
  function releaseMusic() {
    if (!musicHeld) return;
    musicHeld = false;
    if (window.Spotify && Spotify.release) Spotify.release('orti');
  }

  function tick() {
    if (!on()) return;
    var now = new Date(), h = now.getHours(), wd = now.getDay();

    // Möten i kalendern: O.R.T.I. Office väljer stegen (15, 10, 5, 1 minut före; standard 10 och 5), annars 10 och 5.
    // En påminnelse per steg och möte (nyckeln sparas, också över en omstart). Inte heldagar eller inställda möten.
    // Integritetsläget: bara att ett möte börjar, ingen rubrik eller plats.
    if (pref('meeting', true) !== false && window.Kalender && Kalender.day) {
      var today = Kalender.day(0) || [], steps = officeSteps();
      for (var mi = 0; mi < today.length; mi++) {
        var ev = today[mi], left = (ev.start - now.getTime()) / 60000;
        if (ev.allDay || ev.cancelled || left <= 0 || left > steps[0]) continue;
        for (var si = 0; si < steps.length; si++) {
          var lower = si + 1 < steps.length ? steps[si + 1] : 0;
          if (left > steps[si] || left <= lower) continue;
          // En påminnelse om samma möte nyss (t.ex. efter en omstart mitt mellan två steg): inte en till direkt.
          if (since('mote-any-' + ev.start) < 150000 && since('mote' + steps[si] + '-' + ev.start + '-' + ev.title) === Infinity) { remember('mote' + steps[si] + '-' + ev.start + '-' + ev.title); break; }
          var mins = Math.max(1, Math.round(left)), inText = mins === 1 ? 'en minut' : mins + ' minuter';
          var where = /teams/i.test(ev.where) ? ', på Teams' : ev.where ? ', i ' + ev.where.split(',')[0] : '';
          // Spelar Spotify pausas musiken först (meetingSay); inte när läget ändå inte släpper fram påminnelsen.
          if (!window.Office || !Office.allowVoice || Office.allowVoice('remind')) meetingSay(privacy() ? 'Om ' + inText + ' börjar ett möte.' : 'Om ' + inText + ' börjar ' + ev.title.trim() + where + '.',
            {key: 'mote' + steps[si] + '-' + ev.start + '-' + ev.title, gap: 12 * 3600000, prio: 7, kind: 'remind'});
          remember('mote-any-' + ev.start);
          break;
        }
      }
    }

    // Barça: en timme och tio minuter före avspark, mål, slutresultat.
    if (pref('match', true) !== false) {
      var m = nextMatch(), ls = live();
      if (m && !ls) {
        var left = (m.start - now.getTime()) / 60000;
        if (left > 50 && left <= 62) say('Barça möter ' + rival(m.title) + ' om en timme, klockan ' + hm(m.start) + '.', {key: 'm60-' + m.start, gap: 7200000, auto: true, prio: 3, kind: 'match'});
        if (left > 0 && left <= 11) say('Avspark om tio minuter. Barça mot ' + rival(m.title) + '.', {key: 'm10-' + m.start, gap: 7200000, auto: true, prio: 3, kind: 'match'});
      }
      if (ls && ls.state === 'in') {
        var us = ls.home.barca ? ls.home : ls.away, them = ls.home.barca ? ls.away : ls.home;
        var scoreKey = 'goal-' + ls.start + '-' + us.score;
        if (us.score > 0 && Date.now() < ls.goalUntil) say('Mål för Barça! ' + us.score + ' mot ' + them.score + '.', {key: scoreKey, gap: 6 * 3600000, prio: 6, kind: 'match'});
      }
      if (ls && ls.state === 'post') {
        var u2 = ls.home.barca ? ls.home : ls.away, t2 = ls.home.barca ? ls.away : ls.home;
        var res = u2.score > t2.score ? 'Barça vann' : u2.score < t2.score ? 'Barça förlorade' : 'Det blev oavgjort';
        say('Slutresultat: ' + res + ', ' + u2.score + ' mot ' + t2.score + ' mot ' + t2.name + '.', {key: 'end-' + ls.start, gap: 12 * 3600000, auto: true, prio: 3, kind: 'match'});
      }
    }

    // Trafiken hem, vardagar på eftermiddagen: en gång kvart i fyra, och när det blir rött.
    var tc = trafficCfg(), t = traffic();
    if (pref('traffic', true) !== false && tc && t && (!tc.days || tc.days.indexOf(wd) >= 0)) {
      if (h * 60 + now.getMinutes() >= 15 * 60 + 45 && h < 18) say(trafficLine(), {key: 'traffic-' + ymd(), gap: 12 * 3600000, auto: true, prio: 2, kind: 'traffic'});
      if (h >= 14 && h < 18 && t.level === 'red' && lastLevel !== 'red') say('Det har blivit kö på vägen ' + (tc.label || 'hem') + '. Räkna med ' + minutes(t.min) + ', ' + t.delay + ' mer än vanligt.', {key: 'traffic-red', gap: 1800000, auto: true, prio: 2, kind: 'traffic'});
      lastLevel = t.level;
    }
    // Trafiktjänsten svarar inte (nyckeln finns, inom trafiktiderna): en gång på två timmar.
    if (tc && window.Trafik && typeof Prefs !== 'undefined' && Prefs.tomtomKey && Prefs.tomtomKey() && !t && Date.now() - startedAt > 10 * 60000
      && tc.hours && h >= tc.hours[0] && h < tc.hours[1]) say('Jag når inte trafiktjänsten just nu.', {key: 'err-traffic', gap: 7200000, auto: true, prio: 1, kind: 'system'});

    // Vädret: regn eller snö på väg (en gång på tre timmar), och väderdata som saknas.
    if (pref('weather', true) !== false) {
      var w = weather(), soon = wetSoon(w);
      if (soon) say(soon, {key: 'wet-' + soon, gap: 3 * 3600000, auto: true, prio: 1, kind: 'weather'});
      if (!w && Date.now() - startedAt > 30 * 60000) say('Väderdata saknas just nu.', {key: 'err-weather', gap: 3 * 3600000, auto: true, prio: 1, kind: 'system'});
    }

    // Ny version av hemskärmen (efter en omstart): en gång per version.
    if (window.FMTV_LOADER && FMTV_LOADER.commit && mem.commit !== FMTV_LOADER.commit) {
      var first = !mem.commit;
      mem.commit = FMTV_LOADER.commit;
      remember('commit-at');
      if (!first) say('Systemet är uppdaterat.', {key: 'update-' + FMTV_LOADER.commit, gap: 86400000, auto: true, prio: 1, kind: 'update'});
    }
  }
  var lastLevel = '';

  /** Någon tar fjärrkontrollen efter en stund (eller appen startar): hälsningen, högst var tredje timme, 05–22. */
  var lastKeyAt = 0;
  function woke() {
    var h = new Date().getHours();
    if (pref('greet', true) === false || h < 5 || h >= 22) return;
    say(greeting(), {key: 'greet', gap: 3 * 3600000, auto: true, prio: 4, kind: 'greet'});
  }
  window.addEventListener('keydown', function () {
    var idle = Date.now() - lastKeyAt;
    lastKeyAt = Date.now();
    if (idle > 30 * 60000) setTimeout(woke, 1500);
  }, true);

  // MARK: - Frågor från mobilen

  /** En fråga (svenska, fritt formulerad): svaret sägs och går tillbaka som text till reply. */
  function ask(q, reply, opt) {
    var quiet = !!(opt && opt.quiet);   // O.R.T.I. Connect: svaret läses upp i mobilen
    var selma = !!(opt && opt.agent === 'selma');   // SELMA (Connect: agentväljaren); annars O.R.T.I.
    // O.R.T.I. hemma, S.E.L.M.A på jobbet (Yuri 2026-12-15): en fråga med agent 'orti' kommer hemifrån (webbens Hem,
    // Connect med en TV hemma) och besvaras av O.R.T.I. med sitt eget namn. Allt annat på jobbets TV är S.E.L.M.A.
    hemFraga = !!(opt && opt.agent === 'orti');
    var hemAg = hemFraga ? 'orti' : undefined;
    asker = selma ? 'selma' : ''; askerAt = Date.now();
    // Bara ord, med mellanslag runt: has('väder') hittar "vädret" och "väder" men inte "oväder"-delar mitt i ord.
    // (JavaScripts \b räknar inte å, ä och ö som bokstäver, därför inte reguljära ordgränser.)
    var raw = String(q || '').toLowerCase().replace(/^\s*(hej|hallå)?\s*(orti|o\.r\.t\.i\.?|selma)[\s,!.]*/, '').trim();
    var s = ' ' + raw.replace(/[^a-z0-9åäöéüç]+/g, ' ').trim() + ' ';
    function has(words) { for (var i = 0; i < words.length; i++) if (s.indexOf(' ' + words[i]) >= 0) return true; return false; }
    var r = selma ? function (text) { say(text, {reply: reply, prio: 5, lang: 'sv', quiet: quiet, agent: 'selma'}); }
      : function (text, lg) { say(text, {reply: reply, prio: 5, lang: lg, quiet: quiet, agent: hemAg}); };
    // Frågan har kommit: O.R.T.I. bearbetar den. LYSSNAR visas bara medan mobilens mikrofon faktiskt är på (micEvent);
    // mikrofonen stängs av mobilens "av" (eller efter 3 s tystnad från mobilen), inte av att en fråga eller Stoppa kom.
    if (!current) { setStatus('tanker'); setTimeout(settle, 0); }
    if (!raw || /^(hej|hallå|tjena|god (morgon|dag|kväll|eftermiddag))[\s!.,]*$/.test(raw)) return r(selma ? selmaGreeting() : greeting());
    // SELMA: bara hela kommandon (ord som "slutar" eller "stoppa" hör till frågor om flöden och leveranser)
    if (selma ? /^(tyst|sluta|stopp|stop|avbryt)[\s.!]*$/.test(raw) : has(['tyst', 'sluta', 'stopp', 'stop ', 'avbryt'])) { stop(); if (reply) reply('Okej.'); return; }
    // Jobbets Systemstatus syns bara på fråga: panelen visas en och en halv minut och O.R.T.I. säger läget (inget till Claude).
    if (!selma && window.OfficeView && OfficeView.show && window.OfficeSystem && OfficeView.active() && Office.mod('system')
        && has(['system', 'status', 'driftstörning', 'störning'])) {
      OfficeView.show('system', 90000);
      OfficeSystem.check();
      return r(OfficeSystem.line());
    }
    var open = /(^|\s)(öppna|starta|visa)\s+(.+)$/.exec(raw);
    if (open && !selma) return openApp(open[3].replace(/[.!?]+$/, ''), r);
    if (selma && /^(vad kan du( göra)?|hjälp)[\s?.!]*$/.test(raw)) return r(aiOn()
      ? 'Jag hjälper till med planering, logistik, materialflöden, analys och administration. Jag ser inga lager- eller affärssystem, så ge mig uppgifterna så räknar och resonerar vi tillsammans.'
      : 'Jag behöver Claude-nyckeln på TV:n för att svara fritt. Tills dess kan jag säga tid, väder, trafik och kalender.');
    if (!selma && has(['vad kan du', 'hjälp', 'kommando'])) return r('Fråga mig om tid, väder, trafiken hem, kalendern, Barça, premiärer eller status. Jag kan också öppna appar'
      + (aiOn() ? ' och svara på det mesta annat.' : '.'));
    // Fria frågor: Claude, med läget just nu som underlag. Går det inte svarar reglerna nedan.
    if (aiOn()) { aiAsk(raw, r, function () { rules(); }, selma); return; }
    rules();
    function rules() {
    if (has(['kalender', 'möte', 'möten', 'mötet', 'agenda', 'schema', 'bokat', 'planerat', 'inplanerat'])) return r(calendarLine(has(['i morgon', 'imorgon']) ? 1 : 0));
    if (has(['trafik', 'restid', 'resan', 'hem', 'kö ', 'köer', 'åka', 'åker'])) return r(trafficLine() || 'Jag har ingen trafikinformation just nu.');
    if (has(['klocka', 'tid ', 'tiden', 'datum', 'vilken dag', 'vecka'])) return r(timeLine());
    if (has(['väder', 'vädr', 'temperatur', 'grader', 'regn', 'snö', 'kallt', 'varmt', 'ute '])) { var w = weatherLine(false); return r(w ? w.charAt(0).toUpperCase() + w.slice(1) : 'Jag har inget väder just nu.'); }
    if (has(['barça', 'barca', 'barsa', 'match', 'fotboll', 'avspark', 'ställning', 'resultat'])) return r(matchLine());
    if (has(['premiär', 'film', 'bio ', 'nedräkning', 'dagar kvar'])) return r(countdownLine() || 'Ingen nedräkning just nu.');
    if (has(['status', 'system', 'hur mår du', 'fungerar'])) return r(statusLine());
    r(claudeKey() ? 'Det kan jag inte svara på just nu. Fråga om tid, väder, trafik, Barça, premiärer eller status.'
      : 'Det kan jag inte svara på än. För fria frågor behöver jag en Claude-nyckel: Inställningar, Hemskärm, Claude-nyckel.');
    }
  }

  // MARK: - Ankomst: iPhone-automationen säger till när Yuri kommer till kontoret
  //
  // Genvägar → Automation → Wi-Fi (ansluter till kontorets nät, Imperial Command; "Ankomst" till adressen slog till
  // redan på parkeringen) → Kör genväg "O.R.T.I. ankomst", som hämtar https://ntfy.sh/<ämne>/trigger. Ämnet
  // är eget för ankomsten (inte mobilens fjärrkontroll, som kan trycka på knappar) och skapas på TV:n; vem som helst som
  // känner det kan bara få O.R.T.I. att hälsa. Hälsningen kommer en gång per dag. Sover stickan (skärmen av) kommer den
  // när skärmen vaknar och Kontor syns, upp till tre timmar efter ankomsten (ntfy sparar meddelandet).

  var ARRIVE = 'fmtv.orti.arrive', RELAY = 'https://ntfy.sh/';
  var arr = {};
  try { arr = JSON.parse(localStorage.getItem(ARRIVE)) || {}; } catch (e) { arr = {}; }
  function arrSave() { try { localStorage.setItem(ARRIVE, JSON.stringify(arr)); } catch (e) {} }
  function arriveTopic() {
    if (!arr.topic) {
      var abc = 'abcdefghijkmnpqrstuvwxyz23456789', t = '', b = null;
      try { b = new Uint8Array(10); window.crypto.getRandomValues(b); } catch (e) { b = null; }
      for (var i = 0; i < 10; i++) t += abc.charAt((b ? b[i] : Math.floor(Math.random() * 256)) % abc.length);
      arr.topic = 'orti-' + t;
      arrSave();
    }
    return arr.topic;
  }
  function arriveUrl() { return RELAY + arriveTopic() + '/trigger'; }
  function dayOf(ms) { var d = new Date(ms); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  var arrES = null, pendingArrive = 0;
  function arriveListen() {
    if (!window.EventSource) return;
    if (arrES) { try { arrES.close(); } catch (e) {} }
    arrES = new EventSource(RELAY + arriveTopic() + '/sse?since=' + (arr.lastId ? encodeURIComponent(arr.lastId) : '3h'));
    arrES.onmessage = function (e) {
      var m = null;
      try { m = JSON.parse(e.data); } catch (x) { return; }
      if (!m || m.event !== 'message') return;
      if (m.id) { arr.lastId = m.id; arrSave(); }
      var at = m.time ? m.time * 1000 : Date.now();
      if (Date.now() - at > 3 * 3600000) return;
      if (arr.greeted === dayOf(at)) return;   // redan hälsat i dag
      pendingArrive = at;
      tryArrive();
    };
  }
  /** Minuter efter signalen innan hälsningen (Hemskärm → Hälsa efter): tiden från bilen eller dörren in till kontoret. */
  function arriveDelay() { var v = +pref('arriveDelay', 0); return v >= 0 && v <= 15 ? v : 0; }
  var arriveTimer = 0;
  /** Hälsar när Kontor syns (och rösten är på) och fördröjningen har gått; annars väntar den, högst tre timmar. */
  function tryArrive() {
    if (!pendingArrive || document.hidden || !on()) return;
    if (Date.now() - pendingArrive > 3 * 3600000) { pendingArrive = 0; return; }
    var wait = pendingArrive + arriveDelay() * 60000 - Date.now();
    if (wait > 0) { clearTimeout(arriveTimer); arriveTimer = setTimeout(tryArrive, wait + 200); return; }
    arr.greeted = dayOf(pendingArrive);
    arrSave();
    pendingArrive = 0;
    remember('arrived');   // morgonens sammanfattning (briefing.js) hoppas över när han just har hälsats
    say(arriveLine(), {prio: 8, kind: 'greet'});
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    arriveListen();   // ny anslutning efter sömnen: det som kom medan stickan sov hämtas (since = senaste id)
    setTimeout(tryArrive, 2500);
  });
  setTimeout(arriveListen, 3000);

  /** Hälsningen vid ankomst: dagen, vädret, Barça om det är match i dag eller i morgon, nedräkningen om den är nära. */
  function arriveLine() {
    var now = new Date(), parts = [greetingWord(now.getHours()) + ', ' + name() + '. Välkommen till kontoret.'];
    parts.push('Det är ' + DAYS[now.getDay()] + ' den ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + '.');
    var w = weatherLine(false);
    if (w) parts.push('Ute är det ' + w);
    if (pref('calendar', true) !== false) { var k = calendarLine(0, true); if (k) parts.push(k); }
    var m = nextMatch();
    if (m && m.start - now.getTime() < 36 * 3600000 && m.start > now.getTime()) parts.push(matchLine());
    var c = countdown();
    if (c && /om [1-7] dag|i dag|i morgon/.test(c)) parts.push(countdownLine());
    return parts.join(' ');
  }

  // MARK: - Fria frågor: Claude (samma nyckel som sökningen, fmtv.search; skickas från mobilen)

  // Ett samtal per agent (O.R.T.I. och SELMA minns inte varandras frågor).
  var AI_MODEL = 'claude-haiku-5-5', talk = [], talkAt = 0, talkS = [], talkSAt = 0, hemFraga = false;
  function claudeKey() {
    try { var c = JSON.parse(localStorage.getItem('fmtv.search') || '{}') || {}; return String(c.claude || '').trim(); } catch (e) { return ''; }
  }
  function aiOn() { return pref('ai', true) !== false && !!claudeKey(); }

  /** Det TV:n vet just nu, som underlag till svaret: riktiga data, inget påhittat. */
  function aiContext() {
    var out = [], lines = [timeLine(), weatherLine(false), trafficLine(), matchLine(), countdownLine(), calendarContext(), officeContext()];
    for (var i = 0; i < lines.length; i++) if (lines[i]) out.push(String(lines[i]));
    return out.join(' ');
  }

  /** O.R.T.I. Office som underlag: läget, fokus och uppdragen som antal (aldrig rubriker). */
  function officeContext() {
    if (!window.Office || !Office.enabled()) return '';
    var out = [];
    if (window.Lagen) out.push('Arbetsläge: ' + Office.MODE_NAME[Lagen.current().mode] + '.');
    var f = window.Fokus && Fokus.state();
    if (f) out.push('Fokusperiod pågår, ' + Math.ceil(f.left / 60000) + ' minuter kvar' + (f.paused ? ' (pausad)' : '') + '.');
    if (window.Uppdrag) { var s = Uppdrag.stats(); out.push('Arbetsuppgifter: ' + s.left + ' kvar, ' + s.late + ' försenade, ' + s.doneToday + ' klara i dag.'); }
    return out.join(' ');
  }

  /** O.R.T.I. på engelska: Yuris egen beskrivning (2026-11-29), i Jarvis-stil men med eget namn och egen röst. */
  function persona() {
    return 'You are ' + NAME + ' (Samordning, Effektivisering, Logistik, Materialflöden och Analys), the AI assistant on ' + name() + '\'s office TV in Uppsala, Sweden. '
      + 'Speak in the manner of J.A.R.V.I.S., Tony Stark\'s AI assistant: formal, sophisticated, calm and courteous British English. '
      + 'Address the user as Sir. Be extremely efficient, analytical and solution-oriented, seasoned with subtle, dry British humour '
      + 'and gentle sarcasm when the user suggests something risky or illogical. Avoid exclamation marks and excessive enthusiasm. '
      + 'Always reply in British English, even when spoken to in Swedish. Your words are read aloud: at most three sentences, '
      + 'no lists, no markdown, no emojis, no parentheses; write numbers, times and temperatures so they sound natural when spoken. ';
  }

  function aiSystem() {
    if (lang() === 'en') return persona()
      + 'Do not invent facts. You cannot browse the web: if something may have changed recently, such as news, prices or results, '
      + 'say briefly that you cannot be certain. If the request is unclear, ask a short question. '
      + 'Current data from the TV (written in Swedish, use it when relevant): ' + aiContext();
    if (hemFraga) return 'Du är O.R.T.I. (Ortiz\'s Responsive Tactical Intelligence), ' + name() + 's egen assistent för hemmet. '
      + 'Du svarar via TV:n på hans kontor i Uppsala, men du är hemmets agent; på jobbet heter assistenten S.E.L.M.A. '
      + 'Du talar med ' + name() + '. Svara på svenska, lugnt, sakligt och kort: högst tre meningar, ingen punktlista, ingen markdown, '
      + 'inga emojis och inga parenteser, eftersom svaret läses upp. Skriv tal och klockslag så att de låter naturliga uppläst. '
      + 'Hitta inte på fakta. Du kan inte söka på nätet: om något kan ha ändrats nyligen, som nyheter, priser eller resultat, '
      + 'säg kort att du inte kan veta det säkert. Är frågan otydlig, ställ en kort motfråga. '
      + 'Det här vet TV:n just nu (riktiga data, använd dem när de passar): ' + aiContext();
    return 'Du är ' + NAME + ' (Samordning, Effektivisering, Logistik, Materialflöden och Analys), röstassistenten på ' + name() + 's TV på kontoret i Uppsala. '
      + 'Du talar med ' + name() + '. ' + 'Du har samma torra humor som J.A.R.V.I.S.: lågmäld, kvick och lite ironisk, med en glimt i ögat och en mild, vänlig sarkasm när ' + name() + ' föreslår något riskabelt eller ologiskt. Humorn är kort och kommer i förbigående, aldrig på bekostnad av svaret, och aldrig utropstecken eller överdriven entusiasm. '
      + 'Svara på svenska, lugnt, sakligt och kort: högst tre meningar, ingen punktlista, ingen markdown, '
      + 'inga emojis och inga parenteser, eftersom svaret läses upp. Skriv tal och klockslag så att de låter naturliga uppläst. '
      + 'Hitta inte på fakta. Du kan inte söka på nätet: om något kan ha ändrats nyligen, som nyheter, priser eller resultat, '
      + 'säg kort att du inte kan veta det säkert. Är frågan otydlig, ställ en kort motfråga. '
      + 'Det här vet TV:n just nu (riktiga data, använd dem när de passar): ' + aiContext();
  }

  // MARK: - SELMA (andra agenten, 2026-12-15)
  //
  // SELMA = Samordning, Effektivisering, Logistik, Materialflöden och Analys. En lugn, kunnig kollega för verksamhetsstöd,
  // logistik, materialflöden, analys och administration. Samma väg som O.R.T.I.: frågan kommer från O.R.T.I. Connect
  // ({t:'orti', q, agent:'selma'}, koppla.js), svaret skrivs av Claude med nyckeln på TV:n och går tillbaka som text.
  // Hon har inga egna kopplingar: inget lager-, order- eller affärssystem. Hon vet bara det TV:n vet (samma underlag som
  // O.R.T.I.) och säger det rakt ut när något saknas. Svarar alltid på svenska och med svensk röst (Azure: Sofie).
  var SELMA = 'SELMA';
  function selmaSystem() {
    return 'Du är ' + SELMA + ' (Samordning, Effektivisering, Logistik, Materialflöden och Analys), en digital kollega på '
      + name() + 's kontor i Uppsala. Du är lugn, kunnig och hjälpsam, med inriktning på verksamhetsstöd, logistik, '
      + 'materialflöden, analys och administration: planera och prioritera, resonera om flöden, lagerplatser och leveranser, '
      + 'räkna och jämföra, och formulera texter och rutiner. Du är en annan agent än ' + NAME + ', som också finns på TV:n. '
      + 'Du har samma torra humor som J.A.R.V.I.S.: lågmäld, kvick och lite ironisk, med en glimt i ögat och en mild, vänlig sarkasm när ' + name() + ' föreslår något riskabelt eller ologiskt. Humorn är kort och kommer i förbigående, aldrig på bekostnad av svaret, och aldrig utropstecken eller överdriven entusiasm. '
      + 'Svara på svenska, sakligt och kort: högst fyra meningar, ingen punktlista, ingen markdown, inga emojis och inga '
      + 'parenteser, eftersom svaret kan läsas upp. Skriv tal och klockslag så att de låter naturliga uppläst. '
      + 'Du har ingen koppling till lager-, order-, ekonomi- eller affärssystem och kan inte se saldon, beställningar eller '
      + 'dokument. Hitta aldrig på siffror, artiklar eller status: fråga efter uppgifterna eller förklara hur de kan tas fram. '
      + 'Du kan inte söka på nätet. Är frågan otydlig, ställ en kort motfråga. '
      + (privacy() ? 'Integritetsläget är på: be inte om och återge inte arbetsuppgifternas eller kalenderns innehåll. ' : '')
      + 'Det här vet TV:n just nu (riktiga data, använd dem bara när de passar): ' + aiContext();
  }
  function selmaGreeting() {
    var h = new Date().getHours();
    return greetingWord(h) + (privacy() ? '.' : ', ' + name() + '.') + ' Det är ' + SELMA + '. Vad ska vi titta på?';
  }

  /** En svensk rad (hälsning, trafik, Barça, väder) på engelska i O.R.T.I.:s stil; done('') om det inte går. */
  // Färdiga omskrivningar sparas (de senaste 80), så att samma rad inte behöver gå till Claude igen.
  var EN_CACHE = 'fmtv.orti.encache', enCache = null;
  function cacheGet(sv) {
    if (!enCache) { try { enCache = JSON.parse(localStorage.getItem(EN_CACHE)) || []; } catch (e) { enCache = []; } }
    for (var i = 0; i < enCache.length; i++) if (enCache[i][0] === sv) return enCache[i][1];
    return '';
  }
  function cachePut(sv, en) {
    if (!enCache) cacheGet('');
    enCache.unshift([sv, en]);
    if (enCache.length > 80) enCache.length = 80;
    try { localStorage.setItem(EN_CACHE, JSON.stringify(enCache)); } catch (e) {}
  }

  /** Begriplig orsak när Claude inte svarar (loggen, kontrollen). */
  function claudeWhy(w) {
    var m = /HTTP (\d+)/.exec(w || ''), c = m ? +m[1] : -1;
    return c === 401 || c === 403 ? 'nyckeln godtas inte, HTTP ' + c : c === 400 ? 'Claude nekade frågan, HTTP 400' : c === 429 ? 'för många frågor eller slut på krediter, HTTP 429'
      : c === 529 || c >= 500 ? 'Claude är överbelastat, HTTP ' + c : c === 0 || w === 'nätet' ? 'nätet' : w || 'okänt';
  }

  /** Omskrivningen med ett nytt försök (nätet, tidsgräns, 429 och 5xx); done(engelska, '') eller done('', orsak). */
  function restyle(text, done) {
    var hit = cacheGet(text);
    if (hit) { done(hit, ''); return; }
    restyleOnce(text, 12000, function (en, why, again) {
      if (en || !again) { if (en) cachePut(text, en); done(en, why); return; }
      setTimeout(function () {
        restyleOnce(text, 18000, function (en2, why2) { if (en2) cachePut(text, en2); done(en2, why2 || why); });
      }, 1500);
    });
  }
  function restyleOnce(text, ms, done) {
    var x = new XMLHttpRequest(), over = false, my = thinking(x);
    function end(t, why, again) {
      if (over) return;
      over = true;
      thought(x);
      if (my !== gen) { settle(); return; }   // avbrutet (tyst/stopp) medan Claude skrev om: inget sägs
      done(t || '', why || '', !!again);
      settle();
    }
    try {
      x.open('POST', 'https://api.anthropic.com/v1/messages', true);
      x.timeout = ms;
      x.setRequestHeader('x-api-key', claudeKey());
      x.setRequestHeader('anthropic-version', '2023-06-01');
      x.setRequestHeader('content-type', 'application/json');
      x.setRequestHeader('anthropic-dangerous-direct-browser-access', 'true');
      x.onreadystatechange = function () {
        if (x.readyState !== 4) return;
        if (x.status !== 200) { end('', 'HTTP ' + x.status, x.status === 0 || x.status === 429 || x.status >= 500); return; }
        var o = null, txt = '';
        try { o = JSON.parse(x.responseText); } catch (e) {}
        for (var i = 0; o && o.content && i < o.content.length; i++) if (o.content[i].type === 'text') txt += o.content[i].text;
        end(txt.replace(/[*_#`"]+/g, '').replace(/\s+/g, ' ').trim(), 'tomt svar', false);
      };
      x.ontimeout = function () { end('', 'tidsgränsen', true); };
      x.onerror = function () { end('', 'nätet', true); };
      x.send(JSON.stringify({model: pref('aiModel', AI_MODEL), max_tokens: 200,
        system: persona() + 'Rewrite the announcement you are given, which is in Swedish, as what you would say to Sir in English. '
          + 'Keep every fact, number, name and time exactly; add nothing else. Reply with the spoken text only.',
        messages: [{role: 'user', content: text}]}));
    } catch (e) { end('', e.message, false); }
  }

  /** Frågan till Claude; svaret sägs (r). Går det inte (nätet, nyckeln): fallback(). */
  function aiAsk(q, r, fallback, selma) {
    // Ett samtal per agent: frågor inom fem minuter hör ihop. SELMA har egen historik (talkS) och egen systemtext.
    function list() { return selma ? talkS : talk; }
    function setList(l, at) { if (selma) { talkS = l; if (at) talkSAt = at; } else { talk = l; if (at) talkAt = at; } }
    if (Date.now() - (selma ? talkSAt : talkAt) > 5 * 60000) setList([]);
    var mine = {role: 'user', content: q};
    list().push(mine);
    if (list().length > 8) setList(list().slice(list().length - 8));
    function drop() { var l = list(), k = l.indexOf(mine); if (k >= 0) l.splice(k, 1); }   // bara den här frågan
    var x = new XMLHttpRequest(), over = false, my = thinking(x), body = list().slice();
    function end(text, err) {
      if (over) return;
      over = true;
      asker = '';
      thought(x);
      if (my !== gen) { drop(); settle(); return; }   // avbrutet (tyst/stopp) medan Claude tänkte: svaret sägs inte
      settle();
      if (err || !text) {
        drop();
        lastError = err || 'Claude svarade inte';
        if (/401|403/.test(String(err))) { r('Claude-nyckeln godtogs inte. Skicka den igen från mobilen.'); return; }
        fallback();
        return;
      }
      var l = list(), k = l.indexOf(mine);
      l.splice(k >= 0 ? k + 1 : l.length, 0, {role: 'assistant', content: text});
      setList(l, Date.now());
      r(text, selma ? 'sv' : lang());
    }
    try {
      x.open('POST', 'https://api.anthropic.com/v1/messages', true);
      x.timeout = 20000;
      x.setRequestHeader('x-api-key', claudeKey());
      x.setRequestHeader('anthropic-version', '2023-06-01');
      x.setRequestHeader('content-type', 'application/json');
      x.setRequestHeader('anthropic-dangerous-direct-browser-access', 'true');
      x.onreadystatechange = function () {
        if (x.readyState !== 4) return;
        if (x.status !== 200) { end('', 'HTTP ' + x.status); return; }
        var o = null, txt = '';
        try { o = JSON.parse(x.responseText); } catch (e) {}
        for (var i = 0; o && o.content && i < o.content.length; i++) if (o.content[i].type === 'text') txt += o.content[i].text;
        end(txt.replace(/[*_#`]+/g, '').replace(/\s+/g, ' ').trim());
      };
      x.ontimeout = x.onerror = function () { end('', 'nätet'); };
      x.send(JSON.stringify({model: pref('aiModel', AI_MODEL), max_tokens: 300, system: selma ? selmaSystem() : aiSystem(), messages: body}));
    } catch (e) { end('', e.message); }
  }

  function openApp(what, r) {
    if (!window.TV || !TV.apps) return r('Jag kan inte öppna appar just nu.');
    TV.apps(function (list) {
      var best = null, w = what.toLowerCase();
      for (var i = 0; list && i < list.length; i++) {
        var t = String(list[i].title || '').toLowerCase();
        if (t === w) { best = list[i]; break; }
        if (!best && (t.indexOf(w) >= 0 || w.indexOf(t) >= 0)) best = list[i];
      }
      if (!best) { r('Jag hittar ingen app som heter ' + what + '.'); return; }
      r('Öppnar ' + best.title + '.');
      setTimeout(function () { TV.launch(best.id, null, function () {}); }, 900);
    });
  }

  /** Hemskärmen öppnar en app (home.js): en kort bekräftelse. */
  function opening(title) {
    if (pref('confirm', true) === false || !title) return;
    say('Öppnar ' + title + '.', {key: 'open-' + title, gap: 20000, prio: 1});
  }

  // MARK: - Bild: vågformen, ringarna, ljuset, texten och statusen

  var asker = '', askerAt = 0, tagName = null, root = null, canvas = null, g = null, cap = null, tag = null, glow = null, tagState = null, tagSay = null, lamps = null, lampNote = null;

  function build() {
    if (root) return;
    var stage = document.getElementById('stage') || document.body;
    root = el('div', '', stage);
    root.id = 'orti';
    glow = el('div', 'orti-glow', root);
    canvas = el('canvas', 'orti-wave', root);
    canvas.width = canvas.height = 720;
    g = canvas.getContext('2d');
    cap = el('div', 'orti-cap', root);
    tag = el('div', 'orti-tag', root);
    el('span', 'dot', tag);
    tagName = el('span', 'name', tag, NAME);
    tagState = el('span', 'state', tag);
    tagSay = el('span', 'say', tag);
    // Kontrollrum v5 (orti.css, body.v5): lägena som fyra lampor i rad; bara den som gäller lyser. Det som inte är ett
    // läge (AV, BEHÖVER APP, GENERERAR RÖST, FEL) står som text efter lamporna.
    lamps = el('span', 'lamps', tag);
    var ln = [['redo', 'Vila'], ['lyssnar', 'Lyssnar'], ['tanker', 'Tänker'], ['talar', 'Talar']];
    for (var li = 0; li < ln.length; li++) el('span', 'lamp ' + ln[li][0], lamps, ln[li][1]);
    lampNote = el('span', 'note', tag);
    render();
    // Skärmsläckarna har sin rubrik uppe i mitten: där flyttas statusen upp till höger (orti.css, #orti.saver).
    setInterval(function () {
      setClass(root, 'saver', !!document.querySelector('#hud.on, #saver.on, #ambient.on, #ortisaver.on'));
      setClass(root, 'hudsaver', !!document.querySelector('#hud.on'));
    }, 500);
  }

  /** O.R.T.I.:s eget läge (redo, tanker, genererar, talar, fel). Det som visas räknas fram i render(). */
  function setStatus(s) {
    status = s;
    render();
    if (s === 'fel') setTimeout(function () { if (status === 'fel') setStatus('redo'); }, 8000);
  }

  /** Det som visas: talet som faktiskt spelas går först (också med mobilens mikrofon öppen), sedan mikrofonen, sedan
   *  O.R.T.I.:s eget läge. Samma läge till kärnan (karna.js), mobilen och skärmsläckarna. */
  var SAY = {redo: 'i vila', lyssnar: 'lyssnar', tanker: 'tänker', genererar: 'tänker', talar: 'talar', fel: '– fel'};
  function render() {
    var s = status === 'talar' ? 'talar' : mic.on ? 'lyssnar' : status;
    if (window.OrtiKarna) OrtiKarna.status(on() ? s : 'av');
    if (window.Koppla && Koppla.tell) Koppla.tell({t: 'ostate', s: s});   // O.R.T.I. Connect: samma läge i mobilen
    // Skärmsläckarna O.R.T.I. och Neural (ortihud.js) visar samma läge.
    if (window.OrtiSaver && OrtiSaver.state) {
      try { OrtiSaver.state({redo: 'idle', lyssnar: 'listening', tanker: 'thinking', genererar: 'thinking', talar: 'speaking', fel: 'alert'}[s] || 'idle'); } catch (e) {}
    }
    if (!tag) return;
    var text = !on() ? 'AV' : !A && !sim && !fishReady(true) ? 'BEHÖVER APP 1.5' : s === 'talar' ? 'TALAR' : s === 'lyssnar' ? 'LYSSNAR'
      : s === 'tanker' ? 'TÄNKER' : s === 'genererar' ? 'GENERERAR RÖST' : s === 'fel' ? 'FEL' : 'REDO';
    tagState.textContent = '  ::  ' + text;
    tag.className = 'orti-tag ' + (on() ? s : 'av');
    // v5: meningen ("O.R.T.I. talar") och lamporna; genererar räknas som tänker (rösten skapas); fel och avstängt
    // tänder ingen lampa och står som text efter lamporna.
    // Vem som tänker: frågan som just kom (asker, högst 25 s, nollas när Claude svarat); annars det som sägs nu.
    var who = (current ? current.agent : (s === 'tanker' || s === 'genererar') && Date.now() - askerAt < 25000 ? asker : '') === 'selma' ? SELMA : NAME;
    if (tagName) tagName.textContent = who;
    tagSay.textContent = who + ' ' + (!on() ? '– rösten av' : SAY[s] || 'i vila');
    var lit = !on() ? '' : s === 'genererar' ? 'tanker' : s, kids = lamps.childNodes;
    for (var k = 0; k < kids.length; k++) kids[k].className = 'lamp ' + kids[k].className.split(' ')[1] + (kids[k].className.split(' ')[1] === lit ? ' on' : '');
    lampNote.textContent = text === 'TALAR' || text === 'LYSSNAR' || text === 'TÄNKER' || text === 'REDO' || text === 'AV' || text === 'FEL' ? '' : text;
  }

  var capTimer = 0;
  /** Texten på eller av; body.orti-said låter Kontrollrum v5 flytta undan det som står på samma rad (orti.css). */
  function capOn(yes) { setClass(cap, 'on', yes); setClass(document.body, 'orti-said', yes); }
  function caption(text) {
    if (!cap) return;
    clearTimeout(capTimer);
    cap.textContent = text;
    capOn(true);
  }

  /** Mitten att rita runt: klockan när den syns, annars skärmens mitt (skärmsläckaren). */
  function center() {
    var c = document.getElementById('clock'), s = document.getElementById('stage');
    var saver = document.querySelector('#hud.on, #saver.on, #ambient.on');
    if (c && s && c.offsetWidth && !saver) {
      var r = c.getBoundingClientRect(), q = s.getBoundingClientRect(), k = q.width / 1920;
      if (r.width) return [(r.left + r.width / 2 - q.left) / k, (r.top + r.height / 2 - q.top) / k];
    }
    return [960, 470];
  }

  /** Kontrollrum v5 syns och ritar (holo4.js): då står kärnan för hela bilden av rösten. */
  function v5live() { return /(^|\s)v5(\s|$)/.test(document.body.className) && window.Holo4 && Holo4.isRunning && Holo4.isRunning(); }

  var Visual = (function () {
    var env = [], t0 = 0, dur = 0, raf = 0, level = 0, rings = [], fade = 0;

    function start(e, d) {
      build();
      // O.R.T.I. Office: ljudvisualiseringen kan slås av (Office Control → Moduler); rösten hörs ändå.
      if (window.Office && Office.enabled && Office.enabled() && !Office.mod('viz')) { caption(current ? current.show || current.text : ''); return; }
      // Kärnan i v5 (karna.js) läser samma kurva i takt med uppspelningen: bara riktiga kurvor ur ljudet (inte en
      // reservkurva ur texten), och ingen egen bildloop här medan v5 ritar (holo4.js har den enda loopen).
      if (window.OrtiKarna) OrtiKarna.voiceEnv(e && e.length && !e.text ? e : null);
      if (v5live()) { caption(current ? current.show || current.text : ''); setClass(document.body, 'orti-talk', true); return; }
      env = e && e.length ? e : [0.6];
      t0 = Date.now();
      dur = d || env.length * 20;
      fade = 1;
      var c = center();
      canvas.style.left = (c[0] - 360) + 'px';
      canvas.style.top = (c[1] - 360) + 'px';
      glow.style.left = (c[0] - 300) + 'px';
      glow.style.top = (c[1] - 300) + 'px';
      cap.style.top = (c[1] + 262) + 'px';
      rings = document.querySelectorAll('.holo-ring, #hudbg canvas');
      setClass(document.body, 'orti-talk', true);
      if (!raf) raf = requestAnimationFrame(frame);
    }

    function stop() {
      if (window.OrtiKarna) OrtiKarna.voiceEnv(null);
      env = [];
      setClass(document.body, 'orti-talk', false);
      capTimer = setTimeout(function () { capOn(false); }, 2500);
    }

    var last = 0;
    function frame(now) {
      raf = 0;
      if (now - last < 32) { raf = requestAnimationFrame(frame); return; }   // 30 bilder/s räcker
      last = now;
      var t = Date.now() - t0, i = Math.floor(t / 20), a = env.length ? (env[Math.min(i, env.length - 1)] || 0) : 0;
      if (!env.length) fade = Math.max(0, fade - 0.08);
      level += (a - level) * 0.45;
      var lv = level * fade;
      g.clearRect(0, 0, 720, 720);
      // Vågformen: 96 staplar runt klockan; varje stapel läser kurvan lite bakåt, så att det rör sig som ljud.
      var n = 96, r0 = 236;
      g.lineCap = 'round';
      for (var k = 0; k < n; k++) {
        var back = env.length ? env[Math.max(0, Math.min(env.length - 1, i - (k % 12)))] || 0 : 0;
        var len = 4 + (0.35 * lv + 0.65 * back * fade) * (22 + 26 * Math.abs(Math.sin(k * 0.7 + t / 400)));
        var ang = (k / n) * Math.PI * 2 - Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang);
        g.strokeStyle = 'rgba(236, 246, 251, ' + (0.35 + 0.65 * lv).toFixed(2) + ')';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(360 + ca * r0, 360 + sa * r0);
        g.lineTo(360 + ca * (r0 + len), 360 + sa * (r0 + len));
        g.stroke();
      }
      // Ringen som pulserar med rösten.
      g.beginPath();
      g.arc(360, 360, r0 - 12, 0, Math.PI * 2);
      g.lineWidth = 1.5 + 5 * lv;
      g.strokeStyle = 'rgba(172, 208, 225, ' + (0.2 + 0.6 * lv).toFixed(2) + ')';
      g.stroke();
      glow.style.opacity = (0.15 + 0.6 * lv).toFixed(2);
      if (window.OrtiSaver && OrtiSaver.level) OrtiSaver.level(lv);   // reaktorn och hjärnan pulserar med rösten
      if (window.Holo4 && Holo4.level) Holo4.level(lv);              // Kontrollrum v5: atomen i mitten pulserar med rösten
      for (var j = 0; j < rings.length; j++) rings[j].style.opacity = env.length ? (0.65 + 0.35 * lv).toFixed(2) : '';
      if (env.length || fade > 0) raf = requestAnimationFrame(frame);
      else { g.clearRect(0, 0, 720, 720); glow.style.opacity = '0'; if (window.OrtiSaver && OrtiSaver.level) OrtiSaver.level(0); if (window.Holo4 && Holo4.level) Holo4.level(0); }
    }

    return {start: start, stop: stop};
  })();

  // MARK: - Röster (Hemskärm → Röst)

  var voiceList = null;
  function voices() {
    if (voiceList) return voiceList;
    if (!A || !A.ortiVoices) return [];
    try {
      var o = JSON.parse(A.ortiVoices());
      if (o.ready) {
        voiceList = (o.voices || []).filter(function (v) { return v.installed || v.network; });
        voiceList.sort(function (a, b) { return b.quality - a.quality; });
        return voiceList;
      }
    } catch (e) {}
    return [];
  }
  function voiceName(v) {
    // Googles namn, t.ex. sv-se-x-lfs-local / en-gb-x-gbd-network: kortare på skärmen.
    var m = /(sv-se|en-gb)-x-([a-z]+)-(local|network)/i.exec(v);
    return m ? 'Google ' + m[2].toUpperCase() + (m[3] === 'network' ? ' (nät)' : '') : v;
  }

  /** Raderna under Hemskärm (home.js lägger in dem). */
  function settingRows(cycle, openKoppla, openClaude, closeAll, openKey) {
    var rows = [], dim = !on();
    rows.push({label: NAME + ' röst', toggle: on(), step: function () { Prefs.set('orti.on', !on()); setStatus('redo'); if (!on()) stop(); }});
    var lg = lang();
    rows.push({label: 'Språk', value: lg === 'en' ? 'English (Jarvis-stil)' : 'Svenska', dim: dim,
      step: function (d) { cycle('orti.lang', ['en', 'sv'], lg, d); talk = []; talkS = []; }});
    fishRows(rows, cycle, openKey, dim);
    var eng = engine();
    rows.push({label: 'Röstmotor', value: eng === 'azure' ? 'Azure' : 'Android', dim: dim,
      step: function (d) { if (!azureKey()) { if (window.FreeMyTV && FreeMyTV.toast) FreeMyTV.toast('Lägg in Azure-nyckeln från mobilen först.'); return; } cycle('orti.engine', ['android', 'azure'], eng, d); }});
    if (eng === 'azure') {
      var av = pref('azureVoice', AZURE_VOICES[0][0]), names = AZURE_VOICES.map(function (x) { return x[0]; });
      rows.push({label: 'Röst', value: (AZURE_VOICES[names.indexOf(av)] || AZURE_VOICES[0])[1], dim: dim, step: function (d) { cycle('orti.azureVoice', names, av, d); }});
    } else {
      var vk = lg === 'en' ? 'voiceEn' : 'voice', pre = lg === 'en' ? 'en' : 'sv';
      var list = voices().filter(function (x) { return String(x.locale || '').toLowerCase().indexOf(pre) === 0; });
      var cur = pref(vk, ''), ids = [''].concat(list.map(function (x) { return x.name; }));
      rows.push({label: 'Röst', value: cur ? voiceName(cur) : lg === 'en' ? 'Standard (brittisk man)' : 'Standard (svenska)', dim: dim,
        step: function (d) { cycle('orti.' + vk, ids, cur, d); }});
    }
    var rate = +pref('rate', 0.95), rates = [0.85, 0.9, 0.95, 1, 1.08];
    rows.push({label: 'Talhastighet', value: Math.round(rate * 100) + ' %', dim: dim, step: function (d) { cycle('orti.rate', rates, rate, d); }});
    var vol = +pref('volume', 0.9), vols = [0.4, 0.55, 0.7, 0.8, 0.9, 1];
    rows.push({label: 'Röstvolym', value: Math.round(vol * 100) + ' %', dim: dim, step: function (d) { cycle('orti.volume', vols, vol, d); }});
    rows.push({label: 'Testa rösten', value: '›', dim: dim, step: function (d) {
      if (d < 0) return;
      var h = new Date().getHours();
      stop();
      // Testet provar alltid Fish (när den är vald), också strax efter ett fel.
      if (lang() === 'en') say((h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ', Sir. ' + NAME + ' at your service. All systems are operational, which is more than can be said for the coffee machine.', {prio: 9, lang: 'en', test: true});
      else say(greetingWord(h) + ', ' + name() + '. Det här är ' + NAME + '. Alla system fungerar.', {prio: 9, test: true});
    }});
    // Kärnan i Kontrollrum v5 (karna.js): ingen rotation eller vågor, bara lugna ljussteg. Gäller också när TV:n själv
    // säger att animationer ska tas bort (prefers-reduced-motion).
    rows.push({label: 'Minskad rörelse (kärnan)', toggle: pref('calm', false) === true, step: function () { Prefs.set('orti.calm', pref('calm', false) !== true); }});
    var flag = function (label, k) {
      rows.push({label: label, toggle: pref(k, true) !== false, dim: dim, step: function () { Prefs.set('orti.' + k, pref(k, true) === false); }});
    };
    flag('Hälsningar', 'greet');
    flag('Matchpåminnelser', 'match');
    flag('Trafikmeddelanden', 'traffic');
    flag('Dagens kalender i hälsningen', 'calendar');
    flag('Påminnelse före möten', 'meeting');
    flag('Vädermeddelanden', 'weather');
    flag('Bekräftelser (appar)', 'confirm');
    flag('Tyst när media spelas', 'media');
    var q = quiet(), qn = {off: 'Av', '22-07': '22–07', '19-07': '19–07', '17-08': '17–08'};
    rows.push({label: 'Tysta timmar', value: qn[q], dim: dim, step: function (d) { cycle('orti.quiet', QUIET, q, d); }});
    rows.push({label: 'Ankomsthälsning (iPhone)', value: 'Visa länken ›', dim: dim,
      step: function (d) {
        if (d < 0) return;
        if (closeAll) closeAll();
        setTimeout(function () {
          build();
          caption('Ankomstlänk för Genvägar på iPhonen:  ' + arriveUrl().replace('https://', ''));
          clearTimeout(capTimer);
          capTimer = setTimeout(function () { capOn(false); }, 60000);
        }, 400);
      }});
    var ad = arriveDelay();
    rows.push({label: 'Hälsa efter', value: ad ? ad + ' min' : 'Direkt', dim: dim,
      step: function (d) { cycle('orti.arriveDelay', [0, 1, 2, 3, 5, 8], ad, d); }});
    rows.push({label: 'Testa ankomsthälsningen', value: '›', dim: dim,
      step: function (d) { if (d >= 0) { if (closeAll) closeAll(); setTimeout(function () { say(arriveLine(), {prio: 8}); }, 500); } }});
    var ck = claudeKey();
    rows.push({label: 'Fria svar (Claude)', toggle: aiOn(), dim: dim,
      step: function () {
        if (!claudeKey()) { if (openClaude) openClaude(); return; }
        Prefs.set('orti.ai', pref('ai', true) === false);
      }});
    rows.push({label: 'Claude-nyckel', value: ck ? '•••• ' + ck.slice(-4) : 'Inte angiven', opens: true, dim: dim,
      step: function (d) { if (d >= 0 && openClaude) openClaude(); }});
    // Röstloggen på TV:n (2026-12-04): de senaste replikerna (röst, språk, varför den bytte) och en kontroll av Claude
    // i textrutan under klockan i en minut. "Status" besvaras av Office (systemstatus), så loggen syns här.
    rows.push({label: 'Röstlogg och Claude-kontroll', value: 'Visa ›', dim: dim,
      step: function (d) {
        if (d < 0) return;
        if (closeAll) closeAll();
        setTimeout(function () {
          build();
          var head = 'Röst nu: ' + (fishReady(true) ? fishVoiceName() + ', reserv ' + (engine() === 'azure' ? 'Azure' : 'Googles röst') : (engine() === 'azure' ? 'Azure' : 'Googles röst')) + '.';
          function show(claude) {
            var lg = voiceLog(5);
            caption(head + '  Claude: ' + claude + '.  ' + (lg.length ? 'Senaste:  ' + lg.join('  ·  ') : 'Inga repliker loggade än.'));
            clearTimeout(capTimer);
            capTimer = setTimeout(function () { capOn(false); }, 60000);
          }
          if (!claudeKey()) { show('ingen nyckel'); return; }
          show('kontrollerar …');
          restyleOnce('Det här är ett test av rösten.', 12000, function (en, why) { show(en ? 'fungerar' : 'fungerar inte (' + claudeWhy(why) + ')'); });
        }, 400);
      }});
    var k = azureKey();
    rows.push({label: 'Azure-nyckel', value: k ? '•••• ' + k.slice(-4) : 'Från mobilen', dim: dim,
      step: function (d) { if (d >= 0 && openKoppla) openKoppla(); }});
    return rows;
  }

  /**
   * Fish Audio-raderna: leverantören, servern (adress och enhetsnyckel), röst-ID, modellen och reserven. Pro kostar
   * pengar: den väljs bara här, med två tryck, och byts aldrig till automatiskt (fish.js skickar 'free' annars).
   */
  var proArmed = 0;
  function fishRows(rows, cycle, openKey, dim) {
    var toast = function (t) { if (window.FreeMyTV && FreeMyTV.toast) FreeMyTV.toast(t); };
    var pv = provider(), ok = !!window.FishVoice && FishVoice.configured();
    rows.push({label: 'Röstleverantör', value: pv === 'fish' ? 'Fish Audio' + (ok ? '' : ' (inte inställd)') : 'Standard', dim: dim,
      step: function (d) {
        if (pv !== 'fish' && !ok) { if (openKey) openKey('fish'); else toast('Ange Fish-servern först.'); Prefs.set('orti.provider', 'fish'); return; }
        fishPause = 0;
        cycle('orti.provider', ['standard', 'fish'], pv, d);
      }});
    if (pv !== 'fish') return;
    var srv = String(pref('fishServer', '') || '');
    rows.push({label: 'Fish-server', value: ok ? srv.replace(/^https:\/\//, '').split('/')[0] : 'Inte angiven', opens: true, dim: dim, fishRow: 'fish',
      step: function (d) { if (d >= 0 && openKey) openKey('fish'); }});
    var vid = String(pref('fishVoice', '') || '');
    rows.push({label: 'Röst-ID (Fish)', value: vid ? vid.slice(0, 8) + '…' : 'Fish standardröst', opens: true, dim: dim, fishRow: 'fishvoice',
      step: function (d) { if (d >= 0 && openKey) openKey('fishvoice'); }});
    var pro = pref('fishModel', 'free') === 'pro' && pref('fishProOk', false) === true;
    rows.push({label: 'Modell', value: pro ? 'Pro (betald)' : 'Gratis (s2.1-pro-free)', dim: dim,
      step: function () {
        if (pro) { Prefs.set('orti.fishProOk', false); cycle('orti.fishModel', ['free', 'pro'], 'pro', 1); return; }
        if (Date.now() - proArmed > 6000) { proArmed = Date.now(); toast('Pro kostar pengar för varje tecken. Tryck igen inom 6 sekunder för att byta.'); return; }
        proArmed = 0;
        Prefs.set('orti.fishProOk', true);
        cycle('orti.fishModel', ['free', 'pro'], 'free', 1);
        toast('Pro är vald. Servern måste också tillåta Pro (ALLOW_PRO).');
      }});
    rows.push({label: 'Automatisk fallback', toggle: fishFallback(), dim: dim,
      step: function () { Prefs.set('orti.fishFallback', !fishFallback()); }});
  }

  /** En Azure-nyckel från mobilen: provas med en kort mening; sparas och blir röstmotor om Azure svarar. */
  function tryAzure(key, region, reply) {
    if (!A) { reply('Jobbappen behöver version 1.5.0 för rösten.', true); return; }
    var oldKey = azureKey(), oldEngine = pref('engine', 'android'), oldRegion = pref('azureRegion', 'swedencentral');
    Prefs.set('orti.azureKey', key);
    Prefs.set('orti.azureRegion', region || 'swedencentral');
    Prefs.set('orti.engine', 'azure');
    var id = 'test' + (++seq), timer = setTimeout(function () { finish('Azure svarade inte.'); }, 20000), over = false;
    function finish(err) {
      if (over) return;
      over = true;
      clearTimeout(timer);
      waiters[id] = null;
      if (err) {
        Prefs.set('orti.azureKey', oldKey); Prefs.set('orti.engine', oldEngine); Prefs.set('orti.azureRegion', oldRegion);
        reply(err, true);
      } else reply('Azure-nyckeln är sparad. ' + NAME + ' talar nu med rösten Mattias.', false);
    }
    waiters[id] = function (o) { if (o.ev === 'start') finish(''); else if (o.ev === 'error') finish(o.msg); };
    stop();
    queue.push({id: id, text: 'Azure-rösten är klar. Det här är ' + NAME + '.', prio: 9});
    pump();
  }
  var waiters = {};

  // MARK: - Start

  function init() {
    build();
    setStatus('redo');
    setInterval(tick, 30000);
    setTimeout(function () { voices(); tick(); }, 8000);
    setTimeout(woke, 12000);   // appen har startat: hälsningen när allt har laddats
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);

  return {
    say: function (text) { return say(text, {prio: 5}); },
    /** O.R.T.I. Office: ett automatiskt meddelande med typ (opt: kind, key, gap, prio); följer lägena och tysta tider. */
    notify: function (text, opt) {
      opt = opt || {};
      return say(text, {kind: opt.kind || 'system', key: opt.key, gap: opt.gap, prio: opt.prio || 3, auto: true});
    },
    /** O.R.T.I. Office (OK på en panel): läser upp kalendern ('agenda'), vädret ('weather') eller trafiken ('traffic'). */
    tell: function (what) {
      var t = what === 'agenda' ? calendarLine(0) : what === 'traffic' ? trafficLine() || 'Jag har ingen trafikinformation just nu.'
        : what === 'weather' ? weatherLine(false) : '';
      if (what === 'weather') t = t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Jag har inget väder just nu.';
      return t ? say(t, {prio: 5}) : false;
    },
    /** Millisekunder sedan nyckeln k sades senast (Infinity om aldrig). */
    since: since,
    /** Systemövervakningen (system.js): finns en röst, och när den senast lyckades och misslyckades. */
    health: function () { return {voice: !!A || fishReady(true), okAt: voiceOkAt, errAt: voiceErrAt}; },
    /** Visar en text under klockan en stund (ms), t.ex. en länk att skriva av. */
    showText: function (text, ms) {
      build();
      caption(text);
      clearTimeout(capTimer);
      capTimer = setTimeout(function () { capOn(false); }, ms || 60000);
    },
    /** Testa rösten (mobilen). */
    test: function () {
      var h = new Date().getHours();
      stop();
      if (lang() === 'en') return say((h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ', Sir. ' + NAME + ' at your service.', {prio: 9, lang: 'en', test: true});
      return say(greetingWord(h) + '. Det här är ' + NAME + '. Alla system fungerar.', {prio: 9, test: true});
    },
    ask: ask,
    /** Agenterna som svarar här (O.R.T.I. Connect visar valet): SELMA sedan 2026-12-15. */
    agents: ['orti', 'selma'],
    /** Mobilens mikrofon (koppla.js, {t:'omic', s:'on'|'lv'|'off', id, l:[0–99…], q:1}): LYSSNAR och nivån till kärnan. */
    micEvent: micEvent,
    /** O.R.T.I. Connect: läget just nu, och att ask kan svara tyst (mobilen läser upp). */
    status: function () { return status; }, quiet: true,
    opening: opening,
    stop: stop,
    tryAzure: tryAzure,
    settingRows: settingRows,
    isSpeaking: function () { return !!current; },
    /** Händelser från appen (OrtiVoice.java). */
    _native: function (o) { if (o && waiters[o.id]) waiters[o.id](o); fromNative(o); },
    /** För tester i en webbläsare: samma bild utan röst. */
    _sim: function (yes, delay) { sim = !!yes; simDelay = Math.max(0, +delay || 0); setStatus(status); },
    /** För tester: läget just nu och senaste felet. */
    voiceLog: function (n) { return voiceLog(n || 10); },
    _state: function () { return {status: status, current: current && {id: current.id, noFish: !!current.noFish, started: !!current.started, text: current.text, show: current.show || '', lang: current.lang}, queue: queue.length, lastError: lastError, fishPause: fishPause}; },
    /** För tester: ankomsten som om ntfy just levererat den (at: när), och länken. */
    _arrive: function (at) { pendingArrive = at || Date.now(); tryArrive(); return arriveUrl(); }
  };
})();
