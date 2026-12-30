"use strict";
/* Synchronisation de la sauvegarde avec un dépôt GitHub privé.
   Règles : on n'écrase jamais une version en ligne qu'on n'a pas vue; l'appareil qui joue le dit en ligne (ouvert.json);
   avant de partir ou de reprendre, on regarde toujours si l'autre a joué; rien n'est tranché sans qu'une copie soit rangée en ligne. */
const Sync = (() => {
  const API = location.hostname === "127.0.0.1" ? location.origin + "/api" : "https://api.github.com";   // la clé ne part jamais ailleurs
  const DEPOT = "LensBrothers/alice-sauvegardes", fichier = j => j + "/partie.bin";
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

  /* Alice 1 : jour (à partir de 0) et moment du jour (225000 par journée), écrits dans resume.bin */
  const PARJOUR = 225000, PEU = 25000;                      // peu : environ deux minutes de vrai jeu
  function horloge(j, b) {
    if (j !== "alice1" || !b) return -1;
    try {
      const f = b.indexOf(10); let o = f + 1;
      for (const [n, t] of JSON.parse(new TextDecoder().decode(b.subarray(0, f)))) {
        if (n === "resume.bin") { const v = new DataView(b.buffer, b.byteOffset + o, t), d = v.getInt32(70924, true), m = v.getInt32(70928, true); return d < 0 || d > 1e5 || m < 0 || m > 2 * PARJOUR ? -1 : d * PARJOUR + m; }
        o += t;
      }
    } catch (e) {} return -1;
  }
  const dire = t => { if (!(t >= 0)) return ""; const m = Math.floor(t % PARJOUR * 540 / PARJOUR); return "jour " + (Math.floor(t / PARJOUR) + 1) + ", " + (8 + Math.floor(m / 60)) + " h " + String(m % 60).padStart(2, "0"); };
  /* Les deux ont avancé : laquelle garder sans déranger personne? "tel", "ligne", ou "" s'il faut demander */
  function decider(ici, ligne, commune, sauve) {
    if (ici < 0 || ligne < 0) return ""; if (sauve && ligne >= ici) return "ligne"; if (commune < 0) return "";
    const pi = ici >= commune && ici - commune < PEU, pl = ligne >= commune && ligne - commune < PEU;
    if (pl && ici > ligne) return "tel"; if (pi && ligne >= ici) return "ligne"; return "";
  }

  /* ce qu'il y a en ligne pour ce jeu : {sha, ouvert} */
  async function dossier(j) {
    const d = await req("/contents/" + j); if (d.status === 404) return { sha: null, ouvert: { ferme: true } }; if (!d.ok) throw erreur(d, "GitHub");
    const l = await d.json(), f = l.find(x => x.path === fichier(j)), q = l.find(x => x.path === j + "/ouvert.json"); let ouvert = { ferme: true };
    if (q) { const r = await req("/contents/" + q.path, { accept: "application/vnd.github.raw+json" }); if (!r.ok) throw erreur(r, "GitHub"); try { ouvert = JSON.parse(await r.text()); } catch (e) {} ouvert.sha = q.sha; }
    return { sha: f ? f.sha : null, ouvert };
  }
  const jeton = [...crypto.getRandomValues(new Uint8Array(8))].map(v => v.toString(16).padStart(2, "0")).join("");
  const ailleurs = o => !o.ferme && !!o.appareil && !/iphone/i.test(o.appareil);
  /* on dit en ligne que l'iPhone joue, ou qu'il a fini */
  async function annoncer(j, joue) {
    for (let i = 0; i < 4; i++) {
      const { ouvert: o } = await dossier(j); if (!joue && (o.ferme || ailleurs(o))) return;
      try { await deposer(j + "/ouvert.json", new TextEncoder().encode(JSON.stringify(joue ? { appareil: "iPhone", depuis: new Date().toISOString(), jeton } : { ferme: true })), joue ? "iPhone : jeu ouvert" : "iPhone : jeu fermé", o.sha); return; }
      catch (e) { if (!e.conflit) throw e; await new Promise(r => setTimeout(r, 400)); }
    }
  }
  /* L'iPhone peut-il continuer sa partie? "oui", ou "non" si l'ordi a joué ou joue entre-temps */
  async function toujours(j) {
    const d = await dossier(j); if (ailleurs(d.ouvert)) return "non";
    const base = await lire(j + ".base"); if (!d.sha || d.sha === base) return "oui";
    const b = await lire(j + ".partie"); if (b && await empreinte(b) === d.sha) { await ecrire(j + ".base", d.sha); return "oui"; }   // notre envoi était bien arrivé
    return "non";
  }

  /* {sha, date, appareil, ouvert} de la version en ligne, ou null s'il n'y en a pas */
  async function enLigne(j) {
    const r = await req("/commits?per_page=1&path=" + encodeURIComponent(fichier(j)));
    if (r.status === 409) return null;                       // dépôt vide
    if (!r.ok) throw erreur(r, "GitHub");
    const l = await r.json(), d = await dossier(j); if (!d.sha) return null;
    const c = l[0] && l[0].commit;
    return { sha: d.sha, ouvert: d.ouvert, date: c ? c.committer.date : null, appareil: c ? c.message.split("\n")[0] : "" };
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

  /* une version déjà en ligne, ou null */
  async function blob(sha) { if (!sha) return null; try { const r = await req("/git/blobs/" + sha, { accept: "application/vnd.github.raw+json" }); if (!r.ok) return null; const b = new Uint8Array(await r.arrayBuffer()); return await empreinte(b) === sha ? b : null; } catch (e) { return null; } }
  async function deCote(sha) { const r = await req("/contents/conflits"); if (r.status === 404) return false; if (!r.ok) throw erreur(r, "GitHub"); return (await r.json()).some(f => f.sha === sha); }
  /* met une version de côté en ligne, une seule fois */
  async function ranger(j, b, nom) {
    if (await deCote(await empreinte(b))) return;
    for (let i = 0; ; i++) { try { await deposer("conflits/" + j + "-" + horodate() + "-" + nom + ".bin", b, "Partie mise de côté (" + nom + ")"); return; } catch (e) { if (!e.conflit || i > 2) throw e; await new Promise(r => setTimeout(r, 400)); } }
  }

  /* Décide quoi faire. Retourne {etat:"pret"|"conflit"|"ailleurs"|"horsligne", t: horloge du jeu, ...} */
  async function preparer(j, force) {
    const local = await lire(j + ".partie"), base = await lire(j + ".base"), t = horloge(j, local);
    let r;
    try { r = await enLigne(j); }
    catch (e) { if (e.status === 401 || e.status === 403) throw e; if (e.status === 404) throw Object.assign(new Error("dépôt introuvable avec cette clé"), { status: 403 }); return { etat: "horsligne", local: !!local, t }; }
    const L = local ? await empreinte(local) : null, pret = async (x = {}) => ({ etat: "pret", info: r, local: true, t: horloge(j, await lire(j + ".partie")), ...x });
    if (!r) { if (local) await envoyer(j, null); return { etat: "pret", info: null, local: !!local, t }; }
    if (ailleurs(r.ouvert) && !force) { if (L && L !== base && L !== r.sha) await ranger(j, local, "iphone"); return { etat: "ailleurs", info: r, depuis: r.ouvert.depuis, t }; }
    if (L === r.sha) { await ecrire(j + ".base", r.sha); return pret(); }
    if (!L || L === base) { await prendre(j, r); return pret({ recu: true }); }
    if (base === r.sha) { try { await envoyer(j, r.sha); } catch (e) { if (!e.conflit) throw e; return preparer(j, force); } return pret({ envoye: true }); }
    /* les deux ont avancé : d'abord la sûreté, ensuite le choix */
    const enl = await telecharger(fichier(j)); if (await empreinte(enl) !== r.sha) throw new Error("la partie reçue est incomplète");
    const tl = horloge(j, enl), sauve = !(await deCote(L)) && !!(await blob(L)); if (!sauve) await ranger(j, local, "iphone");
    const c = decider(t, tl, horloge(j, await blob(base)), sauve);
    if (c) { await trancher(j, c, r); r = await enLigne(j); return pret({ tranche: c }); }
    return { etat: "conflit", info: r, dateLocale: await lire(j + ".date"), t, tl };
  }
  async function garderAvant(j) { const v = await lire(j + ".partie"); if (v) await ecrire(j + ".avant", v); }
  async function prendre(j, r) {
    const b = await telecharger(fichier(j));
    if (await empreinte(b) !== r.sha) throw new Error("la partie reçue est incomplète");
    await garderAvant(j); await ecrire(j + ".partie", b); await ecrire(j + ".base", r.sha); await ecrire(j + ".date", r.date);
  }
  async function envoyer(j, sha) {
    const b = await lire(j + ".partie"), s = await deposer(fichier(j), b, "iPhone\n\n" + dire(horloge(j, b)) + (window.vitesse && vitesse() ? "\n" + vitesse() : ""), sha || undefined);
    await ecrire(j + ".base", s); return s;
  }
  /* L'autre version est toujours mise de côté dans conflits/ avant de trancher */
  async function trancher(j, garder, r) {
    if (garder === "ligne") { await ranger(j, await lire(j + ".partie"), "iphone"); await prendre(j, r); }
    else { await ranger(j, await telecharger(fichier(j)), "enligne"); await envoyer(j, r.sha); }
  }
  async function enregistrer(j, b) { await ecrire(j + ".partie", b); await ecrire(j + ".date", new Date().toISOString()); }
  /* "pareil", "envoye", "attente" (pas d'Internet) ou "ailleurs" (l'ordi a joué ou joue) */
  async function pousser(j) {
    try {
      for (let i = 0; i < 4; i++) {
        const c = await toujours(j), base = await lire(j + ".base"), b = await lire(j + ".partie"), pareil = !b || await empreinte(b) === base;
        if (c === "non") { if (!pareil) await ranger(j, b, "iphone"); return "ailleurs"; }
        if (pareil) return "pareil";
        try { await envoyer(j, base); return "envoye"; } catch (e) { if (!e.conflit) throw e; }
        await new Promise(r => setTimeout(r, 400));
      }
    } catch (e) {} return "attente";
  }
  async function jeu(j, progres) {
    let z = await lire(j + ".jeu"); if (z) return z;
    progres("Je télécharge le jeu, une seule fois…"); z = await telecharger("jeu/" + j + ".zip", 180000); await ecrire(j + ".jeu", z); return z;
  }
  return { preparerHorloge: async j => horloge(j, await lire(j + ".partie")), cle, lire, ecrire, preparer, trancher, enregistrer, pousser, jeu, toujours, annoncer, dire, decider };
})();
