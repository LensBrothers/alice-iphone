"use strict";
(() => {
const $ = id => document.getElementById(id), attendre = ms => new Promise(r => setTimeout(r, ms));
/* ---------- les deux jeux ---------- */
const JEUX = {
  alice1: { nom: "Alice Greenfingers", exe: "AliceGreenfingers.exe", LJ: 1040, HJ: 480, carte: [1280, 960], jardin: 2, gpu: "alice.dll", rentre: true, dit: true, tenu: lire => lire(92) === -1,
    fichiers: ["resume.bin", "settings.bin"], temoin: "resume.bin", taille: 1017040 },
  alice2: { nom: "Alice Greenfingers 2", exe: "AliceGreenfingers2.exe", LJ: 1024, HJ: 480, carte: [1280, 960], jardin: 0, gpu: "d3d8.dll", rentre: true, carteLue: true, tenu: lire => lire(92) !== 0,
    fichiers: ["settings.bin", "resume.000", "resume.001", "resume.002", "resume.003", "resume.004", "resume.005", "resume.006"], temoin: "settings.bin" },
};
let J = null, cle = "", zip = null, enJeu = false, fini = false, LJ = 1040, HJ = 480;

/* partie.bin : une ligne JSON [[nom, taille], …], puis le contenu des fichiers à la suite */
function empaqueter(l) {
  const t = new TextEncoder().encode(JSON.stringify(l.map(([n, b]) => [n, b.length])) + "\n");
  const r = new Uint8Array(l.reduce((s, x) => s + x[1].length, t.length)); r.set(t); let o = t.length;
  for (const [, b] of l) { r.set(b, o); o += b.length; } return r;
}
function depaqueter(b, j) {
  const f = b.indexOf(10), l = JSON.parse(new TextDecoder().decode(b.subarray(0, f))); let o = f + 1;
  return l.map(([n, t]) => { if (!j.fichiers.includes(n)) throw new Error("partie illisible"); const x = b.slice(o, o + t); if (x.length !== t) throw new Error("partie incomplète"); o += t; return [n, x]; });
}

/* ---------- accueil ---------- */
const etat = (t, id) => { $(id ? "etat-" + id : "etat").textContent = t; };
function quand(iso) {
  if (!iso) return ""; const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 2) return "à l'instant"; if (m < 60) return "il y a " + m + " min"; if (m < 1440) return "il y a " + Math.round(m / 60) + " h";
  return "le " + new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "long" });
}
const ou = a => /iphone/i.test(a || "") ? "sur l'iPhone" : "sur l'ordi";
const bouton = (t, f, c = "principal") => { const b = document.createElement("button"); b.textContent = t; b.className = c; b.onclick = f; return b; };
function demanderCle(msg) { etat(msg || "Colle la clé pour relier ce téléphone à la partie de l'ordi."); $("cle").hidden = false; $("jeux").hidden = true; $("bReglages").hidden = true; }
$("cle").onsubmit = e => { e.preventDefault(); const v = $("champCle").value.trim(); if (!v) return; localStorage.setItem("alice.cle", v); $("champCle").value = ""; $("cle").hidden = true; ouvrir(); };
$("bReglages").onclick = () => demanderCle("Colle la nouvelle clé.");

async function ouvrir() {
  if (!Sync.cle()) return demanderCle();
  etat(""); $("jeux").hidden = false; $("bReglages").hidden = false;
  await Promise.all(Object.keys(JEUX).map(id => preparer(id)));
}
const heure = iso => { if (!iso) return ""; const d = new Date(iso), h = d.getHours() + " h " + String(d.getMinutes()).padStart(2, "0"); return Date.now() - d < 18 * 36e5 ? "depuis " + h : "depuis le " + d.toLocaleDateString("fr-CA", { day: "numeric", month: "long" }) + ", " + h; };
const maj = t => t.charAt(0).toUpperCase() + t.slice(1);
/* Dit où est rendue la partie. Retourne true si on peut jouer. */
async function preparer(id, force) {
  const b = $("jouer-" + id); b.hidden = true; etat("Je cherche la dernière partie…", id); $("choix-" + id).replaceChildren();
  try {
    const r = await Sync.preparer(id, force), rendu = r.t >= 0 ? maj(Sync.dire(r.t)) + ". " : "";
    if (r.etat === "conflit") { choisir(id, r); return false; }
    if (r.etat === "ailleurs") { occupe(id, r); return false; }
    await Sync.jeu(id, t => etat(t, id));
    if (r.etat === "horsligne") etat("Pas d'Internet, je ne peux pas vérifier si l'ordi a joué. " + (r.local ? "Partie du téléphone : " + (rendu || "prête. ") : "Aucune partie sur ce téléphone."), id);
    else etat(r.info ? rendu + "Jouée " + quand(r.info.date) + ", " + ou(r.info.appareil) + "." : "Nouvelle partie.", id);
    if (r.info && r.info.ouvert && !r.info.ouvert.ferme && !cle) Sync.annoncer(id, false).catch(() => {});      // le téléphone ne joue pas, et tout est envoyé
    b.hidden = false; return true;
  } catch (e) {
    if (e.status === 401 || e.status === 403) { demanderCle("GitHub refuse cette clé. Colle-la de nouveau ou refais-en une."); return false; }
    etat(e.status === 404 ? "Ce jeu n'est pas encore en ligne." : "Ça n'a pas marché : " + e.message, id); $("choix-" + id).replaceChildren(bouton("Réessayer", () => preparer(id))); return false;
  }
}
function choisir(id, r) {
  etat("La partie a avancé à deux places. Laquelle on continue? L'autre est déjà mise de côté, pas effacée.", id);
  const go = g => async () => { $("choix-" + id).replaceChildren(); etat("Un instant…", id); try { await Sync.trancher(id, g, r.info); } catch (e) { etat("Ça n'a pas marché : " + e.message, id); } preparer(id); };
  const de = t => t >= 0 ? " : " + Sync.dire(t) : "";
  $("choix-" + id).replaceChildren(...[[r.t, bouton("Celle du téléphone" + de(r.t) + " (" + quand(r.dateLocale) + ")", go("tel"))], [r.tl, bouton("Celle jouée " + ou(r.info.appareil) + de(r.tl) + " (" + quand(r.info.date) + ")", go("ligne"))]].sort((a, b) => b[0] - a[0]).map(x => x[1]));
}
/* L'ordi joue, ou n'a pas fini d'envoyer sa partie : on attend, et on regarde de nouveau tout seul. */
const attentes = {};
function occupe(id, r) {
  etat("Alice est ouverte sur l'ordi " + heure(r.depuis) + ". Ferme-la là-bas et attends le message « Ta partie est en ligne ». Ici, ça va se mettre à jour tout seul.", id);
  $("choix-" + id).replaceChildren(bouton("Revérifier", () => preparer(id)), bouton("Jouer quand même", () => jouer(id, true), "lien"));
  clearTimeout(attentes[id]); attentes[id] = setTimeout(() => { if (!cle && !document.hidden && !$("jeux").hidden && $("choix-" + id).children.length) preparer(id); }, 12000);
}
/* de retour sur l'accueil après une absence : la partie affichée n'est peut-être plus la bonne */
let vuA = Date.now();
document.addEventListener("visibilitychange", () => { if (document.hidden) { vuA = Date.now(); return; } if (!cle && !$("jeux").hidden && Date.now() - vuA > 3000) ouvrir(); });

/* ---------- préparation ---------- */
async function retoucher(b, r) {
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-1", b))].map(v => v.toString(16).padStart(2, "0")).join("");
  if (h !== r.sha1) throw new Error("version du jeu inconnue");
  for (const [o, x] of r.octets) for (let i = 0; i < x.length; i += 2) b[o + i / 2] = parseInt(x.substr(i, 2), 16);
  return b;
}
async function fabriquerZip() {
  const z = new JSZip(zip), p = await Sync.lire(cle + ".partie"), r = RETOUCHES[cle];
  if (r) z.file(J.exe, await retoucher(z.file(J.exe).asUint8Array().slice(), r));
  if (J.gpu) z.file(J.gpu, await (await fetch("moteur/" + J.gpu)).arrayBuffer());
  if (p) for (const [n, b] of depaqueter(p, J)) z.file(n, b);
  return z.generate({ type: "uint8array", compression: "STORE" });
}
const script = src => new Promise((ok, non) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => non(new Error("moteur introuvable")); document.head.append(s); });
/* Boxedwine lit ses fichiers par XMLHttpRequest : on lui sert le jeu depuis la mémoire. */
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
const gc = HTMLCanvasElement.prototype.getContext;   // image lisible, pour le fond flou
HTMLCanvasElement.prototype.getContext = function (t, a) { return gc.call(this, t, /webgl/.test(t) ? Object.assign({}, a, { preserveDrawingBuffer: true }) : a); };
try { navigator.audioSession.type = "playback"; } catch (e) {}   // joue même quand l'iPhone est en mode silencieux
const sons = [];                                     // sur iPhone, le son se réveille avec un toucher
for (const n of ["AudioContext", "webkitAudioContext"]) if (window[n]) { const C = window[n]; window[n] = class extends C { constructor(...a) { super(...a); sons.push(this); } }; }
const reveil = () => !gele && sons.forEach(s => s.state !== "running" && s.state !== "closed" && s.resume().catch(() => {}));
for (const n of ["touchend", "pointerup", "click"]) addEventListener(n, reveil, true);

async function jouer(id, force) {
  if (cle) return; cle = id; { const C = window.AudioContext || window.webkitAudioContext; if (C) new C().resume(); }
  if (!(await preparer(id, force))) { cle = ""; return; }                 // on regarde toujours juste avant de partir
  Sync.annoncer(id, true).catch(() => {});
  J = JEUX[id]; LJ = J.LJ; HJ = J.HJ; $("jeux").hidden = true; $("bReglages").hidden = true; $("barre").hidden = false; etat("Le jeu se prépare…");
  let v = 0; const minuterie = setInterval(() => { v += (95 - v) * .03; $("barre").value = v; }, 250);
  try {
    zip = await Sync.jeu(id, etat);
    await script("moteur/jszip.min.js"); servirJeu(await fabriquerZip()); zip = null; await script("moteur/browserfs.min.js");
    for (const [i, tag, type] of [["status", "div"], ["progress", "progress"], ["spinner", "div"], ["dropzone", "div"], ["output", "pre"], ["startbtn", "button"], ["uploadbtn", "button"], ["downloadbtn", "button"], ["loading", "div"], ["showConsole", "input", "checkbox"], ["sound-checkbox", "input", "checkbox"], ["soundToggle", "input", "checkbox"], ["message", "div"], ["tree", "div"], ["items", "div"], ["loadStatus", "div"], ["inline", "div"], ["run-inline", "button"], ["inline-runbtn", "button"]])
      if (!$(i)) { const e = document.createElement(tag); e.id = i; if (type) e.type = type; e.hidden = true; document.body.append(e); }
    const lanceur = (await (await fetch("moteur/boxedwine-shell.js")).text()).replace('var params = ["-root", "/root"];', `var params = ["-root", "/root", "-resolution", "${LJ}x${HJ}"];`);
    const s = document.createElement("script");
    s.textContent = lanceur + `\n;Config.isRunningInline=true;Config.urlParams="root=boxedwine&app=partie.zip&p=${J.exe}&auto=true&sound=true&bpp=${J.bpp || 32}";
      Module.canvas=document.getElementById("canvas");Module.print=Module.printErr=()=>{};Module.setStatus=()=>{};Module.locateFile=f=>"moteur/"+f;Module.relance=window.relance;`;
    { const c = new MessageChannel(), q = [], tour = f => { if (gele) { attend.push(f); return; } f(); if (J.gpu) Gpu.vider(); };      // sans les 4 ms perdues de setTimeout
      c.port1.onmessage = () => tour(q.shift()); window.relance = (f, ms) => { if (ms > 1) setTimeout(() => tour(f), ms); else { q.push(f); c.port2.postMessage(0); } }; }
    for (const n of ["vue", "canvas"]) $(n).style.cssText += `width:${LJ}px;height:${HJ}px;`;
    petit.width = LJ; petit.height = HJ; if (J.gpu) { toile = $("gpu"); toile.hidden = false; Gpu.demarrer(toile); Gpu.avant = defiler; } else toile = $("canvas"); document.body.append(s); await script("moteur/boxedwine.js");
    await premiereImage();
    clearInterval(minuterie); $("accueil").hidden = true; $("bMenu").hidden = false; enJeu = true; disposer(); placer();
    if (!localStorage.getItem("alice.aide")) { $("aide").hidden = false; localStorage.setItem("alice.aide", "1"); }
    surveiller(); suivre();
  } catch (e) { clearInterval(minuterie); $("barre").hidden = true; etat("Le jeu n'a pas démarré : " + e.message); $("accueil").querySelector(".carte").append(bouton("Réessayer", () => location.reload())); }
}
let toile = null;
const petit = document.createElement("canvas"), pctx = gc.call(petit, "2d", { willReadFrequently: true });
async function premiereImage() {
  for (let i = 0; i < 600; i++) {
    await attendre(300); if (!Gpu.images) continue;
    pctx.drawImage(toile, 0, 0, LJ, HJ); const d = pctx.getImageData(100, 60, 400, 300).data; let s = 0; for (let k = 0; k < d.length; k += 1604) s += d[k] + d[k + 1] + d[k + 2] > 60; if (s > 20) return;
  }
  throw new Error("ça prend trop de temps");
}

/* ---------- boîte aux lettres : quelques nombres partagés avec le jeu ---------- */
const MAGIE = [0x43494c41, 0x4f425f45, 0x3145545f, 0x5a5a7e21]; let B = 0;
const mem = () => new DataView(window.Module.HEAPU8.buffer);
function boite() {
  const h = new Int32Array(window.Module.HEAPU8.buffer);
  if (B && MAGIE.every((v, i) => h[(B >> 2) + i] === (v | 0))) return B;
  for (let p = 0; (p = h.indexOf(MAGIE[0] | 0, p)) >= 0; p++) if (MAGIE.every((v, i) => h[p + i] === (v | 0))) return B = p * 4;
  return B = 0;
}
const lireB = o => mem().getInt32(B + o, true);
const ecranJeu = () => B && boite() ? lireB(16) : -1;
const camera = () => [mem().getFloat32(B + 36, true), mem().getFloat32(B + 40, true)];
function bouger(x, y) { const m = mem(); m.setFloat32(B + 28, x, true); m.setFloat32(B + 32, y, true); m.setInt32(B + 24, 1, true); }
/* Coins ronds et pilule noire de l'iPhone : les boutons du jeu sont rentrés vers l'intérieur, le jardin reste plein écran. */
function rentrer() {
  const s = getComputedStyle($("bords")), g = parseFloat(s.paddingLeft) || 0, d = parseFloat(s.paddingRight) || 0, m = mem(), e = base || 1;
  const bords = Math.max(g, d) > 20 || parseFloat(s.paddingTop) > 20, couche = W > H, pilule = couche && (window.orientation ?? (screen.orientation || {}).angle) === 90;
  m.setInt32(B + 64, !bords ? 0 : Math.round((pilule ? 53 : couche ? 19 : 0) / e), true); m.setInt32(B + 68, !bords ? 0 : -Math.round((couche ? 19 : 26) / e), true); m.setInt32(B + 72, 0, true); zones(actives);
}
/* Quand le jardin est zoomé, un point du jardin peut tomber « sous » un bouton du jeu : on éloigne alors les zones de clic des boutons. */
let actives = true;
function zones(a) { actives = a; if (!boite() || !J.rentre) return; const m = mem(); m.setInt32(B + 104, a ? m.getInt32(B + 64, true) : -5000, true); m.setInt32(B + 108, a ? m.getInt32(B + 72, true) : -5000, true); }
/* On dit au jeu si le doigt est sur un bouton ou une fenêtre : ce toucher-là ne fait jamais marcher Alice. */
const surMenu = v => { if (J.dit && boite()) mem().setInt32(B + 112, v ? 1 : 0, true); };
async function sauverMaintenant() {
  if (!boite()) return false; const n = lireB(48); mem().setInt32(B + 44, 1, true);
  for (let i = 0; i < 40; i++) { await attendre(100); if (lireB(48) !== n) return true; } return false;
}

/* vitesse réelle, notée avec la partie : images du jeu et de l'écran par seconde, plus long arrêt */
{ let ec = 0, t0 = 0, im = 0, pire = 0, av = 0, mots = "";
  const f = t => { requestAnimationFrame(f); if (!enJeu || document.hidden) { t0 = 0; return; } if (!t0) { t0 = av = t; ec = pire = 0; im = Gpu.images; return; }
    ec++; pire = Math.max(pire, t - av); av = t; if (t - t0 > 10000) { const s = (t - t0) / 1000; mots = `jeu ${((Gpu.images - im) / s).toFixed(0)} i/s, ecran ${(ec / s).toFixed(0)} i/s, arret max ${pire.toFixed(0)} ms, ${innerWidth}x${innerHeight}@${devicePixelRatio}`; t0 = 0; } };
  requestAnimationFrame(f); window.vitesse = () => mots + (mots && J && J.dit && boite() ? "\netat " + [116, 120, 124, 128, 132, 136, 140, 144, 148, 156].map(lireB).join(" ") : ""); }

/* ---------- sauvegarde ---------- */
const fs = () => BrowserFS.BFSRequire("fs"), DOSSIER = "/root/home/username/files/";
const trouver = n => fs().readdirSync(DOSSIER).find(f => f.toLowerCase() === n);
function signature() { try { return J.fichiers.map(n => { const f = trouver(n); if (!f) return "-"; const s = fs().statSync(DOSSIER + f); return +s.mtime + "/" + s.size; }).join(); } catch (e) { return ""; } }
function lirePartie() {
  const l = []; for (const n of J.fichiers) { const f = trouver(n); if (f) { const b = fs().readFileSync(DOSSIER + f); if (b.length) l.push([n, new Uint8Array(b)]); } }
  const t = l.find(x => x[0] === J.temoin); return t && (!J.taille || t[1].length === J.taille) ? empaqueter(l) : null;
}
function jeuFerme() { const f = trouver("log.txt"); if (!f) return false; const t = String(fs().readFileSync(DOSSIER + f)); return J.ferme ? J.ferme(t) : /DD Create/.test(t.slice(Math.max(0, t.lastIndexOf("Write Resume Done")))) && t.includes("Write Resume Done"); }
let aEnvoyer = false, dernierEnvoi = 0, envoi = null;
async function surveiller() {
  let vu = signature(), avant = vu; dernierEnvoi = Date.now();
  while (!fini) {
    await attendre(500); const s = signature();
    if (s !== vu && s === avant) {                       // l'écriture est finie
      const p = lirePartie(); if (p) { vu = s; await Sync.enregistrer(cle, p); aEnvoyer = true; }
      if (jeuFerme()) return terminee();
    }
    avant = s;
    if (aEnvoyer && Date.now() - dernierEnvoi > 60000) envoyer();
  }
}
function envoyer() {
  if (envoi) return envoi; if (!aEnvoyer) return Promise.resolve("pareil"); aEnvoyer = false; dernierEnvoi = Date.now();
  return envoi = Sync.pousser(cle).then(r => { if (r === "attente") aEnvoyer = true; if (r === "envoye" && enJeu) temoin("Envoyé à l'ordi"); if (r === "ailleurs" && enJeu) ceder(); return r; }).finally(() => { envoi = null; });
}
/* quand elle change d'app ou verrouille : on tente un dernier envoi */
/* App en arrière-plan : on enregistre, puis tout s'arrête (le temps du jeu aussi) jusqu'au retour. */
let gele = false, attend = [], geleA = 0, perdu = 0; window.heureJeu = () => (gele ? geleA : performance.now()) - perdu; window.dateJeu = () => Date.now() - perdu - (gele ? performance.now() - geleA : 0);
function geler(v) {
  if (v === gele) return; if (v) { geleA = performance.now(); gele = true; sons.forEach(s => s.state === "running" && s.suspend().catch(() => {})); return; }
  perdu += performance.now() - geleA; gele = false; const l = attend; attend = []; l.forEach(f => window.relance(f)); reveil();
}
async function fermeture() {
  if (!enJeu) return; if (!document.hidden) return retour(); const t = setTimeout(() => document.hidden && geler(true), 4000);
  try {
    const s = sauverMaintenant().then(async v => { if (v && enJeu) { const p = lirePartie(); if (p) { await Sync.enregistrer(cle, p); aEnvoyer = true; } } if (document.hidden) geler(true); }).catch(() => {});
    await Promise.race([s, attendre(1500)]); if (envoi) await envoi; await envoyer(); await s; const r = aEnvoyer ? await envoyer() : "pareil";
    if (document.hidden && enJeu && r !== "attente" && !aEnvoyer) await Sync.annoncer(cle, false);                        // tout est en ligne : l'ordi peut prendre la suite
  } catch (e) {}
  if (document.hidden) geler(true); clearTimeout(t); if (!document.hidden) retour();
}
/* Retour dans l'app : le jeu reste figé le temps de vérifier que l'ordi n'a pas joué entre-temps. */
let verif = null;
function retour() {
  if (verif || !enJeu) return verif; const b = setTimeout(() => bulle("Je vérifie la dernière partie…"), 700);
  return verif = Promise.race([Sync.toujours(cle).catch(() => "attente"), attendre(6000).then(() => "attente")]).then(r => {
    if (!enJeu || document.hidden) return; if (r === "non") return ceder(); geler(false); if (r === "oui") Sync.annoncer(cle, true).catch(() => {});
  }).finally(() => { clearTimeout(b); bulle(""); verif = null; });
}
/* L'ordi a joué, ou vient d'ouvrir Alice : on s'arrête ici au lieu de mélanger deux parties. */
async function ceder() {
  if (!enJeu) return; enJeu = false; fini = true; for (const i of ["bMenu", "bClavier", "menu", "bulle", "aide"]) $(i).hidden = true;
  $("finTitre").textContent = "Alice a été ouverte sur l'ordi"; $("finTexte").textContent = "Un instant, je mets ta partie d'ici en sûreté…"; $("bRejouer").hidden = true; $("fin").hidden = false;
  let ok = true; try { if (!gele && await sauverMaintenant()) { const p = lirePartie(); if (p) await Sync.enregistrer(cle, p); } geler(true); ok = await Sync.pousser(cle) !== "attente"; } catch (e) { ok = false; }
  $("finTexte").textContent = "Le jeu s'arrête ici pour ne pas mélanger deux parties. " + (ok ? "Rien n'est perdu. Touche Continuer pour voir où la partie est rendue." : "Ta partie d'ici est gardée sur le téléphone.");
  $("bRejouer").textContent = "Continuer"; $("bRejouer").hidden = false;
}
document.addEventListener("visibilitychange", fermeture);
for (const e of ["pageshow", "focus", "touchstart"]) window.addEventListener(e, () => { if (gele && enJeu && !document.hidden) retour(); }, { capture: true, passive: true });   // jamais figé si iOS oublie de prévenir du retour
async function terminee() {
  enJeu = false; fini = true; for (const i of ["bMenu", "bClavier", "menu", "bulle"]) $(i).hidden = true; $("fin").hidden = false; $("finTexte").textContent = "Je l'envoie à l'ordi…";
  if (envoi) await envoi; let r = await envoyer(); if (r === "pareil") r = await Sync.pousser(cle);
  const t = Sync.dire((await Sync.preparerHorloge(cle)));
  if (r === "envoye" || r === "pareil") await Sync.annoncer(cle, false).catch(() => {});
  $("finTitre").textContent = r === "attente" ? "Partie enregistrée sur le téléphone" : "Partie enregistrée";
  const rendu = t ? maj(t) + ". " : "";
  $("finTexte").textContent = rendu + { envoye: "Elle est en ligne. L'ordi va la prendre à la prochaine ouverture.", pareil: "Tout est déjà en ligne.", attente: "Pas d'Internet pour l'instant, alors elle n'est PAS encore en ligne. Rouvre Alice ici quand Internet revient, avant de jouer sur l'ordi.", ailleurs: "L'ordi a aussi joué pendant ce temps-là. Ta partie d'ici est rangée en ligne, rien n'est perdu." }[r];
}
$("bRejouer").onclick = () => location.reload();
$("bTerminer").onclick = async () => {
  $("menu").hidden = true; bulle("J'enregistre ta partie…");
  if (!(await sauverMaintenant())) return bulle("Le jeu n'a pas répondu. Réessaie dans quelques secondes.", 5000);
  await attendre(300); const p = lirePartie(); if (p) { await Sync.enregistrer(cle, p); aEnvoyer = true; }   // on relit nous-mêmes, sans attendre la surveillance
  bulle(""); await terminee();
};

/* ---------- souris ---------- */
let sx = 0, sy = 0;
function souris(type, x, y) {
  const c = $("canvas"), r = c.getBoundingClientRect(); x = Math.max(0, Math.min(LJ - 1, x)); y = Math.max(0, Math.min(HJ - 1, y)); sx = x; sy = y;
  c.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, button: 0, buttons: type === "mouseup" ? 0 : 1, clientX: r.left + x * r.width / LJ, clientY: r.top + y * r.height / HJ }));
}
const retrait = (x, y) => [Math.min(LJ - 28, Math.max(28, x)), Math.min(HJ - 28, Math.max(28, y))];   // le jeu défile si la souris reste au bord

/* ---------- vue ---------- */
let W = 0, H = 0, z = Math.min(3, Math.max(1, +localStorage.getItem("alice.zoom") || 1)), ox = 0, oy = 0, base = 1, vx = 0, vy = 0, large = false;
function disposer() {
  W = innerWidth; H = innerHeight;
  /* jardin : remplit l'écran. menus du jeu : dessinés sur 640 de large, donc centrés sur un fond flou. */
  base = large ? (W > H ? Math.max(W / LJ, H / HJ) : Math.min(H / HJ, W / 420)) : Math.min(W / 640, H / 480);
  const w = (large ? LJ : 640) * base, h = HJ * base; $("fond").hidden = large; $("bClavier").hidden = large || !enJeu; vx = large && w > W ? 0 : (W - w) / 2; vy = h <= H ? (H - h) / 2 : H - h;
  if (!large) vx = (W - LJ * base) / 2;
  const v = $("vue").style; v.transform = `translate(${vx}px,${vy}px) scale(${base})`; if (J && J.gpu) Gpu.resolution(base * devicePixelRatio); placer();
}
/* le zoom ne touche que le jardin, dessiné par la puce graphique à la vraie résolution */
const zmin = () => J && large ? Math.max(1, LJ / J.carte[0], HJ / J.carte[1]) : 1;      // une petite carte est agrandie pour remplir l'écran
/* au bord du terrain, on peut tirer le jardin plus loin : ce qui est pris sous les boutons du jeu se dégage */
const MARGE = [165, 95, 70, 125];                          // gauche, droite, haut, bas, en points de l'écran du jeu
function limites() {
  const c = cam || Gpu.camVue, b = large && J && boite(), mx = J ? Math.max(0, J.carte[0] - LJ) : 0, my = J ? Math.max(0, J.carte[1] - HJ) : 0, l = LJ - Math.min(LJ, J ? J.carte[0] : LJ) * z, h = HJ - Math.min(HJ, J ? J.carte[1] : HJ) * z;
  return [Math.min(0, l) - (b && c[0] >= mx - 3 ? MARGE[1] : 0), b && c[0] <= 3 ? MARGE[0] : 0, Math.min(0, h) - (b && c[1] >= my - 3 ? MARGE[3] : 0), b && c[1] <= 3 ? MARGE[2] : 0];
}
function placer() { z = Math.max(z, zmin()); const l = limites(); ox = Math.min(l[1], Math.max(l[0], ox)); oy = Math.min(l[3], Math.max(l[2], oy)); Gpu.monde(z, ox, oy, large && J ? J.carte : null); placerFenetre(); }
const decale = () => z > 1.01 || Math.abs(ox) > 1 || Math.abs(oy) > 1;
/* fenêtres et menus du jeu : dessinés sur 640 de large, centrés, avec leur propre zoom */
let f = 1, fx = 0, fy = 0, fenetre = null, fAnim = 0; const cote = () => Math.round((LJ - 640) / 2);
function placerFenetre() {
  fx = Math.min(0, Math.max(LJ * (1 - f), fx)); fy = Math.min(0, Math.max(HJ * (1 - f), fy)); Gpu.centrer(cote()); Gpu.fenetre(f, fx, fy, !large);
  $("vue").style.clipPath = large ? "none" : `inset(0 ${Math.max(0, LJ - (640 + cote()) * f - fx)}px 0 ${Math.max(0, cote() * f + fx)}px)`;
}
function zoomerFenetre(n, a, b) { n = Math.min(4, Math.max(1, n)); fx = a - (a - fx) * n / f; fy = b - (b - fy) * n / f; f = n; placerFenetre(); }
/* une fenêtre qui s'ouvre sur le jardin est agrandie pour remplir la hauteur de l'écran */
function ajuster(o) {
  cancelAnimationFrame(fAnim); const but = o ? Math.max(1, Math.min(1.5, (H / base - 14) / (o[3] - o[1]), (LJ - 270) / (o[2] - o[0]))) : 1, d = [f, fx, fy], t0 = performance.now();
  const g = o ? [but, LJ / 2 - ((o[0] + o[2]) / 2 + cote()) * but, (-vy + H / 2) / base - (o[1] + o[3]) / 2 * but] : [1, 0, 0]; if (!o) { [f, fx, fy] = g; return placerFenetre(); }
  const pas = () => { const k = Math.min(1, (performance.now() - t0) / 160), e = 1 - (1 - k) ** 3; [f, fx, fy] = d.map((v, i) => v + (g[i] - v) * e); placerFenetre(); if (k < 1) fAnim = requestAnimationFrame(pas); }; pas();
}
let oAv = ""; function veiller() {                        // la fenêtre est-elle ouverte, et immobile ?
  const o = large && J.gpu ? Gpu.ouverte : null, c = o ? o.map(v => Math.round(v / 6)).join() : "";
  if (!o) { if (fenetre) { fenetre = null; ajuster(null); } } else if (!fenetre && c === oAv) { fenetre = o; ajuster(o); } else if (fenetre) fenetre = o; oAv = c;
}
function suivre() {
  let n = 0; const minut = fini ? 0 : setInterval(() => {
    if (fini) return clearInterval(minut); veiller(); if (boite() && J.rentre) rentrer(); const g = ecranJeu() === J.jardin;
    if (g && J.carteLue && B && lireB(84) > 0 && (lireB(84) !== J.carte[0] || lireB(88) !== J.carte[1])) { J.carte = [lireB(84), lireB(88)]; placer(); }
    if (g !== large) { large = g; f = 1; fx = fy = 0; fenetre = null; if (g) { ox = LJ * (1 - z) / 2; oy = HJ * (1 - z) / 2; } arreter(); disposer(); }
    if (!large && f === 1 && n++ % 5 === 0) { const c = $("fond"); gc.call(c, "2d").drawImage(toile, toile.width * cote() / LJ, 0, toile.width * 640 / LJ, toile.height, 0, 0, c.width, c.height); }
  }, 100);
}
addEventListener("resize", () => setTimeout(disposer, 60)); addEventListener("orientationchange", () => setTimeout(disposer, 300));
const fixerZoom = () => localStorage.setItem("alice.zoom", z.toFixed(2));

/* ---------- doigts ----------
   un doigt qui glisse : on déplace le jardin (avec élan) ; petit toucher : clic
   objet dans les mains, ou glissé depuis la boutique : il suit le doigt et se dépose quand on lâche, comme un dossier
   deux doigts : zoom (et déplacement) ; dans les menus du jeu, le doigt est la souris */
const D = $("doigts"), SEUIL = 11, attrape = 46; let un = null, deux = null, elan = 0, cam = null;
const versToile = (x, y) => [Math.max(0, Math.min(LJ - 1, (x - vx) / base)), Math.max(0, Math.min(HJ - 1, (y - vy) / base))];
const versJardin = (x, y) => { const [a, b] = versToile(x, y); return [(a - ox) / z, (b - oy) / z]; };
const versJeu = (x, y) => { const [a, b] = versToile(x, y); return large ? Gpu.versFixe(a, b) || (fenetre && dansFenetre(a, b) ? versFen(a, b) : [(a - ox) / z, (b - oy) / z]) : versFen(a, b).map((v, i) => Math.max(0, Math.min(i ? HJ - 1 : 639, v))); };
const versFen = (a, b) => [(a - fx) / f - cote(), (b - fy) / f];
/* la fenêtre agrandie dépasse-t-elle de l'écran ? */
const deborde = () => !!fenetre && ((fenetre[2] - fenetre[0]) * f * base > W - 4 || (fenetre[3] - fenetre[1]) * f * base > H + 2);
const dansFenetre = (a, b) => { if (!fenetre) return false; const [x, y] = versFen(a, b); return x >= fenetre[0] - 4 && x <= fenetre[2] + 4 && y >= fenetre[1] - 4 && y <= fenetre[3] + 4; };
const pos = t => versJeu(t.clientX, t.clientY);
const paire = l => ({ x: (l[0].clientX + l[1].clientX) / 2, y: (l[0].clientY + l[1].clientY) / 2, d: Math.hypot(l[0].clientX - l[1].clientX, l[0].clientY - l[1].clientY) });
const borne = (v, m) => Math.max(0, Math.min(m, v));
const tient = () => large && J.tenu && boite() ? J.tenu(lireB) : false;
const surBouton = (x, y) => large && J.gpu && Gpu.surBouton(x, y);
/* Un doigt est gros et les boutons sont petits : juste à côté, ou entre le bouton et le bord de l'écran, ça compte comme le bouton.
   Retourne le point à toucher dans le jeu, ou null si c'est le jardin. */
function aimant(x, y) {
  if (!large || !J.gpu) return null; const l = Gpu.boutons, g = lireB(64) + 1; let d = 11, p = null;
  for (let i = 0; i < l.length; i += 4) {
    const [a, b, c, e] = [l[i], l[i + 1], l[i + 2], l[i + 3]]; if (c - a < 3 || e - b < 3) continue;
    const dx = x < a ? (a <= g ? 0 : a - x) : x >= c ? (c > LJ - 30 ? 0 : x - c + 1) : 0, dy = y < b ? b - y : y >= e ? (e > HJ - 40 ? 0 : y - e + 1) : 0, h = Math.hypot(dx, dy);
    if (h < d) { d = h; p = [Math.max(a + 3, Math.min(c - 4, x)), Math.max(b + 3, Math.min(e - 4, y))]; if (J.dit && c - a === 82 && e - b === 88) { if (y < b + 43) p = [a + 26, b + 27]; else if (y < b + 74) p = [a + 47, b + 55]; } if (!h && !(c - a === 82 && e - b === 88)) break; }
  } return p;
}
/* « Déposer l'outil ? » : deux petits boutons à côté d'Alice. On les vise large ; toucher ailleurs ferme la question et Alice y va. */
function question(u) {
  if (!J.dit || !boite() || lireB(116) !== 2) return; let d = 16, p = null;
  for (const o of [172, 180]) { const a = lireB(o), b = lireB(o + 4), h = Math.hypot(Math.max(a - u.x, 0, u.x - a - 32), Math.max(b - u.y, 0, u.y - b - 32)); if (h < d) { d = h; p = [a + 16, b + 16]; } }
  if (p) [u.x, u.y] = p; else mem().setInt32(B + 112, 2, true);
}
/* Le jardin suit le doigt tout de suite à l'écran ; la caméra du jeu le rattrape à son rythme. */
function glisser(mx, my) {                                 // en points d'écran
  mx /= base; my /= base; const a = ox, b = oy; ox += mx; oy += my; placer();
  if (!cam) return; const n = [borne(cam[0] - (mx - (ox - a)) / z, Math.max(0, J.carte[0] - LJ)), borne(cam[1] - (my - (oy - b)) / z, Math.max(0, J.carte[1] - HJ))];
  if (n[0] !== cam[0] || n[1] !== cam[1]) { const rx = mx - (ox - a) - (cam[0] - n[0]) * z, ry = my - (oy - b) - (cam[1] - n[1]) * z; cam = n; bouger(cam[0], cam[1]); Gpu.camera(cam); ox += rx; oy += ry; placer(); }
}
function saisir() { if (!cam && boite()) { cam = camera().map(Math.floor); Gpu.camera(cam); } }
function arreter() { cancelAnimationFrame(elan); elan = 0; cam = null; Gpu.camera(null); }
/* la souris du jeu va se ranger sur le cadre de la fenêtre : sinon une étiquette jaune cache les boutons voisins */
const ranger = () => { if (fenetre) souris("mousemove", fenetre[0] + 5, fenetre[1] + 5); };
const neutre = () => souris("mousemove", ...retrait(LJ / 2, HJ / 2));
function clic(x, y, suite) {                               // descendre, remonter : le jeu doit voir les deux
  souris("mousemove", x, y); setTimeout(() => { souris("mousedown", x, y); setTimeout(() => { souris("mouseup", x, y); if (suite) setTimeout(suite, 60); }, 70); }, 34);
}
/* objet porté : affiché un peu au-dessus du doigt, pour le voir ; près du bord, le jardin défile */
function porter(X, Y) { const [x, y] = retrait(...versJardin(X, Y - attrape)); souris("mousemove", x, y); return [x, y]; }
function defiler() {                                       // à chaque image de l'écran
  if (large && !cam && (ox > 0 || oy > 0 || ox < LJ * (1 - z) || oy < HJ * (1 - z))) placer();     // la caméra du jeu a quitté le bord
  if (un && un.mode === "porte") {
    const m = 60, v = d => d < m ? (m - d) / m * 9 : 0, dx = v(un.lx) - v(W - un.lx), dy = v(un.ly - attrape + 20) - v(H - un.ly);
    if (dx || dy) { saisir(); glisser(dx, dy); porter(un.lx, un.ly); }
  } else if (cam && !elan && !deux && !(un && un.mode === "glisse")) { const c = Gpu.camVue; if (Math.abs(Math.floor(c[0]) - cam[0]) <= 1.01 && Math.abs(Math.floor(c[1]) - cam[1]) <= 1.01) { cam = null; Gpu.camera(null); } }
}
function commencerElan(v) {
  let [a, b] = v, t = performance.now(); if (Math.hypot(a, b) < .12) return;
  const f = () => { const n = performance.now(), d = Math.min(40, n - t); t = n; const k = Math.pow(.9965, d); a *= k; b *= k; if (Math.hypot(a, b) < .02) { elan = 0; return; } glisser(a * d, b * d); elan = requestAnimationFrame(f); }; elan = requestAnimationFrame(f);
}
D.addEventListener("touchstart", ev => {
  ev.preventDefault(); if (!enJeu) return; cancelAnimationFrame(elan); elan = 0;
  if (ev.touches.length >= 2) {
    if (un) { clearTimeout(un.m); if (un.mode === "souris") souris("mouseup", sx, sy); if (un.mode === "porte") { un = null; return; } un = null; }
    deux = paire(ev.touches); deux.fen = !large || dansFenetre(...versToile(deux.x, deux.y)); deux.d0 = deux.d; deux.x0 = deux.x; deux.y0 = deux.y; deux.mode = ""; if (!deux.fen) saisir(); else ranger(); return;
  }
  const t = ev.touches[0], [tx, ty] = versToile(t.clientX, t.clientY), aim = aimant(tx, ty), [x, y] = aim || pos(t);
  un = { X: t.clientX, Y: t.clientY, x, y, mode: "", lx: t.clientX, ly: t.clientY, v: [0, 0], t: performance.now(), bouton: !!aim, porte: tient() }; un.fen = !large || (!un.bouton && !un.porte && dansFenetre(tx, ty)); if (large) zones(un.fen || !decale() && !un.porte || un.bouton); surMenu(un.fen || un.bouton); if (!un.fen && !un.bouton) question(un);
  if (un.fen) { if (f <= 1.02 || !large) souris("mousemove", x, y); un.m = setTimeout(() => { if (un && !un.mode) { un.mode = "souris"; un.bas = performance.now(); souris("mousemove", un.x, un.y); souris("mousedown", un.x, un.y); } }, f > 1.02 ? 320 : 60); return; }      // fenêtre agrandie : appui un peu plus long pour tenir un bouton
  if (un.bouton || un.porte) souris("mousemove", x, y);
  if (!un.bouton && !un.porte) un.m = setTimeout(() => { if (un && !un.mode) { un.mode = "souris"; souris("mousemove", un.x, un.y); setTimeout(() => souris("mousedown", un ? un.x : sx, un ? un.y : sy), 34); } }, 550);   // appui long : vrai glisser de souris
}, { passive: false });
D.addEventListener("touchmove", ev => {
  ev.preventDefault();
  if (ev.touches.length >= 2 && deux) {
    const p = paire(ev.touches); if (!deux.mode) { if (Math.abs(p.d - deux.d0) > 10 || Math.hypot(p.x - deux.x0, p.y - deux.y0) > 8) { deux.mode = "zoom"; deux.d = p.d; deux.x = p.x; deux.y = p.y; } return; }
    if (deux.fen) { cancelAnimationFrame(fAnim); const [a, b] = [(deux.x - vx) / base, (deux.y - vy) / base]; zoomerFenetre(f * p.d / deux.d, a, b); fx += (p.x - deux.x) / base; fy += (p.y - deux.y) / base; placerFenetre(); deux.x = p.x; deux.y = p.y; deux.d = p.d; return; }
    const n = Math.min(3, Math.max(zmin(), z * p.d / deux.d)), k = n / z, [a, b] = [(deux.x - vx) / base, (deux.y - vy) / base]; ox = a - (a - ox) * k; oy = b - (b - oy) * k; z = n; glisser(p.x - deux.x, p.y - deux.y); deux.x = p.x; deux.y = p.y; deux.d = p.d; return;
  }
  if (!un || ev.touches.length !== 1) return; const t = ev.touches[0], X = t.clientX, Y = t.clientY, loin = Math.hypot(X - un.X, Y - un.Y);
  if (!un.mode && loin > (un.fen && f < 1.02 ? 6 : SEUIL)) {
    clearTimeout(un.m);
    if (un.fen && f > 1.02 && (!large || deborde())) { un.mode = "fenetre"; un.lx = X; un.ly = Y; return; }      // on promène la fenêtre agrandie
    if (un.fen) { un.mode = "souris"; un.bas = performance.now(); souris("mousedown", un.x, un.y); }
    else if (un.porte) un.mode = "porte";
    else if (un.bouton) {                                  // glisser un article hors de la boutique : on le prend, puis il suit le doigt
      un.mode = "prend"; const u = un; clic(un.x, un.y, () => { let n = 0; const f = () => { if (un !== u) { if (tient() && u.fin) deposer(...u.fin); return; } if (tient()) { u.mode = "porte"; u.debut = performance.now(); porter(u.lx, u.ly); } else if (n++ < 12) setTimeout(f, 40); }; f(); });
    }
    else { un.mode = "glisse"; saisir(); un.lx = X; un.ly = Y; un.t = performance.now(); neutre(); return; }
  }
  if (un.mode === "souris") { const [x, y] = versJeu(X, Y); un.x = x; un.y = y; souris("mousemove", x, y); }
  else if (un.mode === "fenetre") { cancelAnimationFrame(fAnim); fx += (X - un.lx) / base; fy += (Y - un.ly) / base; placerFenetre(); }
  else if (un.mode === "porte") { zones(false); porter(X, Y); }
  else if (un.mode === "glisse") {
    const n = performance.now(), dt = Math.max(4, n - un.t), mx = X - un.lx, my = Y - un.ly; glisser(mx, my); const k = Math.min(1, dt / 40); un.v = [un.v[0] * (1 - k) + mx / dt * k, un.v[1] * (1 - k) + my / dt * k]; un.t = n;
  }
  un.lx = X; un.ly = Y;
}, { passive: false });
function deposer(X, Y) { zones(false); surMenu(false); if (surBouton(...versToile(X, Y))) return; clic(...porter(X, Y), () => zones(true)); }
function leve(ev) {
  ev.preventDefault();
  if (deux) { if (ev.touches.length >= 2) return; if (deux.mode === "zoom") { if (!deux.fen) fixerZoom(); deux.mode = "fini"; } if (ev.touches.length === 0) deux = null; return; }
  const u = un; un = null; if (!u) return; clearTimeout(u.m); if (ev.type === "touchcancel") { if (u.mode === "souris") souris("mouseup", sx, sy); return; }
  if (u.mode === "souris") { setTimeout(() => souris("mouseup", u.x, u.y), Math.max(0, 90 - (performance.now() - (u.bas || 0)))); return; }   // assez long pour que le jeu voie le clic
  if (u.mode === "glisse") { if (performance.now() - u.t < 70) commencerElan(u.v); return; }
  if (u.mode === "fenetre") return;
  if (u.mode === "porte") return deposer(u.lx, u.ly);
  if (u.mode === "prend") { u.fin = [u.lx, u.ly]; return; }
  clic(u.x, u.y, () => { if (un || !large) return; if (u.fen) return ranger(); if (u.bouton && !tient()) neutre(); else if (!u.bouton) souris("mousemove", ...retrait(u.x, u.y)); if (!u.bouton) zones(true); });
}
D.addEventListener("touchend", leve, { passive: false }); D.addEventListener("touchcancel", leve, { passive: false });

/* ---------- clavier, pour écrire le nom du joueur dans les menus du jeu ---------- */
function touche(k) {
  const n = k.length === 1 ? k.toUpperCase().charCodeAt(0) : { Backspace: 8, Enter: 13 }[k], code = k.length > 1 ? k : /[a-z]/i.test(k) ? "Key" + k.toUpperCase() : /\d/.test(k) ? "Digit" + k : k === " " ? "Space" : "";
  const ev = (t, c) => { const e = new KeyboardEvent(t, { key: k, code, bubbles: true, cancelable: true }); for (const p of ["keyCode", "which", "charCode"]) Object.defineProperty(e, p, { value: p === "charCode" && t !== "keypress" ? 0 : c }); e.duJeu = true; document.body.dispatchEvent(e); };
  ev("keydown", n); if (k.length === 1) ev("keypress", k.charCodeAt(0)); setTimeout(() => ev("keyup", n), 70);
}
const file = []; let ecrit = false; function taper(k) { file.push(k); if (ecrit) return; ecrit = true; const f = () => { if (!file.length) { ecrit = false; return; } touche(file.shift()); setTimeout(f, 150); }; f(); }
$("bClavier").onclick = () => { const s = $("saisie"); s.hidden = false; s.value = ""; s.dataset.av = ""; s.focus(); };
$("saisie").oninput = e => { const s = e.target, a = s.dataset.av, v = s.value.normalize("NFD").replace(/[^ -~]/g, ""); let i = 0; while (i < a.length && i < v.length && a[i] === v[i]) i++; for (let n = a.length; n > i; n--) taper("Backspace"); for (const c of v.slice(i)) taper(c); s.dataset.av = v; };
$("saisie").onblur = () => { $("saisie").hidden = true; };
for (const t of ["keydown", "keypress", "keyup"]) $("saisie").addEventListener(t, e => { e.stopPropagation(); if (t === "keydown" && e.key === "Enter") $("saisie").blur(); });

/* ---------- boutons ---------- */
function bulle(t, ms) { $("bulle").textContent = t; $("bulle").hidden = !t; if (ms) setTimeout(() => { if ($("bulle").textContent === t) $("bulle").hidden = true; }, ms); }
let mt = 0; function temoin(t) { const e = $("temoin"); e.textContent = "✓ " + t; e.classList.add("vu"); clearTimeout(mt); mt = setTimeout(() => e.classList.remove("vu"), 1600); }
$("bMenu").onclick = () => { $("menu").hidden = !$("menu").hidden; $("bVue").textContent = z > zmin() + .05 ? "Vue complète" : "Zoom"; };
$("bVue").onclick = () => { $("menu").hidden = true; if (!large) return; const k = (z > zmin() + .05 ? zmin() : zmin() * 1.6) / z; z *= k; ox = LJ / 2 - (LJ / 2 - ox) * k; oy = HJ / 2 - (HJ / 2 - oy) * k; fixerZoom(); placer(); };
$("bAide").onclick = () => { $("menu").hidden = true; $("aide").hidden = false; };
document.querySelectorAll("[data-ferme]").forEach(b => b.onclick = () => { $(b.dataset.ferme).hidden = true; });
document.querySelectorAll("[data-jeu]").forEach(b => b.onclick = () => jouer(b.dataset.jeu));

document.addEventListener("gesturestart", e => e.preventDefault()); document.addEventListener("dblclick", e => e.preventDefault());
if ("serviceWorker" in navigator && isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if (location.hostname === "127.0.0.1") window.essai = { zones, ecrire: (o, v) => mem().setInt32(B + o, v, true), souris, tient, surBouton, boite: o => lireB(o), ecranJeu, camera, sauverMaintenant, signature, envoyer, versEcran: (x, y) => { const c = ((x + cote()) * f + fx) * base + vx, d = (y * f + fy) * base + vy; return [c, d]; }, geler, get gele() { return gele; }, get vue() { return { f, fx, fy, fenetre, W, H, z, ox, oy, base, vx, vy, large, un: un && un.mode, cam }; }, JEUX };
ouvrir();
})();
