"use strict";
(() => {
const $ = id => document.getElementById(id), P = new URLSearchParams(location.search);
const attendre = ms => new Promise(r => setTimeout(r, ms));
const etat = t => { $("etat").textContent = t; };
const EXE = "AliceGreenfingers.exe", DOSSIER = "/root/home/username/files/";
const RESUME = 1017040;
let zip = null, enJeu = false, dernierEnvoi = 0;

/* ---------- accueil ---------- */
function quand(iso) {
  if (!iso) return "";
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 2) return "à l'instant"; if (m < 60) return "il y a " + m + " min";
  if (m < 60 * 24) return "il y a " + Math.round(m / 60) + " h";
  return "le " + new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "long" });
}
const ou = a => /iphone/i.test(a || "") ? "sur l'iPhone" : "sur l'ordi";
function demanderCle(msg) { etat(msg || "Colle la clé pour relier ce téléphone à la partie de l'ordi."); $("cle").hidden = false; $("bJouer").hidden = true; $("bReglages").hidden = true; $("barre").hidden = true; }
$("cle").onsubmit = e => { e.preventDefault(); const v = $("champCle").value.trim(); if (!v) return; localStorage.setItem("alice.cle", v); $("champCle").value = ""; $("cle").hidden = true; ouvrir(); };
$("bReglages").onclick = () => demanderCle();

async function ouvrir() {
  $("choix").hidden = true; $("bJouer").hidden = true;
  if (!Sync.cle()) return demanderCle();
  etat("Je cherche la dernière partie…");
  try {
    const r = await Sync.preparer();
    if (r.etat === "conflit") return choisir(r);
    zip = await Sync.jeu(etat);
    if (r.etat === "horsligne") etat(r.local ? "Pas d'Internet. Tu joues avec la partie du téléphone, elle partira plus tard." : "Pas d'Internet, et aucune partie sur ce téléphone.");
    else if (r.envoye) etat("Ta partie du téléphone est rendue en ligne.");
    else if (r.info) etat("Dernière partie : " + quand(r.info.date) + ", " + ou(r.info.appareil) + ".");
    else etat("Aucune partie en ligne pour l'instant.");
    $("bJouer").hidden = r.etat === "horsligne" && !r.local; $("bReglages").hidden = false;
  } catch (e) {
    if ([401, 403, 404].includes(e.status)) return demanderCle("GitHub refuse cette clé. Colle-la de nouveau ou refais-en une.");
    etat("Ça n'a pas marché : " + e.message); $("choix").hidden = false; $("choix").replaceChildren(bouton("Réessayer", ouvrir));
  }
}
function bouton(t, f) { const b = document.createElement("button"); b.textContent = t; b.className = "principal"; b.onclick = f; return b; }
function choisir(r) {
  etat("Les deux ont avancé chacun de leur bord. Laquelle on garde? L'autre est mise de côté, pas effacée.");
  const go = g => async () => { $("choix").hidden = true; etat("Un instant…"); try { await Sync.trancher(g, r.info); ouvrir(); } catch (e) { etat("Ça n'a pas marché : " + e.message); $("choix").hidden = false; } };
  $("choix").replaceChildren(bouton("Celle du téléphone, " + quand(r.dateLocale), go("tel")), bouton("Celle jouée " + ou(r.info.appareil) + ", " + quand(r.info.date), go("ligne")));
  $("choix").hidden = false;
}

/* ---------- préparation du jeu ---------- */
async function fabriquerZip() {
  const z = new JSZip(zip), partie = await Sync.lire("partie");
  z.file(EXE, recadrer(z.file(EXE).asUint8Array().slice()));
  /* partie.bin = resume.bin suivi de settings.bin (le joueur choisi) */
  if (partie) { z.file("resume.bin", partie.subarray(0, RESUME).slice()); if (partie.length > RESUME) z.file("settings.bin", partie.subarray(RESUME).slice()); }
  return z.generate({ type: "uint8array", compression: "STORE" });
}
const script = src => new Promise((ok, non) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => non(new Error("Moteur introuvable")); document.head.append(s); });

/* Le lanceur de Boxedwine lit ses fichiers par XMLHttpRequest : on lui sert le jeu depuis la mémoire. */
function servirJeu(octets) {
  const X = XMLHttpRequest.prototype, open = X.open, send = X.send;
  X.open = function (m, u, ...r) { u = String(u); if (/(^|\/)boxedwine\.zip$/.test(u)) u = "moteur/boxedwine.zip"; this._u = u; return open.call(this, m, u, r.length ? r[0] !== false : true); };
  X.send = function (c) {
    if (!/partie\.zip$/.test(this._u || "")) return send.call(this, c);
    let s = ""; for (let i = 0; i < octets.length; i += 32768) s += String.fromCharCode.apply(null, octets.subarray(i, i + 32768));
    const d = (k, v) => Object.defineProperty(this, k, { value: v });
    d("readyState", 4); d("status", 200); d("responseText", s); d("response", octets.buffer);
    this.getResponseHeader = n => n.toLowerCase() === "content-length" ? String(octets.length) : null;
    setTimeout(() => { this.onreadystatechange && this.onreadystatechange(); this.onload && this.onload(); }, 0);
  };
}
/* Garde l'image lisible pour reconnaître l'écran du jeu. */
const gc = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (t, a) { return gc.call(this, t, /webgl/.test(t) ? Object.assign({}, a, { preserveDrawingBuffer: true }) : a); };
/* Le jeu place sa fenêtre 32 pixels au-dessus de l'écran (vieux truc pour cacher la barre des tâches),
   ce qui coupe l'image ici. On la remet à zéro, seulement dans la copie en mémoire. */
function recadrer(b) {
  if (b.length === 491520 && b[0x26371] === 0x83 && b[0x26373] === 0x20 && b[0x26378] === 0x6a && b[0x26379] === 0xe0) { b[0x26373] = 0; b[0x26379] = 0; }
  return b;
}
/* le son doit être réveillé par un toucher sur iPhone */
const sons = [];
for (const n of ["AudioContext", "webkitAudioContext"]) if (window[n]) { const C = window[n]; window[n] = class extends C { constructor(...a) { super(...a); sons.push(this); } }; }
const reveil = () => sons.forEach(s => s.state !== "running" && s.state !== "closed" && s.resume().catch(() => {}));
for (const n of ["touchend", "pointerup", "click"]) addEventListener(n, reveil, true);

$("bJouer").onclick = async () => {
  $("bJouer").hidden = true; $("bReglages").hidden = true; $("barre").hidden = false; etat("Le jeu se prépare…");
  let v = 0; const minuterie = setInterval(() => { v += (95 - v) * .03; $("barre").value = v; }, 250);
  try {
    /* débloque le son pendant le toucher */
    const C = window.AudioContext || window.webkitAudioContext; if (C) { const c = new C(); c.resume(); }
    await script("moteur/jszip.min.js"); servirJeu(await fabriquerZip());
    await script("moteur/browserfs.min.js");
    for (const [id, tag, type] of [["status", "div"], ["progress", "progress"], ["spinner", "div"], ["dropzone", "div"], ["output", "pre"], ["startbtn", "button"], ["uploadbtn", "button"], ["downloadbtn", "button"], ["loading", "div"], ["showConsole", "input", "checkbox"], ["sound-checkbox", "input", "checkbox"], ["soundToggle", "input", "checkbox"], ["message", "div"], ["tree", "div"], ["items", "div"], ["loadStatus", "div"], ["inline", "div"], ["run-inline", "button"], ["inline-runbtn", "button"]])
      if (!$(id)) { const e = document.createElement(tag); e.id = id; if (type) e.type = type; e.hidden = true; document.body.append(e); }
    const lanceur = await (await fetch("moteur/boxedwine-shell.js")).text();
    const s = document.createElement("script");
    s.textContent = lanceur + `\n;Config.isRunningInline=true;Config.urlParams="root=boxedwine&app=partie.zip&p=${EXE}&auto=true&sound=${P.get("son") || "true"}&bpp=${P.get("bpp") || 32}";
      Module.canvas=document.getElementById("canvas");Module.print=Module.printErr=t=>{(window.__log=window.__log||[]).push(String(t))};Module.setStatus=()=>{};Module.locateFile=f=>"moteur/"+f;`;
    document.body.append(s); await script("moteur/boxedwine.js");
    await premiereImage();
    clearInterval(minuterie); $("accueil").hidden = true; $("outils").hidden = false; enJeu = true; disposer();
    if (!localStorage.getItem("alice.aide")) { $("aide").hidden = false; localStorage.setItem("alice.aide", "1"); }
    surveiller();
  } catch (e) { clearInterval(minuterie); $("barre").hidden = true; etat("Le jeu n'a pas démarré : " + e.message); $("choix").hidden = false; $("choix").replaceChildren(bouton("Réessayer", () => location.reload())); }
};
async function premiereImage() {
  for (let i = 0; i < 600; i++) { await attendre(300); if ($("canvas").width === 640 && pixels([[320, 200], [100, 100], [500, 60]]).some(p => p[0] + p[1] + p[2] > 60)) return; }
  throw new Error("ça prend trop de temps");
}

/* ---------- sauvegarde ---------- */
const fs = () => BrowserFS.BFSRequire("fs");
function fichierPartie() {
  try { const n = fs().readdirSync(DOSSIER).find(f => /^resume\.bin$/i.test(f)); if (!n) return null; const s = fs().statSync(DOSSIER + n); return { n, t: +s.mtime, l: s.size }; } catch (e) { return null; }
}
let vu = null;
async function surveiller() {
  const debut = fichierPartie(); vu = debut ? debut.t : 0; let avant = "";
  for (;;) {
    await attendre(700);
    const f = fichierPartie(); if (!f || f.t === vu || f.l !== RESUME) continue;
    const signe = f.t + ":" + f.l; if (signe !== avant) { avant = signe; continue; }        // écriture finie
    vu = f.t; const g = fs().readdirSync(DOSSIER).find(x => /^settings\.bin$/i.test(x)), a = fs().readFileSync(DOSSIER + f.n), c = g ? fs().readFileSync(DOSSIER + g) : [];
    const t = new Uint8Array(a.length + c.length); t.set(a); t.set(c, a.length); await terminee(t); return;
  }
}
async function terminee(b) {
  enJeu = false; $("outils").hidden = true; $("bulle").hidden = true; $("fin").hidden = false; $("finTexte").textContent = "Je l'envoie à l'ordi…";
  await Sync.enregistrer(b.slice());
  const r = await Sync.pousser();
  $("finTitre").textContent = r === "attente" ? "Partie enregistrée sur le téléphone" : "Partie enregistrée";
  $("finTexte").textContent = { envoye: "Elle est en ligne. L'ordi va la prendre à la prochaine ouverture.", pareil: "Rien n'avait changé.", attente: "Pas d'Internet pour l'instant. Ouvre Alice plus tard et elle partira toute seule.", conflit: "L'ordi a avancé pendant ce temps-là. À la prochaine ouverture, je te demande laquelle garder." }[r];
}
$("bRejouer").onclick = () => location.reload();

/* ---------- souris ---------- */
let sx = 320, sy = 240;
function souris(type, x, y) {
  const c = $("canvas"), r = c.getBoundingClientRect(); sx = x; sy = y;
  c.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, button: 0, buttons: type === "mouseup" ? 0 : 1, clientX: r.left + x * r.width / 640, clientY: r.top + y * r.height / 480 }));
}
async function clic(x, y) { souris("mousemove", x, y); await attendre(120); souris("mousedown", x, y); await attendre(170); souris("mouseup", x, y); }
const petit = document.createElement("canvas"); petit.width = 640; petit.height = 480;
const pctx = gc.call(petit, "2d", { willReadFrequently: true });
function pixels(l) { pctx.drawImage($("canvas"), 0, 0, 640, 480); return l.map(([x, y]) => [...pctx.getImageData(x, y, 1, 1).data].slice(0, 3)); }

/* ---------- vue et doigts ---------- */
let ech = 1, base = 1, vx = 0, vy = 0, larg = 640, haut = 480;
function disposer() {
  const W = innerWidth, H = innerHeight, cs = getComputedStyle($("mesure") || mesure()), g = parseFloat(cs.paddingLeft), d = parseFloat(cs.paddingRight), h = parseFloat(cs.paddingTop), b = parseFloat(cs.paddingBottom);
  const paysage = W > H, o = $("outils"), s = $("scene").style; o.className = paysage ? "" : "bas";
  if (paysage) { const cote = Math.max(d, 8) + 92; larg = Math.min(W - Math.max(g, 8) - cote, H * 4 / 3); haut = larg * 3 / 4; const x = Math.max(Math.max(g, 8), (W - larg) / 2 > cote ? (W - larg) / 2 : W - cote - larg); s.left = x + "px"; s.top = (H - haut) / 2 + "px"; o.style.cssText = `right:${Math.max(d, 8)}px;top:50%;transform:translateY(-50%);width:84px`; }
  else { larg = W; haut = W * 3 / 4; const t = Math.max(h + 8, (H - haut - 90) / 2); s.left = "0"; s.top = t + "px"; o.style.cssText = `left:12px;right:12px;top:${t + haut + 14}px`; }
  s.width = larg + "px"; s.height = haut + "px"; base = larg / 640; ech = Math.max(1, ech); placer();
}
function mesure() { const m = document.createElement("div"); m.id = "mesure"; m.style.cssText = "position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)"; document.body.append(m); return m; }
function placer() { const e = base * ech; vx = Math.min(0, Math.max(larg - 640 * e, vx)); vy = Math.min(0, Math.max(haut - 480 * e, vy)); $("vue").style.transform = `translate(${vx}px,${vy}px) scale(${e})`; }
addEventListener("resize", () => setTimeout(disposer, 60)); addEventListener("orientationchange", () => setTimeout(disposer, 300));
$("bVue").onclick = () => { ech = ech > 1.05 ? 1 : 1.8; vx = (larg - 640 * base * ech) / 2; vy = (haut - 480 * base * ech) / 2; placer(); };
$("bAide").onclick = () => { $("aide").hidden = false; };
document.querySelectorAll("[data-ferme]").forEach(b => b.onclick = () => { $(b.dataset.ferme).hidden = true; });

/* Deux doigts : on déplace d'abord la vue zoomée, puis le jardin lui-même.
   Le jeu défile quand la souris touche un bord; on la met au bord juste le temps qu'il faut. */
const VITESSE = 400; let dx = 0, dy = 0, defile = false;
async function defiler() {
  if (defile) return; defile = true; let t = performance.now(), arret = 0;
  while (Math.abs(dx) > 8 || Math.abs(dy) > 8 || deux) {
    const x = dx > 8 ? 639 : dx < -8 ? 0 : 320, y = dy > 8 ? 479 : dy < -8 ? 0 : 240;
    if (x !== sx || y !== sy) souris("mousemove", x, y);
    await attendre(30); const n = performance.now(), v = VITESSE * (n - t) / 1000; t = n;
    dx -= Math.sign(dx) * Math.min(Math.abs(dx), x === 320 ? 0 : v); dy -= Math.sign(dy) * Math.min(Math.abs(dy), y === 240 ? 0 : v);
  }
  dx = dy = 0; souris("mousemove", 320, 240); defile = false;
}
const D = $("doigts"); let un = null, deux = null;
const pos = t => { const r = $("scene").getBoundingClientRect(), e = base * ech; return [Math.max(0, Math.min(639, (t.clientX - r.left - vx) / e)), Math.max(0, Math.min(479, (t.clientY - r.top - vy) / e))]; };
const paire = l => ({ x: (l[0].clientX + l[1].clientX) / 2, y: (l[0].clientY + l[1].clientY) / 2, d: Math.hypot(l[0].clientX - l[1].clientX, l[0].clientY - l[1].clientY) });
D.addEventListener("touchstart", e => {
  e.preventDefault(); if (!enJeu) return;
  if (e.touches.length >= 2) { if (un) { clearTimeout(un.m); if (un.bas) souris("mouseup", sx, sy); un = null; } deux = Object.assign(paire(e.touches), { mode: "" }); deux.d0 = deux.d; deux.x0 = deux.x; deux.y0 = deux.y; return; }
  const [x, y] = pos(e.touches[0]); souris("mousemove", x, y); un = { x, y, bas: false };
  un.m = setTimeout(() => { if (un && !un.bas) { un.bas = true; souris("mousedown", un.x, un.y); } }, 130);
}, { passive: false });
D.addEventListener("touchmove", e => {
  e.preventDefault();
  if (e.touches.length >= 2 && deux) {
    const p = paire(e.touches);
    if (!deux.mode) { if (Math.abs(p.d - deux.d0) > 24) deux.mode = "zoom"; else if (Math.hypot(p.x - deux.x0, p.y - deux.y0) > 10) { deux.mode = "glisse"; defiler(); } else return; }
    if (deux.mode === "zoom") {
      const r = $("scene").getBoundingClientRect(), n = Math.min(3, Math.max(1, ech * p.d / deux.d)), k = n / ech, cx = p.x - r.left, cy = p.y - r.top;
      vx = cx - (cx - vx) * k + (p.x - deux.x); vy = cy - (cy - vy) * k + (p.y - deux.y); ech = n; placer();
    } else {
      const ax = vx, ay = vy, mx = p.x - deux.x, my = p.y - deux.y, e2 = base * ech; vx += mx; vy += my; placer();
      const f = 1.6; dx = Math.max(-900, Math.min(900, dx - (mx - (vx - ax)) / e2 * f)); dy = Math.max(-900, Math.min(900, dy - (my - (vy - ay)) / e2 * f));
      if (!defile && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) defiler();
    }
    deux.x = p.x; deux.y = p.y; deux.d = p.d; return;
  }
  if (un && e.touches.length === 1) { const [x, y] = pos(e.touches[0]); if (Math.hypot(x - un.x, y - un.y) > 6 || un.bas) { un.x = x; un.y = y; souris("mousemove", x, y); } }
}, { passive: false });
function leve(e) {
  e.preventDefault();
  if (deux) { if (e.touches.length === 0) deux = null; return; }
  const u = un; un = null; if (!u) return; clearTimeout(u.m);
  const fin = () => { souris("mouseup", u.x, u.y); setTimeout(() => { if (!un && !deux && (u.x < 14 || u.y < 14 || u.x > 625 || u.y > 465)) souris("mousemove", Math.min(612, Math.max(27, u.x)), Math.min(452, Math.max(27, u.y))); }, 180); };
  if (u.bas) fin(); else { souris("mousedown", u.x, u.y); setTimeout(fin, 160); }
}
D.addEventListener("touchend", leve, { passive: false }); D.addEventListener("touchcancel", leve, { passive: false });

/* ---------- Terminer ---------- */
function bulle(t, ms) { $("bulle").textContent = t; $("bulle").hidden = !t; if (ms) setTimeout(() => { if ($("bulle").textContent === t) $("bulle").hidden = true; }, ms); }
/* Quelques pixels qui ne bougent jamais, pour reconnaître chaque écran : [x, y, r, v, b] */
const REPERES = {"question":[[255,233,74,56,24],[221,245,98,161,65],[317,214,255,250,255],[218,203,74,60,24],[200,246,74,56,24],[335,232,74,56,24],[399,202,74,56,24],[251,261,65,68,57],[332,241,74,56,24],[265,217,255,250,255],[406,208,74,56,24],[262,222,82,60,32],[436,198,82,68,41],[407,277,49,52,32]],"menu":[[19,281,255,226,90],[15,254,41,88,49],[22,286,255,161,90],[26,234,139,68,139],[41,298,172,117,49],[27,341,57,88,16],[18,257,49,84,106],[18,333,205,165,106],[20,234,164,52,57],[38,288,131,76,0],[3,286,74,48,8],[39,291,115,60,0],[35,261,49,92,16],[29,320,49,60,16]],"jeu":[[615,471,213,210,213],[625,467,197,202,197],[611,469,0,0,0],[613,477,57,60,49],[599,466,49,97,24],[599,472,213,210,213],[614,473,213,210,213],[631,475,74,72,74],[627,476,82,80,82],[618,467,197,202,197],[609,466,82,121,57],[623,468,213,210,213],[625,469,0,0,0],[608,470,0,0,0]],"joueur":[[583,453,230,218,213],[326,320,82,84,32],[556,452,131,52,41],[596,459,139,92,90],[573,466,131,52,41],[317,307,106,105,57],[558,458,131,52,41],[548,458,131,52,41],[31,421,57,52,41],[34,425,49,48,32],[320,295,82,80,32],[311,314,106,105,49],[288,301,90,88,32],[605,458,131,52,41]],"titre":[[408,332,148,113,41],[286,332,180,141,57],[236,265,65,44,0],[302,321,98,76,16],[306,281,98,80,24],[354,295,65,44,0],[333,367,90,60,8],[198,260,98,76,16],[367,271,90,72,16],[331,333,164,125,49],[194,332,180,145,57],[332,332,115,76,8],[263,355,180,141,57],[224,325,82,64,16]]};
const SORTIE = { question: [272, 267], menu: [22, 371], jeu: [25, 419], joueur: [580, 458], titre: [533, 442] };
function ecran() {
  for (const n in REPERES) { const l = REPERES[n], p = pixels(l); if (p.filter((c, i) => c.every((v, k) => Math.abs(v - l[i][2 + k]) < 40)).length >= l.length * .8) return n; }
  return "";
}
let enCours = false;
$("bTerminer").onclick = async () => {
  if (enCours || !enJeu) return; enCours = true; $("bTerminer").disabled = true; bulle("J'enregistre ta partie…");
  let inconnu = 0, essais = 0, avant = "";
  while (enJeu) {
    const n = ecran();
    if (!n) { if (++inconnu > 20) break; await attendre(400); continue; }
    inconnu = 0; essais = n === avant ? essais + 1 : 0; avant = n; if (essais > 3) break;
    await clic(...SORTIE[n]); for (let i = 0; i < 8 && enJeu && ecran() === n; i++) await attendre(300);
    await attendre(350);
  }
  enCours = false; $("bTerminer").disabled = false;
  if (enJeu) bulle("Ferme la petite fenêtre ouverte dans le jeu, puis touche Terminer encore une fois.", 6000);
};

/* ---------- divers ---------- */
document.addEventListener("gesturestart", e => e.preventDefault()); document.addEventListener("dblclick", e => e.preventDefault());
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if (location.hostname === "127.0.0.1") window.essai = { pixels, ecran, clic, souris, fichierPartie, get vue() { return { ech, base, vx, vy }; } };
disposer(); ouvrir();
})();
