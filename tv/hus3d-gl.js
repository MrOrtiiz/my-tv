/*
 * Huset i 3D med Three.js (2026-12-20): samma scen som tv/hus3d.js (golv, väggar, möbelns delar) men med riktigt ljus
 * och skuggor, en lampa per rum som tänds när Home Assistant säger att rummet har ljus, och kameran runt huset.
 * Three.js hämtas som ES-modul från jsDelivr (r170) av ett <script type="module">; en webbläsare utan moduler eller
 * WebGL får aldrig THREE, och då står canvas-vyn (tv/hus3d.js) kvar. Själva filen är ES5 som resten av tv/.
 *
 *   Hus3DGL.ladda(klar)            klar(true/false) när Three.js finns (eller inte går att få)
 *   Hus3DGL.skapa(sc)              en vy: {el, rita(vy), traff(x, y), storlek(w, h, dpr), nyckel}
 * Vyn byggs en gång och flyttas mellan panelens omritningar (en ny WebGL-kontext per omritning vore för dyrt).
 */
var Hus3DGL = (function () {
  'use strict';

  var URL3 = window.HUS3D_THREE_URL || 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
  var status = 0, vantar = [];   // 0 = inte försökt, 1 = laddar, 2 = klar, -1 = går inte

  function webgl() {
    try { var c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); } catch (e) { return false; }
  }
  function ladda(klar) {
    if (status === 2) return klar(true);
    if (status === -1) return klar(false);
    vantar.push(klar);
    if (status === 1) return;
    status = 1;
    function slut(ok) {
      status = ok ? 2 : -1;
      var v = vantar; vantar = [];
      for (var i = 0; i < v.length; i++) try { v[i](ok); } catch (e) {}
    }
    if (!webgl() || !('noModule' in document.createElement('script'))) return slut(false);
    if (window.THREE && window.THREE.WebGLRenderer) return slut(true);
    var vakt = setTimeout(function () { slut(false); }, 12000);
    window.addEventListener('hus3d-three', function () { clearTimeout(vakt); slut(!!(window.THREE && window.THREE.WebGLRenderer)); });
    var s = document.createElement('script');
    s.type = 'module';
    s.textContent = 'import * as T from ' + JSON.stringify(URL3) + '; window.THREE = T; window.dispatchEvent(new Event("hus3d-three"));';
    s.onerror = function () { clearTimeout(vakt); slut(false); };
    document.head.appendChild(s);
  }

  /** En låda med fyra hörn i planet (x, y) och höjd z0–z1 som trianglar: planets y blir Three:s z, höjden Three:s y. */
  function prisma(pos, nor, p, z0, z1) {
    function tri(a, b, c, n) {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      for (var i = 0; i < 3; i++) nor.push(n[0], n[1], n[2]);
    }
    var B = [], T = [], i, N = p.length;   // 4 hörn (lådor) eller fler (runda och rundade bord)
    for (i = 0; i < N; i++) { B.push([p[i][0], z0, p[i][1]]); T.push([p[i][0], z1, p[i][1]]); }
    // hörnen kan gå åt båda hållen: vänd så att normalerna pekar utåt
    var s = 0;
    for (i = 0; i < N; i++) { var q = p[i], r = p[(i + 1) % N]; s += q[0] * r[1] - r[0] * q[1]; }
    if (s < 0) { B.reverse(); T.reverse(); }
    for (i = 1; i < N - 1; i++) tri(T[0], T[i + 1], T[i], [0, 1, 0]);   // toppen som en solfjäder (formerna är konvexa)
    for (i = 0; i < N; i++) {
      var a = B[i], b = B[(i + 1) % N], c = T[(i + 1) % N], d = T[i];
      var nx = (b[2] - a[2]), nz = -(b[0] - a[0]), l = Math.sqrt(nx * nx + nz * nz) || 1;
      var n = [nx / l, 0, nz / l];
      tri(a, b, c, n); tri(a, c, d, n);
    }
  }

  function skapa(sc, st) {
    var THREE = window.THREE, i, j;
    st = st || {};
    var hk = st.vaggH ? st.vaggH / sc.VH : 1;   // stilens vägghöjd
    function farg(x) {   // '#rrggbb' eller 'rgba(r,g,b,a)' → [Color, opacitet]
      var m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(x || '');
      if (m) return [new THREE.Color(+m[1] / 255, +m[2] / 255, +m[3] / 255).convertSRGBToLinear(), m[4] ? +m[4] : 1];
      return [new THREE.Color(x || '#8A939C'), 1];
    }
    var el = document.createElement('div');
    el.className = 'hs-hus-gl';
    var renderer = new THREE.WebGLRenderer({antialias: true, alpha: true, powerPreference: 'low-power'});
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;   // scenen står still: skuggan räknas om bara när något ändras
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);
    var text = document.createElement('canvas');   // texterna ovanpå, som i canvas-vyn
    text.className = 'hs-hus-gltext';
    el.appendChild(text);

    var scene = new THREE.Scene();
    var cx = sc.c[0], cz = sc.c[1];
    scene.add(new THREE.HemisphereLight(0xdfe9f3, 0x2a3440, 1.6));
    var sol = new THREE.DirectionalLight(0xfff4e6, 1.7);
    sol.position.set(cx - 6, 14, cz - 8);
    sol.target.position.set(cx, 0, cz);
    sol.castShadow = true;
    sol.shadow.mapSize.set(1024, 1024);
    var R = sc.r + 1;
    sol.shadow.camera.left = -R; sol.shadow.camera.right = R; sol.shadow.camera.top = R; sol.shadow.camera.bottom = -R;
    sol.shadow.camera.near = 1; sol.shadow.camera.far = 40;
    sol.shadow.normalBias = 0.03; sol.shadow.intensity = 0.55;
    scene.add(sol); scene.add(sol.target);

    // Golven: en yta per rum (färgen och glöden ändras när ljuset tänds), och en lampa per rum (av tills rummet har ljus)
    var golv = {}, lampor = {}, golvLista = [];
    for (i = 0; i < sc.golv.length; i++) {
      var g = sc.golv[i], form = new THREE.Shape();
      for (j = 0; j < g.p.length; j++) { if (j) form.lineTo(g.p[j][0], -g.p[j][1]); else form.moveTo(g.p[j][0], -g.p[j][1]); }
      var geo = new THREE.ShapeGeometry(form);
      geo.rotateX(-Math.PI / 2);
      var mat = new THREE.MeshLambertMaterial({color: g.tomt ? farg(st.tomt || '#121A23')[0] : (g.liten ? 0x23415c : farg(st.golv || '#2a3846')[0])});
      var m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      m.userData.a = g.a;
      scene.add(m);
      golv[g.a] = m; golvLista.push(m);
      if (!g.liten && !g.tomt) {
        var c0 = Hus3D.centroid(g.plan), lp = new THREE.PointLight(0xffb45c, 0, 0, 2);
        lp.position.set(c0[0], 2.1, c0[1]);
        scene.add(lp);
        lampor[g.a] = lp;
      }
    }

    // Väggar och möbler: alla lådor i några få nät, ett per färg (få anrop till grafikkretsen)
    var perFarg = {};
    function lagg(farg, p, z0, z1) {
      var k = perFarg[farg] || (perFarg[farg] = {pos: [], nor: []});
      prisma(k.pos, k.nor, p, z0, z1);
    }
    var vg = sc.vaggar || sc.lador;
    for (i = 0; i < vg.length; i++) { var ld = vg[i]; lagg(ld.glas ? 'glas' : (st.vagg || ld.farg), ld.p, ld.z0 * hk, ld.z1 * hk); }
    for (i = 0; i < sc.mobler.length; i++) {
      var dl = Hus3D.delar(sc.mobler[i]);
      if (st.mobel === 'ingen') break;
      for (j = 0; j < dl.length; j++) lagg(st.mobel === 'mono' || st.mobel === 'kontur' ? (st.monoFarg || '#C9D1D9') : dl[j].farg, dl[j].p, dl[j].z0, dl[j].z1);
    }
    for (var fk in perFarg) {
      if (!perFarg.hasOwnProperty(fk)) continue;
      var bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(perFarg[fk].pos, 3));
      bg.setAttribute('normal', new THREE.Float32BufferAttribute(perFarg[fk].nor, 3));
      var glas = fk === 'glas';
      var gf = farg(glas ? (st.glas || 'rgba(143,203,239,0.45)') : fk), vaggF = fk === st.vagg;
      var mt = new THREE.MeshLambertMaterial(glas ? {color: gf[0], transparent: true, opacity: Math.min(0.7, gf[1]), depthWrite: false} :
        {color: gf[0], emissive: vaggF ? gf[0].clone().multiplyScalar(0.18) : 0x000000});
      var nat = new THREE.Mesh(bg, mt);
      nat.castShadow = !glas; nat.receiveShadow = !glas;
      scene.add(nat);
    }

    var kamera = new THREE.PerspectiveCamera(32, 1, 0.5, 120);
    var W = 640, H = 852, DPR = 1, raycaster = new THREE.Raycaster(), senast = null;

    var horn = [];   // golvens hörn, nere och i vägghöjd: för att huset ska fylla vyn
    for (i = 0; i < sc.golv.length; i++) for (j = 0; j < sc.golv[i].p.length; j++) {
      horn.push(new THREE.Vector3(sc.golv[i].p[j][0], 0, sc.golv[i].p[j][1]));
      horn.push(new THREE.Vector3(sc.golv[i].p[j][0], sc.VH, sc.golv[i].p[j][1]));
    }
    function stall(vy) {
      // samma vinklar som canvas-vyn: tilt från lodrätt, yaw runt mitten; avståndet prövas fram så att huset fyller vyn
      var t = vy.tilt, y = vy.yaw, avst = sc.r * 3, v = new THREE.Vector3(), mal = [cx, 0.3, cz];
      for (var it = 0; it < 4; it++) {
        kamera.position.set(mal[0] + Math.sin(y) * Math.sin(t) * avst, mal[1] + Math.cos(t) * avst, mal[2] + Math.cos(y) * Math.sin(t) * avst);
        kamera.up.set(0, 1, 0);
        kamera.lookAt(mal[0], mal[1], mal[2]);
        kamera.updateMatrixWorld();
        var x0 = 1, x1 = -1, y0 = 1, y1 = -1;
        for (var k = 0; k < horn.length; k++) {
          v.copy(horn[k]).project(kamera);
          x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
        }
        var ut = Math.max((x1 - x0) / 2, (y1 - y0) / 2) / 0.86;
        avst *= 0.25 + 0.75 * ut;
        if (it >= 2) {   // flytta målpunkten mot husets mitt i bild
          var mitt = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, 0.5).unproject(kamera).sub(kamera.position).normalize();
          var hit = kamera.position.clone().add(mitt.multiplyScalar((kamera.position.y - mal[1]) / -mitt.y));
          mal = [mal[0] + (hit.x - mal[0]) * 0.9, mal[1], mal[2] + (hit.z - mal[2]) * 0.9];
        }
      }
      kamera.position.set(mal[0] + Math.sin(y) * Math.sin(t) * avst, mal[1] + Math.cos(t) * avst, mal[2] + Math.cos(y) * Math.sin(t) * avst);
      kamera.lookAt(mal[0], mal[1], mal[2]);
    }
    function storlek(w, h, dpr) {
      W = w; H = h; DPR = Math.min(1.5, dpr || 1);
      renderer.setPixelRatio(DPR);
      renderer.setSize(W, H, false);
      renderer.domElement.style.width = text.style.width = '100%';
      renderer.domElement.style.height = text.style.height = '100%';
      text.width = Math.round(W * dpr); text.height = Math.round(H * dpr);
      kamera.aspect = W / H;
      kamera.updateProjectionMatrix();
    }
    function rita(vy) {
      senast = vy;
      for (var a in golv) {
        if (!golv.hasOwnProperty(a) || !a) continue;
        var l = (vy.ljus && vy.ljus[a]) || 0, fg = vy.farg && vy.farg[a], mt = golv[a].material;
        if (fg) {   // rummets färg: dämpad när det är släckt, full när ljuset är tänt
          mt.color.set(fg);
          if (!l) mt.color.multiplyScalar(0.14);
          mt.emissive.set(fg).multiplyScalar(l ? 0.25 + 0.2 * l : (vy.val === a ? 0.15 : 0));
        } else {
          mt.color.setHex(l ? 0x6b5233 : 0x2a3846);
          mt.emissive.setHex(l ? 0x3a2208 : (vy.val === a ? 0x14324a : 0x000000));
        }
        if (lampor[a]) lampor[a].intensity = l ? 6 + 10 * l : 0;
      }
      stall(vy);
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, kamera);
      var c = text.getContext('2d'), px = text.width / 640, v = new THREE.Vector3();
      c.clearRect(0, 0, text.width, text.height);
      var P = function (x, y, z) {
        v.set(x, z, y).project(kamera);
        return [(v.x + 1) / 2 * text.width, (1 - v.y) / 2 * text.height, 0];
      };
      if (vy.namn) Hus3D.etiketter(c, sc, vy, P, px);
      Hus3D.lampor(c, sc, vy, P, px);
    }
    function traff(x, y) {   // x, y: CSS-bildpunkter i vyn
      var ndc = new THREE.Vector2(x / W * 2 - 1, -(y / H) * 2 + 1);
      raycaster.setFromCamera(ndc, kamera);
      var hit = raycaster.intersectObjects(golvLista, false);
      return hit.length ? hit[0].object.userData.a : '';
    }
    return {el: el, rita: rita, traff: traff, storlek: storlek, senast: function () { return senast; }};
  }

  return {ladda: ladda, skapa: skapa, status: function () { return status; }};
})();
