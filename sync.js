"use strict";
/* Synchronisation de la sauvegarde avec un dépôt GitHub privé.
   Règle : on n'écrase jamais une version en ligne qu'on n'a pas vue. */
const Sync = (() => {
  const API = location.hostname === "127.0.0.1" ? location.origin + "/api" : "https://api.github.com";   // la clé ne part jamais ailleurs
  const DEPOT = "LensBrothers/alice-sauvegardes", FICHIER = "alice1/partie.bin", JEU = "jeu/alice1.zip";
  const cle = () => localStorage.getItem("alice.cle") || "";
  /* petite base locale */
  const bd = new Promise((ok, non) => { const r = indexedDB.open("alice", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
  const lire = async k => { const d = await bd; return new Promise((ok, non) => { const r = d.transaction("kv").objectStore("kv").get(k); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); }); };
  const ecrire = async (k, v) => { const d = await bd; return new Promise((ok, non) => { const t = d.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = () => ok(); t.onerror = () => non(t.error); }); };

  async function req(chemin, opt = {}) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), opt.delai || 20000);
    try {
      return await fetch(API + "/repos/" + DEPOT + chemin, { method: opt.method || "GET", body: opt.body, cache: "no-store", signal: c.signal,
        headers: { Authorization: "Bearer " + cle(), Accept: opt.accept || "application/vnd.github+json" } });
    } finally { clearTimeout(t); }
  }
  const erreur = (r, quoi) => Object.assign(new Error(quoi + " (" + r.status + ")"), { status: r.status });
  /* même calcul que git : sha1("blob <taille>\0" + contenu) */
  async function empreinte(b) {
    const t = new TextEncoder().encode("blob " + b.length + "\0"), x = new Uint8Array(t.length + b.length); x.set(t); x.set(b, t.length);
    return [...new Uint8Array(await crypto.subtle.digest("SHA-1", x))].map(v => v.toString(16).padStart(2, "0")).join("");
  }
  function b64(b) { let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); }

  /* {sha, date, appareil} de la version en ligne, ou null s'il n'y en a pas */
  async function enLigne() {
    const r = await req("/commits?per_page=1&path=" + encodeURIComponent(FICHIER));
    if (r.status === 409) return null;                       // dépôt vide
    if (!r.ok) throw erreur(r, "GitHub");
    const l = await r.json();
    const d = await req("/contents/alice1");
    if (d.status === 404) return null;
    if (!d.ok) throw erreur(d, "GitHub");
    const f = (await d.json()).find(x => x.path === FICHIER);
    if (!f) return null;
    const c = l[0] && l[0].commit;
    return { sha: f.sha, date: c ? c.committer.date : null, appareil: c ? c.message.split("\n")[0] : "" };
  }
  async function telecharger(chemin, delai) {
    const r = await req("/contents/" + chemin, { accept: "application/vnd.github.raw+json", delai });
    if (!r.ok) throw erreur(r, "Téléchargement");
    return new Uint8Array(await r.arrayBuffer());
  }
  async function deposer(chemin, octets, message, sha) {
    const r = await req("/contents/" + chemin, { method: "PUT", delai: 60000, body: JSON.stringify({ message, content: b64(octets), sha }) });
    if (r.status === 409 || r.status === 422) throw Object.assign(new Error("conflit"), { conflit: true });
    if (!r.ok) throw erreur(r, "Envoi");
    return (await r.json()).content.sha;
  }
  const horodate = () => new Date().toISOString().replace(/[:.]/g, "-");

  /* Décide quoi faire. Retourne {etat:"pret"|"conflit"|"horsligne", ...} */
  async function preparer() {
    const local = await lire("partie"), base = await lire("base");
    let r;
    try { r = await enLigne(); }
    catch (e) { if (e.status === 401 || e.status === 403 || e.status === 404) throw e; return { etat: "horsligne", local: !!local }; }
    const L = local ? await empreinte(local) : null;
    if (!r) { if (local) await envoyer(null); return { etat: "pret", info: null, local: !!local }; }
    if (L === r.sha) { await ecrire("base", r.sha); return { etat: "pret", info: r, local: true }; }
    if (!L || L === base) { await prendre(r); return { etat: "pret", info: r, local: true, recu: true }; }
    if (base === r.sha) { await envoyer(r.sha); return { etat: "pret", info: r, local: true, envoye: true }; }
    return { etat: "conflit", info: r, dateLocale: await lire("date") };
  }
  async function prendre(r) {
    const b = await telecharger(FICHIER);
    if (await empreinte(b) !== r.sha) throw new Error("La partie reçue est incomplète");
    const vieux = await lire("partie"); if (vieux) await ecrire("partie.avant", vieux);
    await ecrire("partie", b); await ecrire("base", r.sha); await ecrire("date", r.date);
  }
  async function envoyer(sha) {
    const b = await lire("partie");
    const s = await deposer(FICHIER, b, "iPhone", sha || undefined);
    await ecrire("base", s); return s;
  }
  /* L'autre version est toujours mise de côté dans conflits/ avant de trancher */
  async function trancher(garder, r) {
    if (garder === "ligne") { await deposer("conflits/" + horodate() + "-iphone.bin", await lire("partie"), "Partie iPhone mise de côté"); await prendre(r); }
    else await envoyer(r.sha);                               // l'ancienne reste dans l'historique
  }
  async function enregistrer(b) {                            // après une partie
    const vieux = await lire("partie"); if (vieux) await ecrire("partie.avant", vieux);
    await ecrire("partie", b); await ecrire("date", new Date().toISOString());
  }
  async function pousser() {
    const base = await lire("base"), b = await lire("partie");
    if (await empreinte(b) === base) return "pareil";
    try { await envoyer(base); return "envoye"; } catch (e) { return e.conflit ? "conflit" : "attente"; }
  }
  async function jeu(progres) {
    let z = await lire("jeu"); if (z) return z;
    progres("Je télécharge le jeu, une seule fois…"); z = await telecharger(JEU, 120000); await ecrire("jeu", z); return z;
  }
  return { cle, lire, ecrire, preparer, trancher, enregistrer, pousser, jeu };
})();
