/**
 * Koppla en ny enhet till O.R.T.I.-valvet (2026-12-10): index.html, mobil.html och valvet.html, efter valv.js.
 *
 * - En inloggad enhet: ValvKoppla.visa() visar en QR-kod och en kod på 10 tecken (gäller i 10 minuter).
 * - Den nya enheten: skannar QR-koden (öppnar My TV med ?koppla=<kod>) eller skriver koden (ValvKoppla.anslut()).
 *   Appen på hemskärmen i iPhone har en egen lagring, skild från Safari: där skrivs koden i appen.
 * - En enhet som inte är kopplad får frågan när My TV öppnas (inte på valvet.html), högst var tredje dag om man
 *   väljer Inte nu. Allt synkas sedan som vanligt (valv.js: när sidan öppnas, när den kommer tillbaka, var 3:e minut).
 *
 * Valvet ser bara chiffertext; koden ger aldrig huvudfrasen, bara valvets nyckel (som den inloggade enheten redan har).
 */
var ValvKoppla = (function () {
  'use strict';
  var QRLIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
  var ASK = 'webb.valv.fraga', ASK_AGAIN = 3 * 86400000;
  var LS = window.localStorage;
  function read(k, d) { try { var v = JSON.parse(LS.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function pretty(code) { return code.slice(0, 5) + '-' + code.slice(5); }

  // MARK: - Fönstret

  var CSS = '' +
    '.vk-bg{position:fixed;inset:0;z-index:2147483000;background:rgba(2,6,13,.72);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);' +
    'display:flex;align-items:center;justify-content:center;padding:20px;font:15px/1.4 -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif;color:#E8F2F8}' +
    '.vk{width:min(400px,100%);max-height:100%;overflow:auto;background:#0D1824;border:1px solid rgba(172,208,225,.18);border-radius:22px;padding:22px;' +
    'box-shadow:0 24px 60px rgba(0,0,0,.55);text-align:center}' +
    '.vk h2{margin:0 0 6px;font-size:20px;font-weight:650;letter-spacing:-.01em}' +
    '.vk p{margin:0 0 12px;color:#9DB2C2;font-size:14px}' +
    '.vk .vk-qr{display:inline-block;background:#fff;border-radius:14px;padding:10px;margin:6px 0 12px;line-height:0}' +
    '.vk .vk-qr img,.vk .vk-qr svg{width:200px;height:200px;image-rendering:pixelated}' +
    '.vk .vk-code{font:600 28px/1.1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;margin:4px 0 6px;user-select:all;-webkit-user-select:all}' +
    '.vk .vk-code::after{content:attr(data-k)}' +
    '.vk .vk-tid{font-size:13px;color:#7F96A8;margin-bottom:14px}' +
    '.vk input{width:100%;box-sizing:border-box;background:#06101A;border:1px solid rgba(172,208,225,.25);border-radius:12px;color:#fff;' +
    'font:600 22px ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.1em;text-align:center;padding:12px;margin:4px 0 12px;text-transform:uppercase}' +
    '.vk .vk-acts{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}' +
    '.vk button{appearance:none;border:0;border-radius:12px;padding:11px 18px;font:600 15px inherit;font-family:inherit;cursor:pointer;background:rgba(172,208,225,.12);color:#E8F2F8}' +
    '.vk button.vk-pri{background:#ACD0E1;color:#06101A}' +
    '.vk button:disabled{opacity:.5}' +
    '.vk .vk-msg{min-height:20px;margin:10px 0 0;font-size:14px;color:#9DB2C2}' +
    '.vk .vk-msg.err{color:#FF9D7A}.vk .vk-msg.ok{color:#8FE3B0}' +
    '.vk .vk-small{font-size:12.5px;color:#7F96A8;margin:14px 0 0}';
  function modal() {
    if (!document.getElementById('vk-css')) {
      var st = document.createElement('style'); st.id = 'vk-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    var bg = document.createElement('div'); bg.className = 'vk-bg';
    var box = document.createElement('div'); box.className = 'vk'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
    bg.appendChild(box);
    document.body.appendChild(bg);
    return {bg: bg, box: box, close: function () { if (bg.parentNode) bg.parentNode.removeChild(bg); }};
  }
  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function loadQr(done) {
    if (window.qrcode) { done(true); return; }
    var s = document.createElement('script');
    s.src = QRLIB;
    s.onload = s.onerror = function () { done(!!window.qrcode); };
    document.head.appendChild(s);
  }

  // MARK: - Inloggad enhet: visa en kod

  function visa() {
    if (!window.Valv || !Valv.on()) { anslut(); return; }
    var m = modal(), cur = null, timer = 0;
    el('h2', '', m.box, 'Koppla en ny enhet');
    el('p', '', m.box, 'Skanna med kameran på den nya enheten, eller öppna My TV där och skriv koden.');
    var qr = el('div', 'vk-qr', m.box); qr.hidden = true;
    // Koden visas med CSS (data-k), så att Apple-stilen (shared/apple.js), som skriver om text i versaler, inte rör den.
    var code = el('div', 'vk-code', m.box);
    var setCode = function (t) { code.setAttribute('data-k', t); };
    setCode('…');
    var tid = el('div', 'vk-tid', m.box, '');
    var acts = el('div', 'vk-acts', m.box);
    var ny = el('button', '', acts, 'Ny kod'); ny.hidden = true;
    var klar = el('button', 'vk-pri', acts, 'Klar');
    var msg = el('p', 'vk-msg', m.box, '');
    el('p', 'vk-small', m.box, 'Appen på hemskärmen i iPhone har en egen lagring: där skriver du koden i appen (Mer → O.R.T.I.-valvet → Har du en kod?). Koden ger tillgång till nycklarna, så visa den bara för dig själv.');
    function stop() { clearInterval(timer); if (cur) { cur.stop(); cur = null; } }
    function make() {
      stop();
      ny.hidden = true; setCode('…'); tid.textContent = ''; msg.textContent = ''; msg.className = 'vk-msg'; qr.hidden = true;
      Valv.pair.start().then(function (p) {
        cur = p;
        setCode(pretty(p.code));
        loadQr(function (ok) {
          if (!ok || cur !== p) return;
          var q = window.qrcode(0, 'M'); q.addData(p.link); q.make();
          qr.innerHTML = q.createSvgTag({cellSize: 4, margin: 0, scalable: true});
          qr.hidden = false;
        });
        var tick = function () {
          var left = Math.max(0, p.exp - Date.now()), mm = Math.floor(left / 60000), ss = Math.floor(left / 1000) % 60;
          tid.textContent = 'Gäller i ' + mm + ':' + ('0' + ss).slice(-2);
          if (!left) { stop(); setCode('Utgången'); qr.hidden = true; tid.textContent = ''; ny.hidden = false; }
        };
        tick(); timer = setInterval(tick, 1000);
      }).catch(function (e) { msg.textContent = 'Valvet: ' + e.message; msg.className = 'vk-msg err'; ny.hidden = false; setCode('–'); });
    }
    ny.onclick = make;
    klar.onclick = function () { stop(); m.close(); };
    m.bg.addEventListener('click', function (e) { if (e.target === m.bg) { stop(); m.close(); } });
    make();
  }

  // MARK: - Ny enhet: skriv koden

  function after(st, msg, close) {
    if (!st.ok) throw new Error(st.error || 'synken misslyckades');
    msg.textContent = 'Klart! Den här enheten är kopplad, och allt hämtas från valvet.'; msg.className = 'vk-msg ok';
    setTimeout(function () { close(); location.reload(); }, 1600);
  }

  /** opts: {welcome: true} (frågan när My TV öppnas), {code: '…'} (från QR-länken), {phrase: fn} (logga in med frasen). */
  function anslut(opts) {
    opts = opts || {};
    var m = modal();
    el('h2', '', m.box, opts.welcome ? 'Koppla den här enheten till O.R.T.I.' : 'Koppla med en kod');
    el('p', '', m.box, opts.welcome
      ? 'Då synkas alla nycklar, länkar och lösenord i My TV hit. Öppna My TV på en enhet som redan är kopplad: Mer → O.R.T.I.-valvet → Koppla en ny enhet, och skriv koden här.'
      : 'På en enhet som redan är kopplad: Mer → O.R.T.I.-valvet → Koppla en ny enhet.');
    var inp = el('input', '', m.box);
    inp.placeholder = 'ABCDE-FGHJK'; inp.autocomplete = 'one-time-code'; inp.autocapitalize = 'characters'; inp.spellcheck = false;
    inp.maxLength = 13;
    if (opts.code) inp.value = pretty(Valv.pair.norm(opts.code));
    var acts = el('div', 'vk-acts', m.box);
    var later = el('button', '', acts, opts.welcome ? 'Inte nu' : 'Avbryt');
    var go = el('button', 'vk-pri', acts, 'Koppla');
    var msg = el('p', 'vk-msg', m.box, '');
    if (opts.phrase) {
      var ph = el('button', '', null, 'Logga in med huvudfrasen i stället');
      ph.style.cssText = 'background:none;color:#ACD0E1;font-weight:500;padding:6px;margin-top:10px';
      m.box.appendChild(ph);
      ph.onclick = function () { m.close(); opts.phrase(); };
    }
    inp.addEventListener('input', function () {
      var n = Valv.pair.norm(inp.value);
      var v = n.length > 5 ? pretty(n) : n;
      if (v !== inp.value) inp.value = v;
    });
    function run() {
      go.disabled = true; msg.textContent = 'Kopplar…'; msg.className = 'vk-msg';
      Valv.pair.join(inp.value, opts.valv).then(function (st) { after(st, msg, m.close); }).catch(function (e) {
        go.disabled = false; msg.textContent = e.message.charAt(0).toUpperCase() + e.message.slice(1) + '.'; msg.className = 'vk-msg err';
      });
    }
    go.onclick = run;
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') run(); });
    later.onclick = function () { if (opts.welcome) write(ASK, Date.now()); m.close(); };
    if (opts.code) run(); else setTimeout(function () { inp.focus(); }, 50);
  }

  // MARK: - När My TV öppnas

  function start() {
    if (!window.Valv) return;
    var u = new URL(location.href), code = u.searchParams.get('koppla'), valv = u.searchParams.get('valv');
    if (code) {
      u.searchParams.delete('koppla'); u.searchParams.delete('valv');
      try { history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); } catch (e) {}
      if (!Valv.on()) { anslut({code: code, valv: valv || ''}); return; }
    }
    if (Valv.on() || /valvet\.html$/.test(location.pathname)) return;
    if (Date.now() - (read(ASK, 0) || 0) < ASK_AGAIN) return;
    // Första gången väntar frågan tills introt är klart.
    var tries = 0;
    (function wait() {
      var seen = false; try { seen = !!LS.getItem('webb.intro.sett'); } catch (e) {}
      if (!seen && tries++ < 120) { setTimeout(wait, 1000); return; }
      if (!Valv.on()) anslut({welcome: true, phrase: window.ValvKopplaFras || null});
    })();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(start, 600); });
  else setTimeout(start, 600);

  return {visa: visa, anslut: anslut};
})();
