"use strict";
/* Dessine les jeux avec la puce graphique. La DLL du jeu écrit ses commandes dans un anneau de pages mémoire ;
   on retrouve ces pages par leur en-tête et on construit une scène. La scène est redessinée à chaque
   rafraîchissement de l'écran : le jardin suit le doigt même entre deux images du jeu, et les boutons ne bougent pas. */
const Gpu = (() => {
  const M = [0x43494c41, 0x3344335f, 0x4e415f38, 0x7e21554e], PAGES = 768, UTILE = 4064, N = PAGES * UTILE;
  let ecrans = 0, pages = null, R = 0, g = null, L = 640, H = 480, prog, tampon, tex = new Map(), blanc, images = 0, inconnus = new Set(), toile = null, u = {}, sale = true;
  /* vue du jardin : agrandissement z, décalage (ox, oy) en points du jeu, caméra voulue (ou null) */
  let carte = null, z = 1, ox = 0, oy = 0, voulue = null, dpr = 1, cote = 0, fe = 1, fex = 0, fey = 0, tout = false;      // cote : les fenêtres du jeu, prévues pour 640 de large, sont recentrées
  let scene = [], som = new Float32Array(1 << 18), ns = 0, boutons = [], fixes = [];                              // en construction
  let vue = { items: [], cam: [0, 0], boutons: [], fixes: [] };                                                  // dernière image complète
  function chercher() {
    const h = new Int32Array(Module.HEAPU8.buffer), t = new Uint32Array(PAGES); let n = 0;
    for (let p = 0; (p = h.indexOf(M[0], p)) >= 0; p++) if (h[p + 1] === M[1] && h[p + 2] === M[2] && h[p + 3] === M[3]) { const i = h[p + 4]; if (i >= 0 && i < PAGES && !t[i]) { t[i] = p * 4; n++; } }
    return n === PAGES ? t : null;
  }
  function lire(n) {                                       // n octets de l'anneau, à la suite
    const b = new Uint8Array(n), h = Module.HEAPU8; let o = 0;
    while (o < n) { const p = (R / UTILE) | 0, d = R % UTILE, k = Math.min(UTILE - d, n - o), a = pages[p] + 32 + d; b.set(h.subarray(a, a + k), o); o += k; R += k; if (R === N) R = 0; }
    return b;
  }
  const mots = n => new Uint32Array(lire(n * 4).buffer);
  const C16 = new Uint32Array(65536).map((_, c) => { const r = c >> 11, v = c >> 5 & 63, b = c & 31; return (0xff000000 | (r << 3 | r >> 2) << 16 | (v << 2 | v >> 4) << 8 | b << 3 | b >> 2) >>> 0; });   // 16 bits vers BGRA
  function debut(c) {
    toile = c; g = c.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, premultipliedAlpha: false, powerPreference: "high-performance" });
    const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
    prog = g.createProgram();
    g.attachShader(prog, sh(g.VERTEX_SHADER, "attribute vec2 p;attribute vec4 c;attribute vec2 t;uniform vec2 d;uniform vec4 w;varying vec4 k;varying vec2 v;void main(){vec2 q=p*w.z+w.xy;gl_Position=vec4(q.x/d.x*2.-1.,1.-q.y/d.y*2.,0.,1.);k=c.bgra;v=t;gl_PointSize=w.w;}"));
    g.attachShader(prog, sh(g.FRAGMENT_SHADER, "precision mediump float;uniform sampler2D s;uniform int m;varying vec4 k;varying vec2 v;void main(){vec4 x=texture2D(s,v).bgra;gl_FragColor=m==0?k:m==2?x:m==7?vec4(x.rgb,1.):m==3?k:x*k;}"));
    ["p", "c", "t"].forEach((n, i) => g.bindAttribLocation(prog, i, n)); g.linkProgram(prog); g.useProgram(prog);
    for (const n of ["d", "s", "m", "w"]) u[n] = g.getUniformLocation(prog, n);
    tampon = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, tampon); g.pixelStorei(g.UNPACK_ALIGNMENT, 4);
    blanc = g.createTexture(); g.bindTexture(g.TEXTURE_2D, blanc); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); regler(false, false);
    tailler();
  }
  /* la toile a la vraie résolution de l'écran : rien n'est agrandi après coup */
  function tailler() { const w = Math.round(L * dpr), h = Math.round(H * dpr); if (toile.width !== w || toile.height !== h) { toile.width = w; toile.height = h; } sale = true; }
  function resolution(v) { v = Math.max(1, Math.min(4, v)); if (Math.abs(v - dpr) > .01) { dpr = v; if (toile) tailler(); } }
  function regler(lin, rep) { const f = lin ? g.LINEAR : g.NEAREST, w = rep ? g.REPEAT : g.CLAMP_TO_EDGE; for (const [k, v] of [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, w], [g.TEXTURE_WRAP_T, w]]) g.texParameteri(g.TEXTURE_2D, k, v); }

  /* ---------- construction de la scène ---------- */
  const place = n => { if (ns + n > som.length) { const a = new Float32Array(som.length * 2); a.set(som); som = a; } };
  function rects(id, m, r) {                               // copies simples d'Alice 1 : beaucoup de rectangles d'une même image
    const t = tex.get(id); if (!t) return; place(r.length * 4); let it = null;
    for (let i = 0; i < r.length; i += 6) {
      const f = r[i + 5], fixe = f & 0x4000 ? 2 : f & 0x2000 ? 1 : 0, h = f & 0x1fff, x = r[i], y = r[i + 1], X = x + r[i + 4], Y = y + h, a = r[i + 2] / t.w, b = r[i + 3] / t.h, A = (r[i + 2] + r[i + 4]) / t.w, B = (r[i + 3] + h) / t.h;
      if (fixe) (fixe === 2 ? boutons : fixes).push(x, y, X, Y);
      if (!it || it.fixe !== fixe) { const d = scene[scene.length - 1]; if (d && d.c === 8 && d.id === id && d.m === m && d.fixe === fixe && d.t === t) it = d; else scene.push(it = { c: 8, id, t, m, fixe, o: ns, n: 0 }); }
      som[ns] = x; som[ns + 1] = y; som[ns + 2] = a; som[ns + 3] = b; som[ns + 4] = X; som[ns + 5] = y; som[ns + 6] = A; som[ns + 7] = b; som[ns + 8] = x; som[ns + 9] = Y; som[ns + 10] = a; som[ns + 11] = B;
      som[ns + 12] = X; som[ns + 13] = y; som[ns + 14] = A; som[ns + 15] = b; som[ns + 16] = X; som[ns + 17] = Y; som[ns + 18] = A; som[ns + 19] = B; som[ns + 20] = x; som[ns + 21] = Y; som[ns + 22] = a; som[ns + 23] = B;
      ns += 24; it.n += 6;
    }
  }
  function polygone(v, b) {                                // dessins d'Alice 2, sommets Direct3D
    if (!(v[3] & 4)) { inconnus.add("fvf " + v[3].toString(16)); return; }
    const f = new Float32Array(b.buffer, 0, b.length >> 2), at = v[8], fixe = at & 0x10000 ? 2 : at & 0x20000 ? 1 : 0; place(f.length);
    if (at & 0x30000) { let x = 1e9, y = 1e9, X = -1e9, Y = -1e9; for (let i = 0; i < v[1]; i++) { const k = i * v[2] / 4; x = Math.min(x, f[k]); X = Math.max(X, f[k]); y = Math.min(y, f[k + 1]); Y = Math.max(Y, f[k + 1]); } (fixe === 2 ? boutons : fixes).push(x, y, X, Y); }
    let rep = false; if (v[3] & 0xf00) { const a = 4 + (v[3] & 0x40 ? 1 : 0), p = v[2] / 4; for (let i = 0; i < v[1] && !rep; i++) { const x = f[i * p + a], y = f[i * p + a + 1]; rep = x < -.01 || y < -.01 || x > 1.01 || y > 1.01; } }
    som.set(f, ns); scene.push({ c: 4, v, rep, t: tex.get(v[4]), fixe, o: ns, n: v[1] }); ns += f.length;
  }
  /* texture de passage d'Alice 1 (texte, silhouettes) : une copie par usage, sinon elle changerait sous la scène */
  let passage = [];
  function dormir() {
    const v = vue; vue = { items: scene, som: som.subarray(0, ns), cam: v.cam, boutons, fixes, passage }; for (const t of v.passage || []) g.deleteTexture(t.t);
    scene = []; ns = 0; som = new Float32Array(som.length); boutons = []; fixes = []; passage = []; images++; sale = true; charge = false;
  }

  /* ---------- dessin ---------- */
  let charge = false, mel = null; const MEL = () => [0, g.ZERO, g.ONE, g.SRC_COLOR, g.ONE_MINUS_SRC_COLOR, g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.DST_ALPHA, g.ONE_MINUS_DST_ALPHA, g.DST_COLOR, g.ONE_MINUS_DST_COLOR, g.SRC_ALPHA_SATURATE];
  let av = "";
  function dessiner() {
    const dx = voulue ? Math.floor(vue.cam[0]) - voulue[0] : 0, dy = voulue ? Math.floor(vue.cam[1]) - voulue[1] : 0, cle = [z, ox, oy, dx, dy, fe, fex, fey, tout, cote].join();
    if (!sale && cle === av) return; av = cle; sale = false; const q = toile.width / L;
    if (!charge) { g.bufferData(g.ARRAY_BUFFER, vue.som || som, g.DYNAMIC_DRAW); charge = true; }
    g.disable(g.SCISSOR_TEST); g.viewport(0, 0, toile.width, toile.height); g.uniform2f(u.d, L, H); g.clearColor(.21, .36, .13, 1); g.clear(g.COLOR_BUFFER_BIT); g.enableVertexAttribArray(0);
    const hors = !tout && (ox > .5 || oy > .5 || ox < L * (1 - z) - .5 || oy < H * (1 - z) - .5);      // au-delà du terrain : vert uni
    let fx = null, fc = 0; const monde = [dx * z + ox, dy * z + oy, z]; let prem = true;
    for (const i of vue.items) {
      if (i.n === 0) continue;
      if (i.c === 5) { if (hors) continue; g.clearColor((i.k >> 16 & 255) / 255, (i.k >> 8 & 255) / 255, (i.k & 255) / 255, 1); g.clear(g.COLOR_BUFFER_BIT); continue; }
      if (i.c === 9) { g.enable(g.SCISSOR_TEST); g.scissor(((i.x + cote) * fe + fex) * q, (H - (i.y + i.h) * fe - fey) * q, Math.max(0, i.w * fe * q), Math.max(0, i.h * fe * q)); g.clearColor((i.k >> 16 & 255) / 255, (i.k >> 8 & 255) / 255, (i.k & 255) / 255, 1); g.clear(g.COLOR_BUFFER_BIT); g.disable(g.SCISSOR_TEST); continue; }
      if (fx !== i.fixe || i.c !== fc) { fx = i.fixe; fc = i.c; const w = tout || fx === 1 ? [cote * fe + fex, fey, fe] : fx ? [0, 0, 1] : monde, m = fc === 4 ? .5 * w[2] : 0; g.uniform4f(u.w, w[0] + m, w[1] + m, w[2], q); }   // Direct3D 8 décale d'un demi-point
      if (i.c === 8) {
        g.bindTexture(g.TEXTURE_2D, i.t.t); g.uniform1i(u.m, i.m ? 2 : 7); if (i.m) { g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); } else g.disable(g.BLEND);
        g.vertexAttribPointer(0, 2, g.FLOAT, false, 16, i.o * 4); g.disableVertexAttribArray(1); g.vertexAttrib4f(1, 1, 1, 1, 1); g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 2, g.FLOAT, false, 16, i.o * 4 + 8); g.drawArrays(g.TRIANGLES, 0, i.n); continue;
      }
      const [type, , pas, fvf, , mb, sb, db, at, cop, , mag, adr] = i.v, t = i.t; g.bindTexture(g.TEXTURE_2D, t ? t.t : blanc);
      if (t) { const w = adr === 1 && t.p2 && i.rep, e = (mag === 2) + "/" + w; if (t.e !== e) { t.e = e; regler(mag === 2, w); } }
      g.uniform1i(u.m, !t || cop === 1 ? 0 : cop === 2 ? 2 : cop === 3 ? 3 : 4); if (mb) { g.enable(g.BLEND); mel = mel || MEL(); g.blendFunc(mel[sb] ?? g.ONE, mel[db] ?? g.ZERO); } else g.disable(g.BLEND);
      const o = i.o * 4; let k = 16; g.vertexAttribPointer(0, 2, g.FLOAT, false, pas, o);
      if (fvf & 0x40) { g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 4, g.UNSIGNED_BYTE, true, pas, o + k); k += 4; } else { g.disableVertexAttribArray(1); g.vertexAttrib4f(1, 1, 1, 1, 1); }
      if (fvf & 0xf00) { g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 2, g.FLOAT, false, pas, o + k); } else { g.disableVertexAttribArray(2); g.vertexAttrib2f(2, 0, 0); }
      const bas = at >>> 20; if (bas) { g.enable(g.SCISSOR_TEST); g.scissor(0, (H - bas) * q, toile.width, bas * q); }
      g.drawArrays([0, g.POINTS, g.LINES, g.LINE_STRIP, g.TRIANGLES, g.TRIANGLE_STRIP, g.TRIANGLE_FAN][type], 0, i.n); if (bas) g.disable(g.SCISSOR_TEST);
    }
  }

  /* ---------- lecture des commandes ---------- */
  function creer(w, h) { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); regler(false, false); return { t, w, h, e: "", p2: !(w & (w - 1)) && !(h & (h - 1)) }; }
  function verser(id, x, y, w, h, b) {
    let t = tex.get(id); if (!t) return;
    if (id === 1) { t = { ...creer(w, h), passe: [x, y] }; passage.push(t); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, b); tex.set(1, t); return; }
    g.bindTexture(g.TEXTURE_2D, t.t); g.texSubImage2D(g.TEXTURE_2D, 0, x, y, w, h, g.RGBA, g.UNSIGNED_BYTE, b); sale = true;
  }
  function vider() {
    if (!window.Module || !Module.HEAPU8 || (!pages && !(pages = chercher()))) return; const W = new DataView(Module.HEAPU8.buffer).getUint32(pages[0] + 24, true);
    if (R === W) return;
    while (R !== W) {
      const [c] = mots(1);
      if (c === 1) { const [id, w, h] = mots(4); tex.set(id, id === 1 ? { w, h } : creer(w, h)); }
      else if (c === 2) { const [id, x, y, w, h, n] = mots(6); verser(id, x, y, w, h, lire(n)); }
      else if (c === 3) { const [id] = mots(1), t = tex.get(id); if (t) { g.deleteTexture(t.t); tex.delete(id); for (const s of [scene, vue.items]) for (const i of s) if (i.t === t) i.n = 0; } }
      else if (c === 4) { const v = mots(14); polygone(v, lire(v[13])); }
      else if (c === 5) { const [k] = mots(1); scene.push({ c: 5, k }); }
      else if (c === 6) { const v = mots(3); dormir(); const f = new Float32Array(v.buffer); vue.cam = [f[1], f[2]]; if (rendu) rendu(vue.cam); }
      else if (c === 8) { const [id, m, n] = mots(3), r = new Int16Array(lire(n * 12).buffer), t = tex.get(id); if (t && t.passe) for (let i = 0; i < r.length; i += 6) { r[i + 2] -= t.passe[0]; r[i + 3] -= t.passe[1]; } rects(id, m, r); }
      else if (c === 9) { const [k, x, y, w, h] = mots(5); scene.push({ c: 9, k, x: x | 0, y: y | 0, w: w | 0, h: h | 0 }); fixes.push(x | 0, y | 0, (x | 0) + (w | 0), (y | 0) + (h | 0)); }
      else if (c === 10) { const [id, x, y, w, h, cle, n] = mots(7), q = new Uint16Array(lire(n).buffer), b = new Uint32Array(w * h); for (let i = 0; i < b.length; i++) { const p = q[i]; if (p !== cle) b[i] = C16[p]; } verser(id, x, y, w, h, new Uint8Array(b.buffer)); }
      else if (c === 7) { const [a, b] = mots(2); L = a; H = b; tailler(); }
      else { inconnus.add("commande " + c); R = W; break; }
    }
    new DataView(Module.HEAPU8.buffer).setUint32(pages[0] + 20, R, true);
  }
  let rendu = null, avant = null;
  function demarrer(c) {
    debut(c); setInterval(vider, 4);
    const r = () => { requestAnimationFrame(r); vider(); if (avant) avant(); dessiner(); if (pages) new DataView(Module.HEAPU8.buffer).setUint32(pages[2] + 24, ++ecrans, true); }; requestAnimationFrame(r);
  }
  const dans = (l, x, y, m) => { for (let i = 0; i < l.length; i += 4) if (x >= l[i] - m && y >= l[i + 1] - m && x < l[i + 2] + m && y < l[i + 3] + m) return true; return false; };
  return {
    demarrer, vider, resolution, surBouton: (x, y, m = 5) => dans(vue.boutons, x, y, m), versFixe(x, y) { if (dans(vue.boutons, x, y, 2)) return [x, y]; const a = (x - fex) / fe - cote, b = (y - fey) / fe; return dans(vue.fixes, a, b, 2) ? [a, b] : null; },
    fenetre(f, x, y, t) { fe = f; fex = x; fey = y; tout = t; },
    /* contour de la fenêtre du jeu ouverte par-dessus le jardin (marché, bilan...), ou null */
    get ouverte() { const l = vue.fixes; let x = 1e9, y = 1e9, X = -1e9, Y = -1e9; for (let i = 0; i < l.length; i += 4) { if (l[i + 3] < 34) continue; x = Math.min(x, l[i]); y = Math.min(y, l[i + 1]); X = Math.max(X, l[i + 2]); Y = Math.max(Y, l[i + 3]); } return X - x >= 180 && Y - y >= 130 ? [x, y, X, Y] : null; },
    centrer(v) { if (v !== cote) { cote = v; sale = true; } },
    monde(a, b, c, d) { z = a; ox = b; oy = c; carte = d; }, camera(c) { voulue = c; }, set avant(f) { avant = f; }, set rendu(f) { rendu = f; },
    get camVue() { return vue.cam; }, get images() { return images; }, get boutons() { return vue.boutons; }, get fixes() { return vue.fixes; }, liste: () => vue.items.map(i => [i.c, i.fixe, i.n, i.v && i.v[8].toString(16)]), get infos() { return { pages: !!pages, R, images, tex: tex.size, inconnus: [...inconnus], err: g && g.getError(), items: vue.items.length }; },
  };
})();
