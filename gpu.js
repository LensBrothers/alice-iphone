"use strict";
/* Dessine Alice 2 avec la puce graphique. La d3d8.dll du jeu écrit ses commandes dans un anneau de pages
   mémoire ; on retrouve ces pages par leur en-tête, on lit les commandes et on les joue en WebGL. */
const Gpu = (() => {
  const M = [0x43494c41, 0x3344335f, 0x4e415f38, 0x7e21554e], PAGES = 768, UTILE = 4064, N = PAGES * UTILE;
  let ecrans = 0, pages = null, R = 0, g = null, L = 640, H = 480, prog, tampon, tex = new Map(), blanc, cible, images = 0, inconnus = new Set(), toile = null, u = {};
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
    toile = c; g = c.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
    const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(x)); return x; };
    prog = g.createProgram();
    g.attachShader(prog, sh(g.VERTEX_SHADER, "attribute vec2 p;attribute vec4 c;attribute vec2 t;uniform vec2 d;varying vec4 k;varying vec2 v;void main(){gl_Position=vec4((p.x+.5)/d.x*2.-1.,(p.y+.5)/d.y*2.-1.,0.,1.);k=c.bgra;v=t;gl_PointSize=1.;}"));
    g.attachShader(prog, sh(g.FRAGMENT_SHADER, "precision mediump float;uniform sampler2D s;uniform int m;varying vec4 k;varying vec2 v;void main(){vec4 x=texture2D(s,v).bgra;gl_FragColor=m==0?k:m==2?x:m==6?vec4(texture2D(s,v).rgb,1.):m==7?vec4(x.rgb,1.):m==3?k:x*k;}"));
    ["p", "c", "t"].forEach((n, i) => g.bindAttribLocation(prog, i, n)); g.linkProgram(prog); g.useProgram(prog);
    for (const n of ["d", "s", "m"]) u[n] = g.getUniformLocation(prog, n);
    tampon = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, tampon); g.pixelStorei(g.UNPACK_ALIGNMENT, 4);
    blanc = g.createTexture(); g.bindTexture(g.TEXTURE_2D, blanc); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    tailler();
  }
  /* l'image se construit dans une texture, puis s'affiche d'un coup : jamais d'image à moitié dessinée */
  function tailler() {
    toile.width = L; toile.height = H; cible = { t: g.createTexture(), f: g.createFramebuffer() };
    g.bindTexture(g.TEXTURE_2D, cible.t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, L, H, 0, g.RGBA, g.UNSIGNED_BYTE, null); regler(false, false);
    g.bindFramebuffer(g.FRAMEBUFFER, cible.f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, cible.t, 0); g.viewport(0, 0, L, H); g.uniform2f(u.d, L, H);
  }
  function regler(lin, rep) { const f = lin ? g.LINEAR : g.NEAREST, w = rep ? g.REPEAT : g.CLAMP_TO_EDGE; for (const [k, v] of [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, w], [g.TEXTURE_WRAP_T, w]]) g.texParameteri(g.TEXTURE_2D, k, v); }
  const MEL = () => [0, g.ZERO, g.ONE, g.SRC_COLOR, g.ONE_MINUS_SRC_COLOR, g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.DST_ALPHA, g.ONE_MINUS_DST_ALPHA, g.DST_COLOR, g.ONE_MINUS_DST_COLOR, g.SRC_ALPHA_SATURATE];
  let mel = null;
  function dessiner(v, b) {
    const [type, n, pas, fvf, id, mb, sb, db, at, cop, , mag, adr] = v;
    if (!(fvf & 4)) { inconnus.add("fvf " + fvf.toString(16)); return; }
    const t = tex.get(id); g.bindTexture(g.TEXTURE_2D, t ? t.t : blanc); if (t) { const e = (mag === 2) + "/" + (adr === 1 && t.p2); if (t.e !== e) { t.e = e; regler(mag === 2, adr === 1 && t.p2); } }
    g.uniform1i(u.m, !t || cop === 1 ? 0 : cop === 2 ? 2 : cop === 3 ? 3 : 4);
    if (mb) { g.enable(g.BLEND); mel = mel || MEL(); g.blendFunc(mel[sb] ?? g.ONE, mel[db] ?? g.ZERO); } else g.disable(g.BLEND);
    g.bufferData(g.ARRAY_BUFFER, b, g.STREAM_DRAW); let o = 16;
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, pas, 0);
    if (fvf & 0x40) { g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 4, g.UNSIGNED_BYTE, true, pas, o); o += 4; } else { g.disableVertexAttribArray(1); g.vertexAttrib4f(1, 1, 1, 1, 1); }
    if (fvf & 0xf00) { g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 2, g.FLOAT, false, pas, o); } else { g.disableVertexAttribArray(2); g.vertexAttrib2f(2, 0, 0); }
    if (at & 0x10000) { g.enable(g.SCISSOR_TEST); g.scissor(0, 0, L, at >>> 20); }
    g.drawArrays([0, g.POINTS, g.LINES, g.LINE_STRIP, g.TRIANGLES, g.TRIANGLE_STRIP, g.TRIANGLE_FAN][type], 0, n); if (at & 0x10000) g.disable(g.SCISSOR_TEST);
  }
  /* copies simples d'Alice 1 : beaucoup de rectangles d'une même image, dessinés d'un coup */
  const lot = new Float32Array(400 * 24); let encours = [], boutons = [];
  const surBouton = (x, y, m = 5) => { for (let i = 0; i < boutons.length; i += 4) if (x >= boutons[i] - m && y >= boutons[i + 1] - m && x < boutons[i + 2] + m && y < boutons[i + 3] + m) return true; return false; };
  function rects(id, m, r) {
    const t = tex.get(id); if (!t) return; let o = 0;
    for (let i = 0; i < r.length; i += 6) {
      if (r[i + 5] & 0x4000) { r[i + 5] &= 0x3fff; encours.push(r[i], r[i + 1], r[i] + r[i + 4], r[i + 1] + r[i + 5]); }
      const x = r[i] - .5, y = r[i + 1] - .5, X = x + r[i + 4], Y = y + r[i + 5], a = r[i + 2] / t.w, b = r[i + 3] / t.h, A = (r[i + 2] + r[i + 4]) / t.w, B = (r[i + 3] + r[i + 5]) / t.h;
      for (const v of [x, y, a, b, X, y, A, b, x, Y, a, B, X, y, A, b, X, Y, A, B, x, Y, a, B]) lot[o++] = v;
    }
    g.bindTexture(g.TEXTURE_2D, t.t); g.uniform1i(u.m, m ? 2 : 7); if (m) { g.enable(g.BLEND); g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA); } else g.disable(g.BLEND);
    g.bufferData(g.ARRAY_BUFFER, lot.subarray(0, o), g.STREAM_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 16, 0); g.disableVertexAttribArray(1); g.vertexAttrib4f(1, 1, 1, 1, 1); g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 2, g.FLOAT, false, 16, 8);
    g.drawArrays(g.TRIANGLES, 0, o / 4);
  }
  function montrer() {
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.disable(g.BLEND); g.bindTexture(g.TEXTURE_2D, cible.t); 
    const q = new Float32Array([-.5, H - .5, 0, 0, 0, 0, L - .5, H - .5, 0, 0, 1, 0, -.5, -.5, 0, 0, 0, 1, L - .5, -.5, 0, 0, 1, 1]);
    g.bufferData(g.ARRAY_BUFFER, q, g.STREAM_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 24, 0); g.disableVertexAttribArray(1); g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 2, g.FLOAT, false, 24, 16);
    g.uniform1i(u.m, 6); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.bindFramebuffer(g.FRAMEBUFFER, cible.f); images++;
  }
  function vider() {
    if (!window.Module || !Module.HEAPU8 || (!pages && !(pages = chercher()))) return; const m = new DataView(Module.HEAPU8.buffer), W = m.getUint32(pages[0] + 24, true);
    if (R === W) return;
    while (R !== W) {
      const [c] = mots(1);
      if (c === 1) { const [id, w, h] = mots(4), t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); regler(false, false); tex.set(id, { t, w, h, e: "", p2: !(w & (w - 1)) && !(h & (h - 1)) }); }
      else if (c === 2) { const [id, x, y, w, h, n] = mots(6), b = lire(n), t = tex.get(id); if (t) { g.bindTexture(g.TEXTURE_2D, t.t); g.texSubImage2D(g.TEXTURE_2D, 0, x, y, w, h, g.RGBA, g.UNSIGNED_BYTE, b); } }
      else if (c === 3) { const [id] = mots(1), t = tex.get(id); if (t) { g.deleteTexture(t.t); tex.delete(id); } }
      else if (c === 4) { const v = mots(14); dessiner(v, lire(v[13])); }
      else if (c === 5) { const [k] = mots(1); g.clearColor((k >> 16 & 255) / 255, (k >> 8 & 255) / 255, (k & 255) / 255, 1); g.clear(g.COLOR_BUFFER_BIT); }
      else if (c === 6) { mots(1); montrer(); boutons = encours; encours = []; }
      else if (c === 8) { const [id, m, n] = mots(3); rects(id, m, new Int16Array(lire(n * 12).buffer)); }
      else if (c === 9) { const [k, x, y, w, h] = mots(5); g.enable(g.SCISSOR_TEST); g.scissor(x | 0, y | 0, Math.max(0, w | 0), Math.max(0, h | 0)); g.clearColor((k >> 16 & 255) / 255, (k >> 8 & 255) / 255, (k & 255) / 255, 1); g.clear(g.COLOR_BUFFER_BIT); g.disable(g.SCISSOR_TEST); }
      else if (c === 10) {
        const [id, x, y, w, h, cle, n] = mots(7), q = new Uint16Array(lire(n).buffer), b = new Uint32Array(w * h), t = tex.get(id);
        for (let i = 0; i < b.length; i++) { const p = q[i]; if (p !== cle) b[i] = C16[p]; }
        if (t) { g.bindTexture(g.TEXTURE_2D, t.t); g.texSubImage2D(g.TEXTURE_2D, 0, x, y, w, h, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(b.buffer)); }
      }
      else if (c === 7) { const [a, b] = mots(2); if (a !== L || b !== H) { L = a; H = b; tailler(); } }
      else { inconnus.add("commande " + c); R = W; break; }
    }
    new DataView(Module.HEAPU8.buffer).setUint32(pages[0] + 20, R, true);
  }
  function demarrer(c) { debut(c); const f = () => { vider(); }; setInterval(f, 4); const r = () => { vider(); if (pages) new DataView(Module.HEAPU8.buffer).setUint32(pages[2] + 24, ++ecrans, true); requestAnimationFrame(r); }; r(); }
  return { demarrer, vider, surBouton, page: (i, o) => pages && new DataView(Module.HEAPU8.buffer).getUint32(pages[i] + o, true), get images() { return images; }, get infos() { return { pages: !!pages, R, images, tex: tex.size, inconnus: [...inconnus], err: g && g.getError() }; } };
})();
