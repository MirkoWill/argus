
"use strict";
if (window.top !== window.self) { document.body.textContent = "ARGUS läuft nicht in fremden Seiten."; throw new Error("Rahmen"); }
if (location.protocol === "http:" && location.hostname !== "localhost") { location.replace("https://" + location.host + location.pathname); throw new Error("Unverschlüsselt"); }

const $ = id => document.getElementById(id);
const schirm = $("schirm"), eingabe = $("eingabe");
let letzte = 0, sitzung = "", benutzer = "", treffer = [], kopf = [], wartet = false, erwartet = null, vorgang = "";

// Gelesen wird von oben: Gerollt wird nur nach unten und nur, bis der Anfang des neuen Textes (anker) unter der Kopfzeile steht.
let anker = null;
const rand = () => ({ oben: document.querySelector("header").offsetHeight,
  unten: innerHeight - document.querySelector("footer").offsetHeight - $("eingabezeile").offsetHeight });
const runter = () => {
  const r = rand(), ende = schirm.getBoundingClientRect().bottom - r.unten;
  const start = anker && anker.isConnected ? anker.getBoundingClientRect().top - r.oben - 12 : Infinity;
  const weg = Math.ceil(Math.min(ende, start));
  if (weg > 1) scrollBy(0, weg);
  leiste();
};
// Neuer Anfang nur, wenn die Zeile schon weit unten steht. Sonst bleibt die Seite ruhig stehen.
const ankern = d => { if (d.getBoundingClientRect().top > innerHeight / 2) anker = d; };
const zumEnde = () => { runter(); requestAnimationFrame(runter); setTimeout(runter, 150); };

/* ---------- Seiten: jeder Befehl beginnt eine neue, ZURÜCK holt die vorige ---------- */
let seiten = [];
function neueSeite() {
  if (schirm.firstChild) {
    const alt = document.createDocumentFragment(), y = scrollY;
    alt.append(...schirm.childNodes);
    seiten.push({ alt, y, auswahl, treffer, kopf, letzte, dialog });
    if (seiten.length > 30) seiten.shift();
  }
  dialog = null;
  erwartet = null;
  auswahl = [];
  frage("BEFEHL:");
  anker = schirm; // ohne eigene Überschrift: von oben lesen
  scrollTo(0, 0);
}
function zurueck() {
  const s = seiten.pop();
  if (!s) return zeile("DAS IST DIE ERSTE SEITE.");
  schirm.textContent = "";
  schirm.append(s.alt);
  ({ auswahl, treffer, kopf, letzte, dialog } = s);
  erwartet = null;
  frage(dialog ? dialog.text + " (J/N)?" : "BEFEHL:");
  anker = schirm.firstChild;
  scrollTo(0, s.y);
  leiste();
}
// Blättern um eine Bildschirmhöhe; zwei Zeilen bleiben zur Orientierung stehen.
const lage = () => {
  const r = rand(), sicht = Math.max(100, r.unten - r.oben), schritt = sicht - 48;
  const amEnde = scrollY + innerHeight >= document.documentElement.scrollHeight - 3;
  const rest = amEnde ? 0 : schirm.getBoundingClientRect().bottom - r.unten;
  const von = Math.max(1, Math.ceil((rest + scrollY) / schritt - 0.02) + 1);
  return { schritt, von, ende: rest < 5, seite: rest < 5 ? von : Math.min(Math.max(1, von - 1), Math.floor(scrollY / schritt + 0.05) + 1) };
};
const blaettern = () => { const l = lage(); if (!l.ende) scrollBy(0, l.schritt); else if (offeneListe()) offeneListe().laden(); leiste(); };
// Lange Namenslisten: Der Rest wird nachgeladen, sobald das Ende näher kommt.
const offeneListe = () => [...schirm.querySelectorAll(".nachladen")].pop();
function leiste() {
  document.documentElement.style.setProperty("--fuss", document.querySelector("footer").offsetHeight + "px");
  $("leiste").hidden = !sitzung;
  if (!sitzung) return;
  $("ja").hidden = $("nein").hidden = !dialog;
  $("zurueck").hidden = !seiten.length;
  $("filter").hidden = !(gefunden() || treffer.filtern) || !!dialog;
  $("zurueck").textContent = schmal() && !$("filter").hidden ? "◄" : "◄ ZURÜCK";
  const l = lage(), mehr = $("mehr");
  mehr.hidden = l.von < 2;
  const offen = offeneListe();
  mehr.disabled = l.ende && !offen;
  mehr.textContent = (l.ende && !offen ? "ENDE " : schmal() && !$("filter").hidden ? (innerWidth < 400 ? "▼ " : "WEITER ") : "WEITER ▼ ") + l.seite + "/" + l.von + (offen ? "+" : "");
  if (offen && !offen.fehler && offen.getBoundingClientRect().top < 2 * innerHeight) offen.laden();
}
addEventListener("scroll", () => leiste(), { passive: true });
// Am Handy verdeckt die Tastatur den halben Text. Nach der Anmeldung öffnet sie sich nur beim Tippen auf die Eingabezeile.
const handy = matchMedia("(pointer:coarse)").matches;
const fokus = () => { if (!handy || (sitzung ? erwartet : vorgang || benutzer || !geraet())) eingabe.focus({ preventScroll: true }); };
// Nummerierte Auswahl: Zahl eingeben oder antippen. Ziel ist ein Befehl oder eine Funktion.
function wahl(liste) {
  liste.forEach(([text, ziel]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "treffer wahl";
    auswahl.push(b);
    b.textContent = String(auswahl.length).padStart(4) + "  " + text;
    b.ziel = ziel; // die Prüfung vergleicht jede Auswahl mit den Befehlen
    b.onclick = () => { if (!wartet) typeof ziel === "function" ? ziel() : befehl(ziel); };
    schirm.appendChild(b);
  });
  zumEnde();
}
const wieWeiter = liste => { zeile(""); zeile("WIE WEITER?  ZAHL EINGEBEN ODER ANTIPPEN", "dim"); wahl(liste); };
function menue() {
  const w = [["PERSONEN", [["PERSON SUCHEN", "PERSON SUCHEN"], ["VERFOLGTE UND OPFER", "VERFOLGTE"], ["VERFAHREN GEGEN GRUPPEN", "VERFAHREN"], ["PARTEI UND STAAT", "STAAT"], ["MERKLISTE", "MERKLISTE"], ["ALLE NOTIZEN", "NOTIZEN"]]],
    ["RECHERCHE", [["BEZIEHUNGSNETZ EINER PERSON", () => { neueSeite(); treffer = []; letzte = 0; netz(); }], ["UMFELD EINER PERSON", () => { neueSeite(); treffer = []; letzte = 0; umfeld(); }], ["SUCHE OHNE NAMEN", "MERKMALE"], ["NAMENSLISTE PRÜFEN", "NAMENSLISTE"], ["WER STEHT IN MEHREREN LISTEN?", "MEHRFACH"], ["ORTSPROFIL", "ORTSPROFIL"], ["AUFFÄLLIGE EINTRÄGE", "AUFFÄLLIG"], ["VERKNÜPFUNGEN ZWISCHEN PERSONEN", "VERKNÜPFUNGEN"], ["RECHERCHE-MAPPEN", "MAPPEN"], ["UNBESTÄTIGTE FUNDE", "FUNDE"], ["QUELLEN", "QUELLEN"]]],
    ["DIENSTSTELLEN", [["AUFBAU DES MFS", "ORGANISATION"], ["GESCHICHTE DER EINHEITEN", "GESCHICHTE ALLE"], ["EINHEITEN ALS GRAFIK", "EINHEITEN"], ["PROFIL: EINHEITEN IM VERGLEICH", "PROFIL"], ["KREISE UND BEZIRKE", "KREIS"], ["STATISTIK", "STATISTIK"], ["ANZAHL PERSONEN", "ANZAHL PERSONEN"], ["HERKUNFT DER MITARBEITERLISTE", "LISTE"], ["WER IN DER LISTE FEHLT", "LÜCKEN"]]],
    ["NACHSCHLAGEN", [["LEXIKON DER BEGRIFFE", "LEXIKON"], ["LEBENSLÄUFE DER FÜHRUNG", "BIOGRAFIE"], ["DIE AUFLÖSUNG 1989 UND 1990", "AUFLÖSUNG"], ["WAS DANACH GESCHAH", "DANACH"], ["DIE SED UND DAS MFS", "PARTEI"], ["BESCHLÜSSE DER SED UND DER REGIERUNG", "BESCHLÜSSE"], ["DIE ERSTEN LEITER 1950 BIS 1951", "ANFANGSJAHRE"], ["DAS MFS IM AUSLAND", "AUSLAND"], ["DAS MFS IN BERICHTEN DER CIA", "CIA"], ["DAS MFS IN AKTEN DES WESTENS", "WESTAKTEN"], ["KARTE DER BEZIRKE UND KREISE", "KARTE"], ["FÜHRUNG DER BEZIRKE", "FÜHRUNG"], ["ZEITSTRAHL DER AMTSZEITEN", "ZEITSTRAHL"], ["DIE VOLKSKAMMER UND IHRE MITGLIEDER", "VOLKSKAMMER"], ["JUSTIZ: GERICHTE UND STAATSANWÄLTE", "JUSTIZ"], ["STICHTAG: EIN JAHR IM QUERSCHNITT", "STICHTAG"], ["CHRONIK DES MFS", "CHRONIK"], ["BEFEHLE UND WEISUNGEN 1950 BIS 1971", "WEISUNGEN"], ["MEDIATHEK: FILME, FOTOS, DOKUMENTE", "MEDIATHEK"], ["BEKANNTE FÄLLE", "FÄLLE"], ["HAFTANSTALTEN DES MFS", "HAFT"], ["OBJEKTE: ANSCHRIFTEN UND LEITER", "OBJEKTE"], ["DIENSTGRADE", "DIENSTGRADE"], ["AKTENEINSICHT BEANTRAGEN", "AKTENEINSICHT"]]],
    ["BEDIENUNG", [["ALLE BEFEHLE", "HILFE"]]]];
  w.forEach(([kopfzeile, liste]) => { zeile(""); zeile(kopfzeile, "dim"); wahl(liste); });
  zeile("");
  zeile("ZAHL EINGEBEN ODER ANTIPPEN.", "dim");
}
if (window.ResizeObserver) new ResizeObserver(runter).observe(schirm);
// Nur wenn die Tastatur aufgeht oder das Handy gedreht wird. Die Browserleiste löst beim Lesen auch "resize" aus.
let masse = [innerWidth, innerHeight];
addEventListener("resize", () => {
  const [b, h] = masse;
  masse = [innerWidth, innerHeight];
  if (innerWidth !== b || h - innerHeight > 120) zumEnde();
});
// Auf schmalen Schirmen (Handy) ist alles 48 statt 60 Zeichen breit; app.css passt die Schrift dazu an.
const schmal = () => innerWidth <= 600;
const strich = zeichen => zeichen.repeat(schmal() ? 48 : 60);
const fuellen = (text, breit, eng) => (text + " ").padEnd(schmal() ? eng : breit, ".") + " ";
// Umgebrochene Zeilen rücken unter ihren Textanfang ein (auch hinter "- " und "NAME ..... ").
function einzug(d, text) {
  // Trennlinien brechen nie um: Manche Handys zeichnen diese Zeichen breiter als Buchstaben.
  if (/^[─═]+$/.test(text)) { d.style.whiteSpace = "pre"; d.style.overflow = "hidden"; return; }
  const n = text.match(/^(?:[^.]*\.{2,} | *(?:[-·] |\d{4}  )?)/)[0].length;
  if (!n || text.includes("\n")) return;
  d.style.paddingLeft = n + "ch";
  d.style.textIndent = -n + "ch";
}
function blatt(zeilen) {   // gibt den druckbaren Block zurück
  schirm.querySelectorAll(".druckbar").forEach(e => e.classList.remove("druckbar"));
  const block = document.createElement("div");
  block.className = "druckbar";
  zeilen.join("\n").split("\n").forEach(text => {
    const d = document.createElement("div");
    d.textContent = text || " ";
    einzug(d, text);
    block.appendChild(d);
  });
  schirm.appendChild(block);
  return block;
}
const frage = text => { $("frage").textContent = text; };
function zeile(text, klasse) {
  const d = document.createElement("div");
  d.textContent = text || " ";
  if (klasse) d.className = klasse;
  einzug(d, d.textContent);
  schirm.appendChild(d);
  zumEnde();
  return d;
}
const linie = () => zeile(strich("─"), "dim");

// Solange der Rechner arbeitet, gibt es keine Eingabeaufforderung.
/** dazu: zweite Anfrage zur selben Seite; scheitert sie, kommt null. */
function server(funktion, args, weiter, dazu) {
  wartet = true;
  $("eingabezeile").classList.add("wartet");
  const text = ["webSuche", "webEinheit", "webOrganigramm", "webDossier", "webIm", "webMerkliste", "webStatistik", "webKarte", "webNetz", "webMerkmale", "webNamensliste", "webAbgleich", "webUmfeld", "webOrtsprofil", "webAuffaellig"].includes(funktion) ? "SUCHE IM DATENBESTAND" : "SYSTEM ARBEITET";
  const anzeige = zeile("");
  const start = Date.now();
  let schritt = 0;
  const zeichnen = () => {
    const sekunden = Math.floor((Date.now() - start) / 1000);
    anzeige.textContent = text + " - BITTE WARTEN  " + "|/-\\"[schritt++ % 4] + "  " + sekunden + " SEK";
  };
  zeichnen();
  const takt = setInterval(zeichnen, 250);
  const fertig = () => {
    clearInterval(takt);
    anzeige.remove();
    wartet = false;
    $("eingabezeile").classList.remove("wartet");
    fokus();
    zumEnde();
  };
  Promise.all([aufruf(funktion, args), dazu]).then(([r, d]) => { fertig(); weiter(r, d); }, () => {
    fertig();
    zeile("KEINE VERBINDUNG ZUM RECHNER. BITTE ERNEUT VERSUCHEN.", "invers");
    if (!sitzung && !vorgang) anmeldung();
  });
}

// Bei Google über google.script.run, auf der eigenen Seite über fetch ohne jede Google-Anmeldung.
const API = "https://script.google.com/macros/s/AKfycbyRkIEaH3sCPKNI1lGnOskHUWWbb4t4dvHJg7W-elsgBY09n2aPGzPBFWXbQ3gsKAi2/exec";
function aufruf(funktion, args) {
  if (window.google && google.script) {
    return new Promise((ok, nein) => google.script.run.withSuccessHandler(ok).withFailureHandler(nein)[funktion](...args));
  }
  return fetch(API, { method: "POST", credentials: "omit", body: JSON.stringify({ f: funktion, a: args, v: 2 }) }).then(r => r.json()).then(r => {
    if (!r || !r.veraltet) return r;
    // Die Seite ist zu alt: neu laden, die Sitzung läuft danach weiter. Nur einmal, falls die neue Seite noch nicht überall liegt.
    let schon = "ja";
    try { schon = sessionStorage.getItem("argus_veraltet"); sessionStorage.setItem("argus_veraltet", "ja"); } catch (e) { /* Speicher gesperrt */ }
    if (schon) return r;
    fetch(location.pathname, { cache: "reload", credentials: "omit" }).finally(() => location.reload());
    return new Promise(() => {});
  });
}

/* ---------- Fingerabdruck: das Gerät beweist, dass es seinen Schlüssel hat ---------- */
// Gemerkt wird nur die Kennung, nie ein Passwort. "nein" heißt: nicht wieder fragen.
const lager = wert => { try { if (wert === undefined) return localStorage.getItem("argus_geraet") || ""; wert ? localStorage.setItem("argus_geraet", wert) : localStorage.removeItem("argus_geraet"); } catch (e) { /* Speicher gesperrt */ } return ""; };
// Der Schlüssel der Zulassung und das Kennzeichen zum Vergleich mit der Tabelle. Ohne Passwort und Code öffnet er nichts.
const zulassung = wert => { try { if (wert === undefined) return localStorage.getItem("argus_zulassung") || ""; wert ? localStorage.setItem("argus_zulassung", wert) : localStorage.removeItem("argus_zulassung"); } catch (e) { /* Speicher gesperrt */ } return ""; };
const schluessel = () => zulassung().split(" ")[0];
const geraet = () => (/^[\w-]{20,300}$/.test(lager()) ? lager() : "");
const aus64 = t => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), z => z.charCodeAt(0));
const in64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const kannFinger = async () => { try { return !(window.google && google.script) && !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch (e) { return false; } };
const geraetName = () => ((navigator.userAgent.match(/Android|iPhone|iPad|Windows|Macintosh|Linux/) || ["Gerät"])[0] + " " + new Date().toLocaleDateString("de-DE")).replace("ä", "ae");
async function geraetFragen() {
  if (lager() || !await kannFinger() || !sitzung || dialog || erwartet) return;
  frageJN(handy ? "DIESES HANDY MERKEN UND KÜNFTIG PER FINGER ANMELDEN" : "DIESEN COMPUTER MERKEN UND KÜNFTIG OHNE CODE ANMELDEN", geraetMerken, () => { lager("nein"); zeile("GUT. SPÄTER GEHT ES MIT:  GERÄT MERKEN", "dim"); });
}
async function geraetMerken() {
  if (!await kannFinger()) return zeile("DIESES GERÄT KANN DAS NICHT. BITTE ZUERST EINE BILDSCHIRMSPERRE EINRICHTEN.", "invers");
  if (geraet()) return zeile("DIESES GERÄT IST SCHON GEMERKT. AUFHEBEN MIT:  GERÄT VERGESSEN");
  server("webGeraet", [sitzung], async r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    let c;
    try {
      c = await navigator.credentials.create({ publicKey: { challenge: aus64(r.aufgabe), rp: { id: location.hostname, name: "KC2027 - System ARGUS" },
        user: { id: new TextEncoder().encode(r.nutzer), name: benutzer, displayName: benutzer }, pubKeyCredParams: [{ type: "public-key", alg: -7 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" }, attestation: "none", timeout: 120000 } });
    } catch (e) { return zeile("ABGEBROCHEN. NOCH EINMAL MIT:  GERÄT MERKEN", "invers"); }
    if (!sitzung) return;
    server("webGeraet", [sitzung, { client: in64(c.response.clientDataJSON), daten: in64(c.response.getAuthenticatorData()), name: geraetName() }], a => {
      if (!a.ok) return a.abgemeldet ? abmelden(a.grund.toUpperCase()) : zeile(a.grund.toUpperCase(), "invers");
      lager(in64(c.rawId));
      zeile("GEMERKT. AB JETZT GENÜGT DER FINGER, " + a.tage + " TAGE LANG.", "invers");
      zeile("Bei Verlust des Gerätes ist die Zeile im Blatt Geräte der Tabelle Steuerung zu löschen.", "dim");
    });
  });
}
function geraetVergessen() {
  const war = geraet() || zulassung();
  lager("nein");
  zulassung("");
  zeile(war ? "VERGESSEN. VOR DER NÄCHSTEN ANMELDUNG HIER IST DAS GERÄT NEU ZUZULASSEN." : "DIESES GERÄT WAR NICHT GEMERKT.", "invers");
}
let warteUhr = null;
/** Ein nicht zugelassenes Gerät: Anfrage stellen oder auf das Häkchen in der Tabelle warten. */
function geraetHinweis(laeuft) {
  clearInterval(warteUhr);
  zeile("DIESES GERÄT IST NOCH NICHT ZUGELASSEN.", "invers");
  if (laeuft) return geraetWarten();
  zeile("Die Anfrage erscheint in der Tabelle Steuerung, Blatt Geräte. Dort genehmigt sie der Besitzer mit einem Häkchen.", "dim");
  wahl([["ZULASSUNG ANFRAGEN", geraetAnfragen]]);
}
function geraetAnfragen() {
  server("webAnfrage", [geraetName()], r => {
    if (r.gesperrt) return sperren(r.gesperrt);
    if (!r.ok) return zeile(r.grund.toUpperCase(), "invers");
    zulassung(r.zulassung + " " + r.zeichen);
    schirm.textContent = "";
    anmeldung();
    zeile("ANFRAGE GESTELLT.", "invers");
    geraetWarten();
  });
}
function geraetWarten() {
  zeile("KENNZEICHEN: " + zulassung().split(" ").slice(1).join(" "));
  zeile("In der Tabelle Steuerung, Blatt Geräte, steht eine Zeile mit diesem Kennzeichen. Dort das Häkchen „Aktiv“ setzen. Die Anzeige hier ändert sich dann von selbst.");
  zeile("WARTE AUF GENEHMIGUNG ...", "dim");
  clearInterval(warteUhr);
  warteUhr = setInterval(() => {
    if (sitzung || vorgang) return clearInterval(warteUhr);
    if (document.hidden || wartet) return;
    aufruf("webStatus", [schluessel()]).then(r => {
      if (sitzung || vorgang || !r.ok || (r.geraete && r.anfrage)) return;
      clearInterval(warteUhr);
      if (r.geraete) { zulassung(""); return geraetHinweis(); }
      zeile("GENEHMIGT. BITTE JETZT MIT BENUTZERNAME, PASSWORT UND CODE ANMELDEN.", "invers");
      fokus();
    }, () => {});
  }, WARTE_TAKT);
}
const WARTE_TAKT = 8000;
let fingerLaeuft = false;
function fingerAnmelden() {
  if (fingerLaeuft || wartet || sitzung || eingabe.disabled || !geraet()) return;
  server("webFingerStart", [], async r => {
    if (r.gesperrt) return sperren(r.gesperrt);
    if (!r.ok) return zeile(r.grund.toUpperCase(), "invers");
    fingerLaeuft = true;
    let c;
    try {
      c = await navigator.credentials.get({ publicKey: { challenge: aus64(r.aufgabe), rpId: location.hostname, userVerification: "required", timeout: 120000,
        allowCredentials: [{ type: "public-key", id: aus64(geraet()), transports: ["internal"] }] } });
    } catch (e) { return zeile("KEIN FINGERABDRUCK. BITTE KNOPF ANTIPPEN ODER BENUTZERNAMEN EINGEBEN.", "dim"); } finally { fingerLaeuft = false; }
    if (sitzung) return;
    server("webFinger", [{ id: in64(c.rawId), client: in64(c.response.clientDataJSON), daten: in64(c.response.authenticatorData), unterschrift: in64(c.response.signature) }], a => {
      if (a.gesperrt) return sperren(a.gesperrt);
      if (a.ok) return angemeldet(a);
      zeile(a.grund.toUpperCase(), "invers");
      if (a.vergessen) { lager(""); anmeldung(); }
    });
  });
}

/* ---------- Anmeldung ---------- */
function angemeldet(r) {
  vorgang = "";
  codeMerken("");
  sitzung = r.sitzung;
  benutzer = r.name;
  if (r.zulassung) zulassung(r.zulassung);
  merken(sitzung);
  uhrStarten(r.rest);
  eingabe.type = "text";
  eingabe.inputMode = "text";
  eingabe.style.textTransform = "";
  schirm.textContent = "";
  auswahl = [];
  frage("BEFEHL:");
  $("status").textContent = "ANGEMELDET: " + benutzer.toUpperCase();
  begruessen(benutzer);
}
// Countdown unten rechts; die Sitzung übersteht ein Neuladen der Seite.
let ende = 0, sperreBis = Date.now() + (Number("__SPERRE__") || 0) * 1000;
const merken = wert => { try { wert ? localStorage.setItem("argus", wert) : localStorage.removeItem("argus"); } catch (e) { /* Speicher gesperrt */ } };
const gemerkt = () => { try { return localStorage.getItem("argus") || ""; } catch (e) { return ""; } };
// Wer am Handy kurz ins Postfach wechselt, darf die halbe Anmeldung nicht verlieren.
const codeMerken = wert => { try { wert ? localStorage.setItem("argus_code", Date.now() + " " + wert) : localStorage.removeItem("argus_code"); } catch (e) { /* Speicher gesperrt */ } };
const codeGemerkt = () => { try { const [zeit, id] = (localStorage.getItem("argus_code") || "").split(" "); return Date.now() - zeit < 600000 ? id : ""; } catch (e) { return ""; } };
function uhrStarten(sekunden) {
  ende = Date.now() + sekunden * 1000;
  zeigeUhr();
}
const minuten = sek => String(Math.floor(sek / 60)).padStart(2, "0") + ":" + String(sek % 60).padStart(2, "0");
function sperren(sekunden) {
  sperreBis = Date.now() + sekunden * 1000;
  schirm.textContent = "";
  zeile("ZU VIELE FEHLVERSUCHE. ANMELDUNG GESPERRT.", "invers");
  zeile("DER VORFALL WURDE GEMELDET.");
  anmeldung();
}
function zeigeUhr() {
  if (eingabe.disabled) {
    const noch = Math.max(0, Math.ceil((sperreBis - Date.now()) / 1000));
    $("uhr").textContent = "GESPERRT NOCH " + minuten(noch);
    if (!noch) { eingabe.disabled = false; schirm.textContent = ""; zeile("BEREIT."); anmeldung(); }
    return;
  }
  if (!ende) return;
  const rest = Math.max(0, Math.ceil((ende - Date.now()) / 1000));
  $("uhr").textContent = "ABMELDUNG IN " + minuten(rest);
  if (!rest) return abmelden("DIE ZEIT IST UM. BITTE NEU ANMELDEN.");
  // Kurz vor Ablauf fragen. Keine Antwort gilt als N.
  if (rest <= 60 && $("nachfrage").hidden) {
    $("nachfrage").hidden = false;
    gefragt = Date.now();
    eingabe.blur();
  }
  if (rest > 60) $("nachfrage").hidden = true;
  $("nachfragerest").textContent = "OHNE ANTWORT ABMELDUNG IN " + rest + " SEK";
}
let gefragt = 0, verlaengert = false;
function verlaengern(ja) {
  if ($("nachfrage").hidden || verlaengert) return;
  if (!ja) return abmelden("ABGEMELDET.");
  verlaengert = true;
  aufruf("webVerlaengern", [sitzung]).then(r => {
    verlaengert = false;
    if (!r.ok) return abmelden("DIE ZEIT IST UM. BITTE NEU ANMELDEN.");
    $("nachfrage").hidden = true;
    uhrStarten(r.rest);
    fokus();
  }, () => { verlaengert = false; }); // keine Verbindung: Frage bleibt stehen
}
$("weiterja").onclick = () => verlaengern(true);
$("weiternein").onclick = () => verlaengern(false);
// Wer gerade tippt, soll mit einem N im Namen nicht hinausfliegen: Die erste Sekunde zählt nicht, ENTER nie.
addEventListener("keydown", e => {
  if ($("nachfrage").hidden) return;
  if (e.target.tagName === "BUTTON" && $("nachfrage").contains(e.target) && !/^[jn]$/i.test(e.key)) return;
  e.preventDefault();
  e.stopPropagation();
  if (Date.now() - gefragt > 1000 && /^[jn]$/i.test(e.key)) verlaengern(/j/i.test(e.key));
}, true);
setInterval(zeigeUhr, 500);
function codeFrage(id) {
  vorgang = id;
  eingabe.type = "text";
  eingabe.inputMode = "numeric";
  frage("CODE:");
}
function anmeldung() {
  ende = 0;
  $("nachfrage").hidden = true;
  vorgang = "";
  codeMerken("");
  eingabe.inputMode = "text";
  $("uhr").textContent = "NUR FÜR BERECHTIGTE NUTZER";
  sitzung = ""; benutzer = ""; treffer = []; letzte = 0; erwartet = null;
  eingabe.type = "text";
  eingabe.style.textTransform = "none";
  $("status").textContent = "NICHT ANGEMELDET";
  eingabe.disabled = sperreBis > Date.now();
  frage(eingabe.disabled ? "GESPERRT" : "BENUTZERNAME:");
  if (eingabe.disabled) return zeigeUhr();
  auswahl = [];
  if (geraet()) wahl([["MIT FINGERABDRUCK ANMELDEN", fingerAnmelden]]);
  fokus();
}
function abmelden(meldung) {
  verlauf = []; stelle = 0; dialog = null; auswahl = []; seiten = []; anker = null;
  if (sitzung) aufruf("webAbmelden", [sitzung]).catch(() => {});
  merken("");
  schirm.textContent = "";
  zeile(meldung, "invers");
  anmeldung();
}

/* ---------- Abfrage ---------- */
// Eine Liste kann Personen aus verschiedenen Blättern enthalten; jede kennt ihre Spalten.
const feld = (satz, name) => satz[(satz.kopf || kopf).indexOf(name)] || "";
function titel(s) {
  const geb = feld(s, "Geburtsdatum");
  return [feld(s, "Name"), feld(s, "Vorname")].filter(Boolean).join(", ") + (feld(s, "Deckname") ? " (" + feld(s, "Deckname") + ")" : "") + (geb ? "   * " + geb : "");
}
const angaben = (s, ohne, rand) => (s.kopf || kopf)
  .map((k, i) => s[i] && !ohne.includes(k) ? rand + fuellen(k.toUpperCase().replace("ANSCHRIFT (LAUT LISTE)", "ANSCHRIFT (LISTE)"), 26, 22) + s[i] : "")
  .filter(Boolean).join("\n");
// Gruppen von Treffern als Knöpfe. holen(ab, weiter) fragt den Rechner nach den nächsten.
// Alles hängt an diesen Variablen, damit es auch stimmt, wenn inzwischen eine andere Seite offen ist.
// Jede Liste von Personen steht nach Nachnamen oder nennt ihre Reihenfolge.
const NACH_NAMEN = "NACHNAME, A BIS Z";
const sortiert = folge => zeile("SORTIERUNG: " + folge, "dim");
const mitNachname = name => name.replace(/^(.+) (\S+)$/, "$2, $1");
const nachNachname = (a, b) => mitNachname(a).localeCompare(mitNachname(b), "de");
const abc = liste => liste.slice().sort((a, b) => a[0].localeCompare(b[0], "de", { numeric: true }));
function namensliste(gruppen, zahlen, titelzeilen, holen, folge) {
  if (zahlen.reduce((a, b) => a + b, 0) > 1) sortiert((folge || NACH_NAMEN) + (istIm() ? "; OHNE KLARNAMEN: DECKNAME" : "") + (zahlen.filter(Boolean).length > 1 ? ", JE GRUPPE" : ""));
  const liste = treffer, knoepfe = auswahl, spalten = kopf, vorher = liste.length, gesamt = zahlen.reduce((a, b) => a + b, 0), begonnen = {};
  const platz = document.createElement("button");
  platz.type = "button";
  platz.className = "treffer nachladen";
  schirm.appendChild(platz);
  const anfuegen = teile => {
    teile.forEach((personen, g) => {
      if (personen.length && titelzeilen[g] && !begonnen[g]) {
        begonnen[g] = true;
        const d = document.createElement("div");
        d.textContent = titelzeilen[g] + " (" + zahlen[g] + ")";
        platz.before(d);
      }
      personen.forEach(s => {
        s.kopf = spalten;
        liste.push(s);
        const b = document.createElement("button"), i = liste.length;
        b.type = "button";
        b.className = "treffer";
        b.textContent = String(i).padStart(4) + "  " + titel(s).replace("* ", "*\u00a0"); // Datum bleibt beisammen
        b.onclick = () => { if (!wartet) befehl((liste.ziel || "AUSKUNFT ") + i); };
        knoepfe.push(b);
        platz.before(b);
        const grund = s.zusatz || feld(s, "Auffälligkeit");
        if (grund) { const d = document.createElement("div"); d.className = "dim"; d.textContent = "      " + (!s.zusatz && feld(s, "Diensteinheit-Nr.") ? auffEinheit(feld(s, "Diensteinheit-Nr.")) + ". " : "") + grund; einzug(d, d.textContent); platz.before(d); }
      });
    });
    platz.textContent = "... " + (gesamt + vorher - liste.length) + " WEITERE";
    if (liste.length - vorher >= gesamt || !teile.some(t => t.length)) platz.remove();
  };
  let laeuft = false;
  platz.laden = () => {
    if (laeuft) return;
    laeuft = true;
    platz.fehler = false;
    platz.textContent = "... LADE WEITERE. " + (liste.length - vorher) + " VON " + gesamt;
    const fertig = () => { laeuft = false; if (sitzung) leiste(); };
    const fehler = () => { platz.fehler = true; platz.textContent = "... LADEN FEHLGESCHLAGEN. HIER ANTIPPEN"; fertig(); };
    holen(liste.length - vorher).then(r => {
      if (r.abgemeldet) { if (sitzung) abmelden(r.grund.toUpperCase()); return; }
      if (!r.ok) return fehler();
      anfuegen(r.gruppen && r.zahlen ? r.gruppen : [r.personen]);
      fertig();
    }).catch(fehler);
  };
  platz.onclick = platz.laden;
  anfuegen(gruppen);
}
// Angaben aus dem Blatt IM haben andere Spalten als die Mitarbeiterliste.
const istIm = () => kopf.includes("Deckname");
const istVerfolgt = () => kopf.includes("Schicksal");
const istStaat = () => kopf.includes("Bereich") && kopf.includes("Amt");
const fremd = () => istIm() || istVerfolgt() || istStaat();
/** Person zur Nummer in der Liste. Danach gelten die Spalten ihres Blatts. */
function nimmTreffer(n) {
  const s = treffer[n - 1];
  if (s && s.kopf) kopf = s.kopf;
  return s;
}
/** In welcher Eigenschaft ist die Person erfasst? Steht groß über jeder Auskunft. */
function status(s) {
  if (istVerfolgt()) return (/^(Todesopfer|Todesfall|Im Grenzdienst)/.test(feld(s, "Schicksal")) ? "" : "VERFOLGT: ") + feld(s, "Schicksal").toUpperCase();
  if (istStaat()) return "PARTEI UND STAAT: " + feld(s, "Bereich").toUpperCase();
  if (istIm()) return "INOFFIZIELLER MITARBEITER (IM), LAUT REGISTRIERUNG";
  const nr = String(feld(s, "Diensteinheit-Nr.")), oibe = /OibE/i.test(feld(s, "Liste"));
  return istDynamo(nr) ? "IN DER MITARBEITERLISTE, SPORTVEREINIGUNG DYNAMO" : oibe ? "HAUPTAMTLICH, OFFIZIER IM BESONDEREN EINSATZ" : "HAUPTAMTLICHER MITARBEITER";
}
function imAbfrage(name) { abfrage(name, "webIm"); }
// Die letzte Namenssuche, solange ihre Trefferliste gilt. grenzen: { ort, genau, von, bis }
let suchlauf = null;
const gefunden = () => (suchlauf && suchlauf.treffer === treffer ? suchlauf : null);
const jahreText = g => (g.von && g.bis ? g.von + (g.bis > g.von ? " BIS " + g.bis : "") : g.von ? "AB " + g.von : g.bis ? "BIS " + g.bis : "");
const grenzenText = g => [g.ort ? "STADT " + g.ort.toUpperCase() : "", jahreText(g) ? "JAHRGANG " + jahreText(g) : ""].filter(Boolean).join(", ");
/** "1950", "1950-1960", "von 1950 bis 1960", "50-60", "ab 1950", "bis 1960" -> { von, bis }; sonst null. */
function jahre(text) {
  const m = text.trim().match(/^(von|ab|seit|bis)?\s*((?:1[89])?\d\d)(?:\s*(?:-|–|bis|und|\s)\s*((?:1[89])?\d\d))?$/i);
  if (!m) return null;
  const [a, b] = [m[2], m[3]].map(j => (j ? Number(j.length === 2 ? "19" + j : j) : 0)), wort = (m[1] || "").toLowerCase();
  if (b) return wort && wort !== "von" ? null : { von: Math.min(a, b), bis: Math.max(a, b) };
  return wort === "bis" ? { von: 0, bis: a } : wort ? { von: a, bis: 0 } : { von: a, bis: a };
}
/** Ohne Text: nach dem Kriterium fragen. Mit Text gleich eingrenzen, z. B. HALLE 1950-1960. */
function eingrenzen(text) {
  if (treffer.filtern) return treffer.filtern();
  const l = gefunden();
  if (!l) return zeile("ZUERST EINE PERSON SUCHEN, DANN EINGRENZEN.");
  if (text) {
    const m = text.match(/^(.*?)\s*((?:(?:von|ab|seit|bis)\s+)?(?:1[89])\d\d(?:\s*(?:-|–|bis|und|\s)\s*(?:1[89])?\d\d)?)$/i), j = m && jahre(m[2]);
    const ort = (j ? m[1] : text).replace(/[\s,]+$/, "");
    return enger({ ...(ort ? { ort: ort, genau: false } : {}), ...(j || {}) });
  }
  zeile("SUCHE: " + l.name.toUpperCase() + "   " + l.gesamt + " TREFFER");
  if (grenzenText(l.grenzen)) zeile("EINGEGRENZT: " + grenzenText(l.grenzen), "invers");
  zeile("WONACH EINGRENZEN?");
  wahl([["STADT", "STADT"], ["JAHRGANG", "JAHRGANG"], ["FILTER: LISTEN MIT TREFFERZAHLEN", "FILTER"]].concat(grenzenText(l.grenzen) ? [["EINGRENZUNG AUFHEBEN", "EINGRENZEN AUFHEBEN"]] : []));
}
// Was schon gilt, bleibt: Stadt und Jahrgang wirken zusammen.
function enger(neu) {
  const l = gefunden();
  abfrage(l.name, l.funktion, neu ? { ...l.grenzen, ...neu } : {});
}
function nachStadt(ort) {
  const l = gefunden();
  if (!l) return eingrenzen();
  if (ort) return enger({ ort: ort, genau: false });
  zeile("BEISPIEL:  HALLE  ODER  BEZIRK HALLE", "dim");
  zeile(l.funktion === "webIm" ? "Ort laut Liste." : "Maßgeblich ist der Wohnkreis um 1970 (aus der PKZ). Spätere Umzüge sind nicht erfasst.", "dim");
  fragen("STADT:", nachStadt);
}
function nachJahrgang(text) {
  if (!gefunden()) return eingrenzen();
  const j = text && jahre(text);
  if (j) return enger(j);
  if (text) zeile("DAS IST KEIN JAHRGANG: " + text.toUpperCase());
  zeile("BEISPIEL:  1950  ODER  1950-1960", "dim");
  fragen("JAHRGANG:", nachJahrgang);
}
/* FILTER zeigt alle Orte und Altersgruppen der Suche mit Trefferzahlen, EINGRENZEN fragt direkt nach Stadt oder Jahrgang. */
function filtern() {
  const l = gefunden();
  if (!l) return zeile("ZUERST EINE PERSON SUCHEN, DANN FILTERN.");
  zeile("SUCHE: " + l.name.toUpperCase() + "   " + l.gesamt + " TREFFER");
  if (grenzenText(l.grenzen)) zeile("EINGEGRENZT: " + grenzenText(l.grenzen), "invers");
  wahl([["NACH STADT ODER KREIS", "ORT"], ["NACH ALTER", "ALTER"]].concat(grenzenText(l.grenzen) ? [["FILTER AUFHEBEN", "FILTER AUS"]] : []));
}
function nachOrt(ort) {
  const l = gefunden();
  if (!l) return filtern();
  if (ort) return enger({ ...l.grenzen, ort: ort, genau: false });
  server(l.funktion, [sitzung, l.name, 0, { ...l.grenzen, liste: "ort" }], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    zeile("WO WOHNTE DIE PERSON?", "invers");
    zeile(l.funktion === "webIm" ? "Ort laut Liste." : "Wohnkreis um 1970, abgeleitet aus der PKZ. Spätere Umzüge sind nicht erfasst, der Dienstort kann abweichen.", "dim");
    zeile("ANTIPPEN ODER EINGEBEN, Z. B.  ORT HALLE", "dim");
    sortiert("HÄUFIGSTE ZUERST");
    r.werte.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"));
    wahl(r.werte.map(([ort, n]) => [ort.toUpperCase() + " (" + n + ")", () => { neueSeite(); enger({ ...l.grenzen, ort: ort, genau: true }); }]));
  });
}
// Alter gerechnet auf 1989, das letzte Jahr des MfS.
function nachAlter(a, b) {
  const l = gefunden();
  if (!l) return filtern();
  if (a) {
    const jahre = [a, b || a].map(z => (Number(z) < 150 ? 1989 - z : Number(z))).sort((x, y) => x - y);
    return enger({ ...l.grenzen, von: jahre[0], bis: jahre[1] });
  }
  server(l.funktion, [sitzung, l.name, 0, { ...l.grenzen, liste: "jahr" }], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    zeile("WIE ALT WAR DIE PERSON 1989?", "invers");
    zeile("ANTIPPEN ODER EINGEBEN, Z. B.  ALTER 35-45  ODER  JAHRGANG 1950-1955", "dim");
    wahl(r.werte.filter(w => Number(w[0])).sort((x, y) => y[0] - x[0]).map(([j, n]) => {
      const von = Number(j), alt = 1989 - von;
      return [(alt < 10 ? "BIS " + alt : alt - 9 + " BIS " + alt) + " JAHRE, * " + von + "-" + (von + 9) + " (" + n + ")",
        () => { neueSeite(); enger({ ...l.grenzen, von: von, bis: von + 9 }); }];
    }));
  });
}
// Ohne Zahl: Die Zahlen gehören auf dieser Seite den Treffern oder den nächsten Schritten.
function lebenslaufKnopf(name, text, hinter, wort) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "treffer wahl";
  b.textContent = "   ► " + text;
  b.onclick = () => { if (!wartet) befehl((wort || "BIOGRAFIE ") + name); };
  hinter ? hinter.after(b) : schirm.appendChild(b);
}
function abfrage(name, funktion = "webSuche", grenzen = {}) {
  const im = funktion === "webIm";
  server(funktion, [sitzung, name, 0, grenzen], (r, w) => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    if (r.leer) {
      zeile("DAS BLATT 'IM' IST NOCH LEER.", "invers");
      return zeile("Das Blatt ist in der Tabelle Steuerung angelegt. Einträge sind dort vorzunehmen, je Person eine Zeile, nach Möglichkeit mit Quelle.", "dim");
    }
    kopf = r.kopf;
    treffer = [];
    suchlauf = { name, funktion, grenzen, treffer, gesamt: r.gesamt };
    letzte = 0;
    linie();
    zeile((im ? "IM-ABFRAGE: " : "ABFRAGE: ") + name.toUpperCase() + "   " + new Date().toLocaleString("de-DE"));
    if (grenzenText(grenzen)) zeile("EINGEGRENZT: " + grenzenText(grenzen) + "   " + r.gesamt + " TREFFER", "invers");
    if (!r.gesamt && grenzenText(grenzen)) {
      zeile("KEIN TREFFER MIT DIESER EINGRENZUNG.");
      if (grenzen.ort && funktion === "webSuche") zeile("Erfasst ist nur der Kreis, nicht die einzelne Gemeinde. Alle Kreise dieser Suche:  ORT", "dim");
      return wahl([["ANDERE STADT", "STADT"], ["ANDERER JAHRGANG", "JAHRGANG"], ["EINGRENZUNG AUFHEBEN", "EINGRENZEN AUFHEBEN"]]);
    }
    const fuehrung = r.fuehrung || [];
    auswahl = [];
    if (!im) weitereZeigen(name, r, w);
    if (r.lueckenhaft && !treffer.length) {
      zeile('ACHTUNG: KEIN NAME IN DER MITARBEITERLISTE BEGINNT MIT "' + r.lueckenhaft + '".', "invers");
      zeile("Der Datenbestand ist an dieser Stelle vermutlich unvollständig.");
    }
    if (!r.gesamt && fuehrung.length && !treffer.length) {
      zeile("GEHÖRT ZUR FÜHRUNG DES MFS. LEBENSLAUF VORHANDEN.", "invers");
      zeile("Die Person ist in der Mitarbeiterliste nicht enthalten. Der Lebenslauf beruht auf veröffentlichten Quellen.", "dim");
      return wahl(fuehrung.sort((a, b) => nachNachname(a[0], b[0])).map(f => [f[0] + ", " + f[1], "BIOGRAFIE " + f[0]]));
    }
    if (!r.gesamt && !im && w && w.ok && (treffer.length || w.faelle.length || (w.anfang || []).length || fuehrung.length || w.verfolgte.gesamt || (w.staat && w.staat.gesamt) || (w.im && w.im.gesamt))) {
      fuehrung.sort((a, b) => nachNachname(a[0], b[0])).forEach(f => lebenslaufKnopf(f[0], f[0] + ", " + f[1]));
      return zumEnde();
    }
    if (!r.gesamt) {
      zeile("KEIN EINTRAG IM DATENBESTAND.", "invers");
      zeile("Das ist kein Nachweis, dass die Person nicht für das MfS tätig war.", "dim");
      if (!im) zeile("Die Mitarbeiterliste zeigt nur den Stand vom Dezember 1989. Früher Ausgeschiedene fehlen, ebenso alle, die am 17. der Monate Februar bis August geboren sind. Siehe 'LÜCKEN'.", "dim");
      if (im) wieWeiter([["IN DER MITARBEITERLISTE SUCHEN", "PERSON SUCHEN " + name]]);
      return;
    }
    if (fuehrung.length) zeile("FÜHRUNG DES MFS, LEBENSLAUF (ANTIPPEN):", "dim");
    fuehrung.sort((a, b) => nachNachname(a[0], b[0])).forEach(f => lebenslaufKnopf(f[0], f[0] + ", " + f[1]));
    if (!im) { zeile(""); zeile("HAUPTAMTLICHE MITARBEITER", "invers"); }
    zeile("EINZELHEITEN: ZAHL EINGEBEN ODER ANTIPPEN.", "dim");
    if (r.gesamt > 5) zeile("ZU VIELE?  EINGRENZEN  NACH STADT ODER JAHRGANG.", "dim");
    namensliste(r.gruppen, r.zahlen, ["EXAKTE NAMENSTREFFER", "TEILTREFFER", "ÄHNLICHE SCHREIBWEISEN", "DECKNAME, DIENSTSTELLE, FÜHRUNGSOFFIZIER"],
      ab => aufruf(funktion, [sitzung, name, ab, grenzen]));
    zumEnde();
  }, im ? null : aufruf("webWeitere", [sitzung, name, grenzen]).catch(() => null));
}
/* Übersicht über alle Listen, danach IM und Verfolgte; die meist viel längere Mitarbeiterliste folgt zuletzt.
   Ähnliche Schreibweisen stehen hinter einem Knopf, damit genaue Treffer oben bleiben. */
const HOECHSTENS_GLEICH = 12;
function weitereZeigen(name, r, w) {
  if (!w || !w.ok) return zeile("DIE WEITEREN LISTEN KONNTEN NICHT GEPRÜFT WERDEN. BITTE DIE SUCHE WIEDERHOLEN.", "invers");
  const alleIm = w.im || { gruppen: [], zahlen: [], gesamt: 0 }, v = w.verfolgte, genau = z => z[0] || 0,
    // Die vierte Gruppe trifft nur Decknamen, Dienststelle oder Führungsoffizier: Die gesuchte Person ist dort nicht als IM erfasst.
    nur = (x, von, bis) => ({ kopf: x.kopf, gruppen: x.gruppen.slice(von, bis), zahlen: x.zahlen.slice(von, bis), gesamt: x.zahlen.slice(von, bis).reduce((a, b) => a + b, 0) }), im = nur(alleIm, 0, 3), vorgang = nur(alleIm, 3, 4), opfer = w.faelle.filter(f => f[2] === "VERFOLGT"), andere = w.faelle.filter(f => f[2] !== "VERFOLGT");
  const stand = (text, g, alle) => zeile("  " + text.padEnd(30) + (!alle ? "-" : g ? g.toLocaleString("de-DE") + (alle > g ? " + " + (alle - g).toLocaleString("de-DE") + " ÄHNLICH" : "") : (alle - g).toLocaleString("de-DE") + " ÄHNLICH"), g ? "" : "dim");
  stand("HAUPTAMTLICHE MITARBEITER", r.zahlen[0] || 0, r.gesamt);
  stand("INOFFIZIELLE MITARBEITER (IM)", genau(im.zahlen), im.gesamt);
  stand("VERFOLGTE UND OPFER", genau(v.zahlen) + opfer.length, v.gesamt + opfer.length);
  const st = w.staat || { gruppen: [], zahlen: [], gesamt: 0 };
  stand("PARTEI UND STAAT", genau(st.zahlen), st.gesamt);
  const spalten = kopf, teil = (ueber, x, titel, alle) => {
    const g = genau(x.zahlen), da = (x.gruppen[0] || []).length, zeigen = g > 0 && g <= HOECHSTENS_GLEICH && da === g;
    if (!x.gesamt) return;
    zeile(""); zeile(ueber, "invers");
    if (zeigen) { kopf = x.kopf; namensliste([x.gruppen[0]], [g], titel); kopf = spalten; }
    if (!zeigen || x.gesamt > g) lebenslaufKnopf(name, (zeigen ? "AUCH ÄHNLICHE, ZUSAMMEN " : "ALLE ANZEIGEN: ") + x.gesamt.toLocaleString("de-DE"), null, alle);
  };
  teil("INOFFIZIELLE MITARBEITER (IM)", im, [], "PERSON SUCHEN IM ");
  if (vorgang.gesamt) {
    zeile(""); zeile("IM-VORGÄNGE MIT DIESEM BEGRIFF: " + vorgang.gesamt.toLocaleString("de-DE"), "invers");
    zeile("Nur als Deckname, Dienststelle oder Führungsoffizier genannt, nicht als Name eines IM.", "dim");
    lebenslaufKnopf(name, "VORGÄNGE ANZEIGEN", null, "PERSON SUCHEN IM ");
  }
  teil("VERFOLGTE UND OPFER", v, [], "VERFOLGTE ");
  if (opfer.length) { if (!v.gesamt) { zeile(""); zeile("VERFOLGTE UND OPFER", "invers"); } opfer.sort((a, b) => nachNachname(a[0], b[0])).forEach(f => lebenslaufKnopf(f[0], f[0] + ", " + f[1], null, "FÄLLE ")); }
  teil("PARTEI UND STAAT", st, [], "STAAT ");
  const erste = w.anfang || [];
  if (erste.length) { zeile(""); zeile("ERSTE LEITER 1950 BIS 1951 (CIA): " + erste.length, "invers"); zeile("Nach unbewerteten Meldungen. Gleicher Name heißt nicht gleiche Person.", "dim"); erste.sort((a, b) => (a[0] + a[3]).localeCompare(b[0] + b[3], "de")).forEach(f => lebenslaufKnopf(f[0], f[0] + (f[3] ? ", " + f[3] : "") + ": " + f[1] + ", " + f[2], null, "ANFANGSJAHRE ")); }
  if (andere.length) { zeile(""); zeile("BEKANNTE FÄLLE", "invers"); andere.sort((a, b) => nachNachname(a[0], b[0])).forEach(f => lebenslaufKnopf(f[0], f[0] + ", " + f[1] + (f[2] === "BEKANNTER FALL" ? "" : " (" + f[2] + ")"), null, "FÄLLE ")); }
}
/** Blatt Verfolgte oder Partei und Staat: ohne Wort die Übersicht, sonst alle dieser Gruppe oder dieses Namens; lange Gruppen laden nach. */
const verfolgte = wort => personenblatt(wort, "VERFOLGTE", "VERFOLGTE UND OPFER", "VERFOLGTE", "Aus veröffentlichten Listen. Die Aufstellung ist nicht vollständig.", [["VERFAHREN GEGEN GRUPPEN", "VERFAHREN"], ["BEKANNTE FÄLLE", "FÄLLE"]]);
const staat = wort => personenblatt(wort, "STAAT", "PARTEI UND STAAT", "STAAT", "Mitglieder der Parteien, Abgeordnete, Amtsträger und Opposition der DDR nach Wikidata, Wikipedia und Findbüchern des Bundesarchivs. Nicht vollständig. Ein Eintrag belegt keine Verbindung zum Ministerium für Staatssicherheit, sofern dieses nicht selbst genannt ist.", [["VOLKSKAMMER: WAHLPERIODEN UND FRAKTIONEN", "VOLKSKAMMER"], ["FÜHRUNG DER BEZIRKE", "FÜHRUNG"], ["KOMMANDEURE DER GRENZTRUPPEN UND DER VOLKSARMEE", "KOMMANDEURE"], ["DIE SED UND DAS MFS", "PARTEI"], ["WER STEHT IN MEHREREN LISTEN?", "MEHRFACH"]]);
function personenblatt(wort, art, titel, ruf, hinweis, weiter) {
  const hole = ab => [sitzung, wort || "", { ab: ab }, art];
  server("webWeitere", hole(0), r => {
    if (!klappt(r)) return;
    linie();
    if (r.arten) {
      zeile(titel + ": " + r.gesamt.toLocaleString("de-DE"), "invers");
      zeile(hinweis, "dim");
      return wahl([...r.arten.map(a => [a[0].toUpperCase() + ": " + a[1].toLocaleString("de-DE"), ruf + " " + a[0]]), ...weiter]);
    }
    zeile((art === "STAAT" ? titel : ruf) + ": " + (r.art || wort).toUpperCase() + "  -  " + r.gesamt.toLocaleString("de-DE"), "invers");
    if (!r.gesamt) { zeile("KEIN EINTRAG."); return wieWeiter([["ÜBERSICHT", ruf]]); }
    personenZeigen(r, r.art ? [] : ["GENAUE TREFFER", "TEILTREFFER", "ÄHNLICHE SCHREIBWEISEN"], ab => aufruf("webWeitere", hole(ab)));
  });
}

/* ---------- Führung der Bezirke: Partei, Rat und MfS nebeneinander ---------- */
const orteIm = b => [...new Set([].concat(b === "Karl-Marx-Stadt" ? ["Chemnitz"] : [], ...(KREISSTELLEN[bezirkNr(b)] || "").split("|").map(x => x.replace(/^OD .*/, "").replace(/^Lutherstadt /, "")), b.replace("/", " "), ...(KLEINE_ORTE[bezirkNr(b)] || "").split("|")))].filter(Boolean);
const bezirkNr = b => (EINTRAEGE.find(e => e[1] === "BV" && e[2] === b) || [""])[0];
const bezirkFinden = text => EINTRAEGE.filter(e => e[1] === "BV").map(e => e[2]).find(b => glatt(b) === glatt(text) || (/^frankfurt/.test(glatt(text)) && /^Frankfurt/.test(b)) || (glatt(text) === "chemnitz" && b === "Karl-Marx-Stadt"));
/** Urteil und Hinrichtung am selben Tag: Hinweis auf ein gemeinsames Verfahren, kein Beleg. */
function verfolgteTag(tag) {
  const hole = ab => [sitzung, tag, { ab: ab }, "TAG"];
  server("webWeitere", hole(0), r => {
    if (!klappt(r)) return;
    linie();
    zeile("VERFOLGTE: URTEIL ODER HINRICHTUNG AM " + tag + "  -  " + r.gesamt.toLocaleString("de-DE"), "invers");
    if (!r.gesamt) { zeile("KEIN EINTRAG."); return wieWeiter([["VERFOLGTE UND OPFER", "VERFOLGTE"]]); }
    zeile("Dasselbe Datum kann auf ein gemeinsames Verfahren hinweisen. Belegt ist es damit nicht.", "dim");
    personenZeigen(r, ["AN DIESEM TAG VERURTEILT", "AN DIESEM TAG HINGERICHTET", ""], ab => aufruf("webWeitere", hole(ab)));
  });
}
/* Mutmaßlich gemeinsame Verfahren: Der Rechner verbindet Verfolgte desselben Tages nur, wenn ein weiteres Merkmal übereinstimmt. */
const VERFAHREN_TEXT = "Grundlage: derselbe Tag des Urteils oder der Hinrichtung und ein weiteres gemeinsames Merkmal: Vorwurf der Gruppenbildung vor demselben Gericht, Festnahme am selben Ort zur selben Zeit, gleicher kleiner Ort oder Festnahme in derselben Woche mit gleichen Vorwürfen. Schluss, kein Beleg.";
const verfahrenTitel = (art, gericht) => (art === "URTEIL" ? "URTEIL" : "HINRICHTUNG") + (gericht ? ", " + gericht.toUpperCase() : "");
function verfahren(text) {
  const t = (text || "").trim();
  if (t && !/^(\d{4}|\d\d\.\d\d\.\d{4})$/.test(t)) return zeile("BITTE SO:  VERFAHREN  ODER  VERFAHREN 1951  ODER  VERFAHREN 18.10.1951");
  server("webWeitere", [sitzung, t, {}, "VERFAHREN"], r => {
    if (!klappt(r)) return;
    linie();
    zeile("MUTMASSLICH GEMEINSAME VERFAHREN" + (t ? ": " + t : ""), "invers");
    const leer = () => { zeile("KEINE GRUPPE ERKENNBAR."); wieWeiter([...(t.length === 10 ? [["ALLE VERFOLGTEN DIESES TAGES", "VERFOLGTE TAG " + t]] : []), ["ALLE VERFAHREN", "VERFAHREN"]]); };
    if (r.jahre) {
      if (!r.gesamt) { zeile("KEINE GRUPPE ERKENNBAR."); return wieWeiter([["VERFOLGTE UND OPFER", "VERFOLGTE"]]); }
      zeile(r.gesamt.toLocaleString("de-DE") + " GRUPPEN MIT ZUSAMMEN " + r.personen.toLocaleString("de-DE") + " PERSONEN");
      zeile(VERFAHREN_TEXT, "dim");
      zeile("");
      sortiert("JAHR");
      return wahl(r.jahre.map(j => [j[0] + ": " + j[1] + (j[1] === 1 ? " GRUPPE, " : " GRUPPEN, ") + j[2] + " PERSONEN", "VERFAHREN " + j[0]]));
    }
    if (r.liste) {
      if (!r.liste.length) return leer();
      sortiert("DATUM");
      wahl(r.liste.map(g => [g[0] + "  " + verfahrenTitel(g[1], g[2]) + ": " + g[3] + " PERSONEN" + (g[1] === "URTEIL" && g[4] ? ", " + g[4] + " HINGERICHTET" : ""), "VERFAHREN " + g[0]]));
      zeile("");
      return wahl([["ALLE JAHRE", "VERFAHREN"]]);
    }
    if (!r.gesamt) return leer();
    zeile(VERFAHREN_TEXT, "dim");
    if (r.zahlen.some(n => n > 12)) zeile("Bei mehr als zwölf Personen sind auch mehrere Verfahren am selben Tag möglich.", "dim");
    r.gruppen.forEach((g, i) => g.forEach((s, k) => { s.zusatz = r.gruende[i][k]; }));
    personenZeigen(r, r.titel.map((x, i) => (r.titel.length > 1 ? "GRUPPE " + (i + 1) + ": " : "") + verfahrenTitel(x[0], x[1])), () => Promise.resolve({ ok: true, personen: [] }));
    wieWeiter([["ALLE VERFOLGTEN DIESES TAGES", "VERFOLGTE TAG " + t], ["VERFAHREN IM JAHR " + t.slice(-4), "VERFAHREN " + t.slice(-4)], ["ALLE VERFAHREN", "VERFAHREN"]]);
  });
}
/** JUSTIZ: Spitze und Oberstes Gericht, Staatsanwälte und Gerichte der Bezirke, Wechsel zwischen den Ämtern. Alles aus dem Blatt Partei und Staat. */
function justiz(text) {
  const t = glatt(text || "");
  server("webFuehrung", [sitzung, "JUSTIZ"], r => {
    if (!klappt(r)) return;
    const alle = (r.justiz || []).map(justizAmt), og = justizIn(r, "DDR", "OG"), name = (a, b) => (a.nach + " " + a.vor).localeCompare(b.nach + " " + b.vor, "de");
    const amt = a => (a.art === "OG" ? a.was : (a.art === "STA" ? "Staatsanwaltschaft " : a.kreis === "Berlin" ? "Stadtgericht " : "Bezirksgericht ") + a.kreis);
    const personen = Object.values(alle.reduce((g, a) => { const k = a.nach + "|" + a.vor + "|" + a.geb; (g[k] = g[k] || []).push(a); return g; }, {})).sort((x, y) => name(x[0], y[0]));
    // Aufstieg vom Richter zum Vizepräsidenten am selben Gericht zählt nicht als Wechsel der Dienststelle.
    const stelle = a => (a.art === "OG" ? (/^General/.test(a.was) ? "GSTA" : "OG") : a.art + a.kreis), wechsel = personen.filter(g => new Set(g.map(stelle)).size > 1);
    const ende = () => { zeile(""); zeile(JUSTIZ_HINWEIS, "dim"); quelle("Bundesarchiv, DY 30, DC 20-I und DA 1; Handbücher der Volkskammer, 6. bis 9. Wahlperiode; Neue Justiz, Jahrgänge 1957 bis 1989. Die Aufstellung ist lückenhaft."); };
    linie();
    if (!alle.length) { zeile("NOCH KEINE ANGABEN ZUR JUSTIZ ERFASST."); return wieWeiter([["PARTEI UND STAAT", "STAAT"]]); }
    if (t === "gericht") {
      const richter = personen.map(g => g.filter(a => stelle(a) === "OG")).filter(g => g.length);
      zeile("DAS OBERSTE GERICHT DER DDR  -  " + richter.length + " PERSONEN", "invers"); sortiert("NACHNAME");
      wahl(richter.map(g => [g[0].nach + (/unbekannt/.test(g[0].vor) ? "" : ", " + g[0].vor) + ": " + g.slice().sort((x, y) => x.von - y.von).map(a => (/^Richter/.test(a.was) ? "" : a.was.replace(/ (?:des|am) .*$/, "") + " ") + kreisZeit(a)).join("; "), staatWahl(g[0])[1]]));
      ende(); return wieWeiter([["JUSTIZ: ÜBERSICHT", "JUSTIZ"], ["WECHSEL ZWISCHEN DEN ÄMTERN", "JUSTIZ WECHSEL"]]);
    }
    if (t === "wechsel") {
      zeile("JUSTIZ: WECHSEL ZWISCHEN DEN ÄMTERN", "invers"); sortiert("NACHNAME");
      if (!wechsel.length) zeile("KEIN WECHSEL ERFASST.");
      wechsel.forEach(g => { zeile(""); wahl([[g[0].name, staatWahl(g[0])[1]]]); g.sort((x, y) => x.von - y.von || x.bis - y.bis).forEach(a => zeile("  " + kreisZeit(a) + ": " + amt(a))); });
      if (wechsel.length) { zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim"); schluss(wechsel.length + " Personen sind in Ämtern an verschiedenen Gerichten oder Staatsanwaltschaften erfasst.", "Gleicher Name in den Quellen, oft ohne Geburtsdatum; eine Namensgleichheit ist im Einzelfall möglich."); }
      ende(); return wieWeiter([["JUSTIZ: ÜBERSICHT", "JUSTIZ"], ["DAS OBERSTE GERICHT", "JUSTIZ GERICHT"]]);
    }
    if (t) { const b = bezirkFinden(String(text).replace(/^bezirk\s+/i, "")); if (b) return fuehrung(b); zeile("KEIN BEZIRK MIT DIESEM NAMEN: " + String(text).toUpperCase()); return wieWeiter([["JUSTIZ: ÜBERSICHT", "JUSTIZ"]]); }
    zeile("JUSTIZ DER DDR: LEITENDE ÄMTER", "invers");
    zeile("Anklage und Urteil in politischen Verfahren lagen bei Staatsanwaltschaft und Gericht, die Ermittlung oft beim MfS. Ein Eintrag belegt keine Verbindung zum MfS und keine Beteiligung an einem Verfahren.", "dim");
    zeile(""); wahl([["DAS OBERSTE GERICHT, ALLE NAMEN", "JUSTIZ GERICHT"], ["WECHSEL ZWISCHEN DEN ÄMTERN (" + wechsel.length + ")", "JUSTIZ WECHSEL"]]);
    [["PRÄSIDENT DES OBERSTEN GERICHTS, NACH AMTSZEIT", og.filter(a => /^Präs/.test(a.was))], ["GENERALSTAATSANWALT DER DDR, NACH AMTSZEIT", og.filter(a => /^General/.test(a.was))]].forEach(([titel, l]) => { if (l.length) { zeile(""); zeile(titel, "dim"); wahl(l.map(a => kreisWahl(a))); } });
    [["STAATSANWÄLTE DER BEZIRKE, A BIS Z, JE NACH AMTSZEIT", "STA"], ["DIREKTOREN DER BEZIRKSGERICHTE, A BIS Z, JE NACH AMTSZEIT", "GER"]].forEach(([titel, art]) => {
      const l = justizIn(r, "", art).sort((x, y) => x.kreis.localeCompare(y.kreis, "de") || x.mitte - y.mitte);
      if (l.length) { zeile(""); zeile(titel, "dim"); wahl(l.map(a => kreisWahl(a, a.kreis + ": "))); }
    });
    ende(); wieWeiter([["FÜHRUNG DER BEZIRKE", "FÜHRUNG"], ["VERFAHREN: WER STAND GEMEINSAM VOR GERICHT?", "VERFAHREN"]]);
  });
}
/* VOLKSKAMMER: Mitglieder nach Wahlperiode, Fraktion und Merkmal. Die Zahlen rechnet der Rechner aus dem Blatt Partei und Staat. */
const KAMMER_JAHRE = ["1949 bis 1950", "1950 bis 1954", "1954 bis 1958", "1958 bis 1963", "1963 bis 1967", "1967 bis 1971", "1971 bis 1976", "1976 bis 1981", "1981 bis 1986", "1986 bis 1990", "1990"];
const KAMMER_ARTEN = { MFS: ["AUCH IN DER MITARBEITERLISTE", "Name und Geburtsdatum stehen ebenso in der Mitarbeiterliste des MfS."], DIENST: ["DIENST BEI POLIZEI, ARMEE ODER MFS LAUT HANDBUCH", "Die Angabe stammt aus dem amtlichen Lebenslauf im Handbuch der Volkskammer. Wehrdienst ist mitgezählt."], LANGE: ["SIEBEN UND MEHR WAHLPERIODEN", "Die Provisorische Volkskammer zählt als eine Wahlperiode."], WECHSEL: ["IN MEHREREN FRAKTIONEN", "Ein Wechsel der Fraktion bedeutet nicht immer einen Wechsel der Partei: Massenorganisationen stellten eigene Fraktionen, ihre Abgeordneten gehörten oft zugleich der SED an."], "FREIE WAHL": ["VOR UND NACH DER WAHL VOM 18.03.1990", "Mitglieder der 10. Wahlperiode, die der Volkskammer schon früher angehörten."], "LÄNDERKAMMER": ["DIE LÄNDERKAMMER", "Zweite Kammer neben der Volkskammer, 1949 bis 1958. Ihre Mitglieder wählten zuerst die Landtage, nach Auflösung der Länder die Bezirkstage."] };
const KAMMER_HINWEIS = "Eine Mitgliedschaft belegt keine Verbindung zum MfS.";
const kammerName = n => (n ? n + ". WAHLPERIODE" : "PROVISORISCHE VOLKSKAMMER") + " (" + KAMMER_JAHRE[n].toUpperCase() + ")";
const kammerWort = n => "VOLKSKAMMER " + (n || "PROVISORISCH");
const kammerAnteil = (a, b) => (b ? (100 * a / b).toLocaleString("de-DE", { maximumFractionDigits: 1 }) + " %" : "-");
function volkskammer(text) {
  const t = (text || "").trim(), hole = ab => [sitzung, t, { ab: ab }, "VOLKSKAMMER"];
  server("webWeitere", hole(0), r => {
    if (!klappt(r)) return;
    linie();
    const ende = () => { zeile(""); zeile(KAMMER_HINWEIS, "dim"); quelle("Handbücher der Volkskammer, 2., 3. und 5. bis 9. Wahlperiode; Wikipedia, Mitgliederlisten; Bundesarchiv, DA 1."); };
    if (!t) {
      zeile("DIE VOLKSKAMMER UND IHRE MITGLIEDER  -  " + r.gesamt.toLocaleString("de-DE"), "invers");
      if (!r.gesamt) { zeile("NOCH KEINE MITGLIEDER ERFASST."); return wieWeiter([["PARTEI UND STAAT", "STAAT"]]); }
      zeile("Parlament der DDR. Bis 1989 entschied die Einheitsliste der Nationalen Front über die Sitze, erst am 18. März 1990 wurde frei gewählt. Gezählt sind auch Nachrücker.", "dim");
      zeile(""); zeile("NACH WAHLPERIODE", "dim"); wahl(r.perioden.map((n, i) => [kammerName(i) + ": " + n, kammerWort(i)]));
      zeile(""); zeile("NACH MERKMAL", "dim"); wahl(r.arten.concat(r.laender ? [["LÄNDERKAMMER", r.laender]] : []).map(a => [KAMMER_ARTEN[a[0]][0] + ": " + a[1], "VOLKSKAMMER " + a[0]]));
      zeile(""); zeile("NACH FRAKTION, A BIS Z", "dim"); wahl(r.fraktionen.map(f => [f[0] + ": " + f[1], "VOLKSKAMMER " + f[0].toUpperCase()]));
      const zahl = k => (r.arten.find(a => a[0] === k) || [0, 0])[1];
      zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
      schluss(zahl("MFS") + " von " + r.mitTag.toLocaleString("de-DE") + " Mitgliedern mit vollem Geburtsdatum stehen auch in der Mitarbeiterliste des MfS (" + kammerAnteil(zahl("MFS"), r.mitTag) + ").", "Abgleich über Name und Geburtsdatum. Bei " + (r.gesamt - r.mitTag).toLocaleString("de-DE") + " Mitgliedern fehlt das volle Geburtsdatum, sie sind nicht verglichen.");
      if (r.buch) schluss("Von " + r.buch.toLocaleString("de-DE") + " ausgewerteten Lebensläufen der amtlichen Handbücher " + (r.buchMfs.length ? r.buchMfs.length === 1 ? "nennt einer das MfS (" + r.buchMfs[0] + ")" : "nennen " + r.buchMfs.length + " das MfS (" + r.buchMfs.join(", ") + ")" : "nennt keiner das MfS") + ". Eine andere Tätigkeit für das MfS legten die Handbücher demnach nicht offen.", "Angaben der Handbücher im Blatt Partei und Staat.");
      if (r.perioden[10]) schluss("Von " + r.perioden[10] + " Mitgliedern der 10. Wahlperiode gehörten " + zahl("FREIE WAHL") + " der Volkskammer schon vorher an (" + kammerAnteil(zahl("FREIE WAHL"), r.perioden[10]) + ")." + (zahl("FREIE WAHL") * 10 < r.perioden[10] ? " Die freie Wahl ersetzte das Parlament fast vollständig." : ""), "Wahlperioden laut Mitgliederlisten.");
      zeile(""); zeile("SUCHE:  VOLKSKAMMER <NAME>  ODER  VOLKSKAMMER 5 CDU", "dim");
      ende(); return wieWeiter([["FÜHRUNG DER BEZIRKE", "FÜHRUNG"], ["DIE SED UND DAS MFS", "PARTEI"], ["WER STEHT IN MEHREREN LISTEN?", "MEHRFACH"]]);
    }
    const art = KAMMER_ARTEN[t.toUpperCase()], i = r.periode;
    zeile("VOLKSKAMMER: " + (art ? art[0] : [i >= 0 && i <= 10 ? kammerName(i) : "", r.fraktion ? "FRAKTION " + r.fraktion : ""].filter(Boolean).join(", ") || t.toUpperCase()) + "  -  " + r.gesamt.toLocaleString("de-DE"), "invers");
    if (art) zeile(art[1], "dim");
    const mit = a => { a.gruppen.forEach(g => g.forEach(s => { s.zusatz = kammerZusatz(s[6], t.toUpperCase()); })); return a; };
    if (r.gesamt) personenZeigen(mit(r), [], ab => aufruf("webWeitere", hole(ab)).then(a => (a.ok ? mit(a) : a)), t.toUpperCase() === "LANGE" ? "ZAHL DER WAHLPERIODEN, MEISTE ZUERST" : "");
    else zeile("KEIN EINTRAG.");
    ende();
    wieWeiter([...(i > 0 && i <= 10 ? [["WAHLPERIODE DAVOR", kammerWort(i - 1)]] : []), ...(i >= 0 && i < 10 ? [["WAHLPERIODE DANACH", kammerWort(i + 1)]] : []), ["VOLKSKAMMER: ÜBERSICHT", "VOLKSKAMMER"]]);
  });
}
/** Zweite Zeile in der Liste: Fraktion und Wahlperioden, bei DIENST die Angabe des Handbuchs. */
function kammerZusatz(text, art) {
  const dienst = text.match(/Bewaffneter Dienst laut Handbuch: (.*?)\.(?: [A-ZÄÖÜ]|$)/), m = text.match(/Volkskammer: (.*?Wahlperiode) \([^)]*\)(?:, (Fraktion [^;]+?)\.(?= |$))?/), frueher = text.match(/Provisorische Volkskammer 1949\/50, (Fraktion [^.]+)\./);
  return art === "DIENST" && dienst ? dienst[1] : [(m && m[2]) || (frueher && frueher[1]), /Provisorische Volkskammer/.test(text) ? "Provisorische Volkskammer" : "", m && m[1], art === "LÄNDERKAMMER" ? (text.match(/Provisorische Länderkammer|Länderkammer, \d\. Wahlperiode/g) || []).join(", ") : ""].filter(Boolean).join(", ");
}
/** Kommandeure nach Übergabeprotokollen: erst die Teilstreitkräfte, dann die Dienststellungen, dann die Folge der Inhaber. */
const KOMMANDO_TEILE = ["GRENZTRUPPEN", "LANDSTREITKRÄFTE", "LUFTSTREITKRÄFTE"];
function kommandeure(text) {
  const t = glatt(text || "");
  server("webFuehrung", [sitzung, "KOMMANDEURE"], r => {
    if (!klappt(r)) return;
    const alle = r.kommando.map(a => Object.assign(amtlich([a[0], "", a[1], a[2], a[3], a[4], a[5]]), { amt: a[0], zusatz: a[6], vorher: a[7], danach: a[8], teil: KOMMANDO_TEILE[/Grenz/.test(a[0]) ? 0 : a[9] ? 2 : 1] }));
    const ende = () => { zeile(""); quelle("Bundesarchiv, Militärarchiv, Findbücher der Grenztruppen und der Nationalen Volksarmee (DVH, DVL), Protokolle über die Übergabe der Dienstgeschäfte. Nur erhaltene Protokolle, deshalb mit Lücken; oft ohne Vornamen."); };
    const zeit = a => (a.von ? kreisZeit(a) : "ohne Jahr"), person = (a, vorn) => [(vorn || "") + a.name + ", " + zeit(a), staatWahl(a)[1]];
    linie();
    if (!alle.length) { zeile("NOCH KEINE ANGABEN ZU KOMMANDEUREN ERFASST."); return wieWeiter([["PARTEI UND STAAT", "STAAT"]]); }
    const mehrere = Object.values(alle.reduce((g, a) => { const k = a.nach + "|" + a.vor + "|" + a.geb; (g[k] = g[k] || []).push(a); return g; }, {})).filter(g => new Set(g.map(a => a.amt)).size > 1);
    if (!t) {
      zeile("KOMMANDEURE DER GRENZTRUPPEN UND DER VOLKSARMEE", "invers");
      zeile(alle.length + " AMTSZEITEN IN " + new Set(alle.map(a => a.amt)).size + " DIENSTSTELLUNGEN");
      zeile("");
      wahl(KOMMANDO_TEILE.filter(x => alle.some(a => a.teil === x)).map(x => [x + " (" + new Set(alle.filter(a => a.teil === x).map(a => a.amt)).size + ")", "KOMMANDEURE " + x]).concat(mehrere.length ? [["MEHRERE KOMMANDOS NACHEINANDER (" + mehrere.length + ")", "KOMMANDEURE LAUFBAHNEN"]] : []));
      ende();
      return wieWeiter([["PARTEI UND STAAT", "STAAT"], ["VERFOLGTE UND OPFER", "VERFOLGTE"]]);
    }
    if (t === "laufbahnen") {
      zeile("MEHRERE KOMMANDOS NACHEINANDER", "invers");
      zeile("Aus den einzelnen Protokollen zusammengeführt. Nennt die Quelle nur den Nachnamen, ist die Zuordnung wahrscheinlich, nicht bestätigt.", "dim");
      sortiert("NACHNAME");
      mehrere.sort((x, y) => (x[0].nach + " " + x[0].vor).localeCompare(y[0].nach + " " + y[0].vor, "de")).forEach(g => {
        zeile("");
        wahl([[g[0].name + " (" + g.length + ")", staatWahl(g[0])[1]]]);
        g.sort((x, y) => x.von - y.von || (y.zusatz === "bis") - (x.zusatz === "bis") || x.bis - y.bis).forEach(a => zeile("  " + zeit(a) + ": " + a.amt));
      });
      ende();
      return wieWeiter([["ALLE KOMMANDEURE", "KOMMANDEURE"]]);
    }
    const teil = KOMMANDO_TEILE.find(x => glatt(x) === t);
    // „Grenzregiment 3“ meint nicht „Grenzregiments-38“: Zahlen müssen ganz übereinstimmen.
    const worte = t.split(" ").filter(Boolean), passt = amt => { const w = glatt(amt).split(" "); return worte.every(x => w.some(y => (/^\d+$/.test(x) ? y === x : y.startsWith(x)))); };
    const aemter = [...new Set(alle.filter(a => (teil ? a.teil === teil : passt(a.amt))).map(a => a.amt))].sort((x, y) => x.replace(/^.*? (?:des|der) /, "").localeCompare(y.replace(/^.*? (?:des|der) /, ""), "de", { numeric: true }));
    if (!aemter.length) { zeile("KEINE DIENSTSTELLUNG GEFUNDEN: " + String(text).toUpperCase()); return wieWeiter([["ALLE KOMMANDEURE", "KOMMANDEURE"]]); }
    const genau = aemter.find(x => glatt(x) === t);
    if (aemter.length > 1 && !genau) {
      zeile("KOMMANDEURE: " + String(text).toUpperCase(), "invers");
      sortiert("EINHEIT");
      wahl(aemter.map(x => { const n = alle.filter(a => a.amt === x).length; return [x + " (" + n + ")", "KOMMANDEURE " + x]; }));
      ende();
      return wieWeiter([["ALLE KOMMANDEURE", "KOMMANDEURE"]]);
    }
    const amt = genau || aemter[0], folge = alle.filter(a => a.amt === amt && a.von).sort((x, y) => x.von + x.bis - y.von - y.bis);
    // Ohne Jahr gilt die Folge aus „Übernahme von“: hinter den Vorgänger.
    let rest = alle.filter(a => a.amt === amt && !a.von);
    for (let i = 0; rest.length && i < 20; i++) rest = rest.filter(a => { const vor = folge.map(x => x.name).lastIndexOf(a.vorher); if (vor < 0 && i < 19) return true; folge.splice(vor < 0 ? folge.length : vor + 1, 0, a); return false; });
    zeile(amt.toUpperCase(), "invers");
    sortiert("AMTSZEIT");
    wahl(folge.map(a => person(a)));
    if (folge.some(a => a.zusatz)) zeile("„bis“ und „ab“: Die Quelle belegt nur Beginn oder Ende der Amtszeit.", "dim");
    ende();
    wieWeiter([["ALLE DIENSTSTELLUNGEN: " + folge[0].teil, "KOMMANDEURE " + folge[0].teil], ["ALLE KOMMANDEURE", "KOMMANDEURE"]].concat(folge.some(a => a.von && a.von < 1990) ? [["WER LEITETE WAS IM JAHR " + folge.find(a => a.von).von + "?", "STICHTAG " + folge.find(a => a.von).von]] : []));
  });
}
/** Ergänzt die Auskunft zu einer verfolgten Person um die Gruppe, in der sie mutmaßlich vor Gericht stand. */
function verfahrenZu(s, block) {
  aufruf("webWeitere", [sitzung, "", { wer: [feld(s, "Name"), feld(s, "Vorname"), feld(s, "Geburtsdatum")].map(String) }, "VERFAHREN"]).then(r => {
    if (!r.ok || !r.mit.length || !block.isConnected) return;
    const neu = satz => { const d = document.createElement("div"); d.textContent = satz; einzug(d, satz); return d; }, rest = r.mit.length - 8;
    block.lastChild.before(neu(" "), neu("  MUTMASSLICH GEMEINSAMES VERFAHREN (SCHLUSS, KEIN BELEG)"), neu("  " + fuellen(r.art, 14, 14) + r.tag + (r.gericht ? ", " + r.gericht : "")),
      neu("  " + fuellen("MIT", 14, 14) + r.mit.slice(0, 8).map(x => (x[1] + " " + x[0]).trim()).join(", ") + (rest > 0 ? " und " + rest + " weiteren" : "")), neu("  " + fuellen("GRUNDLAGE", 14, 14) + "derselbe Tag; " + r.gruende.join("; ")));
    lebenslaufKnopf(r.tag, "GRUPPE ANZEIGEN (" + (r.mit.length + 1) + " PERSONEN)", block, "VERFAHREN ");
    leiste();
  }, () => {});
}
/** Knöpfe zu den Tagen einer verfolgten Person. */
function tageZu(s) {
  const urteil = (feld(s, "Angaben").match(/Am (\d\d\.\d\d\.\d{4}) von eine/) || [])[1], tot = /hingerichtet$/.test(feld(s, "Schicksal")) && /^\d\d\.\d\d\.\d{4}$/.test(feld(s, "Gestorben")) && feld(s, "Gestorben");
  return [...(urteil ? [["WER AM SELBEN TAG VERURTEILT WURDE", "VERFOLGTE TAG " + urteil]] : []), ...(tot ? [["WER AM SELBEN TAG HINGERICHTET WURDE", "VERFOLGTE TAG " + tot]] : [])];
}
function verfolgteOrt(eingabeText) {
  const zeit = eingabeText.match(/^(.+?)\s+(\d{4})(?:\s*-\s*(\d{4}))?$/), text = zeit ? zeit[1] : eingabeText, von = zeit ? +zeit[2] : 0, bis = zeit ? +(zeit[3] || zeit[2]) : 0;
  const b = /^bezirk\s+/i.test(text) && bezirkFinden(text.replace(/^bezirk\s+/i, "")), orte = b ? orteIm(b) : [text], hole = ab => [sitzung, text, { ab: ab, orte: orte, von: von, bis: bis }, "ORT"];
  server("webWeitere", hole(0), r => {
    if (!klappt(r)) return;
    linie();
    zeile("VERFOLGTE MIT BEZUG ZU: " + (b ? "BEZIRK " + b : text).toUpperCase() + (von ? ", " + von + (bis > von ? " BIS " + bis : "") : "") + "  -  " + r.gesamt.toLocaleString("de-DE"), "invers");
    zeile((von ? "Jahr und Ort der Festnahme, des Verfahrens oder des Todes an der Grenze, soweit die Quelle beides nennt." : "Ort des Geschehens, der Haft, der Festnahme oder des Gerichts, soweit die Quelle ihn nennt.") + (b ? " Erfasst sind die Kreisstädte, kleinere Orte fehlen." : ""), "dim");
    if (r.durch) zeile("FESTNAHME DURCH DAS MFS LAUT QUELLE: " + r.durch);
    if (!r.gesamt) { zeile("KEIN EINTRAG."); return wieWeiter([["VERFOLGTE UND OPFER", "VERFOLGTE"]]); }
    personenZeigen(r, [], ab => aufruf("webWeitere", hole(ab)));
  });
}
/** Bezirk zu einer Ortsangabe; leer, wenn keiner oder mehrere passen. */
function bezirkZuOrt(ort) {
  if (/West/.test(ort)) return "";
  const t = " " + glatt(String(ort).replace(/(\/|Ruine) Brandenburg/, "")) + " ", b = EINTRAEGE.filter(e => e[1] === "BV").map(e => e[2]).filter(x => orteIm(x).some(o => t.includes(" " + glatt(o) + " ") || (o === "Frankfurt Oder" && t.trim() === "frankfurt")));
  return b.length === 1 ? b[0] : "";
}
/** Nennt die Quelle keinen Vornamen, steht im Blatt "(Vorname unbekannt, Ort)"; angezeigt wird dann nur der Nachname. */
const amtlich = a => ({ bezirk: a[0], art: a[1], nach: a[2], vor: a[3], name: (/unbekannt/.test(a[3]) ? "" : a[3] + " ") + a[2], geb: a[4], von: a[5], bis: a[6], komm: a[7] });
const imAmt = jahr => a => a.von <= jahr && a.bis >= jahr;
/** Ämter im Kreis: 1. Sekretär der SED-Kreisleitung und Vorsitz im Rat des Kreises. zusatz: bis, ab oder belegt, wenn die Quelle nur ein Jahr nennt. */
const kreisAmt = a => Object.assign(amtlich(a.slice(0, 7)), { kreis: a[0], zusatz: a[7], ob: a[8] === true, mitte: a[5] + a[6] });
const ratName = a => (a.ob ? "Oberbürgermeister von " + a.kreis.replace(/-Stadt$/, "") : "Rat des Kreises " + a.kreis);
const kreisZeit = a => (a.zusatz ? a.zusatz + " " : "") + amtZeit(a);
const kreisWahl = (a, vorn) => [(vorn || "") + a.name + ", " + kreisZeit(a), staatWahl(a)[1]];
const polizeiChefs = (r, b) => (r.polizei || []).map(kreisAmt).filter(a => !b || a.kreis === b).sort((x, y) => x.mitte - y.mitte);
/** Justiz: art STA oder GER im Bezirk, OG für die Spitze der DDR. was: Amt bei OG. */
const justizAmt = a => Object.assign(kreisAmt(a), { was: a[8] || "" });
const justizIn = (r, b, art) => (r.justiz || []).map(justizAmt).filter(a => a.art === art && (!b || a.kreis === b)).sort((x, y) => x.mitte - y.mitte || x.nach.localeCompare(y.nach, "de"));
const JUSTIZ_HINWEIS = "„Belegt“ heißt: Die Quelle nennt das Amt zu diesen Jahren, Anfang und Ende können davor und danach liegen.";
const kreisAemter = (r, ort, liste) => (liste || r.kreise || []).map(kreisAmt).filter(a => glatt(a.kreis) === glatt(ort) || glatt(a.kreis) === glatt("Berlin-" + ort) || glatt(a.kreis).startsWith(glatt(ort) + " ")).sort((a, b) => a.mitte - b.mitte);
function kreisSpitze(r, ort, leiter) {
  const alle = kreisAemter(r, ort), sed = alle.filter(a => a.art === "SED"), beide = alle.filter(a => a.art === "RAT"), rat = beide.filter(a => !a.ob), ob = beide.filter(a => a.ob);
  if (!alle.length && !kreisAemter(r, ort, r.zweite || []).length) return zeile("PARTEI UND STAAT IM KREIS: NOCH KEINE ANGABEN ERFASST.", "dim");
  const vorn = a => (glatt(a.kreis) === glatt(ort) ? "" : a.kreis + ": ");
  if (sed.length) { zeile(""); zeile("1. SEKRETÄR DER SED-KREISLEITUNG, NACH AMTSZEIT", "dim"); wahl(sed.map(a => kreisWahl(a, vorn(a)))); }
  const zweite = kreisAemter(r, ort, r.zweite || []);
  if (zweite.length) { zeile(""); zeile("2. SEKRETÄR DER SED-KREISLEITUNG, NACH AMTSZEIT", "dim"); wahl(zweite.map(a => kreisWahl(a, vorn(a)))); }
  if (rat.length) { zeile(""); zeile("VORSITZ IM RAT DES KREISES, NACH AMTSZEIT", "dim"); wahl(rat.map(a => kreisWahl(a, vorn(a)))); }
  if (ob.length) { zeile(""); zeile("OBERBÜRGERMEISTER (RAT DER STADT), NACH AMTSZEIT", "dim"); wahl(ob.map(a => kreisWahl(a))); }
  const schluesse = [], fest = l => l.filter(a => !a.zusatz), paar = paareIm(fest(sed), fest(beide)).filter(x => x.p.kreis === x.l.kreis)[0], ende = sed.filter(a => a.bis === 1989 && a.zusatz !== "belegt").pop();
  if (paar) schluesse.push([paar.p.name + " (SED) und " + paar.l.name + " (Rat) standen am längsten gemeinsam an der Spitze des Kreises: " + paar.von + " bis " + paar.bis + ".", "Überschneidung der Amtszeiten."]);
  if (ende && leiter) schluesse.push(["An der Spitze standen zuletzt " + ende.name + " für die SED und " + leiter + " für das MfS.", "1. Sekretär im Jahr 1989; der Leiter der Dienststelle ist in der Quelle ohne Jahr genannt."]);
  const spitze = (r.aemter || []).map(amtlich);
  [...new Map(alle.map(a => [a.name + "|" + a.geb, a])).values()].forEach(a => {
    const gleich = x => x.name === a.name && x.vor === a.vor && x.geb === a.geb, mehr = (r.kreise || []).map(kreisAmt).filter(x => gleich(x) && !alle.some(y => y.kreis === x.kreis && y.art === x.art)).map(x => (x.art === "SED" ? "SED-Kreisleitung " + x.kreis : ratName(x)) + " (" + kreisZeit(x) + ")")
      .concat(spitze.filter(gleich).map(x => (x.art === "SED" ? "SED-Bezirksleitung " : "Rat des Bezirkes ") + x.bezirk + " (" + amtZeit(x) + ")"));
    if (mehr.length) schluesse.push([a.name + " ist auch an anderer Stelle im Amt erfasst: " + mehr.join("; ") + ".", a.geb ? "Gleicher Name und gleiches Geburtsdatum." : "Nur gleicher Name, das Geburtsdatum fehlt. Eine Namensgleichheit ist möglich."]);
  });
  if (schluesse.length) { zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim"); schluesse.forEach(x => schluss(x[0], x[1])); }
  zeile(""); quelle("Wikipedia, Artikel zu Kreisen und Personen; Bundesarchiv, DY 30, Protokolle des Sekretariats des ZK der SED. Die Aufstellung ist lückenhaft; 'belegt' heißt, dass die Quelle nur dieses Jahr nennt. Steht nur ein Nachname da, nennt sie keinen Vornamen.");
}
/** Auskunft zu einer verfolgten Person: Wer stand zur genannten Zeit an der Spitze des Bezirkes? Nur wenn Ort und Jahr belegt sind. */
function zustaendigkeit(s, block) {
  const angaben = ["Gestorben", "Schicksal", "Ort", "Angaben"].map(k => feld(s, k));
  (wissen ? Promise.resolve({}) : aufruf("webWissen", [sitzung])).then(x => { if (x.ok) wissen = wissen || x.wissen; return aufruf("webFuehrung", [sitzung, "", angaben]); }).then(r => {
    if (!r.ok || !r.fall || !wissen || !block.isConnected) return;
    const f = r.fall, b = bezirkZuOrt(f.ort);
    if (!b || f.jahr > 1990) return;
    const neu = (satz, klasse) => { const d = document.createElement("div"); d.textContent = satz; klasse ? d.className = klasse : einzug(d, satz); return d; };
    const l = b !== "Berlin" && landZu(b, f.ort), land = l && f.jahr >= 1950 ? l[2].filter(x => x[1] <= f.jahr && x[2] >= f.jahr) : [], unsicher = ORT_UNSICHER.includes(glatt(f.ort));
    const sed = r.aemter.map(amtlich).filter(a => a.bezirk === b && a.art === "SED").filter(imAmt(f.jahr)), mfs = alleLeiter(wissen).filter(l => l.nr === bezirkNr(b)).filter(imAmt(f.jahr));
    const saetze = [neu(" "), neu("  ZUR SELBEN ZEIT IM AMT (SCHLUSS, KEIN BELEG)"), neu("  " + fuellen(f.art.toUpperCase(), 14, 14) + f.ort + ", " + f.jahr), neu("  " + fuellen("BEZIRK", 14, 14) + b + (b === "Berlin" && /Umland/.test(f.ort) ? " (Umland: Bezirke Potsdam und Frankfurt/Oder)" : "") + (land.length && f.jahr < 1952 ? " (ab 1952)" : "") + (unsicher ? ", wahrscheinlich (Ortsname kommt mehrfach vor)" : "")),
      ...(land.length ? [neu("  " + fuellen("LAND", 14, 14) + l[0] + " (bis Juli 1952)"), neu("  " + fuellen("LEITUNG MFS", 14, 14) + "Länderverwaltung: " + land.map(x => landLeiter(wissen, x)[0]).join(", "))] : []),
      ...(mfs.length ? [neu("  " + fuellen("LEITUNG MFS", 14, 14) + (land.length ? "ab Juli 1952 " : "") + mfs.map(l => l.name + " (" + l.zeit + ")").join(", "))] : []), ...(sed.length ? [neu("  " + fuellen("LEITUNG SED", 14, 14) + sed.map(a => a.name + " (" + amtZeit(a) + ")").join(", "))] : []),
      ...[["STAATSANWALT", "STA"], ["BEZIRKSGER.", "GER"]].map(([titel, art]) => [titel, justizIn(r, b, art).filter(imAmt(f.jahr))]).filter(x => x[1].length).map(([titel, l]) => neu("  " + fuellen(titel, 14, 14) + l.map(a => a.name + " (" + kreisZeit(a) + ")").join(", "))),
      ...(f.jahr < 1950 ? [neu("  Das MfS entstand erst im Februar 1950. Eine Leitung ist für dieses Jahr nicht zu nennen.")] : []),
      neu("  Grundlage: Ort und Jahr laut Quelle, verglichen mit den Amtszeiten. Eine Beteiligung der Genannten ist damit nicht belegt.", "dim")];
    block.lastChild.before(...saetze);
    lebenslaufKnopf(String(f.jahr), "WER LEITETE WAS IM JAHR " + f.jahr + "?", block, "STICHTAG ");
    lebenslaufKnopf(b, "FÜHRUNG IM BEZIRK " + b.toUpperCase(), block, "FÜHRUNG ");
    leiste();
  }, () => {});
}
/** Ein Jahr im Querschnitt: Leitung des MfS, Spitze der Bezirke, zentrale Diensteinheiten, Ereignisse. */
function stichtag(text) {
  const jahr = Number((String(text || "").match(/(\d{4})$/) || [0, 0])[1]);
  if (!jahr) {
    zeile("STICHTAG: WER LEITETE WAS IN EINEM JAHR?", "invers");
    wahl([1950, 1953, 1957, 1961, 1968, 1971, 1976, 1981, 1989].map(j => ["JAHR " + j, "STICHTAG " + j]));
    return zeile("JEDES JAHR VON 1950 BIS 1989:  STICHTAG <JAHR>", "dim");
  }
  if (jahr < 1950 || jahr > 1989) { zeile("DAS MFS BESTAND VON 1950 BIS 1989. BITTE EIN JAHR AUS DIESER ZEIT WÄHLEN."); return wieWeiter([["JAHR AUSWÄHLEN", "STICHTAG"]]); }
  mitWissen("", "", w => server("webFuehrung", [sitzung, "STICHTAG " + jahr], r => {
    if (!klappt(r)) return;
    const da = imAmt(jahr), aemter = r.aemter.map(amtlich), leiter = alleLeiter(w), bezirke = Object.keys(w.bv).map(bezirkName).sort((a, b) => a.localeCompare(b, "de"));
    const bios = w.biografien.map(b => { const j = (b.amt || "").match(/(\d{4})(?: bis (\d{4}))?/); return j && { b: b, name: b.name, was: b.amt.slice(0, j.index).replace(/[ ,]+$/, ""), von: +j[1], bis: +(j[2] || j[1]) }; }).filter(x => x && da(x));
    const spitze = bios.filter(x => /^(Minister|Staatssekretär|(Erster )?Stellvertreter des Min|Leiter des Amtes|Leiter der Auslands)/.test(x.was)), nach = n => glatt(n).split(" ").pop();
    linie(); zeile("STICHTAG " + jahr + ": WER LEITETE WAS?", "invers");
    zeile("Stand nach Jahren. Bei einem Wechsel stehen beide Namen, der frühere zuerst.", "dim");
    const ereignisse = w.chronik.filter(c => c[0].slice(-4) === String(jahr)), faelle = w.faelle.filter(f => String(f.jahr) === String(jahr));
    if (ereignisse.length) { zeile(""); zeile("EREIGNISSE, NACH DATUM", "dim"); ereignisse.slice().sort((a, b) => zeitpunkt(a[0]) - zeitpunkt(b[0])).forEach(c => zeile(fuellen(c[0], 13, 13) + c[1])); }
    const rang = x => (/^(Minister|Staatssek|Leiter des Amtes)/.test(x.was) ? 0 : /^Erster/.test(x.was) ? 1 : /^Stell/.test(x.was) ? 2 : 3);
    zeile(""); zeile("LEITUNG DES MFS, NACH RANG (SOWEIT ERFASST)", "dim"); wahl(spitze.sort((a, b) => rang(a) - rang(b) || a.von - b.von || nachNachname(a.name, b.name)).map(x => [x.name + ", " + x.was.replace(/ für Staatssicherheit/, ""), "BIOGRAFIE " + x.name]));
    const wer = l => l.slice().sort((a, b) => a.von - b.von).map(x => x.nach || mitNachname(x.name).split(",")[0]).join(" / ") || "nicht erfasst", im = (b, art) => aemter.filter(a => a.bezirk === b && a.art === art && da(a)), mfs = b => leiter.filter(l => l.nr === bezirkNr(b) && da(l));
    if (jahr >= 1952) { zeile(""); zeile("BEZIRKE: MFS, SED UND RAT, A BIS Z", "dim"); wahl(bezirke.map(b => [b + ": MfS " + wer(mfs(b)) + ", SED " + wer(im(b, "SED")) + ", Rat " + wer(im(b, "RAT")), "FÜHRUNG " + b])); }
    const beiVp = polizeiChefs(r).filter(da).sort((a, b) => a.kreis.localeCompare(b.kreis, "de") || a.mitte - b.mitte);
    if (beiVp.length) { zeile(""); zeile("VOLKSPOLIZEI IN DEN BEZIRKEN, SOWEIT ERFASST, A BIS Z", "dim"); wahl(beiVp.map(a => kreisWahl(a, a.kreis + ": "))); }
    const recht = justizIn(r, "", "STA").concat(justizIn(r, "", "GER")).filter(da).sort((a, b) => a.kreis.localeCompare(b.kreis, "de") || (b.art > a.art ? 1 : b.art < a.art ? -1 : a.mitte - b.mitte)), spitzeRecht = justizIn(r, "DDR", "OG").filter(a => da(a) && /^(Präs|General)/.test(a.was));
    if (recht.length || spitzeRecht.length) { zeile(""); zeile("JUSTIZ, SOWEIT ERFASST: DDR, DANN BEZIRKE A BIS Z", "dim"); wahl(spitzeRecht.map(a => kreisWahl(a, a.was + ": ")).concat(recht.map(a => kreisWahl(a, a.kreis + (a.art === "STA" ? ", Staatsanwalt: " : ", Gericht: "))))); }
    const staedte = (r.kreise || []).map(kreisAmt).filter(a => a.ob && da(a)).sort((a, b) => a.kreis.localeCompare(b.kreis, "de") || a.mitte - b.mitte);
    if (staedte.length) { zeile(""); zeile("OBERBÜRGERMEISTER DER STÄDTE, SOWEIT ERFASST, A BIS Z", "dim"); wahl(staedte.map(a => kreisWahl(a, a.kreis.replace(/-Stadt$/, "") + ": "))); }
    const inKreisen = (r.kreise || []).map(kreisAmt).filter(a => a.art === "SED" && da(a)).sort((a, b) => a.kreis.localeCompare(b.kreis, "de") || a.mitte - b.mitte);
    if (inKreisen.length) { zeile(""); zeile("1. SEKRETÄRE DER SED IN DEN KREISEN, SOWEIT ERFASST, A BIS Z", "dim"); wahl(inKreisen.map(a => kreisWahl(a, a.kreis + ": "))); }
    if (jahr <= 1952) {
      zeile(""); zeile("LÄNDERVERWALTUNGEN DES MFS (BIS JULI 1952), A BIS Z", "dim");
      wahl([].concat(...LAENDER.map(l => l[2].filter(x => x[1] <= jahr && x[2] >= jahr).map(x => { const k = landLeiter(w, x); return [l[0] + ": " + k[0], k[1]]; }))));
      if (jahr < 1952) wahl(mfs("Berlin").filter(da).map(l => { const k = leiterWahl(w, l); return ["Groß-Berlin: " + k[0], k[1]]; }));
    }
    const zentral = leiter.filter(l => !w.bv[l.nr] && da(l)).map(l => [l.wo + ": " + l.name + ", " + l.zeit, leiterWahl(w, l)[1]]);
    bios.filter(x => /^Leiter de[rs] (Haupta|Zentralen|Abteilung|Sekretariats|Bereichs)/.test(x.was) && !leiter.some(l => nach(l.name) === nach(x.name) && !w.bv[l.nr])).forEach(x => zentral.push([x.b.kurz.replace(/ \d{4}.*$/, "") + ": " + x.name + ", " + x.von + "-" + x.bis, "BIOGRAFIE " + x.name]));
    if (zentral.length) { zeile(""); zeile("ZENTRALE DIENSTEINHEITEN, A BIS Z (SOWEIT ERFASST)", "dim"); wahl(abc(zentral)); }
    const rat = r.rat.filter(x => x[3] <= jahr && x[4] >= jahr).sort((a, b) => (a[0] + " " + a[1]).localeCompare(b[0] + " " + b[1], "de"));
    if (rat.length) { zeile(""); zeile("NATIONALER VERTEIDIGUNGSRAT, " + NACH_NAMEN, "dim"); wahl(rat.map(x => [x[0] + ", " + x[1], "PERSON SUCHEN " + [x[0] + ",", x[1], x[2]].filter(Boolean).join(" ")])); }
    if (faelle.length) { zeile(""); zeile("BEKANNTE FÄLLE AUS DIESEM JAHR, A BIS Z", "dim"); wahl(abc(faelle.map(f => [f.name + ", " + f.kurz, "FÄLLE " + f.name]))); }
    const bvDa = leiter.filter(l => w.bv[l.nr] && da(l) && !/komm/.test(l.zeit)), neuMfs = bvDa.filter(l => l.von === jahr).sort((a, b) => bezirkName(a.nr).localeCompare(bezirkName(b.nr), "de")), neuSed = aemter.filter(a => a.art === "SED" && a.von === jahr).sort((a, b) => a.bezirk.localeCompare(b.bezirk, "de"));
    if (jahr > 1952) { zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim"); }
    if (jahr > 1952 && (neuMfs.length || neuSed.length)) schluss("Neu im Amt: " + [neuMfs.length ? "beim MfS " + neuMfs.map(l => bezirkName(l.nr) + " (" + wer([l]) + ")").join(", ") : "", neuSed.length ? "bei der SED " + neuSed.map(a => a.bezirk + " (" + a.nach + ")").join(", ") : ""].filter(Boolean).join("; ") + ".", "Jahr des Amtsantritts in den Bezirken.");
    if (jahr > 1952 && !neuMfs.length && !neuSed.length) schluss("In keinem Bezirk wechselte die Spitze von MfS oder SED.", "Jahr des Amtsantritts in den Bezirken.");
    const lang = bvDa.slice().sort((a, b) => a.von - b.von)[0];
    if (jahr > 1955 && lang) schluss("Dienstältester Leiter einer Bezirksverwaltung war " + lang.name + " (" + bezirkName(lang.nr) + "), im Amt seit " + lang.von + ".", "Amtszeiten von " + bvDa.length + " erfassten Leitern.");
    zeile(""); quelle("Regionalbände und MfS-Handbuch (Bundesarchiv); Wikipedia, Artikel zu den Bezirken und zum Nationalen Verteidigungsrat; MfS-Lexikon.");
    wieWeiter([...(jahr > 1950 ? [["JAHR DAVOR: " + (jahr - 1), "STICHTAG " + (jahr - 1)]] : []), ...(jahr < 1989 ? [["JAHR DANACH: " + (jahr + 1), "STICHTAG " + (jahr + 1)]] : []), ...weisungWahl(jahr), ["ANDERES JAHR", "STICHTAG"], ["ALLE BEZIRKE IM ZEITSTRAHL", "ZEITSTRAHL"], ["DRUCKEN", "DRUCKEN"]]);
  }));
}
/** Datum der Chronik als Zahl zum Sortieren; nur ein Jahr steht vor allen Tagen. */
const zeitpunkt = d => Number(d.split(".").reverse().join("").padEnd(8, "0"));
const amtZeit = a => a.von + (a.bis > a.von ? "-" + a.bis : "") + (a.komm ? ", kommissarisch" : "");
const staatWahl = (a, vorn) => [(vorn || "") + a.name + ", " + amtZeit(a), "PERSON SUCHEN " + [a.nach + ",", a.vor, a.geb].filter(Boolean).join(" ")];
const gemeinsam = (a, b) => Math.min(a.bis, b.bis) - Math.max(a.von, b.von);
function paareIm(partei, mfs) {
  return [].concat(...partei.map(p => mfs.map(l => ({ p: p, l: l, jahre: gemeinsam(p, l), von: Math.max(p.von, l.von), bis: Math.min(p.bis, l.bis) })))).filter(x => x.jahre > 0).sort((x, y) => y.jahre - x.jahre);
}
function fuehrung(text) {
  const b = text ? bezirkFinden(String(text).replace(/^bezirk\s+/i, "")) : "";
  if (text && !b) { zeile("DIESER BEZIRK IST NICHT BEKANNT: " + text.toUpperCase()); return wieWeiter([["ALLE BEZIRKE", "FÜHRUNG"]]); }
  mitWissen("", "", w => server("webFuehrung", [sitzung, b, null, b ? orteIm(b) : null], r => {
    if (!klappt(r)) return;
    const aemter = r.aemter.map(amtlich).sort((x, y) => x.von - y.von || x.bis - y.bis);
    const im = (bez, art) => aemter.filter(a => a.bezirk === bez && a.art === art), mfs = bez => alleLeiter(w).filter(l => l.nr === bezirkNr(bez)).sort((x, y) => x.von - y.von);
    const imRat = a => r.rat.find(x => x[0] === a.nach && x[1] === a.vor && x[2] === a.geb), quellen = () => { zeile(""); quelle("Wikipedia, Artikel zu den Bezirken und zum Nationalen Verteidigungsrat; Regionalbände des Bundesarchivs (Leiter des MfS); für die Justiz Bundesarchiv, DY 30, und die Zeitschrift Neue Justiz. Amtszeiten nach Jahren."); };
    linie();
    if (!aemter.length) return zeile("NOCH KEINE ANGABEN ZU ÄMTERN ERFASST.");
    b ? fuehrungBezirk(w, b, aemter, im(b, "SED"), im(b, "RAT"), mfs(b), imRat, r.jahre || {}, r.kreise || [], polizeiChefs(r, b), justizIn(r, b, "STA"), justizIn(r, b, "GER")) : fuehrungAlle(w, aemter, r.rat, im, mfs);
    quellen();
    wieWeiter(b ? [["VERFOLGTE MIT BEZUG ZUM BEZIRK", "VERFOLGTE ORT BEZIRK " + b], ["OBJEKTE IM BEZIRK", "OBJEKTE BEZIRK " + b], ["VERGLEICH ALLER BEZIRKE", "FÜHRUNG"]] : [["DIE SED UND DAS MFS", "PARTEI"], ["ERKENNTNISSE AUS ALLEN OBJEKTEN", "OBJEKTE ERKENNTNISSE"]]);
  }));
}
function fuehrungBezirk(w, b, aemter, sed, rat, mfs, imRat, jahre, kreise, vp, sta, ger) {
  zeile("FÜHRUNG IM BEZIRK " + b.toUpperCase(), "invers");
  sortiert("NACH AMTSZEIT, JE AMT"); wahl([["ALS ZEITSTRAHL ZEIGEN", "ZEITSTRAHL " + b], ["BEZIRK AUF DER KARTE", "KARTE " + b]]);
  zeile(""); zeile("1. SEKRETÄR DER SED-BEZIRKSLEITUNG", "dim"); wahl(sed.map(a => staatWahl(a)));
  zeile(""); zeile("LEITUNG DER BEZIRKSVERWALTUNG DES MFS", "dim"); wahl(mfs.map(l => leiterWahl(w, l)));
  const land = b !== "Berlin" && landZu(b, "");
  if (land) { zeile(""); zeile("DAVOR: LÄNDERVERWALTUNG " + land[0].toUpperCase() + ", BIS JULI 1952", "dim"); wahl(land[2].map(x => landLeiter(w, x))); }
  zeile(""); zeile(b === "Berlin" ? "OBERBÜRGERMEISTER VON BERLIN (OST)" : "VORSITZ IM RAT DES BEZIRKES", "dim"); wahl(rat.map(a => staatWahl(a)));
  if (vp.length) { zeile(""); zeile(b === "Berlin" ? "PRÄSIDENT DER VOLKSPOLIZEI BERLIN" : "CHEF DER BEZIRKSBEHÖRDE DER VOLKSPOLIZEI", "dim"); wahl(vp.map(a => kreisWahl(a))); }
  if (sta.length) { zeile(""); zeile(b === "Berlin" ? "GENERALSTAATSANWALT VON BERLIN (OST)" : "STAATSANWALT DES BEZIRKES", "dim"); wahl(sta.map(a => kreisWahl(a))); }
  if (ger.length) { zeile(""); zeile(b === "Berlin" ? "DIREKTOR DES STADTGERICHTS" : "DIREKTOR DES BEZIRKSGERICHTS", "dim"); wahl(ger.map(a => kreisWahl(a))); }
  if (sta.concat(ger).some(a => a.zusatz === "belegt")) zeile(JUSTIZ_HINWEIS, "dim");
  const stellen = (w.kreise[b] || []).filter(k => /^KD/.test(k[0])).map(k => [k[0].slice(3), kreisAemter({ kreise: kreise }, k[0].slice(3)).length]).filter(x => x[1]);
  if (stellen.length) { zeile(""); zeile("PARTEI UND STAAT IN DEN KREISEN, ERFASSTE ÄMTER, A BIS Z", "dim"); wahl(abc(stellen.map(x => [x[0] + ": " + x[1], "KREIS " + x[0]]))); }
  const faelle = mfs.map(l => [l, Object.keys(jahre).filter(j => j >= l.von && j <= l.bis).reduce((n, j) => n + jahre[j], 0)]).filter(x => x[1]);
  if (faelle.length) {
    zeile(""); zeile("ERFASSTE FÄLLE IM BEZIRK JE AMTSZEIT DER LEITER DES MFS", "dim");
    wahl(faelle.map(([l, n]) => [l.name + ", " + l.zeit + ": " + n, "VERFOLGTE ORT BEZIRK " + b + " " + l.von + "-" + l.bis]));
    zeile("Gezählt ist, wo die Quelle Ort und Jahr nennt. Übergangsjahre zählen bei beiden. Eine Beteiligung ist damit nicht belegt.", "dim");
  }
  zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
  const paar = paareIm(sed, mfs)[0], wechsel = mfs.filter(l => l.von > 1952 && !/komm/.test(l.zeit)), nah = wechsel.filter(l => sed.some(a => a.von > 1952 && Math.abs(a.von - l.von) <= 1));
  if (paar) schluss(paar.p.name + " (SED) und " + paar.l.name + " (MfS) standen am längsten gemeinsam an der Spitze: " + paar.von + " bis " + paar.bis + ", rund " + paar.jahre + (paar.jahre === 1 ? " Jahr." : " Jahre."), "Überschneidung der Amtszeiten.");
  const neben = paareIm(vp.filter(a => !a.zusatz), mfs)[0];
  if (neben) schluss("Volkspolizei und MfS führten am längsten gemeinsam " + neben.p.name + " und " + neben.l.name + ": " + neben.von + " bis " + neben.bis + ".", "Überschneidung der Amtszeiten" + (vp.length < 2 ? "; bei der Volkspolizei ist nur ein Chef erfasst." : "; die Aufstellung der Volkspolizei ist lückenhaft."));
  const anklage = paareIm(sta, mfs)[0];
  if (anklage) schluss("Staatsanwaltschaft des Bezirkes und MfS leiteten am längsten nebeneinander " + anklage.p.name + " und " + anklage.l.name + ": mindestens " + anklage.von + " bis " + anklage.bis + ".", "Überschneidung der belegten Jahre; die Aufstellung ist lückenhaft.");
  if (wechsel.length) schluss("Von " + wechsel.length + (wechsel.length === 1 ? " Wechsel" : " Wechseln") + " an der Spitze der Bezirksverwaltung " + (nah.length === 1 ? "fiel 1" : "fielen " + (nah.length || "keine")) + " in die Zeit eines Wechsels in der Bezirksleitung der SED, höchstens ein Jahr Abstand" + (nah.length ? " (" + [...new Set(nah.map(l => l.von))].join(", ") + ")" : "") + ".", "Vergleich der Jahre des Amtsantritts. Ein Zusammenhang ist damit nicht belegt.");
  const ratsleute = sed.filter((a, i) => imRat(a) && sed.findIndex(x => x.name === a.name) === i);
  if (ratsleute.length) schluss("Mitglied des Nationalen Verteidigungsrates " + (ratsleute.length === 1 ? "war" : "waren") + ": " + ratsleute.map(a => a.name + " (" + imRat(a)[3] + " bis " + imRat(a)[4] + ")").join(", ") + ".", "Mitgliederliste des Nationalen Verteidigungsrates, teils für Zeiten in anderen Ämtern.");
  [...new Set(sed.concat(rat).map(a => a.name + "|" + a.geb))].forEach(n => {
    const alle = aemter.filter(a => a.name + "|" + a.geb === n), andere = alle.filter(a => a.bezirk !== b || (alle.some(x => x.bezirk === b && x.art !== a.art) && a.art === "RAT"));
    if (andere.length) schluss(alle[0].name + " hatte noch ein weiteres Spitzenamt: " + andere.map(a => (a.art === "SED" ? "1. Sekretär der SED, " : a.bezirk === "Berlin" ? "Oberbürgermeister, " : "Rat des Bezirkes, ") + a.bezirk + " (" + amtZeit(a) + ")").join("; ") + ".", "Gleicher Name und gleiches Geburtsdatum in mehreren Bezirken oder Ämtern.");
  });
}
function fuehrungAlle(w, aemter, rat, im, mfs) {
  const bezirke = [...new Set(aemter.map(a => a.bezirk))].sort((a, b) => a.localeCompare(b, "de"));
  zeile("FÜHRUNG DER BEZIRKE: PARTEI, STAAT UND MFS", "invers");
  zeile("Gegenüberstellung der 1. Sekretäre der SED, der Räte der Bezirke und der Leiter des MfS.", "dim");
  zeile(""); zeile("BEZIRK AUSWÄHLEN", "dim"); wahl(bezirke.map(b => [b, "FÜHRUNG " + b]));
  const paare = bezirke.map(b => [b, paareIm(im(b, "SED"), mfs(b))[0]]).filter(x => x[1]).sort((x, y) => y[1].jahre - x[1].jahre);
  zeile(""); zeile("AM LÄNGSTEN GEMEINSAM IM AMT (SED UND MFS), LÄNGSTE ZUERST", "dim");
  wahl(paare.map(([b, x]) => [x.jahre + " Jahre  " + b + ": " + x.p.nach + " und " + mitNachname(x.l.name).split(",")[0] + ", " + x.von + "-" + x.bis, "FÜHRUNG " + b]));
  const mehr = {}; aemter.forEach(a => { const k = a.nach + ", " + a.vor + "|" + a.geb; (mehr[k] = mehr[k] || []).push(a); });
  const viele = Object.keys(mehr).filter(k => new Set(mehr[k].map(a => a.bezirk + a.art)).size > 1).sort((a, b) => a.localeCompare(b, "de"));
  zeile(""); zeile("PERSONEN MIT MEHREREN SPITZENÄMTERN, " + NACH_NAMEN, "dim");
  wahl(viele.map(k => [k.split("|")[0] + ": " + mehr[k].map(a => a.bezirk + (a.art === "SED" ? " (SED) " : " (Rat) ") + amtZeit(a)).join(", "), staatWahl(mehr[k][0])[1]]));
  zeile(""); zeile("NATIONALER VERTEIDIGUNGSRAT, " + NACH_NAMEN, "dim");
  wahl(rat.slice().sort((a, b) => (a[0] + " " + a[1]).localeCompare(b[0] + " " + b[1], "de")).map(x => [x[0] + ", " + x[1] + ", " + x[3] + (x[4] > x[3] ? "-" + x[4] : ""), "PERSON SUCHEN " + [x[0] + ",", x[1], x[2]].filter(Boolean).join(" ")]));
  schluss(rat.filter(x => aemter.some(a => a.art === "SED" && a.nach === x[0] && a.vor === x[1] && a.geb === x[2])).length + " von " + rat.length + " erfassten Mitgliedern des Verteidigungsrates führten zeitweise eine Bezirksleitung der SED.", "Abgleich nach Name und Geburtsdatum.");
}

/* ---------- Zeitstrahl: Amtszeiten als Balken, gezeichnet mit SVG ohne fremde Bibliothek ---------- */
const SVG_NS = "http://www.w3.org/2000/svg";
function svg(art, eigenschaften, text) {
  const e = document.createElementNS(SVG_NS, art);
  Object.keys(eigenschaften || {}).forEach(k => e.setAttribute(k, eigenschaften[k]));
  if (text !== undefined) e.textContent = text;
  return e;
}
const ZEIT_MARKEN = [[1953, "17. Juni"], [1961, "Mauerbau"], [1989, "Umbruch"]];
/** Zeichnet Bahnen mit Balken, darüber einen Regler für das Jahr. bahnen: [{ name, kurz, reihen: [{ text, offen, stuecke: [[von, bis, Name]], ziel }] }], saeulen: { Jahr: Zahl }.
 *  offen: bis, ab oder belegt, wenn die Quelle nur ein Jahr nennt. auskunft(jahr) liefert die Zeilen unter dem Regler. */
function zeitbild(titel, von, bis, bahnen, saeulen, start, auskunft, einheit, ziel) {
  const rahmen = document.createElement("div"); rahmen.className = "zeitbild";
  const klein = schmal(), breite = Math.max(260, Math.min(900, schirm.clientWidth - 32)), jahrBreite = breite / (bis - von + 1), x = j => (j - von) * jahrBreite, schrift = klein ? 13 : 16, hoch = klein ? 38 : 40;
  const teile = [], je = [], grund = svg("g", {});
  let y = 34;
  const text = (inhalt, px, py, klasse, anker) => svg("text", { x: px, y: py, "class": klasse || "", "text-anchor": anker || "start" }, inhalt);
  bahnen.forEach(b => {
    teile.push(text(b.name, 0, y + schrift, "bahn")); y += schrift + 10;
    b.reihen.forEach(r => {
      const g = svg("g", { "class": "reihe", role: "button", tabindex: "0", "aria-label": r.text }), ende = Math.max(...r.stuecke.map(s => s[1])), anfang = Math.min(...r.stuecke.map(s => s[0]));
      g.appendChild(svg("rect", { "class": "flaeche", x: 0, y: y, width: breite, height: hoch }));
      // Die Beschriftung beginnt am Balken; reicht der Platz nach rechts nicht, endet sie dort.
      const lang = r.text.length * schrift * .62, rechts = x(anfang) + lang > breite;
      g.appendChild(text(r.text, rechts ? Math.min(breite, Math.max(lang, x(ende + 1))) : Math.max(0, x(anfang)), y + schrift, "name", rechts ? "end" : "start"));
      r.stuecke.forEach((s, i) => {
        const a = Math.max(von, s[0]), e = Math.min(bis, s[1]), danach = r.stuecke[i + 1], rechtsEnde = danach && danach[0] > s[0] && danach[1] > s[1] ? Math.min(x(e + 1), x(danach[0])) : x(e + 1);
        g.appendChild(svg("rect", { "class": "stueck", x: x(a) + 1, y: y + schrift + 6, width: Math.max(2, rechtsEnde - x(a) - 2), height: 10, "data-von": a, "data-bis": e }));
        if (r.offen === "bis" || r.offen === "ab") g.appendChild(svg("line", { "class": "offen", x1: r.offen === "bis" ? Math.max(0, x(a) - 26) : x(e + 1), x2: r.offen === "bis" ? x(a) : Math.min(breite, x(e + 1) + 26), y1: y + schrift + 11, y2: y + schrift + 11 }));
      });
      const auf = () => { if (!wartet) befehl(r.ziel); };
      g.addEventListener("click", auf); g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); auf(); } });
      je.push(g); teile.push(g); y += hoch;
    });
    y += 8;
  });
  const meist = Math.max(0, ...Object.keys(saeulen).filter(j => j >= von && j <= bis).map(j => saeulen[j]));
  if (meist) {
    teile.push(text((einheit || "ERFASSTE FÄLLE") + " JE JAHR, HÖCHSTENS " + meist.toLocaleString("de-DE"), 0, y + schrift, "bahn")); y += schrift + 8;
    for (let j = von; j <= bis; j++) if (saeulen[j]) { const h = Math.max(2, saeulen[j] / meist * 56); teile.push(svg("rect", { "class": "saeule", x: x(j) + .5, y: y + 56 - h, width: Math.max(2, jahrBreite - 1), height: h, "data-von": j, "data-bis": j })); }
    y += 62;
  }
  for (let j = Math.ceil(von / 10) * 10; j <= bis; j += 10) { grund.append(svg("line", { "class": "raster", x1: x(j), x2: x(j), y1: 20, y2: y }), text(j, Math.min(x(j), breite), y + schrift, "jahr", x(j) < 20 ? "start" : x(j) > breite - 20 ? "end" : "middle")); }
  ZEIT_MARKEN.filter(m => m[0] >= von && m[0] <= bis).forEach(m => { const mitte = x(m[0]) + jahrBreite / 2; grund.append(svg("line", { "class": "marke", x1: mitte, x2: mitte, y1: 20, y2: y }), text(m[1], mitte > breite - 30 ? breite : mitte, 13, "jahr", mitte > breite - 30 ? "end" : "middle")); });
  const zeiger = svg("rect", { "class": "zeiger", y: 20, width: Math.max(2, jahrBreite), height: y - 20 });
  const bild = svg("svg", { viewBox: "0 0 " + breite + " " + (y + schrift + 6), "font-size": schrift, "aria-label": titel, role: "group" });
  bild.append(grund, zeiger, ...teile);
  const griff = document.createElement("div"), zahl = document.createElement("span"), regler = document.createElement("input"), stand = document.createElement("div"), knopf = document.createElement("button");
  regler.type = "range"; regler.min = von; regler.max = bis; regler.value = start; regler.setAttribute("aria-label", "Jahr wählen");
  stand.className = "jahrstand"; knopf.type = "button"; griff.className = "griff"; griff.style.top = document.querySelector("header").offsetHeight + "px"; griff.append(zahl, regler);
  const stelle = () => {
    const jahr = Number(regler.value), drin = e => e.getAttribute("data-von") <= jahr && e.getAttribute("data-bis") >= jahr;
    zeiger.setAttribute("x", x(jahr));
    je.forEach(g => g.classList.toggle("aus", ![...g.querySelectorAll(".stueck")].some(drin)));
    bild.querySelectorAll(".saeule, .stueck").forEach(e => e.classList.toggle("jetzt", drin(e)));
    zahl.textContent = "JAHR " + jahr;
    stand.replaceChildren(...auskunft(jahr).map(t => { const d = document.createElement("div"); d.textContent = t; return d; }));
    regler.setAttribute("aria-valuetext", "Jahr " + jahr);
    knopf.textContent = (ziel || "STICHTAG") + " " + jahr + " ÖFFNEN"; knopf.hidden = jahr < 1950 || jahr > 1989;
  };
  regler.addEventListener("input", stelle); knopf.addEventListener("click", () => { if (!wartet) befehl((ziel || "STICHTAG") + " " + regler.value); });
  rahmen.append(griff, stand, knopf, bild); schirm.appendChild(rahmen); stelle(); zumEnde();
  return rahmen;
}
const nurNach = name => mitNachname(name.replace(/ (?:junior|senior)$/, "")).split(",")[0];
/** ZEITSTRAHL: ohne Wort alle Bezirke, sonst ein Bezirk oder ein Kreis. */
function zeitstrahl(text) {
  const wort = String(text || "").trim(), alsKreis = /^kreis\s+/i.test(wort), ort = wort.replace(/^(?:bezirk|kreis)\s+/i, ""), b = ort && !alsKreis ? bezirkFinden(ort) : "";
  mitWissen("", "", w => {
    const gefunden = !ort || b ? null : [].concat(...Object.keys(w.kreise).map(z => w.kreise[z].filter(k => /^KD/.test(k[0])).map(k => [k[0].slice(3), z]))).find(k => glatt(k[0]) === glatt(ort) || glatt("Berlin-" + k[0]) === glatt(ort));
    if (ort && !b && !gefunden) { zeile("KEIN BEZIRK ODER KREIS MIT DIESEM NAMEN: " + ort.toUpperCase()); return wieWeiter([["ALLE BEZIRKE IM ZEITSTRAHL", "ZEITSTRAHL"]]); }
    const bezirk = b || (gefunden ? gefunden[1] : ""), kreis = gefunden ? gefunden[0] : "";
    server("webFuehrung", [sitzung, ("ZEITSTRAHL " + (kreis || bezirk)).trim(), null, kreis ? [kreis] : bezirk ? orteIm(bezirk) : null], r => {
      if (!klappt(r)) return;
      const aemter = r.aemter.map(amtlich).sort((p, q) => p.von - q.von || p.bis - q.bis), leiter = alleLeiter(w).filter(l => l.von).sort((p, q) => p.von - q.von || p.bis - q.bis), da = imAmt;
      const mfs = z => leiter.filter(l => l.nr === bezirkNr(z)), im = (z, art) => aemter.filter(a => a.bezirk === z && a.art === art), ereignisse = jahr => w.chronik.filter(c => c[0].slice(-4) === String(jahr)).slice(0, 2).map(c => c[0] + ": " + c[1]);
      const wer = (liste, jahr) => liste.filter(da(jahr)).map(a => nurNach(a.name)).join(" / ") || "nicht erfasst", faelle = r.jahre || {};
      linie(); zeile("ZEITSTRAHL: " + (kreis ? "KREIS " + kreis : bezirk ? "BEZIRK " + bezirk : "ALLE BEZIRKE").toUpperCase(), "invers");
      const hilfe = "Regler schieben: Hell ist, wer in diesem Jahr im Amt war. ";
      if (!bezirk) {
        const namen = Object.keys(w.bv).map(bezirkName).sort((p, q) => p.localeCompare(q, "de"));
        zeile(hilfe + "Jede Lücke im Balken ist ein Wechsel an der Spitze. Zeile antippen öffnet den Bezirk.", "dim");
        const bahn = (titel, holen) => ({ name: titel, reihen: namen.map(n => ({ text: n, stuecke: holen(n).filter((a, i, l) => !l.some(x => x !== a && x.von < a.von && x.bis > a.bis)).map(a => [a.von, a.bis, a.name]), ziel: "ZEITSTRAHL " + n })).filter(z => z.stuecke.length) });
        zeitbild("Zeitstrahl aller Bezirke", 1950, 1990, [bahn("LEITUNG DES MFS, BEZIRKE A BIS Z", mfs), bahn("1. SEKRETÄR DER SED, BEZIRKE A BIS Z", n => im(n, "SED"))], {}, 1961, jahr => {
          const neu = (holen, art) => { const l = namen.filter(n => holen(n).some(a => a.von === jahr && !/komm/.test(a.zeit || a.komm || ""))); return art + ": " + (l.length ? l.join(", ") : "kein Wechsel"); };
          return [neu(mfs, "NEU BEIM MFS"), neu(n => im(n, "SED"), "NEU BEI DER SED")].concat(ereignisse(jahr));
        });
        const wechsel = {}; namen.forEach(n => mfs(n).concat(im(n, "SED")).forEach(a => { if (a.von > 1952 && a.von < 1989) wechsel[a.von] = (wechsel[a.von] || 0) + 1; }));
        const oft = Object.keys(wechsel).sort((p, q) => wechsel[q] - wechsel[p] || p - q)[0];
        zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
        if (oft) schluss("Zwischen 1953 und 1988 begannen die meisten Amtszeiten an der Spitze von MfS und SED im Jahr " + oft + ": " + wechsel[oft] + ".", "Jahr des Amtsantritts in den Bezirken, kommissarische Leitungen eingeschlossen.");
        zeile(""); quelle("Regionalbände des Bundesarchivs (Leiter des MfS); Wikipedia, Artikel zu den Bezirken. Amtszeiten nach Jahren.");
        zeile(""); zeile("BEZIRK AUSWÄHLEN, A BIS Z", "dim"); wahl(namen.map(n => [n, "ZEITSTRAHL " + n]));
        return wieWeiter([["DIESELBEN ANGABEN ALS LISTE", "FÜHRUNG"]]);
      }
      const reihe = a => ({ text: a.name + ", " + (a.zusatz !== undefined ? kreisZeit(a) : amtZeit(a)), offen: a.zusatz, stuecke: [[a.von, a.bis, a.name]], ziel: staatWahl(a)[1] }), reiheMfs = l => ({ text: l.name + ", " + l.zeit, stuecke: [[l.von, l.bis, l.name]], ziel: leiterWahl(w, l)[1] });
      const kreisAlle = kreis ? kreisAemter(r, kreis).sort((p, q) => p.von - q.von || p.bis - q.bis) : [], sed = kreis ? kreisAlle.filter(a => a.art === "SED") : im(bezirk, "SED"), rat = kreis ? kreisAlle.filter(a => a.art === "RAT") : im(bezirk, "RAT"), land = bezirk !== "Berlin" && landZu(bezirk, kreis), vp = kreis ? [] : polizeiChefs(r, bezirk).filter(a => a.von <= 1990), sta = kreis ? [] : justizIn(r, bezirk, "STA"), ger = kreis ? [] : justizIn(r, bezirk, "GER");
      const bahnen = [
        { name: "MFS: " + (kreis ? "BEZIRKSVERWALTUNG " + bezirk.toUpperCase() : "LEITUNG DER BEZIRKSVERWALTUNG"), reihen: (land ? land[2].map(l => ({ text: l[0] + " (Land), " + l[1] + "-" + l[2], stuecke: [[l[1], l[2], l[0]]], ziel: landLeiter(w, l)[1] })) : []).concat(mfs(bezirk).map(reiheMfs)) },
        { name: "SED: 1. SEKRETÄR DER " + (kreis ? "KREISLEITUNG" : "BEZIRKSLEITUNG"), reihen: sed.map(reihe) },
        { name: kreis && rat.some(a => a.ob) ? "OBERBÜRGERMEISTER" + (rat.every(a => a.ob) ? "" : " UND RAT DES KREISES") : kreis ? "RAT DES KREISES: VORSITZ" : bezirk === "Berlin" ? "OBERBÜRGERMEISTER" : "RAT DES BEZIRKES: VORSITZ", reihen: rat.filter(a => a.von <= 1990).map(reihe) },
        { name: "VOLKSPOLIZEI: " + (bezirk === "Berlin" ? "PRÄSIDENT" : "CHEF DER BEZIRKSBEHÖRDE"), reihen: vp.map(reihe) },
        { name: bezirk === "Berlin" ? "GENERALSTAATSANWALT" : "STAATSANWALT DES BEZIRKES", reihen: sta.map(reihe) }, { name: bezirk === "Berlin" ? "STADTGERICHT: DIREKTOR" : "BEZIRKSGERICHT: DIREKTOR", reihen: ger.map(reihe) }].filter(z => z.reihen.length);
      zeile(hilfe + "Namen antippen öffnet die Person." + (kreisAlle.concat(vp, sta, ger).some(a => a.zusatz) ? " Gepunktet: Anfang oder Ende nennt die Quelle nicht." : ""), "dim");
      if (kreis && !kreisAlle.length) zeile("Zu Partei und Rat in diesem Kreis sind noch keine Ämter erfasst.");
      zeitbild("Zeitstrahl " + (kreis || bezirk), 1945, 1990, bahnen, faelle, 1961, jahr => [
        "MFS: " + (jahr < 1950 ? "noch nicht gegründet" : ((land ? land[2].filter(l => l[1] <= jahr && l[2] >= jahr).map(l => nurNach(l[0]) + " (Land)") : []).concat(mfs(bezirk).filter(da(jahr)).map(l => nurNach(l.name))).join(" / ") || "nicht erfasst")),
        "SED: " + wer(sed, jahr), "RAT: " + wer(rat, jahr)].concat(vp.length ? ["VOLKSPOLIZEI: " + wer(vp, jahr)] : [], sta.length ? ["STAATSANWALT: " + wer(sta, jahr)] : [], ger.length ? ["GERICHT: " + wer(ger, jahr)] : [], Object.keys(faelle).length ? ["ERFASSTE FÄLLE: " + (faelle[jahr] || 0).toLocaleString("de-DE")] : [], ereignisse(jahr)));
      if (Object.keys(faelle).length) zeile("Fälle: gezählt ist, wo die Quelle Ort und Jahr nennt, darunter Urteile sowjetischer Gerichte am Gerichtsort. Eine Beteiligung der Genannten ist damit nicht belegt.", "dim");
      const fest = l => l.filter(a => !a.zusatz), paare = [["SED und MfS", paareIm(fest(sed), mfs(bezirk))[0]], ["SED und Rat", paareIm(fest(sed), fest(rat))[0]]].filter(p => p[1]);
      if (paare.length) { zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim"); paare.forEach(([was, p]) => schluss("Längste gemeinsame Zeit von " + was + ": " + p.p.name + " und " + p.l.name + ", " + p.von + " bis " + p.bis + ".", "Überschneidung der Amtszeiten.")); }
      zeile(""); quelle("Regionalbände des Bundesarchivs (Leiter des MfS); Wikipedia, Artikel zu Bezirken, Kreisen und Personen. Amtszeiten nach Jahren, die Aufstellung ist lückenhaft.");
      const stellen = kreis ? [] : (w.kreise[bezirk] || []).filter(k => /^KD/.test(k[0])).map(k => k[0].slice(3)).filter(k => kreisAemter(r, k).length);
      if (stellen.length) { zeile(""); zeile("KREISE MIT ERFASSTEN ÄMTERN, A BIS Z", "dim"); wahl(abc(stellen.map(k => [k, "ZEITSTRAHL KREIS " + k]))); }
      wieWeiter([["DIESELBEN ANGABEN ALS LISTE", kreis ? "KREIS " + kreis : "FÜHRUNG " + bezirk], ...(kreis ? [["ZEITSTRAHL DES BEZIRKES " + bezirk.toUpperCase(), "ZEITSTRAHL " + bezirk]] : []), ["VERFOLGTE MIT BEZUG ZUM ORT", "VERFOLGTE ORT " + (kreis || "BEZIRK " + bezirk)], ["ALLE BEZIRKE IM ZEITSTRAHL", "ZEITSTRAHL"]]);
    });
  });
}

/* ---------- Karte: Bezirke und Kreise, gezeichnet mit SVG. Umrisse in LANDKARTE: Nummer -> [Umriss, Grenzen, [[Stelle, x, y, Fläche]]] ---------- */
const KARTE_WERTE = [["HAUPTAMTLICHE", "Hauptamtliche"], ["IM", "IM"], ["VERFOLGTE", "Verfolgte"]];
let karteZahlen = null, karteWert = 0;
/** Alle Kreise mit Fläche, Dienststelle und den drei Werten; null, wenn die Quelle nichts nennt. */
function karteKreise(w, r) {
  return [].concat(...Object.keys(LANDKARTE).filter(nr => nr !== "W").map(nr => LANDKARTE[nr][2].map(([i, x, y, flaeche]) => {
    const bezirk = bezirkName(nr), name = KREISSTELLEN[nr].split("|")[i], stelle = nr + "00" + (40 + i), kd = (w.kreise[bezirk] || []).find(k => kreisNummer(k[0], bezirk) === stelle);
    return { nr, stelle, bezirk, name, x, y, flaeche, ziel: kd ? "KREIS " + kd[0] : "EINHEIT " + punkte(stelle), werte: [r.stellen[stelle] || null, kd && Number(String(kd[3]).replace(/\D/g, "")) || null, karteOrt(name) ? r.orte[karteOrt(name)[0]] || 0 : null] };
  })));
}
/** Suchwörter für Verfolgte mit Bezug zum Ort. Landkreise ohne eigenen Ort haben keine. */
const karteOrt = name => (/Land$|^Saalkreis$/.test(name) ? null : name === "Brandenburg" ? ["Brandenburg an der Havel"] : /^Karl-Marx/.test(name) ? ["Karl-Marx-Stadt", "Chemnitz"] : [name.replace(/[-\/]Stadt$/, "")]);
const karteZahl = n => (n === null ? "-" : n.toLocaleString("de-DE"));
/** Fünf Stufen mit etwa gleich vielen Kreisen; gibt die oberen Grenzen zurück. */
function karteStufen(werte) {
  const l = werte.filter(n => n).sort((a, b) => a - b);
  return l.length ? [...new Set([.2, .4, .6, .8, 1].map(p => l[Math.ceil(l.length * p) - 1]))] : [];
}
/** nr: Bezirk im Ausschnitt oder leer für das ganze Land; hell: Nummer der Stelle, die hervorgehoben wird; folge: Nummer der Kreise in der Liste darunter. */
function kartenbild(kreise, nr, hell, folge) {
  const rahmen = document.createElement("div"); rahmen.className = "karte";
  const klein = schmal(), breit = Math.max(260, schirm.clientWidth - 32), [x0, y0, x1, y1] = nr ? LANDKARTE[nr][1] : [3, 7, 693, 998], rand = nr ? 8 : 4;
  const mass = Math.min((Math.min(breit, 760) - 2 * rand) / (x1 - x0), Math.max(360, Math.min(820, innerHeight - (klein ? 350 : 360))) / (y1 - y0)), b = (x1 - x0) * mass + 2 * rand, h = (y1 - y0) * mass + 2 * rand, schrift = klein ? 12 : 15;
  const px = x => (x - x0) * mass + rand, py = y => (y - y0) * mass + rand;
  const bild = svg("svg", { viewBox: "0 0 " + b + " " + h, width: b, height: h, "font-size": schrift, role: "group", "aria-label": nr ? "Karte Bezirk " + bezirkName(nr) : "Karte der Bezirke" });
  const g = svg("g", { transform: "translate(" + (rand - x0 * mass) + " " + (rand - y0 * mass) + ") scale(" + mass + ")" }), schrift2 = svg("g", {}), flaechen = [];
  const tippen = (e, ziel, name) => {
    const auf = () => { if (!wartet) befehl(ziel); };
    e.setAttribute("role", "button"); e.setAttribute("tabindex", "0"); e.setAttribute("aria-label", name); e.classList.add("tippbar");
    e.addEventListener("click", auf); e.addEventListener("keydown", t => { if (t.key === "Enter" || t.key === " ") { t.preventDefault(); t.stopPropagation(); auf(); } });
    return e;
  };
  const text = (inhalt, x, y, klasse, anker) => svg("text", { x, y, "class": klasse || "", "text-anchor": anker || "middle" }, inhalt);
  g.appendChild(svg("path", { d: LANDKARTE.W, "class": "west" }));
  Object.keys(LANDKARTE).filter(n => n !== "W").forEach(n => {
    const eigen = !nr || n === nr, gruppe = svg("g", { "class": eigen ? "" : "nachbar" });
    kreise.filter(k => k.nr === n && k.flaeche).forEach(k => {
      const p = svg("path", { d: k.flaeche, "class": "kreis" + (k.stelle === hell ? " hell" : "") }); gruppe.appendChild(p);
      if (eigen) { flaechen.push([p, k]); if (nr) tippen(p, k.ziel, k.name); }
    });
    gruppe.appendChild(svg("path", { d: LANDKARTE[n][0], "class": "bezirk" }));
    if (n !== nr) tippen(gruppe, "KARTE " + bezirkName(n), "Bezirk " + bezirkName(n));
    g.appendChild(gruppe);
  });
  // Der eigene Bezirk liegt oben, damit seine Grenze ganz zu sehen ist.
  if (nr) g.appendChild(g.children[1 + Object.keys(LANDKARTE).filter(n => n !== "W").indexOf(nr)]);
  if (!nr) Object.keys(LANDKARTE).filter(n => n !== "W").forEach(n => {
    const sitz = kreise.find(k => k.nr === n), x = n === "15" ? 524 : sitz.x, y = n === "15" ? 480 : sitz.y, name = bezirkName(n), halb = name.length * schrift * .31;
    schrift2.append(...(n === "15" ? [] : [svg("circle", { cx: px(x), cy: py(y), r: 2.5, "class": "punkt" })]), n === "10" ? text(name, px(x) - 5, py(y) + 4, "ort", "end") : text(name, Math.max(halb, Math.min(b - halb, px(x))), py(y) + (n === "14" ? schrift + 3 : -6), "ort"));
  });
  else {
    const eigene = kreise.filter(k => k.nr === nr);
    eigene.forEach(k => {
      const nah = eigene.filter(o => o !== k && Math.hypot(o.x - k.x, o.y - k.y) * mass < 30 && !o.flaeche).length, zahl = String(folge[k.stelle]), y = py(k.y), x = px(k.x), mitte = Math.max(9, Math.min(b - 9, x));
      if (k.flaeche) { schrift2.append(svg("circle", { cx: x, cy: y, r: 2, "class": "punkt" }), text(zahl, mitte, y + (nah ? schrift + 8 : -5), "ort")); return; }
      const links = eigene.some(o => o !== k && !o.flaeche && o.x > k.x && Math.hypot(o.x - k.x, o.y - k.y) * mass < 40);
      const kreis = svg("circle", { cx: x, cy: y, r: 6, "class": "kreis stadt" + (k.stelle === hell ? " hell" : "") }); flaechen.push([kreis, k]);
      schrift2.append(tippen(kreis, k.ziel, k.name), text(zahl, x + (links ? -9 : 9), y - 4, "ort", links ? "end" : "start"));
    });
    if (nr === "04") schrift2.appendChild(text("West-Berlin", px(456), py(482), "ort dunkel"));
    if (nr === "15") schrift2.appendChild(text("West-Berlin", 4, h * .78, "ort dunkel", "start"));
  }
  bild.append(g, schrift2);
  const waehler = document.createElement("div"), legende = document.createElement("div"), stand = document.createElement("div"); waehler.className = "waehler"; legende.className = "legende"; stand.className = "stand";
  const malen = () => {
    const stufen = karteStufen(kreise.map(k => k.werte[karteWert])), stufe = n => (n ? stufen.findIndex(s => n <= s) + 1 : 0);
    flaechen.forEach(([e, k]) => { const n = k.werte[karteWert]; for (let i = 0; i < 6; i++) e.classList.toggle("s" + i, i === stufe(n)); e.classList.toggle("leer", n === null); });
    [...waehler.children].forEach((k, i) => { k.classList.toggle("invers", i === karteWert); k.setAttribute("aria-pressed", i === karteWert); });
    legende.replaceChildren(...stufen.map((s, i) => { const d = document.createElement("span"), f = document.createElement("i"); f.className = "s" + (i + 1); d.append(f, (!i ? "bis " : stufen[i - 1] + 1 < s ? karteZahl(stufen[i - 1] + 1) + "-" : "") + karteZahl(s)); return d; }));
    stand.textContent = ["Hauptamtliche je Kreisdienststelle, gezählt in der Mitarbeiterliste.", "Inoffizielle Mitarbeiter je Kreisdienststelle, soweit die Quelle eine Zahl nennt. Ohne Füllung: keine Angabe.", "Erfasste Verfolgte mit Bezug zur Kreisstadt: Haft, Festnahme, Gericht oder Geschehen. Orte mit Haftanstalt oder Gericht stehen deshalb vorn. Ohne Füllung: kein Eintrag."][karteWert];
  };
  KARTE_WERTE.forEach((k, i) => { const e = document.createElement("button"); e.type = "button"; e.textContent = k[0]; e.onclick = () => { karteWert = i; malen(); }; waehler.appendChild(e); });
  malen();
  rahmen.append(waehler, stand, legende, bild); schirm.appendChild(rahmen); zumEnde();
}
/** KARTE: ohne Wort alle Bezirke, sonst ein Bezirk oder ein Kreis in seinem Bezirk. */
function karte(text) {
  const ort = String(text || "").trim().replace(/^(?:bezirk|kreis)\s+/i, ""), alsKreis = /^kreis\s/i.test(String(text || "").trim());
  mitWissen("", "", w => {
    const zeigen = r => {
      const kreise = karteKreise(w, r), q = glatt(ort), treffend = ort && (alsKreis || !bezirkFinden(ort)) && (kreise.find(k => glatt(k.name) === q || glatt("KD " + k.name) === q) || kreise.find(k => glatt(k.name.replace(/^Berlin-/, "")) === q || glatt(k.name).startsWith(q + " ")));
      const bezirk = treffend ? treffend.bezirk : ort ? bezirkFinden(ort) : "";
      if (ort && !bezirk) { zeile("KEIN BEZIRK ODER KREIS MIT DIESEM NAMEN: " + ort.toUpperCase()); return wieWeiter([["KARTE ALLER BEZIRKE", "KARTE"]]); }
      const nr = bezirk ? bezirkNr(bezirk) : "", verhaeltnis = l => l.filter(k => k.werte[0] >= 20 && k.werte[1]).sort((a, b) => b.werte[1] / b.werte[0] - a.werte[1] / a.werte[0])[0];
      const schluesse = l => {
        const groessen = l.filter(k => k.werte[0]).sort((a, b) => b.werte[0] - a.werte[0]), dicht = verhaeltnis(l), erst = groessen[0], letzt = groessen[groessen.length - 1];
        zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
        if (groessen.length > 1) schluss("Die meisten Hauptamtlichen verzeichnet die Kreisdienststelle " + erst.name + " (" + karteZahl(erst.werte[0]) + "), die wenigsten " + letzt.name + " (" + karteZahl(letzt.werte[0]) + ").", "Einträge der Mitarbeiterliste je Diensteinheit. Lücken der Liste wirken sich aus.");
        if (dicht) schluss("Rechnerisch die meisten IM je Hauptamtlichem hatte " + dicht.name + ": rund " + (dicht.werte[1] / dicht.werte[0]).toFixed(1).replace(".", ",") + ".", "Zahl der IM laut Quelle, geteilt durch die Einträge der Mitarbeiterliste. Nur Kreise mit beiden Angaben und mindestens 20 Hauptamtlichen; die IM-Zahlen sind ohne Jahr.");
      };
      const quellen = () => { zeile(""); quelle("Mitarbeiterliste; Liste der Einrichtungen des MfS (Wikipedia); Blatt Verfolgte. Umriss: Natural Earth, Lage der Kreisstädte: Wikidata. Die Grenzen sind angenähert."); };
      linie(); zeile("KARTE: " + (treffend ? "KREIS " + treffend.name + ", BEZIRK " + bezirk : bezirk ? "BEZIRK " + bezirk : "BEZIRKE UND KREISE").toUpperCase(), "invers");
      if (!nr) {
        zeile("Bezirk antippen öffnet seine Kreise. Je heller, desto höher die Zahl.", "dim");
        kartenbild(kreise, "", "", {});
        const namen = Object.keys(w.bv).map(bezirkName).sort((a, b) => a.localeCompare(b, "de"));
        zeile(""); zeile("BEZIRK AUSWÄHLEN, A BIS Z: HAUPTAMTLICHE INSGESAMT", "dim"); wahl(namen.map(n => [n + ": " + karteZahl(r.bezirke[bezirkNr(n)] || 0), "KARTE " + n]));
        schluesse(kreise); quellen();
        return wieWeiter([["ZEITSTRAHL DER AMTSZEITEN", "ZEITSTRAHL"], ["FÜHRUNG DER BEZIRKE", "FÜHRUNG"], ["OBJEKTE DES MFS", "OBJEKTE"]]);
      }
      const eigene = kreise.filter(k => k.nr === nr).sort((a, b) => a.name.localeCompare(b.name, "de")), folge = {}; eigene.forEach((k, i) => { folge[k.stelle] = i + 1; });
      zeile("Kreis antippen oder Zahl eingeben öffnet die Dienststelle, ein Nachbarbezirk seine Karte.", "dim");
      kartenbild(kreise, nr, treffend && treffend.stelle, folge);
      zeile(""); zeile("KREISE A BIS Z: HAUPTAMTLICHE / IM / VERFOLGTE", "dim"); wahl(eigene.map(k => [k.name + ": " + k.werte.map(karteZahl).join(" / "), k.ziel]));
      const ohne = (w.kreise[bezirk] || []).filter(k => !eigene.some(e => e.ziel === "KREIS " + k[0]));
      if (ohne.length) { zeile(""); zeile("WEITERE DIENSTSTELLEN OHNE FLÄCHE AUF DER KARTE, A BIS Z", "dim"); wahl(abc(ohne.map(k => [k[0], "KREIS " + k[0]]))); }
      const imKreis = eigene.reduce((n, k) => n + (k.werte[0] || 0), 0), gesamt = r.bezirke[nr] || 0;
      schluesse(eigene);
      if (gesamt && imKreis) schluss("Von " + karteZahl(gesamt) + " Hauptamtlichen des Bezirkes sind " + Math.round(imKreis / gesamt * 100) + "\u00a0% den Kreisdienststellen zugeordnet, die übrigen vor allem der Bezirksverwaltung.", "Diensteinheit-Nummern der Mitarbeiterliste.");
      quellen();
      wieWeiter([["FÜHRUNG IM BEZIRK", "FÜHRUNG " + bezirk], ["ZEITSTRAHL DES BEZIRKES", "ZEITSTRAHL " + bezirk], ["OBJEKTE IM BEZIRK", "OBJEKTE BEZIRK " + bezirk], ["VERFOLGTE MIT BEZUG ZUM BEZIRK", "VERFOLGTE ORT BEZIRK " + bezirk], ["KARTE ALLER BEZIRKE", "KARTE"]]);
    };
    if (karteZahlen) { vermerken("KARTE", ort); return zeigen(karteZahlen); }
    const orte = [].concat(...Object.keys(LANDKARTE).filter(n => n !== "W").map(n => LANDKARTE[n][2].map(k => karteOrt(KREISSTELLEN[n].split("|")[k[0]])))).filter(Boolean).map(o => o.join("=")).join("|");
    server("webKarte", [sitzung, ort, orte], r => { if (!klappt(r)) return; karteZahlen = r; zeigen(r); });
  });
}
const LANDKARTE = {"01":["M204 162l4 2 3 1 1-2 0-3 2-2 0 3 0 5 3-2 4-12-5-1-5 1-5 5zM220 157l0 5-3 2 1 4-3 10-2-1-6-6-5 0-3-5-6 5-5 0-2-1 1-8-1-1-5-1-2-5-2-1-16 2-7 3-5 2-5 5-3 0 0 7 2 2 6 2-2 1-5 1-1-3-2-1-4 2-6 6-7 4-1 3 76 21 5-2 29 3 19-23 3-22 33-6 25 10 31-3 14-12 19-3 3 3 69 0 23 27 26-20 46 12 1-5-6-3-2 0 0-2-1-5-6-2-5-7-2-1 4-3 2-3 3-9-11-9-4-2 2-3 0-1-4 1-7 4-5 2-15 3 0 2 3 4 0 2-3 0-2-2-4-6-2-5-2-1-2 1-1-1 3-4-3-1-5 2-3 0 3-3-3-3-5-9-3-1-5-2-7-3-1 0 0-1 0-2-6 0-1-1-1-6-4-6 0-4 2-4-7-4-3-5 0-3 2-1-3-1-6 2-5 3-3 3-4 8-3 1-4 1-3-4-2-4-2 2-3-1-2 2-1-1-3-4 2-1 0-2-4 0-3 2 1 3-7 4-4 1-2-2-5 1 0 2 3 1-9 4-2 2-1 5-3 1-3 3-2 5 2 2 4 1-3 1-3-1-6-3 2-2-3-7 2-1 3-4-1-3 1-1 3 1 0-3 1-4 3-3 5 0 3 2 2 2 1-2 3-2 3 0 2 1-1-4 2-2 1 2 2-4 6 1 4-3 5 1 4 1 14 1 4 0 3-3-2-3-4-1-3 2-5-2-30 0-6-3-3-4-2 0-1 2-2 6-6 9-1 2-8 11-4 9-2 2-6 4-10 6-2 1-1 0-4 5-2 3-5 6-1 2 6-2-1 3-4 2-2 4 0-6 0-6-7 3-30 7-12-2-5 1-4 2-5 9 1 2-1 4-3 2-3 6-3 2-5-1 1 2zM530 134l1 0-1 7-4 7-1 4 3 2 4-5 5-2 2 3-3 4 0 3 6-2 1-4 2-1-1-5 4-2 5 2 3 5 1 4 3-1 2 3 0 6-1 6 1 3-5-2 2-3-5 0-2 1-2 4 0-4 2-7-3-1-7 0 0 5 5 9 0 3 4 1 25-13-18-20-5-2-5-2-8-5-4-3-2-3-3-9-3-1-2 0-4 5 2 3 5 5zM452 66l2 0-1 3 1 2 3 2-3 2-3 1-1-1-1 1-4-2-4 1-2 4-2 5 8 6-4 2 1 2 5-2 2 0-1 3 2 2 4 2 3 2 3-1 4 0-1-1 4-4-4 8 3 1 6 3 4 1 2-1 0-4-1-4-8 1 1-3 6-2 3-5 7-6 2-2 14-1 3 2 4-2 5 0 0 1-7 4 3-1 7 0-3 4-5 2 0 1 3 1 5-2 0 4-3 1 4 1 1-9 3-5 2-1-3-1-3-3-3-6-3-2-6-2-3-1-3-5-1-8 1-3 3-3 6-3 3-6-1-5-4-5-6-1-17 3-6-2-4-4-1-7 1-3 7-5 0-1-3-2-4 0-19 5-3 4 0 3 8-3 0 6-2 2-2 3-1 4 0 3 3 1 5-4 3-2 5-5 4 7 3 1 3 4 6 0 2-3 2 1-3 2 3 7-3 6 1 2-7 0-3-1-3-4 1-3-5-9-2 3 4 2-1 2-3 2-2 0 2-4-3-2 2-3 2-5-2 1-5 5-2 2 1 4-2 3-1-5-6-3-10 1-3 2 2 0 1 5 2 2 7-1-1 3 1 2 5 2-2 3-2 1-8 2-1 2-3 4 6-1zM436 38l1-9 4-2 0 4 2-5-3-1-4 1-1 1-1 7-4 13 0 8 1 0 0-5 1-6 3-2zM231 139l3-4-9 4 0 2 0 4 3-3z",[121,7,576,212],[[0,306,139,"M311 171l31-3 14-12-42-52-1 0-4 6-2 2-5 6-1 2 6-2-1 3-4 2-2 3 2 8-2-1 0-6 0-6 0-6-7 3-7 43z"],[1,275,134,"M231 139l3-4-5 2zM253 167l33-6 7-43-30 7-12-2-5 1-4 2-5 9 1 2-1 4-3 2z"],[2,473,139,"M470 182l26-19 5-36-15 3 0 2 3 4 0 2-3 0-2-2-4-6-2-5-2-1-2 1-1-1 3-4-3-1-5 2-3 0 3-3-3-3-4-7-8 7-6 41zM470 102l-1 0-1 0-2 2 6 3 4 1 2-1 0-4z"],[3,179,187,"M197 211l5-2-7-40-2 2-5 0-2-1 1-8-1-1-5-1-2-5-2-1-16 2-7 3-5 2-5 5-3 0 0 7 2 2 6 2-2 1-5 1-1-3-2-1-4 2-6 6-7 4-1 3z"],[4,427,133,"M378 156l69 0 6-41-60-8-18 46z"],[5,350,103,"M356 156l19-3 18-46-5-34-2 2-1-1-3-4-3 6 1-5 4-2 0-2-4 0-3 2 1 3-7 4-4 1-2-2-5 1 0 2 3 1-9 4-2 2-1 5-3 1-3 3-2 5 2 2 4 1-3 1-3 0-6-4 2-2-3-7 2-1 3-4-1-3 1-1 3 1 0-3 1-4 3-3 5 0 3 2 2 2 1-2 3-2 3 0 2 1-1-4 2-2 1 2 2-4 6 1 4-3 5 1-1-5-18 0-6-3-3-4-2 0-1 2-2 6-6 9-1 2-8 11-4 9-2 2-6 4-10 6-2 1z"],[6,479,66,"M436 38l1-9 4-2 0 4 2-5-3-1-4 1-1 1-1 7zM448 63l4 2 2 1-1 3 1 2 3 2-3 2 11 21 1 1 2 5 1 0 1-5 6-2 3-5 7-6 2-2 14-1 3 2 4-2 5 0 0 1-7 4 3-1 7 0-3 4-5 2 0 1 3 1 5-2 0 4-3 1 4 1 1-9 3-5 2-1-3-1-3-3-3-6-3-2-6-2-3-1-3-5-1-8 1-3 3-3 6-3 3-6-1-5-4-5-6-1-17 3-6-1-4-5-1-7 1-3 7-5 0-1-3-2-4 0-19 5-3 4 0 3 8-3 0 6-2 2-2 3-1 4 0 3 3 1 5-4 3-2 5-5 4 7 3 1 3 4 6 0 2-3 2 1-3 2 3 7-3 6 1 2-7 0-3-1-3-4 1-3-5-9-2 3 4 2-1 2-3 2-2 0 2-4-3-2 2-3 2-4-2 0-5 5-2 2 1 4-2 3-1-5-6-3-10 1-3 2 2 0 1 5 2 2 7-1-1 3 1 2 5 2-2 3-2 1-8 2zM478 103l-1-4-7 1 0 2z"],[7,432,90,"M453 115l8-7-1-2-3-1-5-2-7-3-4 0 3-1 0-2-6 0-1-1-1-6-4-6 0-4 2-4-7-4-3-5 0-3 2-1-3-1-6 2-5 3-3 3-4 8-3 1-4 1-3-4-2-4-2 2-3-1 5 34zM468 102l-2-5-3 6 3 1zM454 75l-3 1-1-1-1 1-4-2-4 1-2 4-2 5 8 6-4 2 1 2 5-2 2 0-1 3 2 2 4 2 3 2 3-1 4 0-1-1 2-3zM446 58l-1 2-3 4 6-1zM434 34l-4 13 0 8 1 0 0-5 1-6 3-2 1-4zM386 64l4 1 14 1 4 0 3-3-2-3-4-1-3 2-5-2-12 0z"],[8,216,181,"M231 212l19-23 3-22-19-24-3 6-3 2-5-1 1 2-4 5 1 5-4 2 1 4-3 10-2-1-6-6-5 0-3-5-4 3 7 40zM229 137l-4 2 0 2 0 4 3-3 3-3zM204 162l4 2 3 1 1-2 0-3 2-2 0 3 0 5 3-2 4-12-5-1-5 1-5 5z"],[9,524,147,"M496 163l46 12 1-5-6-3-2 0 0-2-1-4-6-3-5-7-2-1 4-3 2-3 3-9-11-9-4-2 2-3 0-1-4 1-7 4-5 2zM551 177l25-13-18-20-5-2-5-2-8-5-4-3-2-3-3-9-3-1-2 0-4 5 2 3 5 5 2 3-1 6-4 7-1 4 3 2 4-5 5-2 2 3-3 4 0 3 6-2 1-4 2-1-1-5 4-2 5 2 3 5 1 4 3-1 2 3 0 6-1 6 1 3-5-2 2-3-5 0-2 1-2 4 0-4 2-7-3-1-6 0-1 5 5 9 0 3z"]]],"02":["M286 161l-33 6-3 22-19 23-29-3-5 2-76-21 0 3 1 3 1 7 0 4-2 5 7 2 5 7 3 2 4 0 4 2 3 3 1 6 0 4-2 1 0 4 2 6 0 3-2 3-2 1-1-4-2-1-6 1-4 0 0 5-1 3 0 3-8 6-8 3-1 4-3 0-3 1-2 2-2 12-3 4 10 0 5 1 3 3 1 10 5 2 4 5 4 3 13 7 14 14 7 5 7-6 3 0 4 7 4-3 4 4 3 4 2 4 5 6 5 1 2 0 5-3 3-1 3 1 4 4 5 1 7 3 6-2 1 3-2 4 2 0 4 1 2 1 2 6 2 0 5-2 2-1 4 7 2 1 6 1-3 6 9 6 4 1 5 3 2 0 6-1 5 0 7-20-28-65 2-1 3 0 2 1 5-5 2 0 2-7 3-2 2-4 5-1 4-1 2 3 1 0 5-3 3 1 3 5 7 1 9-37-3-19 1 0 9-79-31 3z",[100,161,342,402],[[0,209,239,"M182 251l29 21 22-4 12-15-14-41-29-3-5 2z"],[1,285,190,"M289 215l22-44-25-10-33 6-3 22z"],[2,169,223,"M182 251l15-40-76-21 0 3 1 3 1 7 0 4-2 5 7 2 5 7 3 2 4 0 4 2 3 3 1 6 0 4-2 1 0 4 2 6 0 3-2 4-2 0-1-4-2-1-6 1-4 0 0 5-1 3z"],[3,311,203,"M298 238l34 9 1 0 9-79-31 3-22 44z"],[4,180,282,"M211 272l-29-21-52 9 0 3-8 6-8 3-1 4-3 0-3 1-2 2-2 12-3 4 10 0 5 1 3 3 1 10 5 2 4 5 4 3 13 7 14 14 7 5 7-6 3 0z"],[5,221,303,"M233 268l-22 4-35 67 4 7 4-3 4 4 3 4 3-1 7 1 6 2 0-6 2-1 5 0 7 4 4 0 2-2 1-4-1-6-2-3 1-3 6-6 2-2 7-2 7 0 4 3 2 4 2-2 3-1z"],[6,292,275,"M271 252l18 59 2-7 3-2 2-4 5-1 4-1 2 3 1-1 5-2 3 1 3 5 7 1 9-37-3-19-34-9z"],[7,267,283,"M259 326l7 1 0-3-3-2 2-2 4 1 3-3 5-3 3 0 2 1 5-5 2 0-18-59-26 1-12 15z"],[8,270,362,"M303 381l-28-65-3 2-3 3-4-1-2 2 3 2 0 3-7-1-3 1-2 2-2-4-4-3-7 0-7 2-2 2-6 6-1 3 2 3 1 6-1 4-2 2-4 0-7-4-5 0-2 1 0 6-6-2-7-1-3 1 2 4 5 6 5 1 2 0 5-3 3-1 3 1 4 4 5 1 7 3 6-2 1 3-2 3 2 1 4 1 2 1 2 6 2 0 5-2 2-1 4 7 2 1 6 1-3 6 9 6 4 1 5 3 2 0 6-1 5 0z"],[9,265,221,"M245 253l26-1 27-14-9-23-39-26-19 23z"]]],"03":["M398 333l4 2 4 1 1-1 6 0 2-1 1 2-2 1 1 2 3 1 4 0 6-7 4-2 4-4 1-3 4-4 2 0 41 76 4 1 29-20 10-32 41-13 13-13 8 1 1-2 1-3 4-1 4-5 9-6-3-13-1-11-3-4-2-5-3-5-1-4 0-13 0-3-3-8-2-4 1-4 0-6-4 0-3-2 6-4 1-2 0-3-4-2-3 3-4 1-10 0-6-3-4 0-2-3-5-1-10-8-1 0-2-2-4-6 3 1 8 0 8-2 4-3 3-3 5 2 15-2-1-3-2-3 2-1 2-6-2-2-5-5-25 13-4-1-1 4-6 4-4 0-5 3 4 4-4-1-1-3 1-3 10-7 1-3-46-11-26 19-23-26-69 0-3-3-19 3-14 12-9 79-1 0 3 19-9 37 1 1 5 3 5 3 2 3 4 2 2 2 2 1 5 0 4-1 17 4 4 4 10 2 0 6 3 1 6-1z",[326,153,608,397],[[0,456,254,"M417 248l1 12 64 40 11-61-72 1z"],[1,456,225,"M425 211l-4 29 72-1 5-8-28-47z"],[2,513,190,"M498 231l25-3 17-31-3-5-6-2-1-3 1-3 10-7 1-2-46-12-26 19 0 2zM551 177l-4-1-1 4-6 4-4 0-5 3 3 3 5 2 4 0z"],[3,427,178,"M425 211l45-27 0-2-23-26-69 0 9 20z"],[4,393,216,"M372 236l45 12 4-8 4-29-38-35z"],[5,430,297,"M482 300l-64-40-18 27-2 46 4 2 4 1 1-1 6 0 2-1 1 2-2 1 1 2 3 1 4 0 6-7 4-2 3-4 2-3 4-4 2 0 1 0 3 5 5 0 2-5 2-4 3-3 7 1 7 3 3-1 7-5 1-1 1 0z"],[6,554,266,"M537 238l1 32 4 7 1 3 2 3 9-1 8 1 6 2 3-4 3-1 5 3 6-1 3 1 0 6-1 4-2 4-4 8-12 7 0 5 11 2 9 1 1-2 1-3 4-1 4-5 9-6-3-13-2-11-2-4-2-5-3-5-1-4 0-13 0-3z"],[7,537,309,"M527 345l41-13 13-13-1 0-11-2 0-5 12-7 4-8 2-4 1-4 0-6-3-1-6 1-5-3-3 1-3 4-6-2-8-1-9 1-2-3-1-3-4-7 0-5-6-2-4-5-2-1 0 4 3 7 1 2-4 2-5 0-5 0-8 7-2 5-3 2-5 1-4 3-2 6-3 5 0 1z"],[8,369,294,"M400 287l-65-21-9 37 1 1 5 3 5 3 2 3 4 2 2 2 2 1 5 0 4-1 17 4 4 4 10 2 0 6 3 1 6-1 2 0z"],[9,522,267,"M482 300l3 10 1-1 2-2 1-6 3-5 2-6 4-3 5-1 3-2 2-5 8-7 5 0 5 0 4-2-1-2-3-7 0-4 2 1 4 5 6 2 0 5-1-32-14-10-25 3-5 8z"],[10,490,350,"M484 396l4 1 29-20 10-32-38-43-1 5-2 2-2 1-1 1-7 5-3 1-7-3-7-1-3 3-2 4-2 5-5 0-3-5-1 0z"],[11,364,209,"M333 247l39-11 15-60-9-20-3-3-19 3-14 12z"],[12,560,216,"M551 177l-8 15 4 0 8-3 4-2 3-3 5 2 15-2-1-3-2-3 2-1 2-6-2-2-5-5zM523 228l14 10 58 7-3-8-2-4 1-4 0-6-4 0-3-2 6-4 1-2 0-3-4-2-3 3-4 1-11 0-5-3-4 0-2-3-5-1-10-8-1 0-2-2z"],[13,379,263,"M332 247l3 19 65 21 18-27-1-12-45-12-39 11z"]]],"04":["M350 590l4 5 9 6 6 2 5-4 1-3 2 0 5 4 12 7 7 1 2 3 1 3 2 1 6 0 4 1 4 5 8 6 2 0 9-1 4 3 3-4 5 1 2 1 18-6 4-10 12-17 13-6 16-16 25-11 2-6-14-52-8-4-1 4-3 2-1 3 0 4-1 2-4 2-3 6-1-9-2-2-2 0-11-4-3 1-3 0-2-3-1-1-1 0-4 2 0 6-4 0-2-1-2-2-1-2-1-1-5 2-2-3-6 2-5-3-5 3-3 1-4-1-4-2 3-6-1-4 0-2 1-2 6-5-3-6 1-6 0-3 0-4 1-3 7 3 2 0-1-5 1-4 4-1 3-2 1-3 3 0 0 5 3 1 4 1 21-52-2-10-4-1-41-76-2 0-4 4-2 3-3 4-4 2-6 7-4 0-3-1-1-2 2-1-1-2-2 1-6 0-1 1-4-1-4-2-2 0-6 1-3-1 0-6-10-2-4-4-17-4-4 1-5 0-2-1-2-2-4-2-2-3-5-3-5-3-8-2-3-5-3-1-5 2-1 1-2-3-4 1-5 1-2 4-3 2-2 7-2 0-5 5-2-1-3 0-2 1 28 65-7 20 4-1 3 3 0 3 3 0 5-2 4 2 1 2 3 9-1 3-4 4 0 2 2 5-3 2 1 3 1 5 3 3 0 4-3 7-2 1-4 0-1 9 0 3-4 6 0 1 4 0 1 1-2 2 2 4 5 0 2-5 1 0 4 5 2 1 4-1-1 6-3 7-2 3 1 4 0 1-3 7-1 5 1 4-2 3-2 5 1 7 2 2 3 4 0 1-4 3-3 9 1 3 2 3 4 4 0 3 7 5 8 11 1 4 1 2 6 5 4 0z",[275,296,543,629],[[0,429,507,"M409 548l37-8 24-32-1-1-1-1-5 2-2-3-6 2-5-3-5 3-3 1-4-1-4-2 3-6-1-4 0-2 1-2 5-5-2-6 1-6 0-1-45 24-1 35z"],[1,367,564,"M406 567l3-19-14-16-75 6 1 2 0 1-4 3-3 9 1 3 2 3 4 4 0 3 7 5 8 11 1 4 1 2 6 5 4 0 2-2 4 4 9 6 6 2 5-4 1-3 2 0 5 4 6 3z"],[2,362,505,"M322 502l0 1-3 7-1 5 1 4-2 3-2 5 1 7 2 2 2 2 75-6 1-35-27-29z"],[3,443,375,"M403 344l24 62 57-10-41-76-2 0-4 4-2 3-3 4-4 2-6 7-4 0-3-1-1-2 2-1-1-2-2 1-6 0-1 1z"],[4,431,597,"M388 603l6 4 7 1 2 3 1 3 2 1 6 0 4 1 4 5 8 5 2 1 9-1 4 3 3-4 5 1 2 1 18-6 4-10-69-44z"],[5,505,531,"M516 572l25-11 2-6-14-52-8-4-1 4-3 2-1 3 0 4-1 2-4 2-2 4-1 0-1-7-2-2-2 0-11-4-3 1-3 0-1-2-1-1-1-1-1 0-4 2 0 6-4 0 0-1z"],[6,341,389,"M296 401l4-1 3 3 0 3 3 0 5-2 4 2 1 2 3 9-1 3-4 4 51 6 4-60-35-8-31 19z"],[7,444,577,"M409 548l-3 19 69 44 12-17-41-54z"],[8,406,464,"M369 468l27 29 45-24 0-2 0-4 1-3-27-38-46 8z"],[9,395,393,"M365 430l4 4 46-8 12-20-24-62-34 26z"],[10,453,430,"M415 426l27 38 7 3 2 0-1-5 1-4 4-1 3-2 1-3 3 0 0 5 3 1 4 1 21-52-2-10-4-1-57 10z"],[11,312,344,"M303 381l31-19-4-57-3-1-8-2-3-5-3-1-5 2-1 1-2-3-4 1-5 1-2 4-3 2-2 7-2 0-5 5-2-1-3 0-2 1z"],[12,332,464,"M369 468l0-34-4-4-51-6 0 2 2 5-3 2 1 3 1 5 3 3 0 4-3 7-2 1-3 0-1 0-1 9 0 2 0 1-4 6 0 1 4 0 1 1-2 2 2 4 5 0 2-5 1 0 4 5 2 1 4-1-1 6-3 7-2 3 1 4z"],[13,353,341,"M334 362l35 8 34-26 3-8-4-1-4-2-2 0-6 1-3-1 0-6-10-2-4-4-17-4-4 1-5 0-2-1-2-2-4-2-2-3-5-3-2-2z"],[14,482,548,"M446 540l41 54 13-6 16-16-42-61-2 0-2-2 0-1z"]]],"05":["M575 385l6-5 8-4 8-6 4-4 3-6 3-12-1-10 1-6 3-2 4-9-5-6 0-8-1-4-9 6-4 4-4 2-1 3-1 2-8-1-13 13-41 13-10 32-29 20 2 10-21 52 1 0 2-1 5-5 2 2 5-5 4 4 1 8 9 10 3 2 4 3 3 0 0 2-3 7 0 2 0 1 5-1 2 1 3 3 5 3 2 2-1 2 8 4 14 52-2 6 44 43 20-3 5-7 44-12 3-4-8-6-2-3 1-6 2-7-2-5 3-3 0-4-2-4-3-1-5-2-4-2-4-4 1-4-3-6-3-9 0-9 7-6 3-5 1-4 0-4-2-2 1-5 4-8-5-4-8-9-8-3-4-5-4-3-4-9-4-4-13-9-3-2-5-5-2-1-6-1-3-2-1-3 4-3 1-3 0-4 0-4z",[469,303,657,604],[[0,629,520,"M597 510l-1 15 20 21 30-7-5-2-4-2-4-4 1-4-3-6-3-9 0-9 7-6 3-5 1-4z"],[1,555,369,"M517 377l38 19 22-1-2-10 2-2-9-51-41 13z"],[2,588,558,"M541 561l44 43 20-3 5-7 6-48-20-21-53 30z"],[3,500,449,"M528 442l-38-35-21 52 1 0 2-1 5-5 2 2 2-2 3-3 4 4 1 8 9 10 3 2 4 3 3 0 0 2-3 7 0 2 0 1z"],[4,533,413,"M490 407l38 35 10-2 17-44-38-19-29 20z"],[5,640,563,"M616 546l-6 48 44-12 3-4-8-6-2-3 1-6 2-7-2-5 3-3 0-4-2-4-3-1z"],[6,560,423,"M538 440l37 17 30-25-13-9-3-2-5-5-2-1-6-1-3-2-1-3 4-3 1-3 0-4 0-4-22 1z"],[7,564,515,"M529 503l14 52 53-30 1-15-25-29z"],[8,607,478,"M575 457l-3 24 25 29 42-22 0-4-2-2 1-5 4-8-5-4-8-9-8-3-4-5-4-3-4-9-4-4z"],[9,539,468,"M505 489l5-1 2 1 3 3 5 3 2 2-1 2 8 4 43-22 3-24-37-17-10 2z"],[10,593,363,"M568 332l9 51 4-3 8-4 8-6 4-4 2-6 4-12-1-10 1-6 3-2 4-9-5-6 0-8-1-4-9 6-4 5-4 1-1 3-1 2-8-1z"]]],"06":["M453 627l-2-1-5-1-3 4-4-3-9 1-2-1-8-5-4-5-4-1-6 0-2-1-1-3-19 48 4 16 4 2 3-1 7-6 1-2 4-1 1 4 2 1 7 2 2 3 4-2 4 4 3 0 1 1 4 5 3 1 2 0 4 3 0 6 1 2 3 1 2 9-3 3 1 4 0 2 0 3-1 4-2 1 0 2 2 4 0-1 4-3 3 1 1 3 15-5 3-3 3 0 7 3 3 3 3 2 2 4 5 0 8 2 15 1 5 1 14-2 9-1 4 0 3-4 4-6 39 23 25-10 8 3 49-28-5-3-6-2-6-4-9-3-3-3 0-4 1-4 2-4 2-5 0-6-2-5-1-4-7-5-3-4-1-5-1-6-4-5-2-3-1-5 2-3 8-8 4-8 1-4 1-13 3-8 2-7-44 12-5 7-20 3-44-43-25 11-16 16-13 6-12 17-4 10z",[384,561,679,748],[[0,600,648,"M573 623l3 49 44-6 3-42-18-23-20 3z"],[1,549,651,"M539 630l-16 22 21 25 32-5-3-49z"],[2,517,677,"M485 670l31 54 28-47-21-25-35 0z"],[3,642,651,"M623 624l-3 42 30 28 1-4 2-4 2-5 0-6-2-5-1-4-7-5-3-4-1-5-1-6-4-4-2-4-1-5 2-3 3-3z"],[4,651,606,"M610 594l-5 7 18 23 15 3 5-5 4-8 1-4 1-13 3-8 2-7z"],[5,453,665,"M485 670l3-18-17-31-18 6-1 3-5 5-4 6-1 3 1 8 3 7-1 3-3 5-9 7-3 5 1 1 4 5 3 1 2 0 4 3 0 6z"],[6,589,719,"M597 748l25-10-11-39-5 2-5 1-5-3-5-2-6 0-8 2-8 4-5 7-1 5-2 5-3 5z"],[7,415,641,"M384 659l4 16 4 2 3-1 7-6 1-2 4-1 1 4 2 1 7 2 2 3 4-2 4 4 3 0 3-5 9-7 3-5 1-3-3-7-1-8 1-3 4-6 5-5 1-3-2-1-5-1-3 4-4-3-9 1-2-1-8-5-4-5-4-1-6 0-2-1-1-3z"],[8,475,701,"M516 724l-31-54-41 25 1 2 3 1 2 9-3 3 1 4 0 2 0 3-1 4-2 1 0 2 2 4 0-2 4-2 3 1 1 3 15-5 3-3 3 0 7 3 3 3 3 2 2 4 5 0 8 2 12 1z"],[9,517,628,"M471 621l17 31 35 0 16-22-39-42-13 6-12 17z"],[10,539,608,"M516 572l-16 16 39 42 34-7 12-19-44-43z"],[11,558,701,"M576 672l-32 5-28 47 0 13 3 0 5 1 14-2 9-1 4 0 3-4 7-11 2-5 1-5 5-7 8-4 5-2z"],[12,606,689,"M620 666l-44 6 6 25 3 0 6 0 5 2 5 3 5-1 17-9 6-2 6 1 3 2 6 2 6 1 0-2z"],[13,640,705,"M622 738l8 3 49-28-5-3-6-2-6-4-9-3-3-3 0-2-6-1-6-2-3-2-6-1-6 2-12 7z"]]],"07":["M223 375l-2 4 0 7-1 3-3 0-8 8-5 1-8 4-5 0-2 1-2 0-1-2-4-2-6-1-8 0-7-2-5 0-2 1-1 5-4 4-10 4-6 0-6 0-5 2-1 5 0 7 3 4 2 3 1 4 2 4 3 1 7 13 4 7 3 1 3-2 2 2-4 6 0 4 1 5 5 8 1 2-5 0-2 1-1 4 0 3 9 13 5 3 4 4-2 4-6 1-2 1 0 3 3 2 1 3-2 4 4 6 2 0 0 4 2-2 1 3 0 3-4 2-3 2-2 4 2 3 3 1 0 5-2 3-3 3-8 3-1 2 3 3 0 3-2 2-8 0-6 2-18 0-9 2 0 3-4 4-5 0-2 2 3 3 0 2 3 2 2 2 2 0-3 4-1 4 4 4 0 4-1 3-7 6-1 9 1 5 5 5 3 8 3 2 0 3 1 6 3 8 3 1 12 0 6 3 4 0 1 2 2 0 8-41 37-22 14 4 1-1 34 25 18-31 19 1 4 5 20 6 3-2 36-44-7-10-6-5-1-3-4-4-2-3-1-3 3-9 4-3 0-1-3-4-2-2-1-7 2-5 2-3-1-4 1-5 3-7 0-1-1-4 2-3 3-7 1-6-4 1-2-1-4-5-1 0-2 5-5 0-2-4 2-2-1-1-4 0 4-7 0-3 1-9 4 0 2-1 3-7 0-4-3-3-1-5-1-3 3-2-2-5 0-2 4-4 1-3-3-9-1-2-4-2-5 2-3 0 0-3-3-3-9 1-6 1-2 0-5-3-4-1-9-6 3-6-6-1-2-1-4-7-2 1-5 2-2 0-2-6-2-1-4-1-2-1 2-3-1-3-6 2-3 7-1 1z",[96,365,335,681],[[0,240,566,"M217 557l16 30 37-21-16-15-36 5z"],[1,268,536,"M254 551l16 15 13 3 30-14-40-55-27 0z"],[2,206,480,"M162 509l70-4 12-6-12-47-18-15z"],[3,309,506,"M273 500l40 55 2 0-1-2 3-9 4-3 0-1-1-2-2-2-2-2-1-7 2-5 2-3-1-4 1-5 3-7 0-1-1-4 2-3 3-7 1-6-4 1-2-1-4-5-1 0-2 5-5 0-2-4 2-2-1-1-4 0 0-1 4-6 0-1 0-2z"],[4,160,618,"M149 640l37-22-36-38-2 2-8 0-6 2-7 0z"],[5,210,533,"M187 558l30-1 1-1 14-51-70 4-2 1 4 4-2 4-6 1-2 1 0 3 3 2 1 3-2 4 4 6 2 0 0 4 2-2 1 3 0 3-4 2z"],[6,298,415,"M281 438l29 18 3 0 2-1 3-7 0-4-3-3-1-5-1-3 3-2-2-5 0-2 4-4 1-3-3-9-1-2-4-2-5 2-3 0 0-3-3-3-9 1-6 1-2 0-5-3-4-1-2-1z"],[8,176,458,"M162 509l52-72-2-5-85 3 2 4 3 1 7 13 4 7 3 1 3-2 2 2-4 6 0 4 1 5 5 8 1 2-5 0-2 1-1 4 0 3 9 13 5 3z"],[9,187,592,"M186 618l14 4 1-1 9-11-23-52-26-10-3 2-2 4 2 3 3 1 0 5-2 3-3 3-8 3-1 2 3 3 0 3z"],[10,256,424,"M232 452l49-14-9-41-7-5 3-6-6-1-2-1-4-7-2 1-5 2-2 0-2-6-2-1-4-1-2-1 2-3-1-3-6 2-3 7-1 1-5 0-2 11-1 3-8 43 2 5z"],[11,174,409,"M212 432l8-43-3 0-8 8-5 1-8 4-5 0-2 1-2 0-1-2-4-2-6-1-8 0-7-2-5 0-2 1-1 5-4 4-10 4-6 0-6 0-5 2-1 5 0 7 3 4 2 3 1 4z"],[12,254,592,"M229 601l24 14 19 1 11-47-13-3-37 21z"],[13,233,628,"M210 610l-9 11 34 25 18-31-24-14z"],[14,268,464,"M246 500l27 0 35-35 1-9 1 0-29-18-49 14 12 47z"],[16,212,581,"M229 601l4-14-16-30-30 1 23 52z"],[17,125,631,"M149 640l-22-56-11 0-9 2 0 3-4 4-5 0-2 2 3 3 0 2 3 2 2 2 3 0-4 4-1 4 4 4 0 4-1 3-7 6-1 9 1 5 5 5 3 8 3 2 0 3 1 6 3 8 3 1 12 0 6 3 4 0 1 2 2 0z"],[18,236,540,"M218 556l36-5-8-51-2-1-12 6z"],[19,299,602,"M283 569l-11 47 4 5 20 6 3-2 36-44-7-10-7-5 0-3-4-4-2-3 0-1-2 0z"]]],"08":["M147 687l-1 2-2-1-1 0-1 2 2 6 3 5 0 5 3 6 0 1-1 7 1 3 4 2 11 1 0 21 34 19-1 1 2 2 6 4 1 1 3 5 1 6-1 2 1 5 3 2 7 1 5-3 6 1 6 0 5-1 3 2 1 6 3 7 1 1 3 3 1-1 14-1 3 2 7 3 2 2 1 4 5 3 1 2 5 0 3-1 8 2 4-2 1 1 6 5 2-2 0-4 4-6 4-6-2-4-2-1 0-5 2-5 0-1-6-2-1-4-1-1-3-5 0-6-3-1-1 0 0-2 2-4-1-9-2-3 0-5-1-1 0-4 1-4 5-2 0-6-2-5 0-9-1-3 0-2 0-2 4-5 1-2 0-11 4-3 1-4 4 2 6 0 6-3 10-1 2-2 0-5 2 0 10 0 2 2 13-3 2 1 3-2 3-5 1-1 5 1-4-16 19-48-2-3-7-1-12-7-5-4-2 0-1 3-5 4-6-2-9-6-4-5-2 3-4 0-6-5-1-2-1-4-1-1-36 44-3 2-20-6-4-5-19-1-18 31-34-25-1 1-14-4-37 22-8 41 3 1 2 1 1 3z",[141,581,403,830],[[0,284,708,""],[1,194,734,"M165 747l34 19 2-2 6-1 3-2 3-4 1-2-7-12-4-7-7-6-3-1-13-2-6 0-9-1z"],[2,216,650,"M200 622l-10 47 48-12-3-11-34-25z"],[3,252,639,"M238 657l20 17 18-53-4-5-19-1-18 31z"],[4,332,677,"M299 679l15 24 0-5 4-3 1-4 4 2 6 0 6-3 10-1 2-2 0-5 2 0 10 0 2 2 3-1-39-28-14 3z"],[5,321,631,"M311 658l14-3 22-28-48-2-3 2z"],[6,227,701,"M215 719l40-9 4-29-53 9z"],[7,349,654,"M325 655l39 28 10-2 2 1 3-2 3-5 1-1 5 1-4-16-37-32z"],[8,222,673,"M206 690l53-9 1-2-2-5-20-17-48 12-5 7z"],[9,301,780,"M282 796l33-7-3-5 0-6-3-1-1 0 0-2 2-4-1-9-2-3 0-5-1 0-3 1-21 39z"],[10,284,650,"M258 674l2 5 39 0 12-21-15-31-20-6z"],[11,287,736,"M261 751l42 4 3-1 0-1 0-4 1-4 5-2 0-6-2-5 0-9-1-1 0-2-48 5-2 19z"],[12,262,781,"M282 796l0-2-21-43-41 43 1 1 5-3 6 1 6 0 5-1 3 2 1 6 3 7 1 1 3 3 1-1 14-1 3 2 2 1z"],[13,231,751,"M261 751l-2-7-52-7-2 2 2 4 7 12-1 2-3 4-3 2-6 1-2 2-1 1 2 2 6 4 1 1 3 5 1 6-1 2 1 5 3 2 6 0z"],[14,174,641,"M141 681l3 1 2 1 1 3 0 1 38-11 5-7 10-47-14-4-37 22z"],[15,234,730,"M215 719l-8 18 52 7 2-19-6-15z"],[16,321,621,"M299 625l48 2 3-36-2 2-4 0-6-5-1-2-1-4-1-1z"],[17,194,712,"M207 737l8-18-9-29-21-14-38 11-1 2-2-1-1 0-1 2 2 6 3 5 0 5 3 6 0 1-1 7 1 3 4 2 20 2 6 0 13 2 3 1 7 6 2 3z"],[18,283,770,"M261 751l21 43 21-39-42-4z"],[19,374,624,"M347 627l37 32 19-48-2-3-7-1-12-7-5-4-2 0-1 3-5 4-6-2-9-6-4-4z"],[20,306,803,"M282 796l-8 16 5 2 2 2 1 4 5 3 1 2 5 0 3-1 8 2 4-2 1 1 6 5 2-2 0-4 4-6 4-6-2-4-2-1 0-5 2-5 0-1-6-1-1-5-1-1z"],[23,277,709,""],[24,284,708,"M259 681l-4 29 6 15 48-5 0-2 0-2 4-5 1-2 0-6-15-24-39 0z"]]],"09":["M83 687l-6-3-7 2 1 3-2 6-4 5-4 2-2 4-7 5-2 0-3-2-3 2-1 5-3 1 0 2-9 1-2 2-3-3-4 4-2 2-9 8-1 2 1 5 1 1 1 6 5 5 2-1 7 3 0 4 2 3 1 3 5 3 6 2 2 0 8 5 0 2-2 3-1 6-2 4-1-4-2-3-4 1-2 1 2 4 3 0 0 4-2 3-1 6 4 3 3 1 2 5-3 5-6 0-3-1 1-2-10 0-3 3-1 3 3 4 0 5 54 18 6-2 27 18 0 1 56 8 11-23 27 0 8-22 35-16 0-2-3-7-1-6-3-2-5 1-6 0-6-1-5 2-7 0-3-2-1-5 1-2-1-6-3-5-1-2-6-3-2-2 1-1-34-19 0-21-11-1-4-2-1-3 1-7 0-1-3-6 0-5-3-5-2-6 1-2 1 0 2 1 1-2 0-1-1-3-2-1-5-1-1-2-4 0-6-3-12 0-3-1-6 3-2 3-1 2 4 4-2 4-2-2-2 0-7 3-6 0z",[10,675,250,870],[[0,158,819,"M137 829l41 15 0-41-39-11-6 11z"],[1,223,809,"M215 825l35-16 0-2-3-7-1-6-3-2-5 1-6 0-6-1-5 3-7-1-3-2-1-5 1-2-1-6-3-5-7 13z"],[2,147,850,"M113 862l56 8 11-23-2-3-41-15-24 32z"],[3,63,820,"M48 785l-2 4-1-4-6-2-2 1 2 4 3 0 0 4-2 3-1 6 4 3 3 1 2 5-3 5-6 0-3-1 1-2-10 0-3 3-1 3 3 4 0 5 54 18 6-2 4-31-12-17z"],[4,114,825,"M113 861l24-32-4-26-43 9-4 31z"],[5,38,731,"M53 757l-3-46-3-2-3 2-1 5-3 1 0 2-9 1-2 2-3-3-4 4-2 2-9 8-1 2 1 5 1 1 1 6 5 5 2-1 7 3 0 4 2 3 1 3 5 3 6 2 2 0z"],[6,107,790,"M90 812l43-9 6-11-4-23-23-12-34 38z"],[7,80,767,"M78 795l34-38-12-20-47 20-10 12 8 5 0 2-2 3-1 6z"],[8,126,704,"M101 729l49-17-3-6 0-5-3-5-2-6 1-2 1 0 2 1 1-2 0-1-1-3-2-1-5-1-1-2-4 0-6-3-12 0-3-1-6 3-2 3-1 2 4 4-2 4-2-2-2 0-7 3-6 0-7-5z"],[9,170,779,"M139 792l39 11 22-16 7-13-1-1-6-4-2-2 1-1-34-19-30 22z"],[10,136,734,"M100 737l12 20 23 12 30-22 0-21-11-1-4-2-1-3 1-7 0-1-49 17z"],[11,198,818,"M180 847l27 0 8-22-15-38-22 16 0 41z"],[12,65,730,"M53 757l47-20 1-8-19-42-5-3-7 2 1 3-2 6-4 5-4 2-1 4-8 5-2 0z"]]],"10":["M215 825l-8 22-27 0-11 23 2 21 5 3 25 25 8 1 2 1 2 3-3 3 0 7 0 2 4 3 3 0 1 1 1 5 6 5 4-1 1-3 3 0 4 2 18-4 1-1 4-1 4 3 1 2 6-2 4-3-1-2 0-1 1-1 3-2 2-4 1-2-3-4 0-2 2-4 5-5 1 0 2-2 2 1 1 2 3 0 2-1 3-5 2 0 3 1 3-1 2-5 0-4 4-6 9 1 5-4 4-7-5 0-2-2-1-2 1-5-2-2-2 1 1-5 3-1 2-3-2-2-1-2-4-1-3-32-1 1-6-5-1-1-4 2-8-3-3 2-5 0-1-2-5-3-1-4-2-2-7-3-3-2-14 1-1 1-3-3-1-1 0 2z",[169,807,331,950],[[0,299,841,"M277 862l22 6 20-7-3-32-1 1-6-5-1-1-4 2-8-2-3 1-1 0-17 20z"],[1,275,821,"M253 823l22 22 17-20-4 0-1-2-5-3-1-4-2-2-7-3-3-2-14 1-1 1-3-3-1-1 0 2z"],[2,314,890,"M319 861l-20 7 2 42 3 1 3-1 2-5 0-4 4-6 8 1 6-4 4-7-5 0-2-2-1-2 1-5-2-1-2 0 1-5 3-1 2-3-2-2-1-2z"],[3,232,830,"M207 847l11 8 10 0 25-32-3-14-35 16z"],[4,239,934,"M236 907l-9 1-16 13 2 3-3 3 0 7 0 2 4 3 3 0 1 1 1 5 6 5 4-1 1-3 3 0 4 2 18-4 1-1 4-1 4 3 1 2 6-2 4-3-1-2 0-1z"],[5,234,880,"M227 908l9-1 25-29 2-6-35-17-10 0-2 22z"],[6,198,876,"M171 891l5 3 40-17 2-22-11-8-27 0-11 23z"],[7,204,890,"M216 877l-40 17 25 25 8 1 2 1 16-13z"],[8,263,905,"M261 878l-25 29 38 32 1-1 3-2 2-4 1-2-3-4 0-2 2-4 5-5z"],[9,252,845,"M263 872l14-10-2-17-22-22-25 32z"],[10,285,891,"M263 872l-2 6 24 37 1 0 2-2 2 1 1 2 3 0 2-1 3-5 2 0-2-42-22-6z"]]],"11":["M26 827l-4 1-8-1 0 3 2-1 1 6 2-3 2-1 3 3 4 6-4 4-1 6-7 2-3 2-1 5 1 4-3 1-1 2 2 2 0 4-3 7 0 2-4 6 0 5 1 2 2-1 6 3 2-3-2-3 0-2 8-3 6 1 1 2 2 4 0 5-4 3 0 8 2 4-2 7 1 1 8-9 2-1 0 3 2 0 7 0 3 2 2 5 1 1 11 4 2 2 0 4 5 6 3 3 0 3 0 2 4 1 3-1 2 4 4 4 1 3 3 0 4-2 2 4 3 4 1 8-1 3 2 5 0 3 2 3 6 0 3 1 4 2 1 0 1-7 1-1 4 1 4-1 2 1 4 0 0-5-5-3-1-3-4 0-2-3-5-4 0-6 1-2 4 1 5-7 2 1 4-2 3 1 2-2 3 3 4-1 3 1 4 7 3-3 3 1 3 3 5-1 2-3 2 0 1 3 2 0 3 6-3 3 1 2 7 6 2-3 5 3 1 0 0-3 1-4 0-5 1-2 0-3 1-2-1-5-1-5 0-7-2-8 7-2 3-3 0-2 4-3-25-25-5-3-2-21-56-8 0-1-27-18-6 2z",[4,827,201,987],[[0,113,900,"M91 896l9 25 40-4 1-3-28-49z"],[1,118,940,"M149 942l-9-25-40 4-18 28 4 4 1 3 3 0 4-2 2 4 3 4 1 8 0 3 1 5 0 3 2 3 6 0 3 1 4 2 1 0 1-7 1-1 4 1 4-1 2 1 4 0 0-5-5-3-1-3-4 0-2-3-5-4 0-6 1-2 4 1 5-7 2 1 4-2 3 1 2-2 3 3 4-1 3 1z"],[2,142,882,"M113 865l28 49 30-23-2-21-56-8z"],[3,76,912,"M100 921l-9-25-43-5-22 9 0 8 2 4-2 7 1 1 8-9 2-1 0 3 2 0 7 0 3 2 2 5 1 1 11 4 2 2 0 4 5 6 3 3 0 3 0 2 4 1 3-1 2 4z"],[4,172,921,"M149 942l40-5-2-8 7-2 3-3 0-2 4-3-25-25-5-3-30 23-1 3z"],[5,51,855,"M48 891l32-46-54-18-4 1-8-1 0 3 2-1 1 6 2-3 2-1 3 3 4 6-4 4-1 6-7 2-3 2-1 5 1 4-3 1-1 2 2 2 0 4-3 7 0 2-4 6 0 5 1 2 2-1 6 3 2-3-2-3 0-2 8-3 6 1 1 2 2 4 0 5-4 3z"],[6,80,876,"M48 891l43 5 22-31 0-3 0-1-27-18-6 2z"],[7,176,956,"M149 942l-2 7 4 7 3-3 3 1 3 3 5-1 2-3 2 0 1 3 2 0 3 6-3 3 1 2 7 6 2-3 5 3 1 0 0-3 1-4 0-5 1-2 0-3 1-2-1-5-1-5 0-7z"]]],"12":["M524 738l-5-1-15-1-8-2-5 0-2-4-3-2-3-3-7-3-3 0-3 3-15 5-1-3-3-1-4 2 0 1 3 39 9 5 6 29 15 5 10 18-2 20 4 36 4-3 6-1 12 0 8-2 9 0 2 0 6-3 1-3-1-3 2-4 4 0 5-5 3 0 7 0 21-10 5-7 5-1 11 1 4-3 0-6-3-2-5-1-3-4 1-3-7-2-2-1 2-2 2-7 3-3 4-1 5 2 3 3 3 1 3-2 5 1 2-2 1-1 1 3 3 3 4 1 4 5 0 5-3 9 1 1 8-3 2 0 0 3-3 8 0 6 5 1 7 5 5 1 5 0 3-4 2-6 0-4 2-3 5-6 8-22 4-10 1-9 2-4 1-8 1-6 2-6 2-5-1-1 1-7-2-4-3-3-3-5-1-5-1-15 1-3-1-3-3-3-49 28-8-3-25 10-39-23-4 6-3 4-4 0-9 1z",[446,713,692,881],[[0,520,803,""],[1,520,803,"M504 789l20 34 2 0 23-32-3-10-16-16-13 7z"],[2,612,774,"M590 765l12 33 15 5 23-39-10-23-8-3-25 10z"],[3,579,786,"M549 791l21 19 32-12-12-33-44 16z"],[4,511,837,"M492 881l4-3 6-1 12 0 8-2 9 0 2 0 6-3 1-3-1-3 2-4 1 0-16-39-2 0-34 2-2 20z"],[5,508,810,"M480 807l10 18 34-2-20-34z"],[6,493,750,"M476 760l41 12 13-7 2-28-8 1-5-1-15-1-8-2-5 0-2-4-3-2-3-3-3-2z"],[7,688,780,"M663 776l10 31 6 3 4-10 1-9 2-4 1-8 1-6 2-6 2-5-1-1 1-7z"],[8,568,755,"M546 781l44-16 7-17-39-23-4 6-3 4-4 0-9 1-6 1-2 28z"],[9,645,793,"M619 808l1-2 1 4 3 3 4 1 4 5 0 5 41-17-10-31-23-12-23 39z"],[10,485,778,"M504 789l13-17-41-12-17 13 6 29 15 5z"],[11,666,751,"M640 764l23 12 29-22-2-4-3-3-3-5-1-5-1-15 1-3-1-3-3-3-49 28z"],[12,547,822,"M526 823l16 39 3 0 5-5 3 0 7 0 11-5-1-42-21-19z"],[13,461,747,"M446 716l1 7 1-4 0-3 0-2zM450 768l9 5 17-13 4-37-4-1-3 0-3 3-15 5-1-3-3-1-4 2 0 1z"],[14,593,821,"M617 803l-15-5-32 12 1 42 10-5 5-7 5-1 11 1 4-3 0-6-3-2-5-1-3-4 1-3-7-2-2-1 2-2 2-7 3-3 4-1 5 2 3 3 3 1 3-2 5 1 2-2z"],[15,663,837,"M673 807l-41 17-3 9 1 1 8-3 2 0 0 3-3 8 0 6 5 1 7 5 5 1 5 0 3-4 2-6 0-4 2-3 4-6 9-22z"]]],"13":["M361 684l-2-2-10 0-2 0 0 5-2 2-10 1-6 3-6 0-4-2-1 4-4 3 0 11-1 2-4 5 0 2 0 2 1 3 0 9 2 5 0 6-5 2-1 4 0 4 1 1 0 5 2 3 1 9-2 4 0 2 1 0 3 1 0 6 3 5 1 1 1 5 6 1 0 1-2 5 0 5 2 1 2 4-4 6-4 6 0 4-1 1 3 32 4 1-1 0 0-3 10-3 6-4 4-1 2 2 6-8 5-3 1-2 2 1 3 0 5 0 1 0 1 0 1 1 1-1 4-4 0-1-3-8 6 3 9-1 1-47 22-5 10 27 44-2 2-1-6-29-9-5-3-39-1 0-1-3 0-2 2-1-1-7 2-2-1-4 3-3-2-9-3-1-1-2 0-6-4-3-2 0-3-1-4-5-1-1-3 0-4-4-4 2-2-3-7-2-2-1-1-4-4 1-1 2-7 6-3 1-4-2-5-1-2 1-2 5-3 2-2-1z",[306,667,465,862],[[0,338,739,""],[1,338,739,"M357 760l6-13-1-12-13-17-39 4 0 1 0 9 2 5 0 6-5 2-1 4 0 4 1 1 0 5 2 3 1 9-2 4 0 2 1 0z"],[2,346,817,"M367 841l1 0 1 1 1 0 0-1 4-4 0-1-3-6-3-6-7-4-2-2-1-3-4-6-2-8-20-6-9 1 0 1-2 5 0 5 2 1 2 4-3 5z"],[3,355,788,"M309 777l3 1 0 6 3 5 1 1 1 5 6 1 9-1 20 6 2 8 2 4 19-32-18-21z"],[4,334,699,"M349 718l12-34-2-2-10 0-2 0 0 5-2 2-10 1-6 3-6 0-4-2-1 4-4 3 0 11-1 2-4 5 0 2 0 2 0 2 1 0z"],[5,437,788,"M409 778l10 27 44-2 2-1-6-29-9-5-36 0z"],[6,373,713,"M362 735l39-25-16-35-2-1-1 1-3 5-3 2-2-1-13 3-12 34z"],[7,379,803,"M356 813l2 2 1 3 2 2 7 4 3 4 6 3 9-1 1-47-12-2z"],[8,385,762,"M357 760l18 21 12 2 22-5 5-10-5-20-46-1z"],[9,436,748,"M414 768l36 0-3-39 0 1-2-4 0-2 2-1-1-7-30 7-7 25z"],[10,335,837,"M322 817l-1 1-4 6 0 4-1 1 3 32 4 1-1 0 0-3 10-3 6-4 4-1 2 1 6-7 5-3 1-2 2 1 3 0 5 0 1 0z"],[11,422,691,"M401 710l15 13 30-7 2-2-1-4 3-3-2-9-3-1-1-2 0-6-4-3-2 0-3-1-4-5-1-1-3 0-4-4-4 2-2-3-7-2-2-1-1-4-4 1-1 2-7 6-3 1-4-2-3 0z"],[12,386,734,"M363 747l46 1 7-25-15-13-39 25z"]]],"14":["M369 843l-1-2-1 0-1 0-5 0-3 0-2-1-1 2-5 3-6 7-2-1-4 1-6 4-10 3 0 3 2 2 2 2-2 3-3 1-1 5 2 0 2 1-1 5 1 2 2 2 5 0-4 7-6 4-8-1-4 6 0 4-2 5-3 1-3-1-2 0-3 5-2 1-3 0-1-2-2-1-2 2-1 0-5 5-2 4 0 2 3 4-1 2-2 4-3 2-1 1 0 1 1 2 5 0 2 5 3 2 1 7 8 5 6 1 1 2 7 1 3 3 1 6 3 2 4 0 1 2-2 3 4 4 2 10 2 2 2 1 2-2-1-7 1-6 2-3 1-4 4-4 4-8 7-6 2 0 1-6 5-4 5-2 10-1 8 2 3-2 3-5 4-2 4 0 3-2 2 0 13 8 5 0 5-6 1-4 1-9 3-1 4 2 6-2 7 0 3-2 2-4 5-12 2 0 5 2 2-1 3-6 5-4 1-2 1 1 4 5 3 2 3-1 6-7 0-3 4-4 0-3-1-2 1-2-4-36 2-20-10-18-15-5-2 1-44 2-10-27-22 5-1 47-8 1-7-3 0 2 3 6 0 1-4 4z",[274,778,492,998],[[0,411,851,""],[1,411,851,"M416 828l-4-4-21 7 8 32 12 8 12-14z"],[2,423,906,"M425 887l-11-2-10 11 12 48 5-6 1-4 1-9 3-1 4 2 6-2 7 0 3-2 2-4z"],[3,379,902,"M355 900l13 28 29-32-24-13z"],[4,341,921,"M324 929l8 12 37-11-1-2-13-28-3 0-29 16z"],[5,465,843,"M449 858l8 10 34 15 1-2-4-36-38-12-3 4z"],[6,431,846,"M423 857l26 1-2-21-31-9z"],[7,467,833,"M450 833l38 12 2-20-10-18-15-5-2 1z"],[8,361,853,"M349 862l20 5 8-36-6-3 0 2 3 6 0 1-4 4-1 1-1-1-1 0-1 0-5 0-3 0-2-1-1 2-5 3-6 7-2-1-2 1z"],[9,438,821,"M416 828l31 9 3-4 13-30-44 2-7 19z"],[10,384,858,"M373 874l26-11-8-32-5-1-9 1-8 36z"],[11,350,953,"M369 930l-37 11-12 43 2 1 2 10 2 2 2 1 2-2-1-7 1-6 2-3 1-4 4-4 4-8 7-6 2 0 1-6 5-4 5-2 10-1 8 2 3-2z"],[12,444,890,"M425 887l23 31 5-12 2 0 5 2 2-1 3-6 5-4 1-2 1 1 4 5 3 2 3-1 6-7 0-3 4-4 0-3-1-2-34-15z"],[13,310,942,"M332 941l-8-12-50 12 1 1 5 0 2 5 3 2 1 7 8 5 6 1 1 2 7 1 3 3 1 6 3 2 4 0 1 2-2 3 2 3z"],[14,306,925,"M324 929l-1-13-14-11-2 5-3 1-3-1-2 0-3 5-2 1-3 0-1-2-2-1-2 2-1 0-5 5-2 4 0 2 3 4-1 2-2 4-3 2-1 1 0 1 0 1z"],[15,328,898,"M352 900l-9-11-19-8 0 2 2 2 5 0-4 7-6 4-8-1-4 6 0 4 14 11z"],[16,392,914,"M382 945l3-5 4-2 4 0 3-2 2 0 13 8 5 0-12-48-7 0-29 32 1 2z"],[17,395,803,"M386 830l5 1 21-7 7-19-10-27-22 5z"],[18,392,878,"M411 871l-12-8-26 11 0 9 24 13 7 0 10-11z"],[19,339,872,"M343 889l6-27-9-10-2 0-6 4-10 3 0 3 2 2 2 2-2 3-3 1-1 5 2 0 2 1-1 5 1 0z"],[20,431,869,"M414 885l11 2 32-19-8-10-26-1-12 14z"],[21,354,876,"M355 900l18-17 0-9-4-7-20-5-6 27 9 11z"]]],"15":["M481 453l-2 2-2-2-5 5-1 1 0 13 2 4-1 1-6 3 0 5 4 1 6-2 6 3 2 18 2 3 3 0 3-1 11 4 2 0 2 2 1 7 1 0 2-4 4-2 1-2 0-4 1-3 3-2 1-4 1-2-2-2-5-3-3-3-2-1-5 1 0-1 0-2 3-7 0-2-3 0-4-3-3-2-9-10-1-8-4-4z",[466,450,522,520],[[0,482,482,"M482 487l3-2-2-6-1-1-5 6z"],[1,499,498,"M506 489l-1 0 0-1-9-1-12 18 1 1 1 2 3 0 3-1 11 4 2 0 2 2 1 7 1 0 2-4 4-2 1-2 0-4 1-3 3-2 1-4 1-2-2-2-5-3-2-2z"],[2,486,481,"M485 485l10 0-4-8-2 0-6 2z"],[3,471,482,"M476 484l-4-7-6 3 0 5 4 1z"],[4,475,471,"M473 476l6-2 4-8 0-15-2 2-2 2-2-2-5 5-1 1 0 13z"],[5,478,478,"M476 484l1 0 5-6-3-4-6 2-1 1z"],[6,486,489,"M484 505l12-18-1-2-10 0-3 2z"],[7,484,475,"M482 478l1 1 6-2-6-11-4 8z"],[8,497,476,"M495 485l1 2 4-13-2-2-2-2-5 7z"],[9,490,471,"M483 466l6 11 2 0 5-7-7-8-1-8-4-4-1 1z"],[10,502,478,"M496 487l9 1 0-2 3-7 0-2-3 0-4-3-1 0zM513 490l-1-1-2-1-4 1z"]]],"W":"M470 459l-5-1-3-1 0-5-3 0-1 3-3 2-4 1-1 4 1 5-2 0-7-3-1 3 0 4 0 3-1 6 2 6-5 5-1 2 0 1 0 1 1 4-3 6 4 2 4 1 3-1 5-3 5 3 6-2 2 3 5-2 1 1 1 2 2 2 2 1 4 0 0-6 4-2 1 0 1 1-2-18-5-3-1 0-4-7 1-1-2-4 0-13z"};

const vermerken = (aktion, text) => aufruf("webVermerk", [sitzung, aktion, text])
  .then(r => { if (r.abgemeldet && sitzung) abmelden(r.grund.toUpperCase()); }, () => {});
/* ---------- Lebensweg: Stationen einer Person, jede mit ihrer Herkunft ---------- */
// Sitz der zentralen Einheiten 1989 (MfS-Handbuch).
const SITZ = {"999911":"Berlin-Lichtenberg","9902":"Berlin-Lichtenberg","9951":"Berlin-Lichtenberg","9909":"Berlin-Hohenschönhausen","9910":"Berlin-Lichtenberg","9914":"Berlin-Hohenschönhausen","9926":"Berlin-Treptow","9560":"Berlin-Lichtenberg","18":"Berlin-Treptow","9978":"Berlin-Lichtenberg","9955":"Berlin-Lichtenberg","9949":"Berlin-Hohenschönhausen","9940":"Berlin-Lichtenberg","17":"Potsdam","9977":"Berlin-Lichtenberg","9943":"Berlin-Weißensee","9953":"Berlin-Lichtenberg","9912":"Berlin-Lichtenberg","9913":"Berlin-Köpenick","9944":"Berlin-Lichtenberg","9818":"Berlin-Lichtenberg","9819":"Berlin-Lichtenberg","9820":"Berlin-Lichtenberg","9827":"Berlin-Lichtenberg","9863":"Berlin-Lichtenberg","9880":"Berlin-Lichtenberg und Berlin-Hohenschönhausen","9854":"Berlin-Lichtenberg","9850":"Berlin-Lichtenberg","9701":"Berlin-Treptow","9706":"Berlin-Treptow","9707":"Berlin-Lichtenberg","9708":"Berlin-Köpenick","9717":"Berlin-Hohenschönhausen","9722":"Berlin-Hohenschönhausen","9729":"Berlin-Lichtenberg","9403":"Berlin-Köpenick","9411":"Hoppegarten","9464":"Berlin-Hohenschönhausen","9465":"Berlin-Lichtenberg","9430":"Berlin-Hohenschönhausen","9615":"Berlin-Lichtenberg"};
// Kreisdienststellen einer Bezirksverwaltung: Nummer BV 00 40, 41 ... Selbst ermittelt, nicht amtlich: Die Nummern folgen
// meist dem Alphabet, und in fast jeder Dienststelle stammen die meisten Mitarbeiter aus eben diesem Kreis. Gegenprobe: 186 Leiter
// aus den Regionalbänden (Bundesarchiv) stehen in der Liste unter genau dieser Nummer. Leer = nicht geklärt.
// Kleinere Orte aus den Angaben zu Verfolgten, nach Bezirk. Grundlage: Gemeindelisten der Kreise (Wikipedia), Grenzorte im Westen nach dem gegenüberliegenden Bezirk.
const KLEINE_ORTE = {"01":"bad kleinen|bei grevesmühle|brandenbaum|dassow|grenzregiment schönberg|herrnburg|kleinfeld schönberg|kühlungsborn|lübeck schlutup|palingen|pötenitz|pötenitzer wiek|rerick|roggenstorf|sassnitz|schattin|selmsdorf|teschower spitze|testorf steinfort|trave bei dummersdorf|usedom|warnemünde|zarnewenz","02":"bad wilsnack|bleckede|boizenburg elbe|darchau|dechow|dömitz|elbe bei boizenburg|gandow|gothmann|grabow|groß thurow|hitzacker|kneese|lassahn|leisterförde|lenzen|lütkenwisch|mödlich|neu wendischthun|nostorf|ortkrug|schaalsee|schutschur|schwanheide|sude|teldau|viehle|wittenberge|wootz|zarrentin|zepelin","03":"feldberg|jatznick|wilsickow","04":"bergfelde|döberitz|elstal|falkensee|fichtenwalde|großbeeren|hennigsdorf|hohen neuendorf|ludwigsfelde|niederbarnim|ostprignitz|plänitz|priort|pätz|rangsdorf|ravensbrück|teltow|treuenbrietzen|werder|wildau","05":"finow|fürstenberg|kagel|lieberose|manschnow|neutrebbin|oberbarnim|oderberg|werneuchen","06":"altdöbern|elsterwerda|weißkollm","07":"abbenrode|alt salbke|aulosen|badersleben|beendorf|benneckenstein|blütlingen|breitenrode|buchhorst|bömenzien|calbe|drösede|döhren|elend|etingen|gehrendorf|goetheweg|groß mühlingen|harbke|helmstedt|hötensleben|ilsenburg|jeebel|jemmeritz|jübar|lüttgenrode|marienborn|mechau|morsleben|nettgau|oebisfelde|ohrsleben|rhoden|riebau|schierke|schwanefeld|schönhausen elbe|seebenau|seggerde|sommersdorf|sorge|stapelburg|tanne|veltheim|wackersleben|wasserleben|weferlingen|zießau","08":"bad kösen|brehna|ermsleben|gatersleben|sangershausen|seegrehna|wolfen","09":"arenshausen|bebendorf|berka werra|bischhagen|bleicherrode|creuzburg|dietzenrode|dippach|ecklingerode|ellrich|gerstungen|großbartloff|großburschla|großensee|gräfenroda|gudersleben|göringen|hohengandern|ilfeld|katharinenberg|kirchgandern|kleinberndten|kranichfeld|lauchröden|mackenrode|mihla|obersuhl|ohrdruf|rambach|rustenfelde|spichra|tambach dietharz|teistungen|treffurt|untersuhl|wahlhausen|walkenried|wehnde|wendehausen|wüstheuterode","10":"breternitz|coppanz|hirschberg|juchhöh|loitsch|probstzella|ronneburg|tanna|zollgrün|zopten","11":"almerswind|behrungen|bei liebau|buttlar|eisfeld|geisa|gemünda|grenzkompanie frankenheim|gräfenthal|harras|hasenthal|helmershausen|henneberg|kaltennordheim|kaltenwestheim|meilschnitz|meinigen|mendhausen|mäusewand|rotheul|römhild|spechtsbrunn|springen|stedtlingen|steinbach hallenberg|sülzfeld|unterweid|vacha|wenigentaft|werra bei philippsthal|zimmerau","12":"glaubitz|grenzbahnhof schöna|heidenau|leuba|lommatzsch|radebeul|rammenau|schwepnitz","13":"albrechtshain|ammelshain|bubendorf|eula|markkleeberg|meuselwitz|taucha","14":"bobenneukirchen|gassenreuth|gutenfürst|heinersgrün|johanngeorgenstadt|kemtau|kottenheide|lengenfeld|limbach oberfrohna|lugau|oberschlema|oederan|ottendorf bei mittweida|pirk|posseck|pöhla|ramoldsreuth|schönborn dreiwerden|steinpleis|wiedersberg"};
// Ortsnamen, die es mehrfach gibt; zugeordnet ist der bekannteste Ort.
const ORT_UNSICHER = ["werder", "wildau", "grabow", "taucha", "meuselwitz", "lugau"];
/** Leiter der Länderverwaltungen vor Bildung der Bezirke: [Land, [Bezirke], [[Name, von, bis]]]. Quelle: Wer war wer im MfS (Bundesarchiv). */
const LAENDER = [["Brandenburg", ["04", "05", "06"], [["Hermann Gartmann", 1950, 1951], ["Rolf Markert", 1951, 1952]]], ["Mecklenburg", ["01", "02", "03"], [["Otto Last", 1950, 1951], ["Rudolf Menzel", 1951, 1952]]], ["Sachsen", ["12", "13", "14"], [["Joseph Gutsche", 1950, 1952]]], ["Sachsen-Anhalt", ["07", "08"], [["Martin Weikert", 1950, 1952]]], ["Thüringen", ["09", "10", "11"], [["Rudolf Menzel", 1950, 1951], ["Leander Kröber", 1951, 1952]]]];
/** Kreise, die vor 1952 zu einem anderen Land gehörten als der übrige Bezirk. */
const LAND_ANDERS = { "Brandenburg": "perleberg|wittenberge|lenzen|lütkenwisch|bad wilsnack|mödlich|wootz|gandow|prenzlau|templin|strasburg|wilsickow|havelberg", "Sachsen": "hoyerswerda|weißwasser|weißkollm", "Sachsen-Anhalt": "bad liebenwerda|elsterwerda|herzberg|jessen|torgau|delitzsch|eilenburg", "Thüringen": "altenburg|schmölln|meuselwitz|benneckenstein" };
const landZu = (b, ort) => { const t = " " + glatt(ort || "") + " ", a = Object.keys(LAND_ANDERS).find(l => LAND_ANDERS[l].split("|").some(o => t.includes(" " + glatt(o) + " "))); return LAENDER.find(l => (a ? l[0] === a : l[1].includes(bezirkNr(b)))); };
const landLeiter = (w, l) => [l[0] + " (" + l[1] + "-" + l[2] + ")", (w.biografien.some(b => b.name === l[0]) ? "BIOGRAFIE " : "PERSON SUCHEN ") + l[0]];
const KREISSTELLEN = {"01":"Rostock|Bad Doberan|Greifswald|Grevesmühlen|Grimmen|Ribnitz-Damgarten|Rügen|Stralsund|Wismar|Wolgast|OD Kernkraftwerk Greifswald","02":"Schwerin|Bützow|Gadebusch|Güstrow|Hagenow|Ludwigslust|Lübz|Parchim|Perleberg|Sternberg","03":"Neubrandenburg|Altentreptow|Anklam|Demmin|Malchin|Neustrelitz|Pasewalk|Prenzlau|Röbel|Strasburg|Templin|Teterow|Ueckermünde|Waren","04":"Potsdam|Belzig|Brandenburg|Gransee|Jüterbog|Königs Wusterhausen|Kyritz|Luckenwalde|Nauen|Neuruppin|Oranienburg|Pritzwalk|Rathenow|Wittstock|Zossen","05":"Frankfurt (Oder)|Angermünde|Beeskow|Bernau|Eberswalde|Eisenhüttenstadt|Bad Freienwalde|Fürstenwalde|Seelow|Strausberg|Schwedt","06":"Cottbus|Calau|Finsterwalde|Forst|Guben|Herzberg|Hoyerswerda|Jessen|Bad Liebenwerda|Luckau|Lübben|Senftenberg|Spremberg|Weißwasser|OD Schwarze Pumpe","07":"Magdeburg|Burg|Gardelegen|Genthin|Halberstadt|Haldensleben|Havelberg||Klötze|Oschersleben|Osterburg|Salzwedel|Schönebeck|Staßfurt|Stendal||Wanzleben|Wernigerode|Wolmirstedt|Zerbst","08":"Halle|Artern|Aschersleben|Bernburg|Bitterfeld|Dessau|Eisleben|Gräfenhainichen|Hettstedt|Hohenmölsen|Köthen|Merseburg|Naumburg|Nebra|Quedlinburg|Querfurt|Roßlau|Sangerhausen|Weißenfels|Wittenberg|Zeitz|OD Buna|OD Leuna|Halle-Neustadt|Saalkreis|OD Chemiekombinat Bitterfeld","09":"Erfurt|Apolda|Arnstadt|Eisenach|Gotha|Heiligenstadt|Langensalza|Mühlhausen|Nordhausen|Sömmerda|Sondershausen|Weimar|Worbis","10":"Gera|Eisenberg|Greiz|Jena|Lobenstein|Pößneck|Rudolstadt|Saalfeld|Schleiz|Stadtroda|Zeulenroda|OD Carl Zeiss Jena","11":"Suhl|Hildburghausen|Ilmenau|Meiningen|Neuhaus|Bad Salzungen|Schmalkalden|Sonneberg","12":"Dresden-Stadt|Dresden-Land|Bautzen|Bischofswerda|Dippoldiswalde|Freital|Großenhain|Görlitz|Kamenz|Löbau|Meißen|Niesky|Pirna|Riesa|Sebnitz|Zittau||OD TU Dresden","13":"Leipzig-Stadt|Leipzig-Land|Altenburg|Borna|Delitzsch|Döbeln|Eilenburg|Geithain|Grimma|Oschatz|Schmölln|Torgau|Wurzen","14":"Karl-Marx-Stadt/Stadt|Karl-Marx-Stadt/Land|Annaberg|Aue|Auerbach|Brand-Erbisdorf|Flöha|Freiberg|Glauchau|Hainichen|Hohenstein-Ernstthal|Klingenthal|Marienberg|Oelsnitz|Plauen|Reichenbach|Schwarzenberg|Rochlitz|Stollberg|Werdau|Zschopau|Zwickau","15":"Berlin-Friedrichshain|Berlin-Köpenick|Berlin-Lichtenberg|Berlin-Mitte|Berlin-Pankow|Berlin-Prenzlauer Berg|Berlin-Treptow|Berlin-Weißensee|Berlin-Marzahn|Berlin-Hohenschönhausen|Berlin-Hellersdorf"};
/* Geschichte der Einheiten: Nummer -> [gebildet, woraus, Personalstärke am Jahresende (1989: Herbst), Leitung].
   Quellen: MfS-Handbuch, Wiedmann, Die Diensteinheiten des MfS 1950-1989; Gieseke, Die hauptamtlichen Mitarbeiter, Statistischer Anhang. */
const WERDEN = {"999911":[1971,"Büro der Leitung","1971:8 1980:17 1989:7",""],"9902":[1953,"Abteilung II (Spionage) und Abteilung IV","1954:156 1960:164 1970:216 1980:906 1989:1433","Josef Kiefel 1953-1960|Werner Grünert 1961-1976|Günter Kratsch 1976-1989"],"9951":[1950,"","1954:128 1960:119 1970:146 1980:246 1989:516","Otto Lorenz 1950-1954|Willi Schläwicke 1954-1957|Karl Heine 1957-1965|Rudi Strobel 1965-1989"],"9909":[1953,"Abteilung IX","1954:64 1960:121 1970:264 1980:419 1989:486","Alfred Scholz 1953-1956|Kurt Richter 1956-1964|Walter Heinitz 1964-1973|Rolf Fister 1973-1989"],"9910":[1956,"","1956:9 1960:10 1970:21 1980:32 1989:46","Willi Damm 1956-1989"],"9914":[1952,"Wachmannschaften der Abteilung IX","1954:110 1960:112 1970:159 1980:220 1989:255","Paul Rumpelt 1952-1958|Hans Bialas 1958-1962|Siegfried Rataizick 1962-1989"],"9926":[1960,"Abteilung O","1960:71 1970:144 1980:346 1989:435","Günter Schmidt 1960-1963|Gerhard Böhme 1963-1980|Olaf Leben 1981-1989"],"9560":[1960,"","1961:8 1970:34 1980:48 1989:692","Alfred Scholz 1960-1975|Otto Geisler 1980-1987|Erich Rümmler 1987-1989"],"18":[1951,"","1963:4617 1970:7924 1980:10082 1989:11426","Heinz Engelbrecht 1951-1955|Werner Barth 1954-1958|Günter Wolf 1959-1962|Heinz Gronau 1962-1972|Bernhard Elsner 1972-1987|Manfred Döring 1987-1989"],"9978":[1950,"Teile der Abteilung Intendantur","1954:21 1960:24 1970:61 1980:160 1989:178","Willi Schläwicke 1950-1953|Richard Brode 1953-1973|Werner Hennig 1973-1989"],"9955":[1956,"Abteilung Allgemeines","1956:79 1960:196 1970:332 1980:770 1989:326","Richard Bein 1956-1958|Erich Bär 1958-1959|Gerhard Krozewski 1959-1960|Egon Ludwig 1960-1989"],"9949":[1953,"","",""],"9940":[1953,"Hauptabteilung Personal","1954:68 1960:124 1970:318 1980:1297 1989:1047","Erich Wichert 1953-1957|Robert Mühlpforte 1957-1972|Walter Otto 1972-1982|Günter Möller 1982-1989"],"17":[1951,"","1954:132 1960:202 1970:352 1980:642 1989:726","Willy Pösel 1959-1986|Willi Opitz 1986-1989"],"9977":[1974,"Abteilung Medizinischer Dienst","1974:364 1980:971 1989:1143","Günter Kempe 1974-1985|Klaus-Wolfgang Klein 1986-1989"],"9943":[1951,"Abteilung Personenschutz","1954:379 1960:975 1970:1770 1980:3087 1989:3783","Franz Gold 1951-1973|Günter Wolf 1974-1989"],"9953":[1965,"Zentrale Informationsgruppe","1965:13 1970:58 1980:155 1985:326 1989:421","Werner Irmler 1965-1989"],"9912":[1951,"Abteilung Erfassung und Statistik","1954:46 1960:91 1970:175 1980:280 1989:345","Paul Karoos 1951-1964|Reinhold Knoppe 1964-1968|Roland Leipold 1968-1980|Heinz Roth 1980-1989"],"9913":[1972,"Arbeitsgruppe XIII","1972:223 1980:396 1989:448","Kurt Opitz 1972-1976|Gunnar Hartling 1976-1989"],"9944":[1969,"Referat 5 im Büro der Leitung","1969:5 1970:11 1980:12 1989:12","Hans-Georg Filin 1969-1981|Udo Lemme 1981-1989"],"9818":[1964,"HA III (nur umbenannt)","1964:203 1970:270 1980:558 1989:645","Rudi Mittig 1964-1974|Alfred Kleine 1974-1989"],"9819":[1964,"HA XIII (nur umbenannt)","1964:70 1970:86 1980:164 1989:252","Rudolf Swatek 1964-1966|Werner Ullrich 1966-1979|Helmut Griebner 1979-1982|Edgar Braun 1982-1989"],"9820":[1964,"HA V (nur umbenannt)","1964:167 1970:218 1980:353 1989:458","Paul Kienberg 1964-1989"],"9827":[1983,"HA XVIII, Abteilung 7 (Außenhandel)","1983:4 1989:119","Wolfram Meinel 1983-1989|Karl-Heinz Herbrich 1989"],"9863":[1964,"Referat E der HA V und Teile der operativen Technik","1964:3 1970:25 1980:5 1989:6","Helmut Reinhardt 1964-1979|Hermann Petrich 1980-1989"],"9880":[1974,"","1974:2310 1980:3153 1989:3288","Richard Brode 1974-1977|Günter Müller 1977-1988|Manfred Weihmann 1989"],"9854":[1968,"Arbeitsgruppe Sicherung von Staatsgeheimnissen","1968:7 1970:15 1980:35 1989:57","Kurt Richter 1968-1975|Werner Schröder 1975-1989"],"9850":[1970,"Teile des Operativstabs beim 1. Stellvertreter des Ministers","1971:17 1980:63 1989:65","Gerhard Grünberg 1970-1985|Manfred Sommer 1985-1989"],"9701":[1951,"Abteilung I (Information)","1954:565 1960:653 1970:1441 1980:2285 1989:2321","Heinz Gronau 1951-1953|Ottomar Pech 1953-1955|Karl Kleinjung 1955-1981|Manfred Dietze 1981-1989"],"9706":[1970,"HA Passkontrolle und Fahndung, AG Sicherung des Reiseverkehrs, Zollabwehr der HA VII","1970:1299 1980:2176 1989:2024","Heinz Fiedler 1970-1989"],"9707":[1959,"Abteilung VII","1960:58 1970:113 1980:262 1989:357","Erich Jamin 1959-1965|Erich Kistowski 1965-1970|Jochen Büchner 1970-1989"],"9708":[1958,"Abteilung VIII","1958:163 1960:197 1970:581 1980:1096 1989:1619","Albert Schubert 1958-1984|Karli Coburger 1984-1989"],"9717":[1972,"Einsatzstäbe für Passierscheine und Besuche seit 1964","1972:126 1980:290 1989:322","Horst Janßen 1972-1989"],"9722":[1989,"Abteilung XXII und Abteilung XXIII","1980:139 1988:871 1989:878","Horst Franz 1989"],"9729":[1975,"","1976:20 1980:96 1989:187","Willy Woythe 1975-1983|Gerhard Niebling 1983-1989"],"9403":[1983,"Abteilung III (Funkaufklärung) und Abteilung F (Funkabwehr)","1983:2979 1989:2353","Horst Männchen 1983-1989"],"9411":[1950,"","1954:24 1960:89 1970:159 1980:460 1989:492","Erich Schürrmann 1950-1974|Wolfgang Birke 1974-1989"],"9464":[1972,"Abteilung Waffen und Geräte","1972:58 1980:141 1989:175","Heinz Michael 1972-1975|Kurt Voigt 1975-1988|Erich Schwager 1988-1989"],"9465":[1960,"Abteilung Nachrichtenverbindungen und Waffen","1960:67 1970:359 1980:928 1989:1520","Karl-Friedrich Köpke 1960-1964|Karl Zukunft 1964-1989"],"9430":[1960,"Arbeitsgruppe Operativ-technischer Sektor","1963:22 1970:449 1980:817 1989:1086","Herbert Hentschke 1960-1970|Günter Schmidt 1970-1989"],"9615":[1951,"Außenpolitischer Nachrichtendienst, getarnt als Wirtschaftsinstitut","1958:481 1960:518 1970:985 1980:2159 1989:3829",""],"994100":[1953,"Bezirksparteiorganisation","1954:25 1960:38 1970:61 1980:99 1989:157","Isolde Sobeck 1952-1953|Hermann Steudner 1953-1956|Alfred Schönherr 1956-1957|Gerhard Heidenreich 1957-1979|Horst Felber 1979-1989"],"01":[1952,"einer Länderverwaltung","1954:536 1960:818 1970:1930 1980:3072 1989:3827",""],"02":[1952,"einer Länderverwaltung","1954:441 1960:600 1970:1074 1980:1709 1989:2268",""],"03":[1952,"einer Länderverwaltung","1954:446 1960:571 1970:894 1980:1620 1989:1926",""],"04":[1952,"einer Länderverwaltung","1954:635 1960:714 1970:1708 1980:2753 1989:3926",""],"05":[1952,"einer Länderverwaltung","1954:391 1960:522 1970:1065 1980:1943 1989:2362",""],"06":[1952,"einer Länderverwaltung","1954:490 1960:713 1970:1030 1980:1764 1989:2286",""],"07":[1952,"einer Länderverwaltung","1954:749 1960:971 1970:2131 1980:3060 1989:3684",""],"08":[1952,"einer Länderverwaltung","1954:861 1960:1063 1970:1487 1980:2340 1989:3152",""],"09":[1952,"einer Länderverwaltung","1954:698 1960:846 1970:1414 1980:2367 1989:2988",""],"10":[1952,"einer Länderverwaltung","1954:467 1960:600 1970:1253 1980:1953 1989:2383",""],"11":[1952,"einer Länderverwaltung","1954:390 1960:497 1970:751 1980:1319 1989:1739",""],"12":[1952,"einer Länderverwaltung","1954:869 1960:1071 1970:1742 1980:2611 1989:3591",""],"13":[1952,"einer Länderverwaltung","1954:660 1960:885 1970:1231 1980:1828 1989:2440",""],"14":[1952,"einer Länderverwaltung","1954:846 1960:1067 1970:1884 1980:2811 1989:3821",""],"15":[1950,"","1954:558 1960:684 1970:972 1980:1646 1989:2775",""]};
const kundeZu = nummer => { const nr = String(nummer).replace(/\D/g, ""), k = Object.keys(WERDEN).filter(x => nr.startsWith(x)).sort((a, b) => b.length - a.length)[0]; return k ? { nr: k, ab: WERDEN[k][0], aus: WERDEN[k][1], zahlen: WERDEN[k][2].split(" ").filter(Boolean).map(z => z.split(":").map(Number)), leiter: WERDEN[k][3].split("|").filter(Boolean) } : null; };
const ENDE_1990 = { "9706": "MfS aufgelöst. Zahlreiche Passkontrolleure wurden zunächst von den Grenztruppen übernommen. Am Übergang Schönberg standen 1991 noch 13 von 38 im Dienst, nun beim Bundesgrenzschutz (die andere 14/1991).", "9615": "MfS aufgelöst. Die Auslandsaufklärung führte ihre Auflösung bis Juni selbst durch.", "9701": "Militärabwehr im Januar aufgelöst." };
const endeText = nr => ENDE_1990[(kundeZu(nr) || {}).nr] || "MfS aufgelöst, bis Ende März nahezu alle Mitarbeiter entlassen.";
const SCHULEN = { "9708": "Schule der HA VIII (1954 bis 1989): Beobachtung und Ermittlung", "9706": "Schule der HA VI: Passkontrolle", "9615": "Schule der HV A in Belzig, ab 1986 in Gosen: Auslandsaufklärung", "9403": "Schule der HA III: Funkausbildung", "9943": "Schule der HA PS: Personenschutz", "9902": "Schule der HA II/20: Sicherung von Botschaften" };
/* Abteilungen: bei den Bezirksverwaltungen Ziffer 3 und 4 der Nummer, bei der HV A Ziffer 5 und 6. Selbst ermittelt, nicht amtlich:
   Rund 600 Leiter aus den Bänden des Bundesarchivs (Regionalbände; Organisationsstruktur 1989) stehen in der Liste unter diesen Nummern. */
const ABT_BV = {"01":"Referat AWK (Wehrkommandos)","02":"Abt. II (Spionageabwehr)","03":"Abt. III (Funkaufklärung)","06":"Abt. VI (Passkontrolle, Tourismus)","07":"Abt. VII (Volkspolizei, Innenministerium)","08":"Abt. VIII (Beobachtung, Ermittlung)","09":"Abt. IX (Untersuchung)","11":"Abt. XI (Chiffrierwesen)","12":"Abt. XII (Speicher, Archiv)","14":"Abt. XIV (Haftanstalt)","15":"Abt. XV (Auslandsaufklärung)","18":"Abt. XVIII (Volkswirtschaft)","19":"Abt. XIX (Verkehr, Post)","20":"Abt. XX (Staat, Kirche, Kultur)","22":"AG XXII (Terrorabwehr)","26":"Abt. 26 (Abhören)","29":"BKG (Ausreise, Flucht)","30":"Abt. OT (Operative Technik)","31":"Referat Grenzsicherung","40":"Abt. KuSch (Kader und Schulung)","41":"SED-Parteiorganisation","43":"Referat PS (Personenschutz)","51":"Abt. M (Postkontrolle)","53":"AKG (Auswertung, Kontrolle)","54":"AG Geheimnisschutz","55":"BdL (Büro der Leitung)","60":"AGL (Arbeitsgruppe des Leiters)","64":"Referat BCD (Bewaffnung)","65":"Abt. N (Nachrichten)","69":"Wach- und Sicherungseinheit","77":"Abt. Medizinischer Dienst","78":"Abt. Finanzen","80":"Abt. RD (Rückwärtige Dienste)","99":"Leitung und direkt Unterstellte"};
const ABT_HVA = {"01":"Leitung","02":"Leitung des Sektors Wissenschaft und Technik","03":"Stab","04":"SED-Parteiorganisation","05":"Rückwärtige Dienste","06":"Abt. A I (Staatsapparat der Bundesrepublik)","07":"Abt. A II (Parteien und Organisationen der Bundesrepublik)","08":"Abt. A III (Botschaften, Entwicklungsländer)","09":"Abt. A IV (Militär der Bundesrepublik)","10":"Abt. A V (Auswertung Wissenschaft, Technik)","11":"Abt. A VI (Reiseverkehr, Übersiedlung)","12":"Abt. A VII (Auswertung)","13":"Abt. A VIII (Technik und Funk)","14":"Abt. A IX (Gegenspionage)","15":"Abt. A X (Aktive Maßnahmen)","16":"Abt. A XI (Nordamerika)","17":"Abt. A XII (NATO, EG)","18":"Abt. A XIII (Grundlagenforschung)","19":"Abt. A XIV (Elektronik)","20":"Abt. A XV (Wehrtechnik)","21":"Abt. A XX (Datenverarbeitung)","22":"Schule der HV A","25":"Abt. A XVIII (Infrastruktur, Sabotage)","26":"Abt. A XVII (Grenzschleusungen)","27":"Abt. A XVI (Legale Beziehungen)","30":"AG XV/BV (Anleitung der Bezirke)","31":"Abt. A XIX (Schulung und Betreuung)","33":"AG Sicherheit"};
/** Bände des Bundesarchivs, frei lesbar. */
const PDF = "https://www.bundesarchiv.de/assets/bundesarchiv/de/Publikationen/";
const GRUNDBAENDE = [["ALLE EINHEITEN 1950-1989","MfS-HB_27_Wiedmann_Diachrone-1950-1989_barrierefrei.pdf"],["AUFBAU 1989 MIT LEITERN","MfS-HB_01_Organisationsstruktur-1989_Auflage_03_barrierearm.pdf"],["WER WAR WER IM MFS","MfS-HB_09_Wer-war-wer_Auflage-03_barrierefrei.pdf"],["HAUPTAMTLICHE MITARBEITER","MfS-HB_02_Gieseke_Hauptamtliche_barrierearm.pdf"],["DOKTORARBEITEN IN POTSDAM","Reihe_A_02_1994_Foerster_Dissertationen_JHS_barrierefrei.pdf"],["ABSCHLUSSARBEITEN IN POTSDAM","Reihe_A_01_1998_Foerster_Bibliographie_barrierearm.pdf"],["OBJEKTDIENSTSTELLEN","HB_buthmann_objektdienststellen.pdf"],["BEZIRK NEUBRANDENBURG 1989","MfS-HB_29_Organisationsstruktur-NB-1989_barrierefrei.pdf"]];
// Online-Findbücher des Bundesarchivs (Aktenverzeichnisse) je Diensteinheit. Ohne Eintrag ist keines bekannt.
const FINDBUCH_ADRESSE = "https://www.argus.bstu.bundesarchiv.de/BStU_MfS_";
const FINDBUCH = {"9926":"Abt-26","9951":"Abt-M_19-01|Abt-M_19-02|Abt-M_19-03","9912":"Abt-XII","9910":"Abt-XIV_Grundsatz|Abt-X_SG|Abt-X_Teil2","1554":"BV-Berlin_AGG","1509":"BV-Berlin_Abt-IX","1565":"BV-Berlin_Abt-N","1529":"BV-Berlin_BKG","0615":"BV-Cottbus_Abt-XV","060047":"BV-Cottbus_KD-Jessen","1299":"BV-Dresden_1Stv-d-Leiter|BV-Dresden_Stv-Op","1222":"BV-Dresden_AG-XXII","1251":"BV-Dresden_Abt-M","1211":"BV-Dresden_Abt-XI","1214":"BV-Dresden_Abt-XIV","1229":"BV-Dresden_BKG","120051":"BV-Dresden_KD-Niesky","1264":"BV-Dresden_SR-BCD","1243":"BV-Dresden_SR-PS","0919":"BV-Erfurt_Abt-XIX","0918":"BV-Erfurt_Abt-XVIII","0929":"BV-Erfurt_BKG","0955":"BV-Erfurt_BdL-Teil-1|BV-Erfurt_BdL-Teil-2","090041":"BV-Erfurt_KD-Apolda","090043":"BV-Erfurt_KD-Eisenach|BV-Erfurt_KD-Eisenach-Teil2","090045":"BV-Erfurt_KD-Heiligenstadt","090047":"BV-Erfurt_KD-Muehlhausen","0969":"BV-Erfurt_WSE","0503":"BV-FrankfurtOder_Abt-III","0551":"BV-FrankfurtOder_Abt-M","0506":"BV-FrankfurtOder_Abt-VI","0508":"BV-FrankfurtOder_Abt-VIII","0514":"BV-FrankfurtOder_Abt-XIV","1022":"BV-Gera_AG-XXII_Personenakten|BV-Gera_AG-XXII_Sachakten","1054":"BV-Gera_AGG","1060":"BV-Gera_AGL","1078":"BV-Gera_Abt-Finanzen","1003":"BV-Gera_Abt-III","1030":"BV-Gera_Abt-OT","1019":"BV-Gera_Abt-XIX","1015":"BV-Gera_Abt-XV","1029":"BV-Gera_BKG","100044":"BV-Gera_KD-Lobenstein","100048":"BV-Gera_KD-Schleiz","1064":"BV-Gera_SR-BCD","1043":"BV-Gera_SR-PS","1069":"BV-Gera_WSE","0899":"BV-Halle_1Stv-d-Leiter|BV-Halle_Leiter|BV-Halle_Stv-OT-S","0822":"BV-Halle_AG-XXII","0860":"BV-Halle_AGL","0803":"BV-Halle_Abt-III","0806":"BV-Halle_Abt-VI","0811":"BV-Halle_Abt-XI","0829":"BV-Halle_BKG-Teil-1|BV-Halle_BKG-Teil-2","080041":"BV-Halle_KD-Artern","080042":"BV-Halle_KD-Aschersleben","080044":"BV-Halle_KD-Bitterfeld","080045":"BV-Halle_KD-Dessau","080047":"BV-Halle_KD-Graefenhainichen","080040":"BV-Halle_KD-Halle","080063":"BV-Halle_KD-Halle-Neustadt","080048":"BV-Halle_KD-Hettstedt","080049":"BV-Halle_KD-Hohenmoelsen","080051":"BV-Halle_KD-Merseburg","080052":"BV-Halle_KD-Naumburg","080054":"BV-Halle_KD-Quedlinburg","080055":"BV-Halle_KD-Querfurt","080064":"BV-Halle_KD-Saalkreis","080058":"BV-Halle_KD-Weissenfels","080059":"BV-Halle_KD-Wittenberg","080060":"BV-Halle_KD-Zeitz","080061":"BV-Halle_OD-Buna","080062":"BV-Halle_OD-Leuna","0843":"BV-Halle_SR-PS","140042":"BV-KMS_KD-Annaberg","140043":"BV-KMS_KD-Aue","140044":"BV-KMS_KD-Auerbach","140045":"BV-KMS_KD-Brand-Erbisdorf","140046":"BV-KMS_KD-Floeha","140047":"BV-KMS_KD-Freiberg","140049":"BV-KMS_KD-Hainichen","140050":"BV-KMS_KD-Hohenstein-E","140041":"BV-KMS_KD-KMS-Land","140040":"BV-KMS_KD-KMS-Stadt","140051":"BV-KMS_KD-Klingenthal","140053":"BV-KMS_KD-Oelsnitz","140055":"BV-KMS_KD-Reichenbach","140058":"BV-KMS_KD-Stollberg","1354":"BV-Leipzig_AGG","1353":"BV-Leipzig_AKG_Teil-1|BV-Leipzig_AKG_Teil-2|BV-Leipzig_AKG_Teil-3|BV-Leipzig_AKG_Teil-4|BV-Leipzig_AKG_Teil-5","1326":"BV-Leipzig_Abt-26","1303":"BV-Leipzig_Abt-III","1340":"BV-Leipzig_Abt-KuSch","1306":"BV-Leipzig_Abt-VI","1312":"BV-Leipzig_Abt-XII","1318":"BV-Leipzig_Abt-XVIII","1329":"BV-Leipzig_BKG","130042":"BV-Leipzig_KD-Altenburg","130040":"BV-Leipzig_KD-Leipzig-Stadt_Teil-1|BV-Leipzig_KD-Leipzig-Stadt_Teil-2|BV-Leipzig_KD-Leipzig-Stadt_Teil-3|BV-Leipzig_KD-Leipzig-Stadt_Teil-4|BV-Leipzig_KD-Leipzig-Stadt_Teil-5|BV-Leipzig_KD-Leipzig-Stadt_Teil-6","130051":"BV-Leipzig_KD-Torgau","130052":"BV-Leipzig_KD-Wurzen","1399":"BV-Leipzig_Leiter|BV-Leipzig_Leiter_Teil-2|BV-Leipzig_Leiter_Teil-3","1377":"BV-Leipzig_MD","1343":"BV-Leipzig_SR-PS","0722":"BV-Magdeburg_AG-XXII","0715":"BV-Magdeburg_Abt-XV","0720":"BV-Magdeburg_Abt-XX|BV-Magdeburg_Abt-XX_Teil-2|BV-Magdeburg_Abt-XX_Teil-3|BV-Magdeburg_Abt-XX_Teil-5","070041":"BV-Magdeburg_KD-Burg","070042":"BV-Magdeburg_KD-Gardelegen","070051":"BV-Magdeburg_KD-Salzwedel","070053":"BV-Magdeburg_KD-Stassfurt","070057":"BV-Magdeburg_KD-Wernigerode","0799":"BV-Magdeburg_Leiter|BV-Magdeburg_Stv-Operativ","0355":"BV-Neubrandenburg_BdL","0322":"BV-Neubrdbg_AG-XXII","0360":"BV-Neubrdbg_AGL","0353":"BV-Neubrdbg_AKG","0378":"BV-Neubrdbg_Abt-Finanzen","0302":"BV-Neubrdbg_Abt-II","0303":"BV-Neubrdbg_Abt-III","0309":"BV-Neubrdbg_Abt-IX","0340":"BV-Neubrdbg_Abt-KuSch","0365":"BV-Neubrdbg_Abt-N","0380":"BV-Neubrdbg_Abt-RD","0306":"BV-Neubrdbg_Abt-VI","0307":"BV-Neubrdbg_Abt-VII","0308":"BV-Neubrdbg_Abt-VIII","0311":"BV-Neubrdbg_Abt-XI","0312":"BV-Neubrdbg_Abt-XII","0314":"BV-Neubrdbg_Abt-XIV","0315":"BV-Neubrdbg_Abt-XV","0318":"BV-Neubrdbg_Abt-XVIII","0329":"BV-Neubrdbg_BKG","030042":"BV-Neubrdbg_KD-Anklam","030043":"BV-Neubrdbg_KD-Demmin","030044":"BV-Neubrdbg_KD-Malchin","030040":"BV-Neubrdbg_KD-Neubrdbg","030045":"BV-Neubrdbg_KD-Neustrelitz","030046":"BV-Neubrdbg_KD-Pasewalk","030047":"BV-Neubrdbg_KD-Prenzlau","030048":"BV-Neubrdbg_KD-Roebel","030049":"BV-Neubrdbg_KD-Strasburg","030050":"BV-Neubrdbg_KD-Templin","030051":"BV-Neubrdbg_KD-Teterow","030052":"BV-Neubrdbg_KD-Ueckermuende","030053":"BV-Neubrdbg_KD-Waren","0399":"BV-Neubrdbg_Lt-BV|BV-Neubrdbg_Stv-Op","0364":"BV-Neubrdbg_SR-BCD","0343":"BV-Neubrdbg_SR-PS","0369":"BV-Neubrdbg_WSE","0426":"BV-Potsdam_Abt-26","0430":"BV-Potsdam_Abt-OT","0408":"BV-Potsdam_Abt-VIII","040054":"BV-Potsdam_KD-Zossen","0160":"BV-Rostock_AGL","0178":"BV-Rostock_Abt-Finanzen","0102":"BV-Rostock_Abt-II","0151":"BV-Rostock_Abt-M","0165":"BV-Rostock_Abt-N","0130":"BV-Rostock_Abt-OT","0180":"BV-Rostock_Abt-RD","0106":"BV-Rostock_Abt-VI","0107":"BV-Rostock_Abt-VII","0108":"BV-Rostock_Abt-VIII","0111":"BV-Rostock_Abt-XI","0119":"BV-Rostock_Abt-XIX","0115":"BV-Rostock_Abt-XV","0118":"BV-Rostock_Abt-XVIII","0120":"BV-Rostock_Abt-XX","0129":"BV-Rostock_BKG","010041":"BV-Rostock_KD-Bad-Doberan","010042":"BV-Rostock_KD-Greifswald","010043":"BV-Rostock_KD-Grevesmuehlen","010044":"BV-Rostock_KD-Grimmen","010045":"BV-Rostock_KD-Ribnitz-Damgarten","010040":"BV-Rostock_KD-Rostock","010046":"BV-Rostock_KD-Ruegen","010047":"BV-Rostock_KD-Stralsund","010048":"BV-Rostock_KD-Wismar","010049":"BV-Rostock_KD-Wolgast","0199":"BV-Rostock_Leiter|BV-Rostock_Stv-OT-S|BV-Rostock_Stv-Op","0177":"BV-Rostock_MD","0164":"BV-Rostock_SR-BCD","0143":"BV-Rostock_SR-PS","0169":"BV-Rostock_WSE","0253":"BV-Schwerin_AKG","0226":"BV-Schwerin_Abt-26","0280":"BV-Schwerin_Abt-RD","0206":"BV-Schwerin_Abt-VI","0207":"BV-Schwerin_Abt-VII","0208":"BV-Schwerin_Abt-VIII","0219":"BV-Schwerin_Abt-XIX","0218":"BV-Schwerin_Abt-XVIII","0299":"BV-Schwerin_Leiter|BV-Schwerin_Stv-Op","1122":"BV-Suhl_AG-XXII","1154":"BV-Suhl_AGG","1126":"BV-Suhl_Abt-26","1177":"BV-Suhl_Abt-MD","1180":"BV-Suhl_Abt-RD","1106":"BV-Suhl_Abt-VI","1111":"BV-Suhl_Abt-XI","1112":"BV-Suhl_Abt-XII","110044":"BV-Suhl_KD-Neuhaus","1199":"BV-Suhl_Leiter-BV","1143":"BV-Suhl_SR-PS","9902":"HA-II-11|HA-II-18|HA-II_Ton","9701":"HA-I_Ton","9943":"HA-PS_Ton","9707":"HA-VII-7|HA-VII_3|HA-VII_8|HA-VII_AKG|HA-VII_Ton","9722":"HA-XXII-10|HA-XXII-11|HA-XXII_Foto","9940":"WR_Ton","9953":"ZAIG-Dienstkonferenzen|ZAIG-tph-Heft"};
const findbuecher = nr => (FINDBUCH[nr] || FINDBUCH[String(nr).slice(0, 4)] || "").split("|").filter(Boolean).map((v, i, a) =>
  ["FINDBUCH IM BUNDESARCHIV" + (a.length > 1 ? ", TEIL " + (i + 1) : ""), FINDBUCH_ADRESSE + v + "/index.htm"]);
// Bände, in denen Personen der Liste genannt werden (Funde mit dem Vermerk „Fachliteratur“): Titel wie im Fund -> Datei.
const LITERATUR = {"Findbuch zu den Sekretariaten Schwanitz, Neiber und Mittig":"AWR_10_Sekretariate_Inhalt.pdf","Selvage/Süß, KSZE-Prozess, Tabellenanhang":"AuD_54_Selvage_Suess_KSZE-Prozess_Tabellenanhang.pdf","Engelmann/Vollnhals (Hg.), Justiz im Dienste der Parteiherrschaft":"184_Engelmann_Justiz_A2_barrierefrei.pdf","Vollnhals (Hg.), Die Kirchenpolitik von SED und Staatssicherheit":"AuD_122_Vollnhals_Kirchenpolitik_barrierefrei.pdf","Suckut/Süß (Hg.), Staatspartei und Staatssicherheit":"AuD_131_Suckut_Staatspartei_barrierefrei.pdf","Buthmann, Kadersicherung im Kombinat VEB Carl Zeiss Jena":"AuD_153_Buthmann_Kadersicherung_barrierefrei.pdf","Süß, Politisch mißbraucht?":"AuD_173_Suess_Politischmissbraucht_A2_barrierefrei.pdf","Süß, Staatssicherheit am Ende":"AuD_181_Suess_Staatssicherheit_am_Ende_A2_barrierefrei.pdf","Vollnhals, Der Fall Havemann":"AuD_215_Vollnhals_FallHavemann_A2_barrierefrei.pdf","Löhn, Unsere Nerven lagen allmählich blank":"BFi13_Loehn_Nerven.pdf","Vollnhals, Die kirchenpolitische Abteilung des MfS":"BFi16_Vollnhals_Kirchenpolitische-Abteilung.pdf","Niemann/Süß, Gegen das Volk kann nichts mehr entschieden werden":"BFi_12_Niemann_Suess_Gegen-das-Volk_Auflage-02_barrierefrei.pdf","Selvage/Nehring, Die AIDS-Verschwörung":"BFi_33_Selvage_Nehring_AIDS_Auflage-02.pdf","Nehring, Kleine Brüder des großen Bruders":"BFi_42_Nehring_Kleine-Brueder_barrierefrei.pdf","Reichardt, Bibelschmuggel":"BFi_43_Reichardt_Bibelschmuggel_barrierefrei.pdf","Bericht zur Aktenvernichtung":"EV_Aktenvernichtung.pdf","Joestel, Strafrechtliche Verfolgung politischer Gegner 1988":"E_joestel_verfolgung.pdf","Labrenz-Weiß, Die Hauptabteilung II":"HB_Labrenz-Weiss_HA-II.pdf","Beleites, Abteilung XIV: Haftvollzug":"HB_beleites_abt-XIV.pdf","Eisenfeld, Die Zentrale Koordinierungsgruppe":"HB_eisenfeld_zkg_.pdf","Schmole, Hauptabteilung VIII":"HB_schmole_HA-VIII.pdf","Tantzscher, Hauptabteilung VI":"HB_tantzscher_HA-VI.pdf","Wolf, Hauptabteilung I":"HB_wolf_HA-I.pdf","Regionalband Dresden":"SIDR_02_Dresden_barrierefrei.pdf","Gieseke, Die hauptamtlichen Mitarbeiter":"MfS-HB_02_Gieseke_Hauptamtliche_barrierearm.pdf","Förster, Die Juristische Hochschule des MfS":"MfS-HB_05_JHS_Inhalt_Faksimilierter_Nachdruck_2023.pdf","Schumann, Die Parteiorganisation der SED im MfS":"MfS-HB_08_Schumann_Parteiorganisation_Auflage_03_barrierefrei.pdf","Die Arbeitsgruppe Bereich Kommerzielle Koordinierung":"MfS-HB_12_AG-BKK_barrierefrei.pdf","Labrenz-Weiß, Abteilung M":"MfS-HB_16_Abteilung_M_Inhalt_Internet_barrierefrei_2023.pdf","Engelmann/Joestel, Die Zentrale Auswertungs- und Informationsgruppe":"MfS-HB_22_Engelmann-Joestel_ZAIG_barrierefrei.pdf","Süß, Das MfS im letzten Jahrzehnt der DDR":"MfS-HB_23_Suess_Jahrzehnt_barrierearm.pdf","Schmidt, Hauptabteilung III":"MfS-HB_24_Schmidt_HA-III_Auflage-04_barrierearm.pdf","Wiedmann, Die Diensteinheiten des MfS 1950 bis 1989":"MfS-HB_27_Wiedmann_Diachrone-1950-1989_barrierefrei.pdf","Engelmann/Joestel, Hauptabteilung IX":"MfS-HB_28_Engelmann-Joestel_HA-IX_barrierefrei.pdf","Die DDR im Blick, Berichte der ZAIG 1989":"ZAIG_1989_Auswahledition_Auflage-06_barrierearm_reduziert.pdf","Haendcke-Hoppe-Arndt, Die Hauptabteilung XVIII":"mfs-hb_06_haendcke-hoppe-arndt_ha-xviii_volkswirtschaft_barrierefrei.pdf","Schmole, Abteilung 26":"MfS-HB_Schmole_Abteilung-26_barrierefrei.pdf","Auerbach u. a., Hauptabteilung XX":"MfS-HB_Auerbach-ua_HA-XX.pdf","Wunschik, Hauptabteilung VII":"HB_wunschik_HA-VII.pdf","Wunschik, Die Hauptabteilung XXII":"HB_wunschik_HA_XXII.pdf","Buthmann, Hochtechnologien und Staatssicherheit":"Reihe_B_01_2000_Buthmann_Hochtechnologie.pdf","Müller-Enbergs, Inoffizielle Mitarbeiter, Teil 2":"AuD_145_HME_IM2_A3_barrierefrei.pdf","Böger, Die innerdeutschen Grenzübergangsstellen":"BFi_47_Boeger_GUeSt_barrierefrei_reduziert.pdf","Albrecht, Die Untersuchungshaftanstalt in Leipzig":"BFi_38_Albrecht_UHA-Leipzig.pdf","Kaschka, Leistungssport im Visier des MfS":"BFi-reg_01_Kaschka_Leistungssport_barrierefrei_reduziert.pdf","Horsch, Berichte über die Stimmung 1989":"BFi_19_Horsch_Stasi-Stimmung.pdf","Horsch, Die Auflösung im Bezirk Karl-Marx-Stadt":"BFi_35_Horsch_Aufloesung_barrierefrei.pdf","Sperrgebiete in der DDR":"BFi_34_Sperrgebiete_Auflage_04_barrierearm_reduziert.pdf","Verschluss-Sachen":"EV_Verschluss-Sachen_Auflage-02_barrierefrei_reduziert.pdf","Fuchs, Unter Nutzung der Angst":"BFi2_Fuchs_unter-Nutzung-der-Angst.pdf","Regionalband Sachsen":"SIDR_03_Sachsen_Auflage-02_Inhalt_barrierefrei_reduziert.pdf","Blick in einen Zerrspiegel":"dh_19_de_zerrspiegel_barrierefrei_reduziert.pdf"};
const BAENDE = {"9701":["HAUPTABTEILUNG I","HB_wolf_HA-I.pdf"],"9902":["HAUPTABTEILUNG II","HB_Labrenz-Weiss_HA-II.pdf"],"9403":["HAUPTABTEILUNG III","MfS-HB_24_Schmidt_HA-III_Auflage-04_barrierearm.pdf"],"9706":["HAUPTABTEILUNG VI","HB_tantzscher_HA-VI.pdf"],"9707":["HAUPTABTEILUNG VII","HB_wunschik_HA-VII.pdf"],"9708":["HAUPTABTEILUNG VIII","HB_schmole_HA-VIII.pdf"],"9909":["HAUPTABTEILUNG IX","MfS-HB_28_Engelmann-Joestel_HA-IX_barrierefrei.pdf"],"9818":["HAUPTABTEILUNG XVIII","mfs-hb_06_haendcke-hoppe-arndt_ha-xviii_volkswirtschaft_barrierefrei.pdf"],"9820":["HAUPTABTEILUNG XX","MfS-HB_Auerbach-ua_HA-XX.pdf"],"9722":["HAUPTABTEILUNG XXII","HB_wunschik_HA_XXII.pdf"],"9615":["HAUPTVERWALTUNG A","MfS-HB_25_BStU_HV-A.pdf"],"9951":["ABTEILUNG M","MfS-HB_16_Abteilung_M_Inhalt_Internet_barrierefrei_2023.pdf"],"9926":["ABTEILUNG 26","MfS-HB_Schmole_Abteilung-26_barrierefrei.pdf"],"9914":["ABTEILUNG XIV","HB_beleites_abt-XIV.pdf"],"9827":["BEREICH KOMMERZIELLE KOORDINIERUNG","MfS-HB_12_AG-BKK_barrierefrei.pdf"],"994100":["SED IM MFS","MfS-HB_08_Schumann_Parteiorganisation_Auflage_03_barrierefrei.pdf"],"9944":["RECHTSSTELLE","HB_knabe_rechtsstelle.pdf"],"9953":["ZAIG","MfS-HB_22_Engelmann-Joestel_ZAIG_barrierefrei.pdf"],"9729":["KOORDINIERUNGSGRUPPE (ZKG)","HB_eisenfeld_zkg_.pdf"],"17":["HOCHSCHULE POTSDAM","MfS-HB_05_JHS_Inhalt_Faksimilierter_Nachdruck_2023.pdf"],"01":["REGIONALBAND MECKLENBURG-VORPOMMERN","SIDR_05_M-V_barrierefrei.pdf"],"02":["REGIONALBAND MECKLENBURG-VORPOMMERN","SIDR_05_M-V_barrierefrei.pdf"],"03":["REGIONALBAND MECKLENBURG-VORPOMMERN","SIDR_05_M-V_barrierefrei.pdf"],"04":["REGIONALBAND BRANDENBURG","SIDR_06_BRB_barrierearm_reduziert.pdf"],"05":["REGIONALBAND BRANDENBURG","SIDR_06_BRB_barrierearm_reduziert.pdf"],"06":["REGIONALBAND BRANDENBURG","SIDR_06_BRB_barrierearm_reduziert.pdf"],"07":["REGIONALBAND SACHSEN-ANHALT","SIDR_01_Sachsen-Anhalt_barrierefrei.pdf"],"08":["REGIONALBAND SACHSEN-ANHALT","SIDR_01_Sachsen-Anhalt_barrierefrei.pdf"],"09":["REGIONALBAND THÜRINGEN","SIDR_04_Thueringen_barrierefrei.pdf"],"10":["REGIONALBAND THÜRINGEN","SIDR_04_Thueringen_barrierefrei.pdf"],"11":["REGIONALBAND THÜRINGEN","SIDR_04_Thueringen_barrierefrei.pdf"],"12":["REGIONALBAND SACHSEN","SIDR_03_Sachsen_Auflage-02_Inhalt_barrierefrei_reduziert.pdf"],"13":["REGIONALBAND SACHSEN","SIDR_03_Sachsen_Auflage-02_Inhalt_barrierefrei_reduziert.pdf"],"14":["REGIONALBAND SACHSEN","SIDR_03_Sachsen_Auflage-02_Inhalt_barrierefrei_reduziert.pdf"],"15":["REGIONALBAND BERLIN","SIDR_07_Berlin_barrierefrei_reduziert_korr_tri_220622.pdf"]};
/* Gedruckter Schlüssel der Diensteinheiten (die andere, Beilage zu Nr. 12/1991, S. X bis XV): Untereinheiten, die in der Liste vorkommen.
   Nummer: Bezeichnung, dahinter @Ort, wenn er feststeht. 18 38 00 aus den gedruckten Nummern 18 38 30 bis 18 38 35 erschlossen. */
const SCHLUESSEL = Object.fromEntries(("010620:PKE Selmsdorf/Herrnburg|010622:PKE Wismar|010623:PKE Rostock|010624:PKE Saßnitz/Mukran|010625:PKE Warnemünde|010626:PKE Stralsund|010627:PKE Ahlbeck|" +
  "070622:PKE Marienborn (Straße)|070623:PKE Marienborn (Eisenbahn)|070624:PKE Salzwedel|090620:PKE Wartha|090621:PKE Gerstungen|090622:PKE Ellrich|090623:PKE Erfurt (Flughafen)|090624:PKE Worbis|" +
  "110620:PKE Meiningen|110621:PKE Eisfeld|120624:PKE Görlitz|120626:PKE Bad Schandau|" +
  "011969:Abt. XIX, Abteilung Hafen|019631:Ferienheime Baabe@Baabe|019643:Ferienheim Heringsdorf@Heringsdorf|019651:Ferienheim Graal-Müritz@Graal-Müritz|019652:Ferienheim Prerow@Prerow|" +
  "119641:Erholungsheim „Artur Becker“, Oberhof@Oberhof|119663:Ferienheim „Waldfrieden“, Masserberg@Masserberg|129642:Erholungsheim „Lug ins Land“, Zinnwald@Zinnwald|129665:Ferienheim „Zeughaus“|129667:Ferienheim „Am Lugstein“, Zinnwald@Zinnwald|" +
  "139906:AG Aktionen und Einsätze|956012:AKG|956023:Arbeitsgebiet U|956024:Arbeitsgebiet R|" +
  "182500:Stab|182700:Politabteilung|182730:Orchester und Soldatenchor|182800:Technischer Dienst|183100:Kommando 1|183200:Kommando 2|183300:Kommando 3|183400:Kommando 4|183800:Pionierbataillon|" +
  "184000:Abteilung Kader|187120:Diensteinheit Kampfsport|187700:Medizinischer Dienst|187800:Finanzen|188000:Rückwärtige Dienste|189600:Ferienheim Kuhlmühle@Kuhlmühle|189900:Regimentsführung")
  .split("|").map(z => { const [nr, rest] = [z.slice(0, 6), z.slice(7).split("@")], pke = rest[0].startsWith("PKE "); return [nr, { name: pke ? "Abt. VI, Passkontrolle " + rest[0].slice(4) : rest[0], ort: pke ? rest[0].slice(4).replace(/ \(.*/, "") : rest[1] || "", pke }]; }));
/** Untereinheiten laut Schlüssel zu einer übergeordneten Nummer, nach Bezeichnung sortiert. HA VI: alle Übergänge. */
const unterZu = nr => Object.keys(SCHLUESSEL).filter(k => (nr === "9706" ? SCHLUESSEL[k].pke : k.startsWith(nr.replace(/00$/, "")) && k !== nr && !(nr === "189900")))
  .sort((a, b) => SCHLUESSEL[a].name.localeCompare(SCHLUESSEL[b].name, "de")).map(k => [SCHLUESSEL[k].name.replace("Abt. VI, Passkontrolle", "PASSKONTROLLE").toUpperCase(), "EINHEIT " + punkte(k)]);
const abteilung = nr => (nr.length !== 6 ? "" : SCHLUESSEL[nr] ? SCHLUESSEL[nr].name : /^9615/.test(nr) ? ABT_HVA[nr.slice(4)] : /^(0[1-9]|1[0-5])/.test(nr) ? ABT_BV[nr.slice(2, 4)] : "") || "";
/* Querverweise. Wer welche Einheit leitete: DOSSIERS und WISSEN.biografien. Fachabteilung im Bezirk -> dasselbe Fachgebiet in Berlin (gleiche Linie). */
const LEBEN_ZU = {"9902":["Günther Kratsch"],"9909":["Rolf Fister","Walter Heinitz"],"9914":["Siegfried Rataizick"],"9940":["Günter Möller"],"9953":["Werner Irmler"],"999911":["Hans Carlsohn"],"17":["Willi Opitz"],"9818":["Alfred Kleine"],"9820":["Paul Kienberg"],"9701":["Karl Kleinjung"],"9706":["Heinz Fiedler"],"9708":["Karli Coburger"],"9722":["Harry Dahl"],"9729":["Gerhard Niebling"],"9403":["Horst Männchen"],"9615":["Markus Wolf","Werner Großmann","Horst Jänicke","Heinz Geyer","Hans Fruck"],"9827":["Alexander Schalck-Golodkowski"],"01":["Rudolf Mittag","Alfred Kraus"],"02":["Werner Korth"],"03":["Peter Koch","Gustav Szinda"],"04":["Helmut Schickart","Siegfried Leibholz","Rudi Mittig"],"05":["Heinz Engelhardt","Herbert Stöß","Gerhard Neiber"],"06":["Horst Fitzner"],"07":["Wilfried Müller"],"08":["Heinz Schmidt"],"10":["Dieter Dangrieß","Dieter Lehmann"],"14":["Siegfried Gehlert"],"09":["Josef Schwarz","Martin Weikert"],"11":["Gerhard Lange"],"12":["Horst Böhm","Rolf Markert"],"13":["Manfred Hummitzsch"],"15":["Siegfried Hähnel","Wolfgang Schwanitz","Erich Wichert"]};
/* Vorgänge aus FAELLE, die zu einer Diensteinheit gehören. Knöpfe in beide Richtungen. */
const FALL_ZU = {"9951":["Postkontrolle"],"9926":["Telefonüberwachung"],"9827":["Kommerzielle Koordinierung","Waffenhandel über Johannisthal"],"9615":["Rosenholz-Dateien","Aktion Vulkan","RJaN","Einsätze in Afrika","Jeffrey Carney","Theresa Squillacote und Kurt Stand","Alfred Zehe"],"9403":["Jeffrey Carney","James Hall"],"9729":["Bekämpfung der Fluchthilfe","Häftlingsfreikauf"],"9818":["Tschernobyl","Kernkraftwerk Greifswald"],"010050":["Kernkraftwerk Greifswald","Manfred Haferburg"],"9909":["NS-Archiv des MfS","Agenten mit spezieller Auftragsstruktur"],"9910":["Einsätze in Afrika"],"9820":["Umwelt-Bibliothek"],"9708":["Robert Havemann"],"1009":["Matthias Domaschk"],"1014":["Matthias Domaschk"],"9464":["Waffenhandel über Johannisthal"]};
/* Findbücher des Westens (WESTAKTEN) zu Bezirken und Diensteinheiten: Suchworte für die Knöpfe. */
const WEST_BEZIRKE = ["Erfurt", "Gera", "Halle", "Magdeburg", "Rostock", "Suhl"];
const WEST_ZU = { "9615": "HV A", "9902": "Hauptabteilung II", "9706": "Hauptabteilung VI", "9827": "Kommerzielle Koordinierung" };
const LINIE = {"02":"9902","03":"9403","06":"9706","07":"9707","08":"9708","09":"9909","11":"9411","12":"9912","14":"9914","15":"9615","18":"9818","19":"9819","20":"9820","22":"9722","26":"9926","29":"9729","30":"9430","40":"9940","43":"9943","51":"9951","53":"9953","54":"9854","55":"9955","64":"9464","65":"9465","77":"9977","78":"9978","80":"9880"};
const bezirkZu = nr => (/^(0[1-9]|1[0-5])/.test(nr) ? einheitName(nr.slice(0, 2)).slice(3) : "");
/** Nächste Schritte zu einer Einheit: Kreisdienststelle oder Bezirk, Fachgebiet in Berlin, Lebensläufe der Leiter. */
function querZu(nr) {
  nr = String(nr).replace(/\D/g, "");
  const kd = nr.length === 6 && nr.slice(2, 4) === "00" && (KREISSTELLEN[nr.slice(0, 2)] || "").split("|")[nr.slice(4) - 40], bezirk = bezirkZu(nr), linie = nr.length === 6 && bezirk && LINIE[nr.slice(2, 4)];
  const leiter = [].concat(...Object.keys(LEBEN_ZU).filter(k => nr.startsWith(k)).map(k => LEBEN_ZU[k]));
  return [...(nr === "090048" ? [["ERFASSTE IM UND GMS DIESER DIENSTSTELLE", "PERSON SUCHEN IM KD Nordhausen"]] : []), ...(kd ? [["KREISDIENSTSTELLE " + kd.toUpperCase() + ": ADRESSE, STÄRKE", "KREIS " + kd]] : bezirk ? [["KREISDIENSTSTELLEN IM BEZIRK " + bezirk.toUpperCase(), "KREIS BEZIRK " + bezirk]] : []),
    ...(linie ? [["DASSELBE FACHGEBIET IN BERLIN: " + einheitName(linie).split(" (")[0], "ORGANISATION " + punkte(linie)]] : []),
    ...(bezirk && (nr.length === 2 || nr.slice(2, 4) === "14") ? [["HAFTANSTALT IM BEZIRK " + bezirk.toUpperCase(), "HAFT " + bezirk]] : nr.startsWith("9914") ? [["HAFTANSTALTEN DES MFS", "HAFT"]] : []),
    ...unterZu(nr),
    ...leiter.map(n => ["LEITUNG " + (bezirk ? "DES BEZIRKS" : "DER EINHEIT") + ": " + n, "BIOGRAFIE " + n]),
    ...[].concat(...Object.keys(FALL_ZU).filter(k => nr.startsWith(k)).map(k => FALL_ZU[k])).map(n => ["VORGANG: " + n, "FÄLLE " + n]),
    ...(nr.length === 2 && WEST_BEZIRKE.includes(bezirk) ? [["AKTEN DES WESTENS ZUM BEZIRK " + bezirk.toUpperCase(), "WESTAKTEN " + bezirk]] : []),
    ...Object.keys(WEST_ZU).filter(k => nr === k || nr === k + "00").map(k => ["AKTEN DES WESTENS: " + WEST_ZU[k], "WESTAKTEN " + WEST_ZU[k]])];
}
/** Schlüsselnummer einer Kreisdienststelle; leer, wenn sie fehlt oder nicht eindeutig ist. */
/* Dienststellen, die im Schlüssel anders heißen als in der Liste der Kreise. */
const KREIS_ANDERS = { "OD Bitterfeld": "OD Chemiekombinat Bitterfeld", "OD Kernkraftwerk „Bruno Leuschner“": "OD Kernkraftwerk Greifswald" };
/** Leitet laut veröffentlichter Liste jemand dieses Namens genau die Dienststelle dieser Person? Sonst null. */
function leitetHier(r, nr) {
  const f = nr.length === 6 && ((r && r.leiter) || []).find(l => l[2] && kreisNummer(l[0], l[2]) === nr);
  return f ? { stelle: f[0], grad: f[1], name: f[0].replace(/^KD /, "Kreisdienststelle ").replace(/^OD /, "Objektdienststelle ") } : null;
}
function kreisNummer(name, bezirk) {
  const bv = (EINTRAEGE.find(e => e[1] === "BV" && e[2] === bezirk) || [""])[0], alle = (KREISSTELLEN[bv] || "").split("|"), kurz = KREIS_ANDERS[name] || (bezirk === "Berlin" ? name.replace(/^KD /, "Berlin-") : name.replace(/^KD /, ""));
  const stellen = alle.map((x, i) => (x === kurz ? i : -1)).filter(i => i >= 0);
  return bv && stellen.length === 1 ? bv + "00" + (40 + stellen[0]) : "";
}
/** Einheit mit Abteilung oder Kreisdienststelle, soweit die Nummer sie verrät. */
const einheitGanz = nummer => { const nr = String(nummer).replace(/\D/g, ""), d = nr ? dienststelle(nr) : null; return !d || !einheitName(nr) ? "" : d.name; };
/** Diensteinheit-Nr. -> { name, ort, wie }; ort ist leer, wenn der Sitz nicht bekannt ist. */
function dienststelle(nummer) {
  const nr = String(nummer).replace(/\D/g, ""), name = einheitName(nr), kd = nr.length === 6 && nr.slice(2, 4) === "00" && KREISSTELLEN[nr.slice(0, 2)];
  const k = kd && kd.split("|")[nr.slice(4) - 40];
  if (k) return { name: name + ", " + (k.startsWith("OD ") ? k.replace("OD ", "Objektdienststelle ") : "Kreisdienststelle " + k),
    ort: { "OD Kernkraftwerk Greifswald": "Greifswald", "OD Schwarze Pumpe": "Schwarze Pumpe", "OD Carl Zeiss Jena": "Jena", "OD Buna": "Schkopau", "OD Leuna": "Leuna", "OD Chemiekombinat Bitterfeld": "Bitterfeld", "OD TU Dresden": "Dresden", "Dresden-Stadt": "Dresden", "Dresden-Land": "Dresden", "Saalkreis": "Halle" }[k] || k, wie: "kd" };
  const abt = abteilung(nr), voll = abt ? name + ", " + abt : name;
  if (/^BV /.test(name)) return { name: voll, ort: (SCHLUESSEL[nr] || {}).ort || name.slice(3), wie: "bv" };
  const s = Object.keys(SITZ).filter(x => nr.startsWith(x)).sort((a, b) => b.length - a.length)[0];
  return { name: voll || (nr ? "Einheit " + punkte(nr) : ""), ort: (SCHLUESSEL[nr] || {}).ort || (s ? SITZ[s] : ""), wie: s ? "zentral" : "" };
}
const alterIm = (jahr, tag) => jahr - tag.slice(-4);

/* Laufbahn aus dem Betrag der Liste. Quelle: Gieseke, Die hauptamtlichen Mitarbeiter (MfS-Handbuch), Tabellen 13 bis 15:
   (Dienstgrad + Dienststellung + Zulagen) x Zuschlag nach Dienstjahren, zwölf Monate, Besoldungsordnung 1987.
   Probe an allen Beträgen: Wer 15 Dienstjahre haben müsste, ist fast immer 1955 oder früher geboren. */
const DIENSTJAHRE = [[3, 108, 1985, 1986], [5, 110, 1980, 1984], [10, 115, 1975, 1979], [15, 120, 1970, 1974], [20, 125, 0, 1969]]; // Jahre, Prozent, Beginn von, bis
const STUFEN = [[600, 500], [650, 550], [700, 600], [750, 650], [800, 700], [850, 750], [900, 800], [950, 850], [1000, 900], [1050, 950], [1100, 1000], [1150, 1050], [1200, 1100],
  [1250, 1150], [1300, 1200], [1400, 1300], [1550, 1450], [1700, 1600], [1850, 1750], [2000, 1900], [2150, 2050], [2300, 2200], [2450, 2350], [3350, 0]]; // Berlin, andere Bezirke
// Dienstgrad, Mark im Monat, übliche Vergütungsstufen (eigene Eingrenzung nach den Beispielen im Handbuch)
const SOLD = [["Oberfeldwebel", 375, 1, 9], ["Stabsfeldwebel", 0, 1, 9], ["Fähnrich", 450, 5, 10], ["Oberfähnrich", 500, 5, 10], ["Stabsfähnrich", 550, 7, 11], ["Unterleutnant", 400, 3, 11], ["Leutnant", 450, 4, 12],
  ["Oberleutnant", 500, 6, 13], ["Hauptmann", 550, 9, 15], ["Major", 600, 11, 17], ["Oberstleutnant", 650, 14, 20], ["Oberst", 800, 17, 23], ["Generalmajor", 1000, 21, 23], ["Generalleutnant", 1200, 22, 24], ["Generaloberst", 1400, 24, 24]];
const STUFE_TEXT = { 7: "Facharbeiter im technischen Dienst", 8: "Facharbeiter im technischen Dienst", 9: "Facharbeiter mit Spezialkenntnissen", 10: "Mitarbeiter im Haftvollzug", 11: "Karteimitarbeiter", 12: "Beobachter",
  13: "Mitarbeiter, der IM führt", 14: "Mitarbeiter, der IM führt", 15: "Mitarbeiter bei Schwerpunktaufgaben", 16: "Referatsleiter", 17: "Leiter eines selbständigen Referats", 18: "stellvertretender Abteilungsleiter",
  19: "Abteilungsleiter, Leiter einer Kreisdienststelle", 20: "Bereichsleiter", 21: "stellvertretender Leiter einer Hauptabteilung", 22: "erster Stellvertreter in einer Hauptabteilung", 23: "Leiter einer Hauptabteilung oder Bezirksverwaltung", 24: "stellvertretender Minister" };
/** Betrag als Zahl in Pfennig, 0 wenn unlesbar. */
function pfennig(text) {
  const t = String(text).replace(/[^\d.,]/g, "");
  const zahl = /,\d{1,2}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : /\.\d{1,2}$/.test(t) ? t.replace(/,/g, "") : t.replace(/[.,]/g, "");
  return Math.round(Number(zahl) * 100) || 0;
}
/** null oder { dienst, prozent, von, bis, monat, wechsel, grade: [[Dienstgrad, Stufe, Zulage]] } */
function laufbahnRechnen(s) {
  const c = pfennig(feld(s, "Betrag (laut Liste)")), tag = String(feld(s, "Geburtsdatum")), geboren = /\d{4}$/.test(tag) ? Number(tag.slice(-4)) : 0;
  if (c < 1300000 || !geboren) return null;
  // Der Betrag muss sich durch den Zuschlag glatt teilen lassen, und die Person muss beim Dienstbeginn alt genug gewesen sein.
  const passt = DIENSTJAHRE.filter(([, p, , bis]) => c * 100 % (p * 5000) === 0 && bis - geboren >= 17);
  if (passt.length !== 1) return null;
  const [dienst, prozent, von, bis] = passt[0], monat = c / prozent / 12, glattweg = Math.abs(monat / 25 - Math.round(monat / 25)) < 1e-9;
  const grund = glattweg ? [Math.round(monat)] : [Math.floor(monat / 50) * 50, Math.ceil(monat / 50) * 50];
  const ort = /^(0[1-9]|1[0-4])/.test(String(feld(s, "Diensteinheit-Nr.")).replace(/\D/g, "")) ? 1 : 0, grade = [];
  SOLD.forEach(([name, geld, ab, ende]) => STUFEN.forEach((stufe, i) => [0, 150].forEach(zulage => {
    const sold = name === "Stabsfeldwebel" ? (dienst >= 10 ? 400 + (dienst - 5) * 5 : 400) : geld;
    if (i + 1 < ab || i + 1 > ende || !stufe[ort] || (zulage && (i < 10 || i > 18)) || !grund.includes(sold + stufe[ort] + zulage)) return;
    const da = grade.find(g => g[0] === name); // ohne Zulage geht vor
    if (!da) grade.push([name, i + 1, zulage]);
    else if (da[2] && !zulage) { da[1] = i + 1; da[2] = 0; }
  })));
  // Bei der SV Dynamo sagt die Höhe der Vergütung nichts über einen Dienstgrad aus.
  return { dienst, prozent, von: Math.max(von, geboren + 18 > bis ? geboren + 17 : geboren + 18), bis, monat, wechsel: !glattweg, grade: istDynamo(feld(s, "Diensteinheit-Nr.")) ? [] : grade };
}
const beginnText = l => (l.dienst === 20 ? "spätestens 1969" : l.von === l.bis ? "etwa " + l.bis : "etwa " + l.von + " bis " + l.bis);
function laufbahn(n) {
  const s = treffernummer(n);
  if (!s) return;
  if (fremd()) return zeile(NUR_LISTE);
  const l = laufbahnRechnen(s), betrag = feld(s, "Betrag (laut Liste)"), mark = x => x.toLocaleString("de-DE", { maximumFractionDigits: 2 }), geboren = Number(String(feld(s, "Geburtsdatum")).slice(-4));
  letzte = treffer.indexOf(s) + 1;
  vermerken("LAUFBAHN", titel(s));
  const zeilen = [strich("═"), "  L A U F B A H N   –   " + titel(s).toUpperCase().replace("* ", "*\u00a0"), strich("═")];
  if (!l) zeilen.push("  BETRAG LAUT LISTE: " + (betrag || "nicht angegeben"), "  Der Betrag lässt keine eindeutige Berechnung zu. Ursache können eine Änderung der Vergütung im Jahresverlauf oder eine kurze Dienstzeit sein.");
  else {
    zeilen.push("  DIENSTBEGINN: " + beginnText(l), "  Enthalten sind " + (l.prozent - 100) + " % Dienstalterszuschlag, gewährt nach " + l.dienst + " Dienstjahren" + (l.dienst < 20 ? ", die nächsthöhere Stufe war noch nicht erreicht" : "") + ". Dienstzeiten bei Armee oder Polizei wurden angerechnet.",
      strich("─"), "  DIENSTGRAD, RECHNERISCH MÖGLICH");
    l.grade.forEach(([g, stufe, zulage]) => zeilen.push("  - " + g + (STUFE_TEXT[stufe] ? ", etwa als " + STUFE_TEXT[stufe] : "") + (zulage ? " mit 150 Mark Zulage" : "")));
    if (istDynamo(feld(s, "Diensteinheit-Nr."))) zeilen.push("  SV Dynamo: Aus der Vergütung lässt sich kein Dienstgrad ableiten. Geführt wurden dort auch Sportler, Trainer und Personal der Klubs.");
    else if (!l.grade.length) zeilen.push("  Kein Dienstgrad entspricht dem Betrag genau, vermutlich aufgrund einer Zulage.");
    else if (l.grade.length > 1) zeilen.push("  Mehrere Zuordnungen sind möglich, da verschiedene Kombinationen aus Dienstgrad und Dienststellung dieselbe Summe ergeben.");
    zeilen.push(strich("─"), "  RECHENWEG", "  " + fuellen("BETRAG IM JAHR", 26, 22) + mark(pfennig(betrag) / 100), "  " + fuellen("OHNE DIENSTZUSCHLAG", 26, 22) + mark(l.monat * 12), "  " + fuellen("DAVON IM MONAT", 26, 22) + mark(l.monat),
      ...(l.wechsel ? ["  Die Monatssumme ist nicht ganzzahlig. Dies deutet auf eine Änderung der Vergütung im Jahr 1989 hin, beispielsweise infolge einer Beförderung."] : []));
    const ab = l.dienst === 20 ? geboren + 18 : l.von, spanne = (von, bis, dauer) => (von > bis ? "" : "Beginn " + von + " bis " + bis + ", Abschluss " + (von + dauer) + " bis " + Math.min(1989, bis + dauer));
    const offizier = l.grade.some(g => /leutnant|Hauptmann|Major|Oberst|General/.test(g[0])), direkt = spanne(Math.max(ab + 1, 1965), Math.min(geboren + 25, 1985), 4), fern = spanne(Math.max(ab + 3, 1965), Math.min(geboren + 35, 1985), 4), fach = spanne(Math.max(ab + 1, 1971), 1986, 3);
    if (offizier) zeilen.push(strich("─"), "  MÖGLICHE STUDIENZEITEN IN POTSDAM", ...(direkt ? ["  - Hochschule, Direktstudium: " + direkt] : []), ...(fern ? ["  - Hochschule, Fernstudium: " + fern] : []), ...(fach ? ["  - Fachschule, Fernstudium: " + fach] : []),
      "  Angegeben sind die möglichen Jahre nach den Bestimmungen von 1989 (Höchstalter 25 und 35 Jahre). Ein tatsächliches Studium ist nur der Kaderakte zu entnehmen.");
  }
  const nr = feld(s, "Diensteinheit-Nr."), werden = kundeZu(nr);
  if (l) zeilen.push(strich("─"), "  EINSTELLUNGSPRAXIS IM BETREFFENDEN ZEITRAUM", ...(l.bis < 1970 ? ["  Die Werbung erfolgte vorwiegend in FDJ, Volkspolizei und Armee, 1955 im Rahmen einer eigenen Kampagne. Ab 1959 wurden Kandidaten auch zunächst als IM erprobt und danach eingestellt."]
    : l.bis < 1981 ? ["  Von 1968 bis 1982 stieg der Personalbestand des MfS auf mehr als das Doppelte. Von allen Mitarbeitern des Jahres 1975 waren zuvor 32 % Zeitsoldat beim MfS, 21,5 % bei Armee oder Grenztruppen und 2,5 % bei der Volkspolizei."]
      : ["  Ab 1981 begann die Auswahl geeigneter Bewerber bereits in der 7. Klasse. Von allen Mitarbeitern des Jahres 1988 waren zuvor 39,6 % Zeitsoldat beim MfS, 20,7 % bei Armee oder Grenztruppen und 2,7 % bei der Volkspolizei."]),
    "  ZUM VERGLEICH: 1988 hatten " + { 20: "18,7 % mehr als 20", 15: "14,0 % 16 bis 20", 10: "17,1 % 11 bis 15", 5: "18,5 % 6 bis 10" }[l.dienst >= 20 ? 20 : l.dienst >= 15 ? 15 : l.dienst >= 10 ? 10 : 5].replace(/$/, " Dienstjahre."));
  if (werden) zeilen.push(strich("─"), "  DIE EINHEIT: " + (einheitName(werden.nr) || punkte(werden.nr)), "  Gebildet " + werden.ab + (werden.aus ? " aus: " + werden.aus : "") + ".",
    ...werden.leiter.filter(t => !l || Number(t.slice(-4)) >= l.von).map(t => "  - Leitung: " + t.replace(/(\d{4})-(\d{4})$/, "$1 bis $2")), "  Weitere Angaben: GESCHICHTE.");
  const schule = werden && SCHULEN[werden.nr];
  zeilen.push(strich("─"), "  IN BETRACHT KOMMENDE SCHULEN", ...(schule ? ["  - " + schule] : []), "  - Schule Gransee (1958 bis 1989): Grundlehrgänge", "  - Potsdam-Eiche: Hochschule und ab 1970 Fachschule");
  zeilen.push(strich("─"), "  Gegenprobe: Bei 1.024 veröffentlichten Leitungskräften von 1989 war der tatsächliche Dienstgrad in 92 % der Fälle unter den errechneten.", "  Bei 1.102 Mitarbeitern der BV Dresden mit bekanntem Einstellungsdatum lag die Einstellung in 70 % der Fälle im errechneten Zeitraum, in 28 % später und in 2 % früher. Eine spätere Einstellung ist durch angerechnete Dienstzeiten erklärbar, etwa beim Militär.", "  Eigene Berechnung, nicht amtlich. Quelle der Vergütung und der Studienregeln: MfS-Handbuch (Gieseke, Die hauptamtlichen Mitarbeiter; Förster, Die Juristische Hochschule).", strich("═"));
  blatt(zeilen);
  const name = [feld(s, "Vorname"), feld(s, "Name")].filter(Boolean).join(" "), pdf = "https://www.bundesarchiv.de/assets/bundesarchiv/de/Publikationen/";
  zeile("");
  zeile("ZUM NACHLESEN UND WEITERSUCHEN", "dim");
  auswahl = [];
  linkKnoepfe((ausIm(s) ? [] : [["DIPLOMARBEIT IM NETZ SUCHEN", "https://www.startpage.com/sp/search?query=" + encodeURIComponent('"' + name + '" Diplomarbeit "Juristische Hochschule" MfS')]])
    .concat([["ABSCHLUSSARBEITEN DER HOCHSCHULE (PDF)", pdf + "Reihe_A_01_1998_Foerster_Bibliographie_barrierearm.pdf"], ["DOKTORARBEITEN DER HOCHSCHULE (PDF)", pdf + "Reihe_A_02_1994_Foerster_Dissertationen_JHS_barrierefrei.pdf"], ["DIE HOCHSCHULE POTSDAM (PDF)", pdf + "MfS-HB_05_JHS_Inhalt_Faksimilierter_Nachdruck_2023.pdf"],
      ["GEHALT UND DIENSTGRADE (PDF)", pdf + "MfS-HB_02_Gieseke_Hauptamtliche_barrierearm.pdf"]]));
  if (!ausIm(s)) zeile("Bei 1 wird der Name erst nach dem Antippen an Startpage übermittelt.", "dim");
  wieWeiter([["AUSKUNFT ZU DIESER PERSON", "AUSKUNFT"], ...(werden ? [["GESCHICHTE DER EINHEIT", "GESCHICHTE " + punkte(werden.nr)]] : []), ["DRUCKEN", "DRUCKEN"]]);
}
// Links nach außen mit Nummer, geöffnet erst beim Antippen
function linkKnoepfe(liste) {
  liste.forEach(([text, adresse]) => {
    const a = document.createElement("a"), d = zeile("  " + (auswahl.length + 1) + "  ");
    a.className = "netz";
    a.href = adresse;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = "[ " + text + " ]";
    d.appendChild(alsFenster(a));
    auswahl.push(a);
  });
}
/** Zeilen für Auskunft, Akte und Bericht. */
/** Alle Bände, aus denen die App ihr Wissen hat. */
function quellen() {
  vermerken("QUELLEN", "");
  linie();
  zeile("QUELLEN: BÄNDE DES BUNDESARCHIVS", "invers");
  zeile("Frei lesbar, als PDF. Ihre Angaben sind hier mit der Mitarbeiterliste verbunden.", "dim");
  auswahl = [];
  [["ÜBERGREIFEND", GRUNDBAENDE], ["EINZELNE EINHEITEN", Object.keys(BAENDE).filter(k => k.length > 2 || k === "17").map(k => BAENDE[k]).sort((x, y) => x[0].localeCompare(y[0], "de"))], ["BEZIRKE", ["01", "04", "07", "09", "12", "15"].map(k => BAENDE[k])]].forEach(([titel, liste]) => {
    zeile("");
    zeile(titel);
    linkKnoepfe(liste.map(b => [b[0], PDF + b[1]]));
  });
}
/** Wie eine Diensteinheit entstand, wuchs und wer sie leitete. wort: Nummer oder Kurzname; leer = Einheit der letzten Person. */
function geschichte(wort) {
  const eng = t => glatt(t).replace(/ /g, ""), alle = Object.keys(WERDEN), kurz = nr => (einheitName(nr) || punkte(nr));
  const person = !wort && letzte && treffer[letzte - 1] && !fremd() ? kundeZu(feld(treffer[letzte - 1], "Diensteinheit-Nr.")) : null;
  const ziffern = /^[\d ]+$/.test(wort || "") ? kundeZu(wort) : null;
  const passt = wort && !ziffern ? alle.filter(nr => eng(kurz(nr).replace(/ \(.*/, "")) === eng(wort)) : [];
  const weit = wort && !ziffern && !passt.length && eng(wort).length > 2 ? alle.filter(nr => eng(kurz(nr)).includes(eng(wort))) : passt;
  const k = person || ziffern || (weit.length === 1 ? kundeZu(weit[0]) : null);
  vermerken("GESCHICHTE", k ? kurz(k.nr) : wort || "");
  linie();
  if (!k) {
    zeile("GESCHICHTE DER DIENSTEINHEITEN", "invers");
    if (wort && wort !== "?" && !weit.length) zeile("NICHT GEFUNDEN: " + wort.toUpperCase() + ". HIER SIND ALLE:");
    return wahl((weit.length ? weit : alle).sort((a, b) => kurz(a).localeCompare(kurz(b), "de", { numeric: true })).map(nr => [kurz(nr), "GESCHICHTE " + punkte(nr)]));
  }
  const bv = k.nr.length === 2 && Number(k.nr) <= 15, zeilen = [strich("═"), "  GESCHICHTE: " + kurz(k.nr), strich("═"), "  " + k.ab + "  gebildet" + (k.aus ? " aus: " + k.aus : "") + "."];
  if (k.nr === "14") zeilen.push("  1982  Eingliederung der Objektverwaltung Wismut.");
  zeilen.push("  1990  " + endeText(k.nr));
  if (k.zahlen.length) {
    const max = Math.max(...k.zahlen.map(z => z[1]));
    zeilen.push(strich("─"), "  MITARBEITER" + (bv ? " (MIT KREISDIENSTSTELLEN)" : ""));
    k.zahlen.forEach(([j, n]) => zeilen.push("  " + j + n.toLocaleString("de-DE").padStart(8) + "  " + "█".repeat(Math.max(1, Math.round(n / max * 20)))));
  }
  if (k.leiter.length) zeilen.push(strich("─"), "  LEITUNG", ...k.leiter.map(t => { const m = t.match(/^(.*) (\d{4})(?:-(\d{4}))?$/); return "  " + m[2] + "  bis " + (m[3] || m[2]) + ": " + m[1]; }));
  if (SCHULEN[k.nr]) zeilen.push(strich("─"), "  EIGENE SCHULE", "  " + SCHULEN[k.nr]);
  zeilen.push(strich("─"), "  Quelle: MfS-Handbuch (Wiedmann, Die Diensteinheiten des MfS; Gieseke, Die hauptamtlichen Mitarbeiter). Leitung ohne kurze Vertretungen.", strich("═"));
  blatt(zeilen);
  zeile("");
  auswahl = [];
  linkKnoepfe([...(BAENDE[k.nr] ? [BAENDE[k.nr]] : []), GRUNDBAENDE[0]].map(b => ["BAND: " + b[0], PDF + b[1]]).concat(findbuecher(k.nr)));
  wieWeiter([["PERSONALBESTAND DER EINHEIT", "EINHEIT " + punkte(k.nr)], ["LEITUNG 1989", "FUNDE " + ({ "17": "Hochschule", "18": "Wachregiment", "999911": "Sekretariat des Ministers", "994100": "SED-Kreisleitung" }[k.nr] || kurz(k.nr).replace(/ \(.*/, ""))], ...(k.nr === "994100" ? [["DIE SED UND DAS MFS", "PARTEI"]] : []), ...(person ? [["LAUFBAHN DIESER PERSON", "LAUFBAHN"]] : []), ["ANDERE EINHEIT", "GESCHICHTE ALLE"], ["DRUCKEN", "DRUCKEN"]]);
}
function lebensweg(s) {
  const tag = String(feld(s, "Geburtsdatum")), kreis = feld(s, "Wohnkreis um 1970"), nr = feld(s, "Diensteinheit-Nr."), d = dienststelle(nr);
  const jahr = /^\d\d\.\d\d\.\d{4}$/.test(tag) ? Number(tag.slice(-4)) : 0, wo = kreis && (/^Bezirk/.test(kreis) ? "im " + kreis : /^Berlin/.test(kreis) ? "in " + kreis : "im Kreis " + kreis);
  if (!kreis && !nr) return [];
  const zeilen = ["  LEBENSWEG"], ohneBezirk = kreis && !/^Bezirk/.test(kreis) ? kreis : "";
  if (jahr) zeilen.push("  " + jahr + "  geboren am " + tag + (jahr >= 1970 && wo ? ", gemeldet " + wo : "") + ". Der Geburtsort ist in keiner Liste vermerkt.");
  if (wo && !(jahr >= 1970)) zeilen.push("  1970  gemeldet " + wo + (jahr ? ", " + (jahr > 1968 ? "als Kleinkind" : "mit etwa " + alterIm(1969, tag) + " Jahren") : "") + ". Aus der PKZ." + (jahr > 1951 ? " Sie wurde seinerzeit an alle Einwohner vergeben, auch an Kinder." : ""));
  const l = laufbahnRechnen(s);
  if (l) zeilen.splice(l.dienst === 20 && zeilen.length > 2 && jahr < 1970 ? zeilen.length - (wo ? 1 : 0) : zeilen.length, 0, "  " + l.bis + "  Dienstbeginn " + beginnText(l) + ", aus dem Betrag errechnet.");
  const werden = kundeZu(nr);
  if (l && werden && werden.ab > l.bis) zeilen.push("  " + werden.ab + "  " + (werden.aus ? "Einheit gebildet aus: " + werden.aus + "." : "Einheit neu gebildet.") + " Der Diensteintritt erfolgte demnach an anderer Stelle.");
  if (nr) zeilen.push("  1989  " + (jahr ? "mit etwa " + alterIm(1989, tag) + " Jahren " : "") + (istDynamo(nr) ? "geführt bei: " : "beim MfS: ") + d.name + ". " + (d.ort ? "Sitz: " + d.ort + "." : "Der Sitz ist nicht bekannt.") + (SCHLUESSEL[String(nr).replace(/\D/g, "")] ? " Bezeichnung nach dem 1991 gedruckten Schlüssel der Diensteinheiten." : d.wie === "kd" || abteilung(String(nr).replace(/\D/g, "")) ? " Aus der Nummer der Einheit erschlossen." : ""), "  1990  " + endeText(nr));
  if (l && l.grade.length && l.grade.length < 4) zeilen.push("  DIENSTGRAD, RECHNERISCH MÖGLICH: " + l.grade.map(g => g[0]).join(", ") + ". Mehr mit LAUFBAHN.");
  if (ohneBezirk && d.ort) {
    const gleich = glatt(ohneBezirk).split(" ")[0] === glatt(d.ort).split(/[ -]/)[0] || glatt(ohneBezirk) === glatt(d.ort);
    zeilen.push("  WEG: " + (gleich ? ohneBezirk + ", KEIN ORTSWECHSEL ERKENNBAR" : ohneBezirk + " > " + d.ort));
  }
  if (d.wie === "zentral") zeilen.push("  Angegeben ist der Sitz der Einheit. Ein Einsatz in einer Außenstelle ist möglich.");
  if (d.wie === "bv") zeilen.push("  Angegeben ist der Sitz der Bezirksverwaltung. Ein Einsatz an anderer Stelle im Bezirk ist möglich.");
  return zeilen;
}
// Alte Postleitzahlen: nur die Bereiche der Bezirksstädte
const postOrt = plz => ({ 10: "Berlin", 11: "Berlin", 12: "Raum Frankfurt (Oder)", 15: "Raum Potsdam", 20: "Raum Neubrandenburg", 25: "Raum Rostock", 27: "Raum Schwerin", 30: "Raum Magdeburg",
  40: "Raum Halle", 50: "Raum Erfurt", 60: "Raum Suhl", 65: "Raum Gera", 70: "Raum Leipzig", 75: "Raum Cottbus", 80: "Raum Dresden", 90: "Raum Karl-Marx-Stadt" })[String(plz).slice(0, 2)] || "";
/* Offiziere im besonderen Einsatz: Der Buchstabe hinter der Reg.-Nr. steht für die Abteilung der HV A. Selbst entschlüsselt, nicht amtlich:
   Abgeglichen mit Reg.-Nummern und Namen im Band "Hauptverwaltung A" des Bundesarchivs. Buchstaben ohne klares Ergebnis fehlen hier. */
const OIBE_BUCHSTABEN = { E: "06", F: "08", J: "10", L: "11", K: "12", M: "14", P: "15", O: "16", X: "18", T: "20", U: "27", A: "SWT" };
const HVA_TEXT = { "06": "Zuständig für die Aufklärung des Staatsapparates der Bundesrepublik.", "08": "Zuständig für legal abgedeckte Residenturen in Botschaften der DDR. 1983 bestanden 232 OibE.",
  "10": "Zuständig für die Auswertung auf dem Gebiet Wissenschaft und Technik. OibE waren in Ministerien und Kombinaten eingesetzt.", "11": "Zuständig für die Vorbereitung der Übersiedlung von Agenten in den Westen.", "12": "Zuständig für die Auswertung der Berichte. OibE waren in den Ministerien für Auswärtige Angelegenheiten und für Außenhandel eingesetzt.",
  "14": "Zuständig für die Sicherung der Botschaften der DDR und die Aufklärung westlicher Geheimdienste. 1983 bestanden 212 OibE.", "15": "Zuständig für die gezielte Verbreitung falscher oder belastender Informationen.", "16": "Zuständig für die Aufklärung der USA. Eine Residentur bestand in der Botschaft in Washington.",
  "18": "Zuständig für die Beschaffung von Ergebnissen der Grundlagenforschung.", "20": "Zuständig für die Beschaffung auf den Gebieten Wehrtechnik und Maschinenbau.", "27": "Zuständig für die Nutzung offizieller Kontakte in Wissenschaft und Handel, auch über eigene Firmen.",
  SWT: "Der Leitung oblag die Steuerung der Beschaffung westlicher Technik aus getarnten Stellen im In- und Ausland." };
/** Vermuteter Einsatzort eines OibE nach seiner Einheit. nr: sechs Ziffern */
function oibeEinsatz(nr) {
  const art = nr.slice(0, 1) === "9" ? (nr.slice(0, 2) === "96" ? "" : nr.slice(2, 4)) : nr.slice(2, 4);
  if (nr === "906540" || nr.slice(0, 4) === "9465") return "Vermutlich Diplomatenfunk. Die OibE der Abt. N gehörten zur Abt. N X, getarnt als Staatlicher Funkbetriebsdienst. Sie hielt die Funkverbindung zu den Botschaften der DDR (1989: 300 OibE).";
  if (nr.slice(0, 4) === "9411") return "Vermutlich Chiffrierdienst. Rund ein Drittel der Abt. XI waren OibE. Sie sicherte auch die Chiffrierstellen des Außenhandels und im Ausland.";
  return { "18": "Vermutlich in Wirtschaft oder Ministerium, oft als Sicherheitsbeauftragter oder Leiter der Inspektion.", "06": "Vermutlich bei Zollverwaltung oder Reisebüro. Dort waren die OibE der Hauptabteilung VI eingesetzt.",
    "07": "Vermutlich beim Ministerium des Innern: Polizei, Transportpolizei oder Strafvollzug.", "51": "Vermutlich bei der Post, getarnt als deren Mitarbeiter." }[art] || "";
}
/** Manche Posten gab es nur in bestimmten Abteilungen: Haftvollzug in XIV, Kartei in XII, Beobachter in VIII, IM-Führung nicht in der Technik. */
function postenPasst(posten, nr) {
  const art = /^\d{2}00/.test(nr) || nr.length !== 6 ? "" : nr.slice(2, 4), nur = { "Mitarbeiter im Haftvollzug": "14", "Karteimitarbeiter": "12", "Beobachter": "08" }[posten];
  if (nur) return art === nur;
  return !(posten === "Mitarbeiter, der IM führt" && (/^(11|12|13|14|26|30|40|41|43|51|64|65|69|77|78|80|81|82|83|84|85)$/.test(art) || /^1[78]/.test(nr)));
}
/** Schlüsse, die erst aus mehreren Angaben zusammen entstehen. v: vergleich vom Rechner, kann fehlen */
/** Was die Funde zu einer Person zusammen und mit der Liste ergeben. l: aus der Vergütung errechnete Laufbahn. */
function spurSchluesse(spur, l, jahr) {
  const z = [], g = spur.grade, letzter = g[g.length - 1];
  if (g.length > 1) z.push("  - DIENSTGRAD IM VERLAUF: " + g.map(x => x[0] + " " + x[1]).join(", ") + ".");
  if (letzter && letzter[0] >= 1986 && l && l.grade.length) z.push("  - DIENSTGRAD UND VERGÜTUNG: Eine Quelle nennt " + letzter[0] + " den Dienstgrad " + letzter[1] + ". " + (l.grade.some(x => x[0] === letzter[1]) ? "Die Vergütung laut Liste passt dazu. Beide Angaben stützen einander."
    : "Aus der Vergütung ergibt sich rechnerisch " + l.grade.map(x => x[0]).slice(0, 4).join(" oder ") + ". Die Angaben weichen voneinander ab."));
  if (spur.ein && l) {
    const text = "  - DIENSTBEGINN: laut Quelle " + spur.ein + (jahr ? " im Alter von etwa " + (spur.ein - jahr) + " Jahren" : "") + ", nach der Vergütung " + beginnText(l) + ". ";
    z.push(text + (spur.ein <= l.bis && (l.dienst === 20 || spur.ein >= l.von) ? "Beides stimmt überein." : spur.ein > l.bis ? "Die Vergütung enthält mehr Dienstjahre. Vermutlich wurden Zeiten bei Armee oder Polizei angerechnet." : "Die Angaben weichen voneinander ab."));
  }
  if (spur.wege.length > 1) z.push("  - WEG DURCH DAS MFS: " + spur.wege.slice(0, 8).map(w => w[1] + " " + w[0]).join(", ") + (spur.wege.length > 8 ? " und " + (spur.wege.length - 8) + " weitere Stationen" : "") + ".");
  if (spur.quellen > 2) z.push("  - MEHRFACH GENANNT: " + spur.quellen + " verschiedene Quellen führen diesen Namen.");
  if (spur.widerspruch.length) z.push("  - WIDERSPRUCH ZWISCHEN DEN QUELLEN: " + spur.widerspruch.join("; ") + ". Eine Verwechslung mit einer Person gleichen Namens ist zu prüfen.");
  return z;
}
/** Herausgeber einer Quellenangabe: Wikipedia und Wikidata gelten zusammen als eine Quelle, „dort nach …“ ist keine weitere. */
const herausgeber = text => [...new Set(String(text).split("; ").filter(q => q.trim() && !/^dort nach /.test(q)).map(q => (/^Wiki(pedia|data)\b/.test(q.trim()) ? "Wikipedia und Wikidata" : q.split(",")[0].trim())))];
/** Wie gut ist der Eintrag gesichert? Ein Wort und die Grundlage dazu. Nur mögliche Zuordnungen zählen nicht als Quelle. */
function beleglage(s, r, notizen) {
  const stufe = n => (n > 2 ? "MEHRFACH BELEGT" : n === 2 ? "ZWEIFACH BELEGT" : n ? "EINFACH BELEGT" : "OHNE QUELLE"), quellen = n => n + (n === 1 ? " Quelle" : " Quellen"), tag = /^\d\d\.\d\d\.\d{4}$/.test(String(feld(s, "Geburtsdatum")));
  const ohneTag = tag ? "" : " Ohne volles Geburtsdatum, Verwechslung mit Namensgleichen möglich.";
  if (fremd()) {
    const q = herausgeber(feld(s, "Quelle") || "");
    return "  BELEGLAGE: " + stufe(q.length) + ". " + (q.length ? quellen(q.length) + ": " + q.join("; ") + "." : "Der Eintrag nennt keine Quelle.") + (istIm() && /unbekannt/i.test(String(feld(s, "Name"))) ? "" : ohneTag);
  }
  const funde = (notizen || []).map(n => String(n[1]).match(/^[^:]{1,40}: ([^]*?)\.? UNBESTÄTIGT, Quelle: ([^]*)$/)).filter(Boolean), moeglich = funde.filter(f => /Zuordnung möglich/.test(f[1])).length, sicher = funde.filter(f => !/Zuordnung möglich/.test(f[1]));
  const listen = new Set((r.gleich || []).map(g => (/^OibE/.test(g[1]) ? "OibE-Liste" : g[1] ? "Mitarbeiterliste" : "")).filter(Boolean)), q = [...new Set([].concat(...sicher.map(f => herausgeber(f[2]))))];
  if (!listen.size) listen.add("Mitarbeiterliste");
  const streit = (notizen && notizen.spur && notizen.spur.widerspruch.length) || 0, wohl = sicher.filter(f => /Zuordnung wahrscheinlich/.test(f[1])).length;
  return "  BELEGLAGE: " + (streit ? "WIDERSPRÜCHLICH" : stufe(listen.size + q.length)) + ". " + [...listen].join(" und ") + (q.length ? ", dazu " + quellen(q.length) + ": " + q.join("; ") : ", keine weitere Quelle") + "."
    + (streit ? " Die Quellen widersprechen einander, siehe Erkenntnisse." : "") + (wohl ? " " + wohl + (wohl === 1 ? " Fund ist" : " Funde sind") + " nur wahrscheinlich zugeordnet." : "") + (moeglich ? " " + moeglich + (moeglich === 1 ? " weiterer Fund ist" : " weitere Funde sind") + " nur möglich und hier nicht mitgezählt." : "")
    + (r.namensvettern ? " Namensgleiche in der Liste: " + r.namensvettern + "." : "") + ohneTag;
}
function erkenntnisse(s, v, r, spur) {
  const tag = String(feld(s, "Geburtsdatum")), jahr = /^\d\d\.\d\d\.\d{4}$/.test(tag) ? Number(tag.slice(-4)) : 0, l = laufbahnRechnen(s), z = [];
  const nr = String(feld(s, "Diensteinheit-Nr.")).replace(/\D/g, "") || (v && v.einheit) || "", oibe = v && v.oibe, reg = (v && v.reg) || "";
  if (oibe) {
    z.push("  - GETARNTER EINSATZ: Offizier im besonderen Einsatz (OibE). Hauptamtliche Zugehörigkeit zum MfS bei nach außen bestehender Anstellung in einer anderen Einrichtung.");
    const b = /^9615/.test(nr) && (reg.match(/, ?([A-Z])$/) || [])[1], abt = b && OIBE_BUCHSTABEN[b];
    if (abt) z.push("  - ABTEILUNG: Das " + b + " hinter der Reg.-Nr. steht für " + (abt === "SWT" ? "die Leitung des Sektors Wissenschaft und Technik" : ABT_HVA[abt]) + ". " + HVA_TEXT[abt]);
    const ort = oibeEinsatz(nr);
    if (ort) z.push("  - EINSATZORT: " + ort);
  }
  const m = reg.match(/^(?:[A-Z]+[\/, ]+)?(\d+)\/(\d\d)(?:\/|,|$)/), erfasst = m && m[2] >= "50" && m[2] <= "89" ? 1900 + Number(m[2]) : 0;
  if (erfasst && jahr && erfasst - jahr >= 17) z.push("  - REGISTRIERT " + erfasst + " unter Nummer " + m[1] + ", mit etwa " + (erfasst - jahr) + " Jahren." + (l && l.dienst < 20 && erfasst < l.von ? " Das war vor dem errechneten Dienstbeginn." : "")
    + (m[1] === "650" && erfasst === 1975 ? " Unter dieser Sammelnummer sind 59 OibE der HV A geführt." : ""));
  if (oibe && v && !v.betrag) z.push("  - KEINE VERGÜTUNG IN DER LISTE: Dies trifft auf die meisten OibE zu. Im Abdruck der Gehaltsliste von 1991 sind für viele von ihnen Beträge genannt; der Betrag ging demnach erst in der später verbreiteten Fassung verloren.");
  const chef = leitetHier(r, nr), grade = l && l.grade.length < 4 ? l.grade.map(g => g[0]) : [];
  if (chef) z.push("  - LEITUNGSFUNKTION: vermutlich Leiter der " + chef.name + ". Grundlage: gleicher Name und gleiche Dienststelle in einer veröffentlichten Liste, dort ohne Jahr." + (chef.grad && grade.includes(chef.grad) ? " Der aus der Vergütung errechnete Dienstgrad stimmt überein." : chef.grad && grade.length ? " Der aus der Vergütung errechnete Dienstgrad weicht ab: " + grade.join(" oder ") + "." : ""));
  const rollen = l && !oibe ? [...new Set(l.grade.map(g => STUFE_TEXT[g[1]]).filter(t => t && postenPasst(t, nr)))] : [];
  if (rollen.length && rollen.length < 4) z.push("  - DER VERGÜTUNG ENTSPRECHENDE DIENSTSTELLUNGEN: " + rollen.join("; ") + ".");
  if (v && v.rang && v.rang[0] >= 10) {
    const p = Math.round(v.rang[1] / (v.rang[0] - 1) * 100);
    z.push("  - STELLUNG: Der Betrag ist höher als bei " + p + " % der " + (v.rang[0] - 1).toLocaleString("de-DE") + " anderen mit Betrag in dieser Einheit." + (p >= 90 ? " Dies deutet auf eine herausgehobene Dienststellung hin." : p <= 10 ? " Dies deutet auf eine nachgeordnete Dienststellung oder kurze Dienstzeit hin." : ""));
  }
  if (v && v.alter) {
    const a = v.alter, mark = x => Math.round(x).toLocaleString("de-DE") + " Mark", um = Math.round((v.betrag / a.mitte - 1) * 100);
    const wo = a.stufe === 6 ? "derselben Diensteinheit" : a.stufe === 2 && Number(nr.slice(0, 2)) <= 15 ? "derselben Bezirksverwaltung" : a.stufe ? "derselben übergeordneten Einheit" : "der gesamten Liste";
    z.push("  - VERGÜTUNG IM ALTERSVERGLEICH: " + mark(v.betrag) + ". Der mittlere Betrag der " + a.anzahl.toLocaleString("de-DE") + " Gleichaltrigen (Unterschied höchstens 3 Jahre) in " + wo + " liegt bei " + mark(a.mitte) + ". Abweichung: " + (um > 0 ? "+" : "") + um + " %."
      + (a.art === "HOCH" ? " AUFFÄLLIG HOCH. Dies deutet auf eine herausgehobene Dienststellung oder auf Zulagen hin." : a.art === "NIEDRIG" ? " AUFFÄLLIG NIEDRIG. In Betracht kommt eine Vergütung nur für einen Teil des Jahres, etwa bei Eintritt oder Ausscheiden." : ""));
  }
  if (l && l.dienst < 20 && l.von - jahr >= 30) z.push("  - SPÄTER DIENSTEINTRITT: im Alter von etwa " + (l.von - jahr) + " Jahren. Eine vorherige andere Berufstätigkeit ist anzunehmen.");
  if (nr === "308300") z.push("  - EINHEIT: Sportmedizinischer Dienst der SV Dynamo, nach einer 1991 gedruckten Erklärung von Betroffenen. Danach bestand der Dienstvertrag mit dem Ministerium des Innern. Das Gehalt lief aufgrund einer Vereinbarung beider Ministerien über die Datei des MfS, was den Betroffenen nicht bekannt gewesen sei. Quelle: die andere 15/1991, Beilage S. VIII. Eigene Angabe der Betroffenen, nicht geprüft.");
  else if (istDynamo(nr) && DYNAMO[nr]) z.push("  - EINHEIT: Zuordnung der Nummer " + punkte(nr) + " zu „" + DYNAMO[nr] + "“ selbst ermittelt, nicht amtlich. Grundlage: Wohnkreise der dort geführten Personen und veröffentlichte Sportlerbiografien.");
  if (/^18/.test(nr) && jahr >= 1967) z.push("  - DEM ALTER NACH vermutlich Soldat auf Zeit im Wachregiment.");
  if (v && v.haus.length) {
    const wer = h => h[0] + ", " + h[1] + " * " + h[2] + (einheitName(h[3]) ? " (" + einheitGanz(h[3]) + ")" : ""), eigen = v.haus.filter(h => h[4]), fremd = v.haus.filter(h => !h[4]), rest = v.hausZahl - v.haus.length;
    if (eigen.length) z.push("  - GLEICHE ANSCHRIFT, GLEICHER NAME: " + eigen.map(wer).join("; ") + ". Vermutlich Familie.");
    if (fremd.length) z.push("  - GLEICHE ANSCHRIFT: " + fremd.map(wer).join("; ") + (rest > 0 ? " und " + rest + " weitere" : "") + "." + (v.hausZahl >= 3 ? " Dies deutet auf ein Gebäude mit Dienstwohnungen hin." : ""));
  }
  if (spur) z.push(...spurSchluesse(spur, l, jahr));
  return z.length ? ["  ERKENNTNISSE AUS DEM VERGLEICH", ...z, "  Es handelt sich um Schlussfolgerungen aus mehreren Quellen, nicht um Belege."] : [];
}
/** Was schon im Treffer selbst steht. Damit erscheint der Text sofort; der Rechner liefert danach nur noch Nachbarn, Namensvettern und Vergleich. */
const vorab = s => ({ im: [], namensvettern: 0, gleich: [["", feld(s, "Liste"), feld(s, "Diensteinheit-Nr."), feld(s, "Anschrift (laut Liste)"), feld(s, "PLZ (laut Liste)")]],
  vergleich: { reg: String(feld(s, "Reg.-Nr.")), einheit: "", oibe: /OibE/.test(feld(s, "Liste")), betrag: feld(s, "Betrag (laut Liste)"), rang: null, haus: [], hausZahl: 0 } });
/** Alles zu einer Person als kurzer Text in ganzen Sätzen. r: Antwort von webStationen, notizen: Antwort von webNotiz; beides kann fehlen. */
function kurzbericht(s, r, notizen) {
  const v = (r && r.vergleich) || {}, tag = String(feld(s, "Geburtsdatum")), jahr = /^\d\d\.\d\d\.\d{4}$/.test(tag) ? Number(tag.slice(-4)) : 0, art = String(feld(s, "Geschlecht"));
  const frau = /^w/i.test(art), mann = /^m/i.test(art), er = frau ? "sie" : mann ? "er" : "die Person", Er = er[0].toUpperCase() + er.slice(1), Ihre = frau ? "Ihre" : mann ? "Seine" : "Die";
  const nr = String(feld(s, "Diensteinheit-Nr.")).replace(/\D/g, "") || v.einheit || "", l = laufbahnRechnen(s), kreis = feld(s, "Wohnkreis um 1970"), reg = v.reg || "", punkt = t => t.replace(/\.$/, "") + ".", teile = [];
  // Wer, wo, als was
  let t = [feld(s, "Vorname"), feld(s, "Name")].filter(Boolean).join(" ") + (jahr ? ", geboren am " + tag + "," : "") + (istDynamo(nr) ? " wird in der Liste des MfS geführt" : " war laut Liste hauptamtlich beim MfS") + (nr ? ": " + punkt(dienststelle(nr).name) : ".");
  if (v.oibe) t += " " + Er + " wurde als Offizier im besonderen Einsatz (OibE) geführt und war somit verdeckt in einer anderen Einrichtung tätig.";
  const chef = leitetHier(r, nr);
  if (istDynamo(nr)) t += " Die SV Dynamo war die gemeinsame Sportvereinigung von MfS, Ministerium des Innern und Zollverwaltung. Nach dem Handbuch des Bundesarchivs war sie kein Bestandteil der Struktur des MfS, wurde aber in dessen Schlüssel der Diensteinheiten geführt. Hierzu zählen auch Sportler, Trainer und Personal der Klubs; der Eintrag allein belegt keine geheimdienstliche Tätigkeit." + (DYNAMO[nr] ? "" : " Welchem Klub oder Bereich diese Nummer zugeordnet war, ist nicht geklärt.");
  if (chef) t += " Eine veröffentlichte Liste der Einrichtungen (Wikipedia) führt eine Person dieses Namens als Leiter der " + chef.name + (chef.grad ? ", Dienstgrad " + chef.grad : "") + ". Name und Dienststelle stimmen überein; Personenidentität ist wahrscheinlich, jedoch nicht bestätigt.";
  teile.push(t);
  // Zeiten und Orte
  const m = reg.match(/^(?:[A-Z]+[\/, ]+)?(\d+\/(\d\d))(?:\/|,|$)/), wohnt = (r && r.gleich || []).map(g => g[3]).find(Boolean), z = [];
  if (kreis) z.push("Um 1970 war " + er + (/^Bezirk/.test(kreis) ? " im " : /^Berlin/.test(kreis) ? " in " : " im Kreis ") + kreis + " gemeldet.");
  if (m && m[2] >= "50" && m[2] <= "89" && jahr && 1900 + Number(m[2]) - jahr >= 17) z.push(Ihre + " Nummer " + m[1] + " deutet auf eine Registrierung im Jahr 19" + m[2] + ".");
  // Ist die Einstellung überliefert, erübrigt sich die Schätzung.
  if (l && !(notizen || []).some(n => /^\d{4}: Einstellung beim MfS im /.test(n[1]))) z.push("Ausgehend von der Vergütung begann die Dienstzeit " + beginnText(l) + (l.grade.length && l.grade.length < 4 ? "; möglicher Dienstgrad 1989: " + l.grade.map(g => g[0]).join(" oder ") : "") + ".");
  if (wohnt) z.push("Anschrift laut Liste: " + punkt(wohnt));
  if (z.length) teile.push(z.join(" "));
  // Abteilung nach dem Buchstaben, geprüft am Band des Bundesarchivs
  const funde = (notizen || []).map(n => n[1].replace(/\s+/g, " ").match(/^([\d.]+|Sport|Laufbahn): (.+?)\.? UNBESTÄTIGT, Quelle: (.+)$/)).filter(Boolean);
  const b = v.oibe && /^9615/.test(nr) && (reg.match(/, ?([A-Z])$/) || [])[1], abt = b && OIBE_BUCHSTABEN[b], name = abt && (abt === "SWT" ? "Leitung Wissenschaft und Technik" : ABT_HVA[abt]), ort = v.oibe ? oibeEinsatz(nr) : "";
  const band = funde.find(f => /^im Band zur HV A genannt bei /.test(f[2])), stelle = band && band[2].replace("im Band zur HV A genannt bei ", ""), q = [];
  if (name) q.push("Der Buchstabe " + b + " hinter der Nummer deutet auf: " + name + "." + (stelle ? stelle.includes(name) ? " Dies stimmt mit dem Band des Bundesarchivs zur HV A überein, der den Namen an derselben Stelle nennt." : " Der Band des Bundesarchivs zur HV A nennt den Namen dagegen bei: " + stelle + "." : ""));
  else if (stelle) q.push("Der Band des Bundesarchivs zur HV A nennt den Namen bei: " + stelle + ".");
  if (ort) q.push(ort);
  const rest = funde.filter(f => f !== band);
  if (rest.length) q.push("Veröffentlichte Quellen nennen: " + rest.slice(0, 5).map(f => f[1] + " " + f[2]).join("; ") + (rest.length > 5 ? "; weitere im Lebensweg" : "") + ".");
  if (funde.length) q.push("Personenidentität ist wahrscheinlich, jedoch nicht bestätigt.");
  if (q.length) teile.push(q.join(" "));
  // Was offen bleibt
  const offen = [];
  if (!r || r.ohne) offen.push("Der Abgleich mit den übrigen Einträgen war nicht verfügbar.");
  if (v.oibe && !ort) offen.push("Die Einsatzstelle ist nicht bekannt.");
  if (!v.oibe && !rest.length && !chef) offen.push("Die dort ausgeübte Tätigkeit ist nicht bekannt.");
  if (r && r.namensvettern) offen.push("Der Name ist in der Liste weitere " + (r.namensvettern === 1 ? "1 Mal" : r.namensvettern + " Mal") + " mit abweichendem Geburtsdatum enthalten.");
  if (r && r.im.length) offen.push("Im Blatt IM liegt ein übereinstimmender Eintrag vor, siehe Lebensweg.");
  if (offen.length) teile.push(offen.join(" "));
  return teile;
}
// Die übrigen Angaben kommen nach und ersetzen die Zeile "WIRD GEPRÜFT".
function stationenZeigen(s, block) {
  const uhr = setInterval(() => { if (!platz.isConnected && !seiten.some(x => x.alt.contains(platz))) return clearInterval(uhr); platz.textContent = "  ZUR PROBE: WIRD GEPRÜFT ... " + Math.floor((Date.now() - start) / 1000) + " SEK"; }, 1000), start = Date.now();
  const platz = [...block.children].find(e => /WIRD GEPRÜFT/.test(e.textContent)), name = [feld(s, "Name"), feld(s, "Vorname")].join(", ");
  const setzen = zeilen => {
    clearInterval(uhr);
    zeilen.forEach(text => { const d = document.createElement("div"); d.textContent = text; einzug(d, text); platz.before(d); });
    platz.remove();
    if (sitzung) leiste();
  };
  return aufruf("webStationen", [sitzung, person(s)]).then(r => {
    if (!r.ok) return void setzen(["  ZUR PROBE: NICHT ABRUFBAR."]);
    const zeilen = [], andere = [...new Set(r.gleich.map(g => g[0]).filter(n => glatt(n) !== glatt(name)))], n = r.namensvettern;
    const wohnung = [...new Set(r.gleich.filter(g => g[3] || (g[4] && !r.gleich.some(x => x[3].includes(g[4])))).map(g => { const plz = g[4] || (g[3].match(/\d{4}(?=\D*$)/) || [""])[0]; return (g[3] || "Postleitzahl " + g[4]) + (postOrt(plz) ? " (" + postOrt(plz) + ")" : ""); }))];
    wohnung.forEach(w => zeilen.push("  ANSCHRIFT LAUT LISTE: " + w));
    if (r.gleich.some(g => /^OibE/.test(g[1])) && r.gleich.some(g => !/^OibE/.test(g[1]))) zeilen.push("  STEHT IN BEIDEN LISTEN: MITARBEITER UND OFFIZIERE IM BESONDEREN EINSATZ.");
    andere.forEach(a => zeilen.push("  ANDERER NAME BEI GLEICHER PKZ: " + a));
    r.im.forEach(i => zeilen.push("  IM BLATT IM" + (i[5] ? "" : " (NUR NAME UND GEBURTSDATUM GLEICH)") + ": " + [i[0] && "Deckname " + i[0], i[1], i[2], i[3], i[4]].filter(Boolean).join(", ")));
    zeilen.push("  ZUR PROBE: " + (n ? "Den Namen gibt es noch " + n + "-mal mit anderem Geburtsdatum. Ein genauer Vergleich ist erforderlich." : "Kein weiterer Eintrag mit diesem Namen in der Mitarbeiterliste."));
    setzen(zeilen);
    return r;
  }).catch(() => void setzen(["  ZUR PROBE: NICHT ABRUFBAR."]));
}
function auskunft(nr) {
  const s = nimmTreffer(nr);
  if (!s) return zeile(nr ? "KEIN TREFFER MIT DIESER NUMMER." : "ERST EINE PERSON SUCHEN, DANN Z. B.  AUSKUNFT 1");
  vermerken("AUSKUNFT", titel(s));
  const kurz = lebensweg(s).length > 0 && !istIm();
  const block = blatt([
    strich("═"),
    "  A U S K U N F T   –   TREFFER " + nr,
    "  " + status(s),
    strich("═"),
    ...(kurz ? ["  KURZ GESAGT", strich("─")] : []),
    ...(kurz ? [] : [beleglage(s, {}, [])]),
    angaben(s, [], "  "),
    ...(einheitName(feld(s, "Diensteinheit-Nr.")) ? ["  " + fuellen("EINHEIT (SCHLÜSSEL)", 26, 22) + einheitGanz(feld(s, "Diensteinheit-Nr."))] : []),
    strich("─"),
    ...(lebensweg(s).length ? [...lebensweg(s), "  ZUR PROBE: WIRD GEPRÜFT ...", strich("─")] : []),
    "  ABGEFRAGT VON: " + benutzer,
    "  STAND DER ABFRAGE: " + new Date().toLocaleString("de-DE"),
    ...(istIm() ? ["  " + (feld(s, "Quelle") ? "" : "ACHTUNG: OHNE QUELLE. ") + "Angabe aus dem eigenen Blatt IM, nicht amtlich bestätigt.",
      "  WICHTIG: Eine Registrierung belegt keine inoffizielle Mitarbeit. Erfassungen erfolgten auch ohne tatsächliche Zusammenarbeit oder bestanden nach Abbruch der Verbindung fort."] : []),
    ...(istVerfolgt() ? ["  Angaben aus veröffentlichter Quelle."] : []),
    ...(istStaat() ? ["  WICHTIG: " + (/Staatssicherheit/.test(feld(s, "Bereich")) ? "" : "Der Eintrag belegt keine Verbindung zum Ministerium für Staatssicherheit. ") + "Angaben aus Wikipedia, Wikidata und Findbüchern des Bundesarchivs, nicht amtlich bestätigt."] : []),
    "  HINWEIS: Namensgleichheit ist kein Identitätsnachweis. Geburtsdatum und weitere Angaben sind zu prüfen.",
    ...(feld(s, "Wohnkreis um 1970") ? ["  WOHNKREIS: aus der PKZ abgeleitet, eigene Zuordnung, nicht amtlich."] : []),
    strich("═")
  ]);
  [...block.children].find(e => e.textContent === "  " + status(s)).classList.add("invers");
  const nachProbe = kurz && [...block.children].find(e => /WIRD GEPRÜFT/.test(e.textContent)).nextSibling;
  const stationen = lebensweg(s).length ? stationenZeigen(s, block) : null, notizen = notizenZeigen(s, block), spalten = kopf;
  if (kurz) {
    const kinder = [...block.children], oben = kinder.find(e => e.textContent === "  KURZ GESAGT"), unten = nachProbe;
    let r = vorab(s), n = [], alt = [], bereit = 0; // die Beleglage erst, wenn beide Antworten da sind
    const zeigen = () => {
      if (!sitzung) return;
      // Inzwischen kann eine andere Suche mit anderen Spalten offen sein.
      const jetzt = kopf;
      kopf = spalten;
      try {
        const neu = (satz, klasse) => { const d = document.createElement("div"); d.textContent = satz; klasse ? d.className = klasse : einzug(d, satz); return d; };
        const e = erkenntnisse(s, r.vergleich, r, n.spur), vorn = [...(bereit > 1 ? [neu(beleglage(s, r, n))] : []), ...kurzbericht(s, r, n).map(satz => neu(satz, "absatz"))], hinten = (e.length ? [...e, strich("─")] : []).map(satz => neu(satz));
        alt.forEach(d => d.remove());
        oben.after(...vorn);
        unten.after(...hinten);
        alt = [...vorn, ...hinten];
      } finally { kopf = jetzt; }
      leiste();
    };
    zeigen();
    stationen.then(antwort => { bereit++; r = antwort || Object.assign(r, { ohne: true }); if (r.biografie) lebenslaufKnopf(r.biografie, "LEBENSLAUF: " + r.biografie, block); (r.weitere || []).forEach(x => lebenslaufKnopf(["Name", "Vorname", "Geburtsdatum"].map(k => s[spalten.indexOf(k)]).join(" "), x[0].toUpperCase() + (x[3] ? ", GESTORBEN " + x[3] : ": AUCH DORT ERFASST"), block, x[0] === "Verfolgte" ? "VERFOLGTE " : "STAAT ")); const chef = leitetHier(r, String(s[spalten.indexOf("Diensteinheit-Nr.")] || "").replace(/\D/g, "") || (r.vergleich || {}).einheit || ""); if (chef) lebenslaufKnopf(chef.stelle, "DIENSTSTELLE: " + chef.stelle, block, "KREIS "); zeigen(); });
    notizen.then(antwort => { bereit++; n = antwort; if (n.some(z => /als Führungsoffizier bei/.test(z[1]))) lebenslaufKnopf(feld(s, "Name") || String(s[spalten.indexOf("Name")]), "VORGÄNGE DIESES FÜHRUNGSOFFIZIERS", block, "PERSON SUCHEN IM "); if (n.spur) lebenslaufKnopf(String(nr), "VERKNÜPFUNGEN ZU ANDEREN PERSONEN", block, "VERKNÜPFUNGEN "); zeigen(); });
  }
  if (istVerfolgt()) { verfahrenZu(s, block); zustaendigkeit(s, block); }
  letzte = nr;
  naechste(s, nr, "AKTE");
}
// Die sinnvollen nächsten Schritte zu einer Person
function naechste(s, nr, mit) {
  if (istVerfolgt()) return wieWeiter([...tageZu(s), ["GLEICHER NAME IN ALLEN LISTEN", "PERSON SUCHEN " + [feld(s, "Name"), feld(s, "Vorname")].join(" ").trim()], ["VERFOLGTE: " + feld(s, "Schicksal").toUpperCase(), "VERFOLGTE " + feld(s, "Schicksal")], ["DRUCKEN", "DRUCKEN"], ["NOTIZEN ANSEHEN UND ÄNDERN", "NOTIZ " + nr]]);
  if (istStaat()) return wieWeiter([["GLEICHER NAME IN ALLEN LISTEN", "PERSON SUCHEN " + [feld(s, "Name"), feld(s, "Vorname")].join(" ").trim()], [feld(s, "Bereich").toUpperCase(), "STAAT " + feld(s, "Bereich")], ["DRUCKEN", "DRUCKEN"], ["NOTIZEN ANSEHEN UND ÄNDERN", "NOTIZ " + nr]]);
  if (istIm()) return wieWeiter([["GLEICHER NAME IN ALLEN LISTEN", "PERSON SUCHEN " + [feld(s, "Name"), feld(s, "Vorname")].join(" ").trim()], ["DRUCKEN", "DRUCKEN"], ["IN EINE MAPPE LEGEN", "ABLEGEN " + nr], ["NOTIZEN ANSEHEN UND ÄNDERN", "NOTIZ " + nr]]);
  const einheitNr = String(feld(s, "Diensteinheit-Nr.")).replace(/\D/g, "");
  wieWeiter([mit === "AKTE" ? ["AKTE: PERSON UND DIENSTEINHEIT", "AKTE " + nr] : ["AUSKUNFT ZUR PERSON", "AUSKUNFT " + nr],
    ["PERSONENKENNZAHL PRÜFEN", "PKZ " + nr],
    ["NOTIZ SCHREIBEN", () => { neueSeite(); anker = zeile("NOTIZ ZU " + titel(s).toUpperCase()); notizFragen(nr); }],
    ["AUF DIE MERKLISTE SETZEN", "MERKEN " + nr], ["NOTIZEN ANSEHEN UND ÄNDERN", "NOTIZ " + nr], ["LEBENSDATEN ERGÄNZEN (STERBEDATUM, BERUF ...)", "LEBENSDATEN " + nr],
    ...(ausIm(s) ? [] : [["IM NETZ SUCHEN", "WEBSUCHE " + nr]]),
    ["DRUCKEN", "DRUCKEN"], ["LAUFBAHN: DIENSTBEGINN UND DIENSTGRAD", "LAUFBAHN " + nr], ["BEZIEHUNGSNETZ ALS BILD", "NETZ " + nr], ["UMFELD: KOLLEGEN UND NAMENSVETTERN", "UMFELD " + nr], ...(ausIm(s) ? [] : [["IN ARCHIVEN SUCHEN", "ARCHIVE " + nr]]), ["IN EINE MAPPE LEGEN", "ABLEGEN " + nr]].concat(einheitNr.length > 1 ? [["DIENSTEINHEIT " + punkte(einheitNr), "ORGANISATION " + punkte(einheitNr)], ...querZu(einheitNr)] : []));
}

/* ---------- Akte: Person und Diensteinheit auf einem Blatt ---------- */
function akte(n) {
  const nummer = n ? Number(n) : letzte;
  const s = nimmTreffer(nummer);
  if (!s) return zeile(n ? "KEIN TREFFER MIT DIESER NUMMER." : "ZUERST EINE AUSKUNFT AUFRUFEN.");
  const nr = String(feld(s, "Diensteinheit-Nr.")).replace(/\D/g, "");
  server("webDossier", [sitzung, nr, infoSchluessel(nr), titel(s)], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    const info = r.info;
    let teil = ["  Zu dieser Einheit liegen keine Angaben aus dem Handbuch vor."];
    if (info) teil = (info.sitz ? ["  DIENSTSITZ: " + info.sitz] : [])
      .concat(info.aufgaben.length ? ["", "  AUFGABEN:"].concat(info.aufgaben.map(a => "  - " + a)) : [])
      .concat(info.leitung.length ? ["", "  LEITUNG:"].concat(info.leitung.map(l => "  " + l)) : [])
      .concat(info.personal ? ["", "  PERSONALBESTAND: " + info.personal] : [])
      .concat((info.beispiele || []).length ? ["", "  BESONDERES:"].concat(info.beispiele.map(a => "  - " + a)) : [])
      .concat(info.hinweis ? ["", "  " + info.hinweis] : [], ["", "  Quelle: " + (info.quelle || "MfS-Handbuch 1989 (BStU / Bundesarchiv), S. " + info.seite)]);
    const block = blatt([
      strich("═"), "  A K T E   –   " + titel(s).toUpperCase(), strich("═"),
      "  ANGABEN ZUR PERSON", angaben(s, [], "  "),
      strich("─"), ...(lebensweg(s).length ? [...lebensweg(s), strich("─")] : []),
      "  DIENSTEINHEIT " + (nr ? punkte(nr) + "  " + einheitGanz(nr) : "nicht angegeben"),
    ].concat(nr ? teil : [], [
      strich("─"),
      "  Die Angaben zur Diensteinheit beschreiben die Einheit, nicht die Tätigkeit dieser Person.",
      "  Namensgleichheit ist kein Identitätsnachweis.",
      "  ERSTELLT VON: " + benutzer + "   " + new Date().toLocaleString("de-DE"),
      strich("═")]));
    notizenZeigen(s, block);
    letzte = nummer;
    naechste(s, nummer, "AUSKUNFT");
  });
}

/* ---------- Diensteinheiten: Schlüssel und Gliederung ---------- */
// Quelle: MfS-Handbuch "Die Organisationsstruktur des MfS 1989", Anhang 9.1 und Inhaltsverzeichnis.
const GLIEDERUNG = [
  ["MINISTER: Armeegeneral Erich Mielke", [
    ["999911", "Sekretariat", "Sekretariat des Ministers"],
    ["9902", "HA II", "Spionageabwehr"], ["9951", "Abt. M", "Postkontrolle"],
    ["9909", "HA IX", "Untersuchungsorgan"], ["9910", "Abt. X", "Internat. Verbindungen"],
    ["9914", "Abt. XIV", "Haft, Strafvollzug"], ["9926", "Abt. 26", "Telefonüberwachung"],
    ["9560", "AGM", "Arbeitsgruppe d. Ministers"], ["18", "WR", "Wachregiment Dzierzynski"],
    ["9978", "Abt. Fin.", "Finanzen"], ["9955", "BdL", "Büro der Leitung"],
    ["9949", "BdZL", "SV Dynamo"], ["9940", "HA KuSch", "Kader und Schulung"],
    ["17", "HS", "Hochschule des MfS"], ["9977", "ZMD", "Medizinischer Dienst"],
    ["9943", "HA PS", "Personenschutz"], ["9953", "ZAIG", "Auswertung, Information"],
    ["9912", "Abt. XII", "Zentrale Auskunft"], ["9913", "Abt. XIII", "Rechenstation"],
    ["9944", "RS", "Rechtsstelle"]]],
  ["STELLVERTRETER: Generaloberst Mittig", [
    ["9818", "HA XVIII", "Volkswirtschaft"], ["9819", "HA XIX", "Verkehr, Post"],
    ["9820", "HA XX", "Staat, Kirche, Kultur"], ["9827", "AG BKK", "Komm. Koordinierung"],
    ["9863", "AG E", "Operative Technik"], ["9880", "VRD", "Rückwärtige Dienste"],
    ["9854", "ZAGG", "Geheimnisschutz"], ["9850", "ZOS", "Operativstab"]]],
  ["STELLVERTRETER: Generalleutnant Neiber", [
    ["9701", "HA I", "Armee, Grenztruppen"], ["9706", "HA VI", "Passkontrolle, Tourismus"],
    ["9707", "HA VII", "MdI, Volkspolizei"], ["9708", "HA VIII", "Beobachtung, Ermittlung"],
    ["9717", "AG XVII", "Besucherbüros West-Berlin"], ["9722", "HA XXII", "Terrorabwehr"],
    ["9729", "ZKG", "Flucht, Übersiedlung"]]],
  ["STELLVERTRETER: Generalleutnant Schwanitz", [
    ["9403", "HA III", "Funkaufklärung"], ["9411", "Abt. XI", "Chiffrierwesen"],
    ["9464", "BCD", "Bewaffnung, Chemie"], ["9465", "Abt. N", "Nachrichtenwesen"],
    ["9430", "OTS", "Operativ-Techn. Sektor"]]],
  ["STELLVERTRETER: Generaloberst Großmann", [
    ["9615", "HV A", "Auslandsaufklärung"]]],
  ["BEZIRKSVERWALTUNGEN", [
    ["01", "BV", "Rostock"], ["02", "BV", "Schwerin"], ["03", "BV", "Neubrandenburg"],
    ["04", "BV", "Potsdam"], ["05", "BV", "Frankfurt/Oder"], ["06", "BV", "Cottbus"],
    ["07", "BV", "Magdeburg"], ["08", "BV", "Halle"], ["09", "BV", "Erfurt"],
    ["10", "BV", "Gera"], ["11", "BV", "Suhl"], ["12", "BV", "Dresden"],
    ["13", "BV", "Leipzig"], ["14", "BV", "Karl-Marx-Stadt"], ["15", "BV", "Berlin"]]]
];
// Weitere Schlüsselnummern der Leitung (volle sechs Ziffern)
const LEITUNG = { "949411": "Sekretariat StM Schwanitz", "949907": "StM Schwanitz", "979711": "Sekretariat StM Neiber",
  "979904": "StM Neiber", "989811": "Sekretariat StM Mittig", "989903": "StM Mittig", "999901": "Minister", "906540": "Abt. N X (Diplomatenfunk)", "994100": "SED-Kreisleitung im MfS" };
const EINTRAEGE = [].concat(...GLIEDERUNG.map(g => g[1]));
// Einheiten 30 xx xx: Sportvereinigung Dynamo. Selbst ermittelt aus Wohnkreisen und veröffentlichten Sportlerbiografien, nicht amtlich.
// 30 83 00 nach der Erklärung der Betroffenen in „die andere“ 15/1991, Beilage S. VIII.
const DYNAMO = Object.fromEntries("31 Berlin|32 Leipzig|33 Dresden|34 Karl-Marx-Stadt|35 Erfurt|36 Gera|37 Suhl|38 Halle|39 Magdeburg|40 Potsdam|41 Cottbus|42 Frankfurt/Oder|43 Rostock|44 Schwerin|45 Neubrandenburg".split("|").map(t => ["30" + t.slice(0, 2) + "00", "Bezirk " + t.slice(3)])
  .concat([["304700", "SC Dynamo Berlin"], ["304800", "SC Dynamo Klingenthal"], ["305100", "SG Dynamo Weißwasser"], ["305300", "SG Dynamo Zinnwald"], ["305400", "SG Dynamo Luckenwalde"], ["305500", "BFC Dynamo"], ["305600", "SG Dynamo Potsdam"], ["305700", "SG Dynamo Dresden"], ["308300", "Sportmedizinischer Dienst"]]));
const istDynamo = nr => /^30\d{4}$/.test(String(nr).replace(/\D/g, ""));
function einheitName(nr) {
  const n = String(nr).replace(/\D/g, "");
  if (!n) return "";
  if (LEITUNG[n]) return LEITUNG[n];
  if (istDynamo(n)) return "SV Dynamo" + (DYNAMO[n] ? " (" + DYNAMO[n] + ")" : "");
  // Längste passende Schlüsselnummer
  const e = EINTRAEGE.filter(x => n.indexOf(x[0]) === 0).sort((a, b) => b[0].length - a[0].length)[0];
  if (e) return e[1] === "BV" ? "BV " + e[2] : e[1] + " (" + e[2] + ")";
  return "";
}
function organigramm() {
  server("webOrganigramm", [sitzung], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    const codes = Object.keys(r.zahlen);
    const zaehlen = anfang => codes.filter(c => c.indexOf(anfang) === 0).reduce((a, c) => a + r.zahlen[c], 0);
    const max = Math.max(1, ...EINTRAEGE.map(e => zaehlen(e[0])));
    let erfasst = 0;
    linie();
    zeile("ORGANISATION DES MfS, STAND 1989", "invers");
    zeile("Zahl = Einträge im Datenbestand", "dim");
    GLIEDERUNG.forEach(([kopfzeile, liste]) => {
      zeile("");
      zeile("╔ " + kopfzeile);
      liste.forEach(([nr, kurz, lang], i) => {
        const n = zaehlen(nr);
        erfasst += n;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "treffer";
        b.textContent = (i === liste.length - 1 ? "╚═ " : "╟─ ") + kurz.padEnd(schmal() ? 10 : 12) + lang.padEnd(schmal() ? 28 : 29) +
          String(n).padStart(6) + (schmal() ? "" : "  " + "█".repeat(n ? Math.max(1, Math.round(n / max * 14)) : 0));
        b.onclick = () => { if (!wartet) befehl("EINHEIT " + punkte(nr)); };
        schirm.appendChild(b);
      });
    });
    const leitung = codes.filter(c => LEITUNG[c]).reduce((a, c) => a + r.zahlen[c], 0);
    zeile("");
    zeile("LEITUNG UND SEKRETARIATE DER STELLVERTRETER: " + leitung);
    zeile("NUMMERN OHNE ZUORDNUNG: " + (r.gesamt - erfasst - leitung));
    zeile("Quelle: MfS-Handbuch 'Organisationsstruktur 1989' (BStU / Bundesarchiv).", "dim");
    zeile("Eintrag anklicken für die Grafik dieser Einheit.", "dim");
    zumEnde();
  });
}

/* ---------- Dossier einer Diensteinheit, Schritt für Schritt ---------- */
let dialog = null;   // wartet auf J oder N
function frageJN(text, ja, nein) {
  dialog = { text: text, ja: ja, nein: nein };
  frage(text + " (J/N)?");
  leiste();
  zumEnde();
}
// Zeilen nacheinander ausgeben, wie auf einem langsamen Bildschirm.
function stueckweise(zeilen, dann) {
  wartet = true;
  $("eingabezeile").classList.add("wartet");
  let i = 0;
  const naechste = () => {
    if (i < zeilen.length) { zeile(zeilen[i++]); return setTimeout(naechste, 90); }
    wartet = false;
    $("eingabezeile").classList.remove("wartet");
    fokus();
    dann();
    zumEnde();
  };
  naechste();
}
/** Schlüssel für die Angaben: längste passende Einheit; Objektdienststellen zählen nicht als Kreisdienststelle. */
function infoSchluessel(nr) {
  const e = nr && EINTRAEGE.filter(x => nr.indexOf(x[0]) === 0).sort((a, b) => b[0].length - a[0].length)[0];
  return !e ? "" : /^\d\d00\d\d$/.test(nr) && /Objektdienststelle/.test(dienststelle(nr).name) ? "OD" : e[0];
}
const infoQuelle = info => info.quelle || "MfS-Handbuch 1989, S. " + info.seite;
function dossier(eingegeben) {
  const nr = String(eingegeben).replace(/\D/g, "");
  if (nr.length < 2 || nr.length > 6) return zeile("BITTE SO:  DIENSTEINHEIT 97 01 00");
  const e = EINTRAEGE.filter(x => nr.indexOf(x[0]) === 0).sort((a, b) => b[0].length - a[0].length)[0];
  server("webDossier", [sitzung, nr, infoSchluessel(nr)], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    const info = r.info, schritte = [];
    if (info && info.aufgaben.length) schritte.push(["AUFGABEN ANZEIGEN", "AUFGABEN",
      info.aufgaben.map(a => "  - " + a)]);
    if (info && (info.beispiele || []).length) schritte.push(["BESONDERES ANZEIGEN", "BESONDERES", info.beispiele.map(a => "  - " + a)]);
    if (info && (info.leitung.length || info.personal)) schritte.push(["LEITUNG UND PERSONAL ANZEIGEN", "LEITUNG UND PERSONAL (LAUT HANDBUCH)",
      info.leitung.map(l => "  " + l).concat(info.personal ? ["", "  PERSONALBESTAND: " + info.personal] : [])]);
    if (info && info.gliederung.length) schritte.push(["GLIEDERUNG ANZEIGEN (" + info.gliederung.length + " STELLEN)", "GLIEDERUNG",
      info.gliederung.map(g => "  " + (/^(Referat|Unterabteilung)/.test(g) ? "   " : "") + "· " + g)]);
    const weiter = k => {
      if (k < schritte.length) {
        const [text, titelzeile, inhalt] = schritte[k];
        return frageJN(text, () => {
          zeile("");
          zeile(titelzeile, "invers");
          portion(inhalt, 0, () => weiter(k + 1));
        }, () => weiter(k + 1));
      }
      if (!r.gesamt) return ende();
      frageJN("STATISTIK AUS DEM DATENBESTAND", () => einheit(r.nr, () => namen()), namen);
    };
    const portion = (inhalt, ab, dann) => stueckweise(inhalt.slice(ab, ab + 20), () => {
      const rest = inhalt.length - ab - 20;
      if (rest > 0) return frageJN("WEITERE " + Math.min(rest, 20) + " VON " + rest + " ZEILEN", () => portion(inhalt, ab + 20, dann), dann);
      dann();
    });
    const namen = () => {
      if (r.nr.length !== 6) { zeile("NAMENSLISTE: DIENSTEINHEIT MIT SECHS ZIFFERN EINGEBEN.", "dim"); return ende(); }
      frageJN("NAMEN DER MITARBEITER ANZEIGEN", () => mitglieder(r.nr), ende);
    };
    const ende = () => { zeile("ENDE DER AUSKUNFT ZUR DIENSTEINHEIT."); frage("BEFEHL:"); wieWeiter([...(r.gesamt ? [["ZAHLEN AUS DEM DATENBESTAND", "EINHEIT " + punkte(r.nr)]] : []), ...querZu(r.nr), ["ALLE DIENSTEINHEITEN", "ORGANISATION"]]); };

    linie();
    const kopfzeilen = ["DIENSTEINHEIT " + punkte(r.nr) + "  " + einheitGanz(r.nr), ""];
    if (e && e[1] !== "BV" && e[0] !== r.nr.slice(0, e[0].length)) kopfzeilen.pop();
    if (info && info.sitz) kopfzeilen.push(fuellen("DIENSTSITZ", 24, 21) + info.sitz);
    kopfzeilen.push(fuellen("EINTRÄGE IM BESTAND", 24, 21) + r.gesamt);
    if (info) kopfzeilen.push(fuellen("QUELLE", 24, 21) + infoQuelle(info), ...(info.hinweis ? ["", info.hinweis] : []));
    else kopfzeilen.push("ZU DIESER NUMMER LIEGEN KEINE ANGABEN AUS DEM HANDBUCH VOR.");
    stueckweise(kopfzeilen, () => weiter(0));
  });
}

/* ---------- Grafik der Diensteinheiten ---------- */
const punkte = nr => nr.replace(/(\d\d)(?=\d)/g, "$1 ");
// Balkendiagramm aus Blockzeichen; mit "klick" wird jede Zeile anwählbar.
function balken(werte, gesamt, name, klick, hoechster) {
  const max = hoechster || Math.max(...werte.map(w => w[1]));
  werte.forEach(([k, n]) => {
    const lang = Math.max(1, Math.round(n / max * 30));
    const zahlen = String(n).padStart(6) + (n / gesamt * 100).toFixed(1).replace(".", ",").padStart(6) + " %";
    const spalte = (text, breite) => (text.length > breite ? text.slice(0, breite - 1) + "…" : text).padEnd(breite);
    // Schmal: Balken unter der Zeile statt daneben
    const text = schmal() ? "  " + spalte(name(k), 32) + zahlen + "\n  " + "█".repeat(lang)
      : "  " + spalte(name(k), 34) + " " + "█".repeat(lang).padEnd(31) + zahlen;
    if (!klick) return zeile(text);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "treffer";
    b.textContent = text;
    b.onclick = () => { if (!wartet) klick(k); };
    schirm.appendChild(b);
  });
}
function einheit(nr, dann) {
  server("webEinheit", [sitzung, nr, false], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    linie();
    zeile(r.nr ? ("DIENSTEINHEIT " + punkte(r.nr) + "  " + einheitGanz(r.nr)).trim() : "ALLE DIENSTEINHEITEN", "invers");
    if (!r.gesamt) return zeile("KEINE EINTRÄGE.");
    zeile("EINTRÄGE: " + r.gesamt.toLocaleString("de-DE") + (r.mittel ? "    BETRAG IM MITTEL (LAUT LISTE): " + r.mittel.toLocaleString("de-DE") : ""));
    if (r.gruppen.length) {
      zeile("");
      zeile("VERTEILUNG, GRÖSSTE ZUERST (ANKLICKEN ODER  EINHEIT <NUMMER>):");
      const oben = r.gruppen.slice(0, 20), klick = k => befehl("EINHEIT " + punkte(k)), name = k => punkte(k) + "  " + ((r.nr && (abteilung(k.padEnd(6, "0")) || (einheitGanz(k).match(/(?:Kreis|Objekt)dienststelle .*/) || [""])[0]).replace("Abt. VI, P", "P").replace("Kreisdienststelle ", "KD ").replace("Objektdienststelle ", "OD ") || einheitName(k) || LEITUNG[k.padEnd(6, "0")] || (k === "30" ? "SV Dynamo" : "") || (r.nr ? einheitName(r.nr) : "")).trim() || "Bedeutung nicht bekannt");
      balken(oben, r.gesamt, name, klick);
      const rest = r.gruppen.slice(20);
      if (rest.length) {
        const mehr = document.createElement("button"); mehr.type = "button"; mehr.className = "treffer";
        mehr.textContent = "  ... " + rest.length + " WEITERE MIT ZUSAMMEN " + rest.reduce((a, g) => a + g[1], 0) + " ZEIGEN";
        mehr.onclick = () => { if (wartet) return; const danach = [...schirm.children].slice([...schirm.children].indexOf(mehr) + 1); mehr.remove(); balken(rest, r.gesamt, name, klick, r.gruppen[0][1]); danach.forEach(e => schirm.appendChild(e)); };
        schirm.appendChild(mehr);
      }
    }
    zeile("");
    zeile("GESCHLECHT:");
    balken(r.geschlecht, r.gesamt, k => k);
    zeile("");
    zeile("GEBURTSJAHRZEHNT:");
    balken(r.jahrzehnte, r.gesamt, k => k);
    if (r.nr && !dann && findbuecher(r.nr).length) {
      zeile("");
      zeile("AKTEN DIESER EINHEIT IM BUNDESARCHIV:");
      auswahl = [];
      linkKnoepfe(findbuecher(r.nr));
    }
    if (r.nr && !dann) wieWeiter([["AUFGABEN, LEITUNG, GLIEDERUNG", "ORGANISATION " + punkte(r.nr)], ["PROFIL: VERGLEICH MIT DEM GANZEN MFS", "PROFIL " + punkte(r.nr)]]
      .concat(r.nr.length === 6 ? [["NAMEN DIESER EINHEIT", "MITGLIEDER " + punkte(r.nr)]] : [], querZu(r.nr)));
    if (dann) dann();
    zumEnde();
  });
}
function mitglieder(nr, filter = "") {
  server("webEinheit", [sitzung, nr, filter || true], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    kopf = r.kopf;
    treffer = [];
    letzte = 0;
    auswahl = [];
    linie();
    zeile("DIENSTEINHEIT " + punkte(r.nr) + "  -  " + r.gesamt + " EINTRÄGE" + (filter ? " ZU " + filter.toUpperCase() : ""), "invers");
    if (!filter && r.gesamt > 20) zeile("EINGRENZEN: MITGLIEDER " + punkte(r.nr) + " M  ODER  ... 1950", "dim");
    if (r.gesamt) zeile("EINZELHEITEN: ZAHL EINGEBEN ODER ANTIPPEN.", "dim");
    namensliste([r.personen], [r.gesamt], [], ab => aufruf("webEinheit", [sitzung, nr, filter || true, ab]));
    zumEnde();
  });
}

/* ---------- Web-Suche ---------- */
// An Startpage gehen Name und eigene Wörter, auf Wunsch das Geburtsdatum, nie PKZ oder Anschrift.
function netzAdresse(s, zusatz) {
  const name = '"' + [feld(s, "Vorname"), feld(s, "Name")].filter(Boolean).join(" ") + '"';
  return "https://www.startpage.com/sp/search?query=" + encodeURIComponent((name + " " + zusatz).trim());
}
function netzLink(s, zusatz) {
  const a = document.createElement("a");
  a.className = "netz";
  a.href = netzAdresse(s, zusatz);
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = "[ STARTPAGE" + (zusatz ? " + " + zusatz.toUpperCase() : "") + " ]";
  schirm.appendChild(a);
  return a;
}
// Die Frage geht an Claude (claude.ai, eigenes Abo). Übergeben wird, was die Person eindeutig macht (suchAngaben), damit keine Namensvettern
// kommen. PKZ, Straße und Gehalt bleiben hier: Im Netz stehen sie nicht, zum Eingrenzen helfen sie also nicht.
let auswahl = [];   // nummerierte Knöpfe, per Zahl wählbar
// Öffnet den Link als kleines Fenster mitten über der App (claude.ai lässt sich nicht einbetten).
function alsFenster(a) {
  a.addEventListener("click", e => {
    const b = Math.min(760, screen.availWidth), h = Math.min(640, screen.availHeight);
    const links = Math.max(0, Math.round((window.screenX || 0) + (window.outerWidth - b) / 2));
    const oben = Math.max(0, Math.round((window.screenY || 0) + (window.outerHeight - h) / 2));
    const w = window.open(a.href, "argus_suche", "popup,width=" + b + ",height=" + h + ",left=" + links + ",top=" + oben);
    if (!w) return; // blockiert: der Link öffnet sich wie gewohnt
    w.opener = null;
    e.preventDefault();
  });
  return a;
}
function websuche(nr, zusatz) {
  const s = nimmTreffer((nr ? Number(nr) : letzte));
  if (!s) return zeile(nr ? "KEIN TREFFER MIT DIESER NUMMER." : "ZUERST EINE AUSKUNFT AUFRUFEN.");
  if (fremd()) return zeile("NAMEN AUS DIESER LISTE GIBT ARGUS NICHT INS NETZ.");
  zusatz = zusatz || "";
  const name = [feld(s, "Vorname"), feld(s, "Name")].filter(Boolean).join(" ");
  vermerken("WEB-SUCHE", name + (zusatz ? " / " + zusatz : ""));
  const tag = String(feld(s, "Geburtsdatum")), datum = /^\d\d\.\d\d\.\d{4}$/.test(tag) ? tag : "";
  linie();
  zeile('FRAGE: WAS WEISST DU ÜBER "' + name.toUpperCase() + '"?' + (zusatz ? "  (" + zusatz.toUpperCase() + ")" : ""));
  zeile("DAS WIRD ZUM EINGRENZEN MITGEGEBEN:", "dim");
  const liste = document.createElement("div");
  schirm.appendChild(liste);
  const a = document.createElement("a");
  a.className = "netz";
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = "[ FRAGE AN CLAUDE STELLEN ]";
  const bekannt = suchAngaben(s), nachname = String(feld(s, "Name")); // jetzt lesen: Später kann eine andere Suche offen sein.
  const fuellenMit = notizen => {
    const angaben = bekannt.concat(notizen.map(n => n[1].replace(/\s+/g, " ")).filter(stationJahr).slice(0, 8).map(t => t.slice(0, 160)));
    a.href = "https://claude.ai/new?q=" + encodeURIComponent(suchFrage(name, nachname, datum, angaben, zusatz));
    liste.replaceChildren(...angaben.map(t => { const d = document.createElement("div"); d.textContent = "  - " + t; einzug(d, d.textContent); return d; }));
  };
  fuellenMit([]);
  alsFenster(a);
  auswahl = [a, alsFenster(netzLink(s, zusatz)), ...(datum ? [alsFenster(netzLink(s, (datum + " " + zusatz).trim()))] : [])];
  auswahl.forEach((link, i) => {
    const d = zeile("  " + (i + 1) + "  ");
    d.appendChild(link);
  });
  zeile("AUSWAHL: ZAHL EINGEBEN ODER ANTIPPEN.", "dim");
  zumEnde();
  // Lebensdaten und Funde kommen nach und gehen dann ebenfalls mit.
  aufruf("webNotiz", [sitzung, person(s), ""]).then(r => { if (r.ok && r.notizen.length) fuellenMit(r.notizen); }, () => {});
}
/** Was wir über die Person wissen und was im Netz beim Wiedererkennen hilft. Freie Notizen bleiben hier, nur Stationen mit Jahr gehen mit. */
function suchAngaben(s) {
  const nr = String(feld(s, "Diensteinheit-Nr.")).replace(/\D/g, ""), art = String(feld(s, "Geschlecht")), kreis = feld(s, "Wohnkreis um 1970"), geb = feld(s, "Geburtsdatum");
  return [geb ? "Geboren am " + geb : "", /^w/i.test(art) ? "Frau" : /^m/i.test(art) ? "Mann" : "", kreis ? "Wohnkreis um 1970: " + kreis : "",
    "Laut Liste bis 1989 hauptamtlich beim MfS der DDR" + (nr ? ", " + dienststelle(nr).name.replace(/\.$/, "") : "")].filter(Boolean);
}
function suchFrage(name, nachname, datum, angaben, zusatz) {
  return ['Suche im Netz nach einer bestimmten Person: "' + name + '".', "",
    "Das ist über sie bekannt (aus einer Namensliste, ungeprüft):", ...angaben.map(t => "- " + t), ...(zusatz ? ["- Stichworte: " + zusatz] : []), "",
    "So gehst du vor:",
    '- Suche nach "' + name + '" und "' + nachname + ", " + name.slice(0, -nachname.length).trim() + '"' + (datum ? ", jeweils auch mit " + datum + " und " + datum.slice(-4) : "") + ", dazu mit Ort und Dienststelle.",
    "- Vergleiche jeden Treffer mit den Angaben oben. " + (datum ? "Ein anderes Geburtsdatum oder Geburtsjahr heißt: andere Person." : "Die Namensgleichheit allein ist nicht ausreichend."),
    "- Wer nicht passt, gehört nicht in die Antwort zur Person, auch wenn es sonst nichts gibt.", "",
    "Antworte auf Deutsch in genau diesem Aufbau:",
    "1. Ergebnis in ein bis zwei Sätzen: gefunden oder nicht, und wie sicher (sicher, wahrscheinlich, unsicher).",
    '2. Die gesuchte Person: Liste nach Jahren, "Jahr: Angabe" mit Link und dem Merkmal, das übereinstimmt.',
    '3. "Möglich, aber nicht belegt": Treffer ohne Geburtsdatum, die zu Ort, Beruf oder Zeit passen.',
    '4. "Namensvettern": andere Personen, je eine Zeile mit dem Grund für den Ausschluss.', "",
    "Nenne keine Privatanschriften, Telefonnummern oder Familienangehörigen. Stelle keine Vermutungen an.",
    "Findest du nichts Passendes, sage genau das."].join("\n");
}

/* ---------- Notizen und Personenkennzahl ---------- */
const treffernummer = n => nimmTreffer((n ? Number(n) : letzte)) ||
  void zeile(n ? "KEIN TREFFER MIT DIESER NUMMER." : "ZUERST EINE AUSKUNFT AUFRUFEN.");
const person = s => ["Name", "Vorname", "Geburtsdatum", "PKZ"].map(k => String(feld(s, k)));
const notizZeilen = liste => liste.map(([tag, text]) => "  - " + tag + "  " + text.replace(/\s+/g, " "));
// Eine Notiz, die mit Datum oder Jahr und Doppelpunkt beginnt ("25.01.2023: gestorben"), ist eine Station im Lebensweg.
const stationJahr = text => Number((text.match(/^(?:\d\d\.\d\d\.)?(\d{4}): /) || [0, 0])[1]);
function stationZeile(s, text) {
  const tag = (text.match(/^(\d\d)\.(\d\d)\.(\d{4}): gestorben/) || []).slice(1).reverse().join(""), geb = String(feld(s, "Geburtsdatum")).split(".").reverse().join("");
  const alter = tag && /^\d{8}$/.test(geb) ? ", mit " + Math.floor((tag - geb) / 10000) + " Jahren" : "";
  return "  " + stationJahr(text) + "  " + text.replace(/\s+/g, " ").replace(/^\d{4}: /, "").replace(/: gestorben/, "$&" + alter) + (/UNBESTÄTIGT/.test(text) ? "" : " (eigene Angabe)");
}
/** Stationen nach Jahr einsortieren. zeilen: Texte des Lebenswegs. */
function mitStationen(s, zeilen, notizen) {
  const alle = notizen.some(n => /: geboren in /.test(n[1])) ? zeilen.map(t => t.replace(" Der Geburtsort ist in keiner Liste vermerkt.", "")) : zeilen.slice();
  if (alle.length) notizen.filter(n => stationJahr(n[1])).sort((a, b) => stationJahr(a[1]) - stationJahr(b[1])).forEach(n => {
    let hinter = 0;
    alle.forEach((t, i) => { if (/^  \d{4}  /.test(t) && Number(t.slice(2, 6)) <= stationJahr(n[1])) hinter = i; });
    alle.splice(hinter + 1, 0, stationZeile(s, n[1]));
  });
  // Viele Stationen aus Büchern: Quellen als Fußnoten, sonst stünde in jeder Zeile dasselbe.
  const beleg = / ?\.? UNBESTÄTIGT, Quelle: (.+)$/, quellen = [...new Set(alle.map(t => (t.match(beleg) || [])[1]).filter(Boolean))];
  if (alle.filter(t => beleg.test(t)).length > 1) {
    alle.forEach((t, i) => { const m = t.match(beleg); if (m) alle[i] = t.replace(beleg, "") + ". [" + (quellen.indexOf(m[1]) + 1) + "]"; });
    let ende = 0;
    alle.forEach((t, i) => { if (/^  \d{4}  /.test(t)) ende = i; });
    alle.splice(ende + 1, 0, "  UNBESTÄTIGT, AUS VERÖFFENTLICHTEN QUELLEN:", ...quellen.map((q, i) => "  [" + (i + 1) + "] " + q));
  }
  return { zeilen: alle, rest: alle.length ? notizen.filter(n => !stationJahr(n[1])) : notizen };
}
/** Fund „Fachliteratur: genannt im Band ...“ -> { titel, seiten }, sonst null. */
function literatur(text) {
  const m = String(text).replace(/\s+/g, " ").match(/^Fachliteratur: (?:(.+), )?genannt im Band .*Quelle: Bundesarchiv, (.+), PDF-S\. ([\d, ]*\d)( u\. a\.)?/);
  return m ? { titel: m[2], angabe: m[1] || "", seiten: m[3].split(", ").map(Number), mehr: !!m[4] } : null;
}
/** Fund „Archivgut: ... Signatur ...“ -> { text, adresse }, sonst null. */
function archivgut(text) {
  const m = String(text).replace(/\s+/g, " ").match(/^Archivgut: (.+)\. UNBESTÄTIGT, Quelle: Bundesarchiv, Findbuch ([\w-]+)\/([0-9a-f-]{36})$/);
  return m ? { text: m[1], adresse: FINDBUCH_ADRESSE + m[2] + "/index.htm?kid=" + m[3] } : null;
}
/** Akten, in deren Titel oder Beschreibung die Person genannt ist, mit Verweis auf die Stelle im Findbuch. */
function archivgutZeigen(akten, vor, block) {
  const dazu = text => { const d = document.createElement("div"); d.textContent = text; einzug(d, text); block.insertBefore(d, vor); return d; };
  dazu("  IN AKTENTITELN DES BUNDESARCHIVS GENANNT (UNBESTÄTIGT):");
  akten.forEach(f => {
    const a = document.createElement("a");
    a.className = "netz";
    a.href = f.adresse;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = "[FINDBUCH]";
    dazu("  - " + f.text + " ").appendChild(alsFenster(a));
  });
  dazu("  Zugeordnet nach Name und Diensteinheit. Einsicht nur auf Antrag beim Bundesarchiv, Signatur angeben.");
  dazu(strich("─"));
}
/** Zwei Funde zum selben Band werden eine Zeile. */
const buecherZusammen = funde => funde.reduce((liste, f) => {
  const da = liste.find(x => x.titel === f.titel);
  if (!da) return liste.concat({ ...f });
  da.angabe = da.angabe || f.angabe; da.mehr = da.mehr || f.mehr;
  da.seiten = [...new Set(da.seiten.concat(f.seiten))].sort((a, b) => a - b);
  return liste;
}, []);
/** Je Band eine Zeile, je Seite ein Knopf, der das Buch dort öffnet. */
function literaturZeigen(funde, vor, block) {
  const dazu = (text, davor) => { const d = document.createElement("div"); d.textContent = text; einzug(d, text); block.insertBefore(d, davor); return d; };
  dazu("  IN DER FACHLITERATUR GENANNT (UNBESTÄTIGT):", vor);
  buecherZusammen(funde).forEach(f => {
    const d = dazu("  - " + (f.angabe ? f.angabe + ". Band: " : "") + f.titel + ", PDF-Seite ", vor);
    f.seiten.forEach((seite, i) => {
      if (i) d.appendChild(document.createTextNode(" "));
      if (!LITERATUR[f.titel]) return d.appendChild(document.createTextNode(seite));
      const a = document.createElement("a");
      a.className = "netz";
      a.href = PDF + LITERATUR[f.titel] + "#page=" + seite;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = "[" + seite + "]";
      d.appendChild(alsFenster(a));
    });
    if (f.mehr) d.appendChild(document.createTextNode(" u. a."));
  });
  dazu("  Zugeordnet nach Name und Diensteinheit. Verschiedene Personen gleichen Namens sind möglich.", vor);
  dazu(strich("─"), vor);
}
// Notizen kommen nach: Stationen in den Lebensweg, der Rest vor den unteren Rand der Auskunft.
function notizenZeigen(s, block) {
  return aufruf("webNotiz", [sitzung, person(s), ""]).then(r => {
    if (!r.ok || !r.notizen.length) return [];
    const neu = text => { const d = document.createElement("div"); d.textContent = text; einzug(d, text); return d; };
    const kinder = [...block.children], kopfzeile = kinder.findIndex(e => e.textContent === "  LEBENSWEG");
    const weg = kopfzeile < 0 ? [] : kinder.slice(kopfzeile, kinder.findIndex((e, i) => i > kopfzeile && !/^  \d{4}  /.test(e.textContent)));
    const m = mitStationen(s, weg.map(e => e.textContent), r.notizen);
    if (weg.length) { const danach = weg[weg.length - 1].nextSibling; weg.forEach(e => e.remove()); m.zeilen.forEach(t => block.insertBefore(neu(t), danach)); }
    const buecher = m.rest.map(n => literatur(n[1])).filter(Boolean), akten = m.rest.map(n => archivgut(n[1])).filter(Boolean), rest = m.rest.filter(n => !literatur(n[1]) && !archivgut(n[1]));
    if (buecher.length) literaturZeigen(buecher, [...block.children].filter(e => /^─+$/.test(e.textContent)).pop().nextSibling, block);
    if (akten.length) archivgutZeigen(akten, [...block.children].filter(e => /^─+$/.test(e.textContent)).pop().nextSibling, block);
    if (rest.length) {
      const vor = [...block.children].filter(e => /^─+$/.test(e.textContent)).pop().nextSibling;
      ["  EIGENE NOTIZEN:", ...notizZeilen(rest), strich("─")].forEach(t => block.insertBefore(neu(t), vor));
    }
    zumEnde();
    return Object.assign(r.notizen, { spur: r.spur });
  }).catch(() => []);
}
/** Mehrzeiliges Feld mit Knopf, vorbelegt mit dem alten Text. */
function textFeld(vorgabe, beschriftung, dann) {
  const t = document.createElement("textarea"), knopf = document.createElement("button");
  t.setAttribute("aria-label", beschriftung);
  t.value = vorgabe;
  t.maxLength = 500;
  t.className = "kurz";
  knopf.type = "button";
  knopf.textContent = beschriftung;
  schirm.append(t, knopf);
  knopf.onclick = () => { if (!wartet) dann(t.value.trim()); };
}
function notizAendern(s, nr, n) {
  neueSeite();
  zeile("NOTIZ ÄNDERN  -  " + titel(s).toUpperCase(), "invers");
  zeile("VOM " + n[0] + (stationJahr(n[1]) ? ". Beginnt der Text mit Datum oder Jahr und Doppelpunkt, steht er im Lebensweg." : ""), "dim");
  if (n[3] === "FUND") zeile("Fund aus einer veröffentlichten Quelle. Nach dem Speichern steht er als eigene Notiz.", "dim");
  const speichern = text => server("webNotiz", [sitzung, person(s), text, { zeile: n[2], alt: n[1], fund: n[3] === "FUND" }], r => {
    if (!klappt(r)) return;
    neueSeite();
    zeile(text ? "GEÄNDERT." : "GELÖSCHT.", "invers");
    notizenListe(s, nr, r.notizen);
  });
  textFeld(n[1], "SPEICHERN", text => (text ? speichern(text) : zeile("DER TEXT IST LEER. ZUM ENTFERNEN BITTE LÖSCHEN WÄHLEN.")));
  wahl([["NOTIZ LÖSCHEN", () => frageJN("DIESE NOTIZ LÖSCHEN", () => speichern(""), () => zeile("NICHTS GELÖSCHT."))]]);
}
function notizenListe(s, nr, notizen) {
  zeile("NOTIZEN ZU " + titel(s).toUpperCase());
  if (!notizen.length) zeile("NOCH KEINE NOTIZ VORHANDEN.");
  else zeile("ZUM ÄNDERN ODER LÖSCHEN ANTIPPEN ODER ZAHL EINGEBEN.", "dim");
  notizen.forEach(n => (n[2] ? wahl([[n[0] + "  " + n[1].replace(/\s+/g, " "), () => notizAendern(s, nr, n)]]) : zeile(notizZeilen([n])[0] + "  (ANGELEGT VON " + n[3].toUpperCase() + ")")));
  wieWeiter([["NEUE NOTIZ SCHREIBEN", () => notizFragen(nr)], ["LEBENSDATEN ERGÄNZEN", "LEBENSDATEN " + nr], ["AUSKUNFT ZUR PERSON", "AUSKUNFT " + nr]]);
}
/* Lebensdaten: Sterbedatum, Beruf und Wohnort nach 1990. Gespeichert als Notiz, gezeigt im Lebensweg. */
function lebensdaten(n) {
  const s = treffernummer(n);
  if (!s) return;
  const nr = treffer.indexOf(s) + 1, geboren = Number(String(feld(s, "Geburtsdatum")).slice(-4)) || 0;
  letzte = nr;
  vermerken("LEBENSDATEN", titel(s));
  linie();
  zeile("LEBENSDATEN ERGÄNZEN  -  " + titel(s).toUpperCase(), "invers");
  zeile("Eigene Ermittlungen, beispielsweise aus einer Traueranzeige. Sie werden in den Lebensweg übernommen. Namen von Angehörigen sind nicht aufzunehmen.", "dim");
  const speichern = (wann, text) => fragen("QUELLE (ENTER = OHNE):", quelle => {
    server("webNotiz", [sitzung, person(s), (wann + ": " + text + "." + (quelle ? " Quelle: " + quelle : "")).slice(0, 500)], r => { if (klappt(r)) befehl("AUSKUNFT " + nr); });
  }, true);
  const datum = (frageText, nurTag, dann) => fragen(frageText, t => {
    const m = t.match(/^(?:(\d{1,2})\.\s*(\d{1,2})\.\s*)?(\d{4})$/), tag = m && m[1] ? m[1].padStart(2, "0") + "." + m[2].padStart(2, "0") + "." : "";
    const echt = m && (!tag || new Date(m[3], m[2] - 1, m[1]).getDate() === Number(m[1]) && m[2] >= 1 && m[2] <= 12);
    if (!echt || m[3] < Math.max(1900, geboren) || m[3] > new Date().getFullYear()) {
      zeile("DAS PASST NICHT: " + t.toUpperCase() + ". BEISPIEL: " + (nurTag ? "25.01.2023 ODER 2023" : "1992"));
      return datum(frageText, nurTag, dann);
    }
    dann(tag + m[3]);
  });
  const station = (frageText, vorn) => () => { neueSeite(); datum("AB WANN (JAHR ODER DATUM):", false, wann => fragen(frageText, t => speichern(wann, vorn + t))); };
  wahl([["STERBEDATUM", () => { neueSeite(); datum("GESTORBEN AM:", true, wann => speichern(wann, "gestorben")); }],
    ["BERUF NACH 1990", station("BERUF ODER ARBEITGEBER:", "Beruf: ")], ["WOHNORT", station("WOHNORT:", "Wohnort: ")], ["ANDERE STATION", station("WAS WAR DA:", "")],
    ["EINTRÄGE ÄNDERN ODER LÖSCHEN", "NOTIZ " + nr]]);
  if (ausIm(s)) return;
  zeile("");
  linkKnoepfe([["TRAUERANZEIGE IM NETZ SUCHEN", "https://www.startpage.com/sp/search?query=" + encodeURIComponent('"' + [feld(s, "Vorname"), feld(s, "Name")].filter(Boolean).join(" ") + '" Traueranzeige' + (geboren ? " " + geboren : ""))]]);
  zeile("Der Name wird erst nach dem Antippen an Startpage übermittelt. Das Geburtsdatum ist abzugleichen.", "dim");
}
const notizFragen = n => fragen("NOTIZ:", t => notiz(n, t));
function notiz(n, text) {
  const s = treffernummer(n);
  if (!s) return;
  if (text && text.length > 500) return zeile("DIE NOTIZ IST ZU LANG. HÖCHSTENS 500 ZEICHEN.");
  if (!text) vermerken("NOTIZ", titel(s));
  server("webNotiz", [sitzung, person(s), text || ""], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    linie();
    if (text) zeile("GESPEICHERT.", "invers");
    notizenListe(s, treffer.indexOf(s) + 1, r.notizen);
  });
}
// Aufbau: TTMMJJ, Ziffer für Geschlecht und Jahrhundert, Meldestelle (3), laufende Nummer, Prüfziffer.
const GEWICHTE = [4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
function pkz(eingabeText) {
  const nur = eingabeText.replace(/\s/g, "");
  const s = nur.length === 12 ? null : treffernummer(nur);
  if (nur.length !== 12 && !s) return;
  const p = s ? String(feld(s, "PKZ")).replace(/\s/g, "") : nur;
  vermerken("PKZ", s ? titel(s) : p);
  linie();
  zeile("PERSONENKENNZAHL" + (s ? "  " + titel(s).toUpperCase() : ""));
  if (!p) return zeile("ZU DIESEM TREFFER STEHT KEINE PKZ IN DER LISTE.");
  if (!/^\d{12}$/.test(p)) return zeile("DIE PKZ HAT NICHT GENAU 12 ZIFFERN: " + p, "invers");
  const g = { 2: ["männlich", "18"], 3: ["weiblich", "18"], 4: ["männlich", "19"], 5: ["weiblich", "19"] }[p[6]];
  const tag = p.slice(0, 2) + "." + p.slice(2, 4) + "." + (g ? g[1] : "??") + p.slice(4, 6);
  const [t, m, j] = tag.split(".").map(Number), d = new Date(j, m - 1, t);
  const echt = d.getDate() === t && d.getMonth() === m - 1;
  const stimmt = GEWICHTE.reduce((summe, w, i) => summe + w * p[i], 0) % 11 === 10;
  const teil = (stelle, wert, sinn) => zeile("  " + fuellen(stelle, 14, 14) + wert + "  " + sinn);
  zeile("  " + [p.slice(0, 6), p[6], p.slice(7, 10), p[10], p[11]].join(" "));
  zeile("");
  teil("STELLE 1-6", p.slice(0, 6), "geboren am " + tag + (echt ? "" : "  (UNGÜLTIGES DATUM)"));
  teil("STELLE 7", p[6], g ? g[0] + ", geboren " + g[1] + "xx" : "UNBEKANNTER WERT");
  teil("STELLE 8-10", p.slice(7, 10), "Schlüssel der Meldestelle (vor 1970 Geborene: Wohnort bei Einführung)" + (s && feld(s, "Wohnkreis um 1970") ? ": " + feld(s, "Wohnkreis um 1970") : ""));
  teil("STELLE 11", p[10], "laufende Nummer");
  teil("STELLE 12", p[11], "Prüfziffer");
  zeile("");
  zeile("PRÜFZIFFER: " + (stimmt ? "RICHTIG. DIE NUMMER IST IN SICH SCHLÜSSIG." : "FALSCH. MINDESTENS EINE ZIFFER STIMMT NICHT."), stimmt ? "" : "invers");
  if (!s) return;
  const vergleich = (name, soll, gleich) => soll && zeile(name + " LAUT LISTE: " + soll + (gleich ? "  - STIMMT ÜBEREIN" : "  - WEICHT AB"), gleich ? "" : "invers");
  vergleich("GEBURTSDATUM", feld(s, "Geburtsdatum"), feld(s, "Geburtsdatum") === tag);
  vergleich("GESCHLECHT", feld(s, "Geschlecht"), g && feld(s, "Geschlecht") === g[0]);
  zeile("Beide Angaben der Mitarbeiterliste sind aus der PKZ abgeleitet. Eine Übereinstimmung stellt dort keinen zusätzlichen Beleg dar.", "dim");
}

/* ---------- Merkliste, alle Notizen, Vergleich, Statistik ---------- */
const NUR_LISTE = "DAS GEHT NUR BEI PERSONEN AUS DER MITARBEITERLISTE.";
function merkenPerson(n, an) {
  const s = treffernummer(n);
  if (!s) return;
  if (fremd()) return zeile(NUR_LISTE);
  server("webMerken", [sitzung, person(s), an], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    zeile(titel(s).toUpperCase());
    zeile(an ? (r.vorher ? "STEHT SCHON AUF DER MERKLISTE." : "GEMERKT.") : r.vorher ? "VON DER MERKLISTE GENOMMEN." : "STAND NICHT AUF DER MERKLISTE.", "invers");
    zeile("PERSONEN AUF DER MERKLISTE: " + r.anzahl, "dim");
    wieWeiter([["MERKLISTE ZEIGEN", "MERKLISTE"], ["AUSKUNFT ZUR PERSON", "AUSKUNFT " + (n || letzte)]]);
  });
}
function merkliste(art, wort) {
  server("webMerkliste", [sitzung, art + (wort ? ":" + wort : "")], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    kopf = r.kopf;
    const zusatz = t => t[0].replace(/\s+/g, " ").replace(/(Findbuch [\w-]+)\/[0-9a-f-]{36}$/, "$1") + (t[1] > 1 ? "  (+" + (t[1] - 1) + " WEITERE)" : "");
    const mitZusatz = x => (x.ok && x.personen.forEach((s, i) => { s.zusatz = zusatz(x.texte[i]); }), x);
    treffer = r.personen;
    letzte = 0;
    linie();
    const funde = art === "FUNDE", notizen = funde || art === "NOTIZEN";
    zeile((funde ? "UNBESTÄTIGTE FUNDE" + (wort ? ": " + wort.toUpperCase() : "") : notizen ? "ALLE NOTIZEN" : "MERKLISTE") + "  -  " + (funde ? r.gesamt : treffer.length).toLocaleString("de-DE") + ((funde ? r.gesamt : treffer.length) === 1 ? " PERSON" : " PERSONEN"), "invers");
    if (funde) zeile("Aus veröffentlichten Quellen. Zugeordnet nach Name und Geburtsdatum oder nach Name und Diensteinheit, Doktorarbeiten nur nach dem Namen. Angaben zur BV Dresden: Erste Analyse des Bürgerkomitees Bautzner Straße von 1992. Titel der Abschlussarbeiten im Wortlaut des MfS. Unzutreffende Einträge lassen sich mit NOTIZ und der Nummer der Person ändern oder löschen.", "dim");
    if (funde && !treffer.length && r.gesamt) {
      zeile("");
      zeile("WAS SOLL ICH ZEIGEN?");
      wahl([["STERBEDATEN", "FUNDE GESTORBEN"], ["DOKTORARBEITEN IN POTSDAM", "FUNDE DOKTORARBEIT"], ["KURZBIOGRAFIEN (WER WAR WER)", "FUNDE WER WAR WER"], ["GENERÄLE", "FUNDE GENERALMAJOR"], ["LEITUNG DER KREISDIENSTSTELLEN", "FUNDE KREISDIENSTSTELLE"], ["LAUFBAHNEN DER HAUPTABTEILUNG IX (UNTERSUCHUNG)", "FUNDE PERSONENGLOSSAR"], ["PARTEISEKRETÄRE UND PARTEIFUNKTIONÄRE", "FUNDE SED PARTEIORGANISATION"], ["SPORTLER UND TRAINER (SV DYNAMO)", "FUNDE SPORT"], ["TÄTIGKEIT SUCHEN (BEZIRK DRESDEN)", () => { zeile("Für die Bezirksverwaltung Dresden ist die Tätigkeit im Herbst 1989 überliefert. Beispiele: PASSKONTROLLE, BEOBACHTER, FUNKER, KRANKENSCHWESTER, REFERATSLEITER GÖRLITZ.", "dim"); fragen("TÄTIGKEIT ODER DIENSTSTELLE:", w => befehl("FUNDE BV DRESDEN " + w)); }], ["IN DER FACHLITERATUR GENANNT", "FUNDE FACHLITERATUR"], ["IN AKTENTITELN GENANNT (BUNDESARCHIV)", "FUNDE ARCHIVGUT"], ["LEITUNG EINER EINHEIT 1989", "GESCHICHTE ALLE"]]);
      return zeile("Eingrenzung durch ein Stichwort, z. B.  FUNDE BV DRESDEN  oder  FUNDE HA XX", "dim");
    }
    if (!treffer.length) return zeile(funde ? "NICHTS GEFUNDEN." : notizen ? "NOCH KEINE NOTIZ. SCHREIBEN MIT:  NOTIZ <NUMMER> <TEXT>" : "NOCH LEER. AUFNEHMEN MIT:  MERKEN <NUMMER>", "dim");
    zeile("EINZELHEITEN: ZAHL EINGEBEN ODER ANTIPPEN.", "dim");
    if (funde) { // vollständig: Beim Blättern kommen die nächsten Namen nach
      treffer = [];
      auswahl = [];
      namensliste([mitZusatz(r).personen], [r.gesamt], [], ab => aufruf("webMerkliste", [sitzung, art + ":" + (wort || ""), ab]).then(mitZusatz));
      return zumEnde();
    }
    if (treffer.length > 1) sortiert("ZULETZT EINGETRAGENE ZUERST");
    treffer.forEach((s, i) => {
      wahl([[titel(s), "AUSKUNFT " + (i + 1)]]);
      if (notizen) zeile("      " + zusatz(r.texte[i]), "dim");
    });
    if (!notizen) zeile("STREICHEN MIT:  VERGESSEN <NUMMER>", "dim");
  });
}
function vergleich(a, b) {
  const x = treffer[a - 1], y = treffer[b - 1];
  if (!x || !y) return zeile("ERST EINE LISTE AUFRUFEN, DANN Z. B.  VERGLEICH 2 5");
  if (a === b) return zeile("BITTE ZWEI VERSCHIEDENE NUMMERN ANGEBEN.");
  if (String(x.kopf || kopf) !== String(y.kopf || kopf)) return zeile("DIE BEIDEN STEHEN IN VERSCHIEDENEN LISTEN. VERGLEICHEN LASSEN SICH NUR EINTRÄGE DERSELBEN LISTE.");
  nimmTreffer(a);
  vermerken("VERGLEICH", feld(x, "Name") + ", " + feld(x, "Vorname") + " / " + feld(y, "Name") + ", " + feld(y, "Vorname"));
  const gleich = [], anders = [];
  kopf.forEach((k, i) => {
    if (!x[i] && !y[i]) return;
    if (x[i] === y[i]) return gleich.push("  " + fuellen(k.toUpperCase(), 26, 22) + x[i]);
    anders.push("  " + k.toUpperCase(), "    " + fuellen("TREFFER " + a, 24, 16) + (x[i] || "-"), "    " + fuellen("TREFFER " + b, 24, 16) + (y[i] || "-"));
  });
  const p = feld(x, "PKZ"), q = feld(y, "PKZ");
  const urteil = !p || !q ? "OHNE PKZ NICHT SICHER ZU ENTSCHEIDEN." : p === q ? "GLEICHE PKZ: ES IST DIESELBE PERSON." : "VERSCHIEDENE PKZ: ES SIND ZWEI PERSONEN.";
  blatt([strich("═"), "  V E R G L E I C H   –   TREFFER " + a + " UND " + b, strich("═"), "  UNTERSCHIEDE" + (anders.length ? "" : ": KEINE"), ...anders,
    strich("─"), "  GLEICH" + (gleich.length ? "" : ": NICHTS"), ...gleich, strich("─"), "  " + urteil, strich("═")]);
  wieWeiter([["AUSKUNFT ZU TREFFER " + a, "AUSKUNFT " + a], ["AUSKUNFT ZU TREFFER " + b, "AUSKUNFT " + b]]);
}
function statistik() {
  server("webStatistik", [sitzung], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    linie();
    zeile("STATISTIK DER MITARBEITERLISTE  -  " + r.gesamt.toLocaleString("de-DE") + " EINTRÄGE", "invers");
    [["HÄUFIGSTE NACHNAMEN", r.nachnamen], ["HÄUFIGSTE VORNAMEN, MÄNNER", r.maenner], ["HÄUFIGSTE VORNAMEN, FRAUEN", r.frauen],
      ["GEBURTSJAHRZEHNT", r.jahrzehnte], ["GESCHLECHT", r.geschlecht]].forEach(([ueberschrift, werte]) => {
      zeile("");
      zeile(ueberschrift);
      balken(werte, r.gesamt, k => k);
    });
    if (r.betraege.length) {
      zeile("");
      zeile("BETRAG IM MITTEL JE EINHEIT (LAUT LISTE)");
      r.betraege.forEach(([k, mittel]) => zeile("  " + fuellen((punkte(k) + " " + einheitName(k)).slice(0, schmal() ? 34 : 46), 48, 36) + mittel.toLocaleString("de-DE")));
      zeile("Nur Einheiten mit mindestens 50 Beträgen. Die genaue Bedeutung des Betrages geht aus der Liste nicht hervor.", "dim");
    }
  });
}

/* Profil der Diensteinheiten. Spalten der Antwort: Nummer, Einträge, Alter, Frauen in %, Betrag, Verhältnis zu Gleichaltrigen. */
const prozent = (n, stellen = 0) => n.toLocaleString("de-DE", { minimumFractionDigits: stellen, maximumFractionDigits: stellen }) + " %", abweichung = v => (v >= 1 ? "+" : "-") + prozent(Math.abs(v - 1) * 100, 1);
const PROFILE = [["ALTER", 2, "MITTLERES ALTER 1989", "ÄLTESTE ZUERST", v => v.toLocaleString("de-DE", { minimumFractionDigits: 1 }) + " JAHRE"], ["FRAUEN", 3, "FRAUENANTEIL", "HÖCHSTER ANTEIL ZUERST", v => prozent(v, 1)],
  ["VERGÜTUNG", 5, "VERGÜTUNG IM ALTERSVERGLEICH", "HÖCHSTE ZUERST", abweichung]];
const PROFIL_TEXT = "Mittlerer Wert (Median) aus der Mitarbeiterliste von 1989, nur Einheiten ab 50 Einträgen. Offiziere im besonderen Einsatz sind nicht enthalten.";
const PROFIL_ALTER = "Vergütung im Altersvergleich: Abweichung vom mittleren Betrag des gleichen Geburtsjahrgangs in der ganzen Liste. So zählt nicht, dass Ältere ohnehin mehr erhielten. Zulagen und Dienstgrade sind nicht getrennt erfasst.";
const profilName = k => {
  const l = Object.keys(LEITUNG).filter(n => n.indexOf(k) === 0);
  return einheitName(k) || (k === "30" ? "SV Dynamo" : k === "9999" ? "Leitung des MfS" : l.length === 1 ? LEITUNG[l[0]] : "Nummer " + punkte(k) + " (ungeklärt)");
};
function profil(text) {
  const wort = (text || "").trim().toUpperCase(), nr = wort.replace(/\D/g, ""), art = PROFILE.find(x => glatt(x[0]) === glatt(wort));
  if (wort && !art && nr.length < 2) return zeile("BITTE SO:  PROFIL  ODER  PROFIL ALTER  ODER  PROFIL 99 02");
  server("webStatistik", [sitzung, "PROFIL", nr], r => {
    if (!klappt(r)) return;
    const alle = r.einheiten, gesamt = ["", ...r.gesamt], mit = i => alle.filter(x => x[i]).sort((a, b) => b[i] - a[i] || a[0].localeCompare(b[0]));
    linie();
    if (art) {
      zeile("DIENSTEINHEITEN: " + art[2], "invers");
      zeile(PROFIL_TEXT, "dim");
      if (art[1] === 5) zeile(PROFIL_ALTER, "dim"); else zeile("GANZE LISTE: " + art[4](gesamt[art[1]]));
      sortiert(art[3]);
      wahl(mit(art[1]).map(x => [art[4](x[art[1]]).padStart(art[1] === 2 ? 11 : 8) + "  " + profilName(x[0]), "PROFIL " + punkte(x[0])]));
      zeile("");
      return wahl([["ÜBERSICHT", "PROFIL"]]);
    }
    if (nr) {
      const k = nr[0] === "9" ? nr.slice(0, 4) : nr.slice(0, 2), x = alle.find(y => y[0] === k);
      if (!x) { zeile("ZU WENIGE EINTRÄGE FÜR EIN PROFIL: " + punkte(k)); return wieWeiter([["ALLE PROFILE", "PROFIL"]]); }
      const platz = i => "Platz " + (1 + alle.filter(y => y[i] > x[i]).length) + " von " + alle.filter(y => y[i]).length, betrag = v => (v ? v.toLocaleString("de-DE") + " Mark" : "zu wenige Angaben");
      zeile("PROFIL: " + profilName(k), "invers");
      if (nr.length > k.length) zeile("Gerechnet wird mit der ganzen übergeordneten Einheit " + punkte(k) + ".", "dim");
      zeile(fuellen("EINTRÄGE", 32, 24) + x[1].toLocaleString("de-DE"));
      const teil = (name, eigen, ganz, rang) => { zeile(""); zeile(name); zeile("  " + fuellen("DIESE EINHEIT", 30, 22) + eigen); if (ganz) zeile("  " + fuellen("GANZES MFS", 30, 22) + ganz); if (rang) zeile("  " + fuellen("RANG", 30, 22) + rang); };
      teil("MITTLERES ALTER 1989", PROFILE[0][4](x[2]), PROFILE[0][4](gesamt[2]), platz(2) + ", älteste zuerst");
      teil("FRAUENANTEIL", prozent(x[3], 1), prozent(gesamt[3], 1), platz(3));
      teil("VERGÜTUNG IM MITTEL", betrag(x[4]), betrag(gesamt[4]), x[4] ? platz(4) : "");
      if (x[5]) teil("VERGÜTUNG IM ALTERSVERGLEICH", abweichung(x[5]), "", platz(5));
      const s = [], unter = x[2] - gesamt[2];
      if (Math.abs(unter) >= 4) s.push("Die Einheit war deutlich " + (unter > 0 ? "älter" : "jünger") + " besetzt als das MfS insgesamt.");
      if (x[3] >= gesamt[3] * 1.5) s.push("Der Frauenanteil liegt weit über dem Durchschnitt. Dies spricht für viele Stellen in Verwaltung, Auswertung oder Versorgung.");
      if (x[5] >= 1.08) s.push("Auch gegenüber Gleichaltrigen wurde überdurchschnittlich gezahlt. In Betracht kommen höhere Dienstgrade oder Zulagen.");
      if (x[5] && x[5] <= 0.95) s.push("Auch gegenüber Gleichaltrigen wurde unterdurchschnittlich gezahlt.");
      if (s.length) { zeile(""); zeile("ERKENNTNISSE (SCHLUSS, KEIN BELEG)"); s.forEach(y => zeile("  - " + y)); }
      zeile("");
      zeile(PROFIL_TEXT, "dim");
      if (x[5]) zeile(PROFIL_ALTER, "dim");
      return wieWeiter([["ZAHLEN ZUR EINHEIT", "EINHEIT " + punkte(k)], ["AUFGABEN, LEITUNG, GLIEDERUNG", "ORGANISATION " + punkte(k)], ["ALLE PROFILE", "PROFIL"]]);
    }
    zeile("PROFIL DER DIENSTEINHEITEN", "invers");
    zeile(alle.length + " EINHEITEN IM VERGLEICH", "dim");
    PROFILE.forEach(([, i, name, , zeige]) => {
      const l = mit(i);
      if (!l.length) return;
      zeile(""); zeile(name);
      zeile("  " + fuellen("HÖCHSTER WERT", 22, 16) + zeige(l[0][i]) + ", " + profilName(l[0][0]));
      zeile("  " + fuellen("NIEDRIGSTER", 22, 16) + zeige(l[l.length - 1][i]) + ", " + profilName(l[l.length - 1][0]));
      if (i !== 5) zeile("  " + fuellen("GANZES MFS", 22, 16) + zeige(gesamt[i]));
    });
    zeile("");
    zeile(PROFIL_TEXT, "dim");
    zeile(PROFIL_ALTER, "dim");
    wieWeiter([["ALLE NACH ALTER", "PROFIL ALTER"], ["ALLE NACH FRAUENANTEIL", "PROFIL FRAUEN"], ["ALLE NACH VERGÜTUNG IM ALTERSVERGLEICH", "PROFIL VERGÜTUNG"]]);
  });
}

/** Eine Zahl: wie viele Personen ARGUS insgesamt kennt. */
function anzahl() {
  server("webStatistik", [sitzung, "PERSONEN"], r => {
    if (!klappt(r)) return;
    const z = n => n.toLocaleString("de-DE"), breite = Math.max(...r.teile.map(t => z(t[1]).length));
    linie();
    zeile("PERSONEN INSGESAMT: " + z(r.gesamt), "invers");
    zeile("");
    r.teile.forEach(([text, n]) => zeile("  " + fuellen(text, 34, 30) + z(n).padStart(breite), n ? "" : "dim"));
    zeile("");
    zeile("Jede Person zählt einmal. " + z(r.doppelt) + " doppelte Einträge der Mitarbeiterliste sind abgezogen, ebenso Personen, die in mehreren Listen stehen.", "dim");
    wieWeiter([["WER STEHT IN MEHREREN LISTEN?", "MEHRFACH"], ["PERSON SUCHEN", "PERSON SUCHEN"], ["STATISTIK DER MITARBEITERLISTE", "STATISTIK"], ["VERFOLGTE UND OPFER", "VERFOLGTE"], ["PARTEI UND STAAT", "STAAT"]]);
  });
}

/** Personen, die in mehreren Listen stehen: erst die Paare von Listen, dann die Namen, von dort zur Personensuche über alle Listen. */
const MEHRFACH_KOPF = ["Name", "Vorname", "Geburtsdatum", "Grundlage"];
function mehrfach(gruppe) {
  if (/^\d+$/.test(gruppe || "")) {
    const s = treffer[gruppe - 1];
    if (!s || s.kopf !== MEHRFACH_KOPF) return zeile("BITTE ZUERST:  MEHRFACH");
    return befehl("PERSON SUCHEN " + s[0] + ", " + s[1] + (s[2] ? " " + s[2] : ""));
  }
  server("webStatistik", [sitzung, "MEHRFACH"].concat(gruppe ? gruppe.toUpperCase() : []), r => {
    if (!klappt(r)) return;
    linie();
    if (!gruppe) {
      zeile("PERSONEN IN MEHREREN LISTEN", "invers");
      zeile("Gleicher Name und gleiches Geburtsdatum. Wer in drei Listen steht, erscheint bei jedem Paar.", "dim");
      zeile("");
      wahl(r.gruppen.filter(g => g[1]).map(g => [g[0] + ": " + g[1].toLocaleString("de-DE"), "MEHRFACH " + g[0]]));
      const leer = r.gruppen.filter(g => !g[1]);
      if (leer.length) { zeile(""); zeile("OHNE ÜBERSCHNEIDUNG:", "dim"); leer.forEach(g => zeile("  " + g[0], "dim")); }
      return wieWeiter([["GESAMTZAHL", "ANZAHL PERSONEN"], ["ABGLEICH MIT DEM BLATT IM", "ABGLEICH"]]);
    }
    const alle = r.personen;
    zeile(gruppe.toUpperCase(), "invers");
    zeile(alle.length.toLocaleString("de-DE") + (alle.length === 1 ? " PERSON" : " PERSONEN"));
    if (!alle.length) return wieWeiter([["ÜBERSICHT", "MEHRFACH"]]);
    zeile("Eine Übereinstimmung ist ein Anlass zur Prüfung, kein Beleg.", "dim");
    alle.forEach(s => { s.zusatz = s[3].indexOf("Name gleich") === 0 ? s[3] : ""; });
    personenZeigen({ kopf: MEHRFACH_KOPF, gesamt: alle.length, zahlen: [alle.length], gruppen: [alle.slice(0, 100)] }, [], ab => Promise.resolve({ ok: true, personen: alle.slice(ab, ab + 100) }));
    treffer.ziel = "MEHRFACH ";
  });
}

/* ---------- Dienstgrade ---------- */
// Quelle: Wikipedia, "Ministerium für Staatssicherheit" (Dienstgrade) und "Dienstgrade der Nationalen Volksarmee".
const GRADE = [["GENERALE", [["Armeegeneral", ""], ["Generaloberst", ""], ["Generalleutnant", "Generalinspekteur"], ["Generalmajor", "Chefinspekteur"]]],
  ["OFFIZIERE", [["Oberst", "Inspekteur"], ["Oberstleutnant", "Kommandeur"], ["Major", "Oberrat"], ["Hauptmann", "Rat"],
    ["Oberleutnant", "Oberkommissar"], ["Leutnant", "Kommissar"], ["Unterleutnant", "Unterkommissar"]]],
  ["UNTEROFFIZIERE", [["Oberfeldwebel", "Meister"], ["Feldwebel", "Hauptwachtmeister"], ["Unteroffizier", "Oberwachtmeister"]]],
  ["MANNSCHAFTEN", [["Gefreiter", "Wachtmeister"], ["Soldat", "Unterwachtmeister"]]]];
function dienstgrade() {
  vermerken("DIENSTGRADE", "");
  linie();
  zeile("DIENSTGRADE DES MFS", "invers");
  zeile(fuellen("AB 1952 (WIE ARMEE)", 26, 22) + "BIS 1952 (WIE POLIZEI)", "dim");
  GRADE.forEach(([gruppe, liste]) => {
    zeile("");
    zeile(gruppe);
    liste.forEach(([neu, alt]) => zeile("  " + fuellen(neu, 24, 20) + (alt || "-")));
  });
  zeile("");
  zeile("Ab 1952 führte das MfS militärische Dienstgrade entsprechend der späteren Nationalen Volksarmee. Dort bestanden zusätzlich Stabsgefreite, Unter- und Stabsfeldwebel sowie seit 1974 Fähnriche.", "dim");
  zeile("Armeegeneral war beim MfS nur Erich Mielke.", "dim");
  quelle("Wikipedia (Ministerium für Staatssicherheit, Dienstgrade der NVA).");
}

/* ---------- Nachschlagewerk ---------- */
let wissen = null;   // kommt beim ersten Gebrauch vom Rechner und bleibt bis zum Neuladen
const ARCHIV = "https://www.bundesarchiv.de/im-archiv-recherchieren/stasi-unterlagen-einsehen/";
function mitWissen(aktion, anfrage, dann) {
  if (aktion) vermerken(aktion, anfrage);
  if (wissen) return dann(wissen);
  server("webWissen", [sitzung], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    wissen = r.wissen;
    dann(wissen);
  });
}
const glatt = t => String(t).toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/([a-z])sz/g, "$1ss")
  .replace(/[^a-z0-9]+/g, " ").trim();
const enthaelt = (text, wort) => (" " + glatt(text)).includes(" " + wort);
const quelle = text => zeile("QUELLE: " + text, "dim");
// Verweise zum Bundesarchiv: nummeriert, per Zahl oder Klick zu öffnen.
function verweise(liste) {
  liste.slice(0, 9).forEach(([text, pfad]) => {
    const a = document.createElement("a");
    a.className = "treffer wahl";
    a.href = ARCHIV + pfad;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    auswahl.push(a);
    a.textContent = String(auswahl.length).padStart(4) + "  ↗ " + text;
    schirm.appendChild(a);
  });
  if (liste.length > 9) zeile("... " + (liste.length - 9) + " WEITERE. BITTE GENAUER ANFRAGEN.");
  if (liste.length) zeile("ÖFFNEN BEIM BUNDESARCHIV: ZAHL EINGEBEN.", "dim");
}
const lexikonPfad = slug => "hinweise-zum-mfs/mfs-lexikon/detail/" + slug + "/";
function lexikon(wort) {
  mitWissen("LEXIKON", wort || "", w => {
    linie();
    if (!wort) {
      zeile("LEXIKON: THEMEN");
      wahl(w.themen.map(t => [t[0], "LEXIKON " + t[0]]));
      zeile("Dazu " + Object.keys(w.kurz).length + " Abkürzungen und " + w.amtlich.length + " Verweise zum MfS-Lexikon.", "dim");
      return zeile("ERKLÄRUNG MIT:  LEXIKON <WORT>", "dim");
    }
    const thema = w.themen.find(t => glatt(t[0]) === glatt(wort));
    if (thema) {
      zeile("LEXIKON: " + thema[0]);
      return wahl(w.lexikon.slice(thema[1], thema[2]).map(e => [e[0] === e[1].toUpperCase() ? e[0] : e[0] + " = " + e[1], "LEXIKON " + e[0]]));
    }
    const q = glatt(wort), dicht = t => glatt(t).replace(/ /g, "");
    zeile("LEXIKON: " + wort.toUpperCase());
    const genau = w.lexikon.filter(e => dicht(e[0]) === dicht(wort) || glatt(e[1]) === q);
    const eigene = genau.length ? genau : q.length > 2 ? w.lexikon.filter(e => enthaelt(e[1], q) || enthaelt(e[0], q)).slice(0, 5) : [];
    eigene.forEach(e => { zeile(""); zeile(e[0] + " = " + e[1]); zeile("  " + e[2]); });
    const kurz = Object.keys(w.kurz).filter(k => dicht(k) === dicht(wort) && !genau.length)
      .concat(q.length > 3 && !genau.length ? Object.keys(w.kurz).filter(k => enthaelt(w.kurz[k], q)).slice(0, 8) : []);
    if (kurz.length) { zeile(""); zeile("ABKÜRZUNGEN (MfS-Handbuch):"); [...new Set(kurz)].forEach(k => zeile("  - " + k + " = " + w.kurz[k])); }
    const eigen = eigene.map(e => e[3]).filter(Boolean);
    const amtlich = w.amtlich.filter(e => eigen.includes(e[1]))
      .concat(q.length > 1 ? w.amtlich.filter(e => !eigen.includes(e[1]) && enthaelt(e[0], q)) : []);
    if (!eigene.length && !kurz.length && !amtlich.length) return zeile("KEIN EINTRAG. 'LEXIKON' ZEIGT ALLE BEGRIFFE.");
    zeile("");
    verweise(amtlich.map(e => [e[0], lexikonPfad(e[1])]));
    if (eigene.length) zeile("Erklärungen: eigene Kurzfassungen. Maßgeblich ist das MfS-Lexikon des Bundesarchivs.", "dim");
  });
}
function biografie(name) {
  mitWissen("BIOGRAFIE", name || "", w => {
    linie();
    if (!name) {
      zeile("BIOGRAFIEN DER MFS-FÜHRUNG");
      sortiert(NACH_NAMEN);
      wahl(w.biografien.slice().sort((a, b) => nachNachname(a.name, b.name)).map(b => [mitNachname(b.name) + ": " + b.kurz, "BIOGRAFIE " + b.name]));
      zeile("Zu " + w.personen.length + " Personen gibt es Verweise zum Bundesarchiv.", "dim");
      return zeile("LEBENSLAUF MIT:  BIOGRAFIE <NAME>", "dim");
    }
    // Ganze Wörter gehen vor: WOLF meint Markus Wolf, nicht Wolfgang Schwanitz.
    const worte = glatt(name).split(" "), ganz = t => worte.every(x => (" " + glatt(t) + " ").includes(" " + x + " "));
    const passt = w.personen.some(p => ganz(p[0])) ? ganz : t => worte.every(x => enthaelt(t, x));
    const eigene = w.biografien.filter(b => passt(b.name)), amtlich = w.personen.filter(p => passt(p[0]));
    if (!eigene.length && !amtlich.length) {
      zeile("KEIN LEBENSLAUF ZU " + name.toUpperCase() + ".");
      return zeile("Enthalten sind nur Führungskräfte. Andere Personen: PERSON SUCHEN <NAME>.", "dim");
    }
    if (eigene.length > 1) {
      return wahl(eigene.sort((a, b) => nachNachname(a.name, b.name)).map(b => [mitNachname(b.name) + ", " + b.kurz, "BIOGRAFIE " + b.name]));
    }
    eigene.forEach(b => lebensbild(b));
    if (!eigene.length) zeile("HIER NUR ALS VERWEIS VORHANDEN:");
    verweise(amtlich.map(p => [p[0], lexikonPfad(p[1])]));
    if (!eigene.length) return;
    const b = eigene[0], ganzerText = [b.vorspann, ...(b.kapitel || []).map(k => k[1])].join(" ");
    kommtVor(w, ganzerText, b);
    mediathekZu(b.name);
    const stellen = Object.keys(LEBEN_ZU).filter(k => LEBEN_ZU[k].includes(b.name));
    wieWeiter([...stellen.filter(bezirkZu).map(k => ["FÜHRUNG IM BEZIRK UND FÄLLE JE AMTSZEIT", "FÜHRUNG " + bezirkZu(k)]), ...stellen.map(k => (bezirkZu(k) ? ["SEIN BEZIRK: " + bezirkZu(k).toUpperCase(), "KREIS BEZIRK " + bezirkZu(k)] : ["SEINE DIENSTSTELLE: " + einheitName(k).split(" (")[0], "ORGANISATION " + punkte(k)])),
      ["IN DER MITARBEITERLISTE SUCHEN", "PERSON SUCHEN " + b.name], ...danachZu(w, b.name), ["ALLE LEBENSLÄUFE", "BIOGRAFIE"], ["DRUCKEN", "DRUCKEN"]]);
  });
}
/** Knöpfe zu allen Lebensläufen, deren Name im Text steht. */
function kommtVor(w, text, ohne) {
  const auch = w.biografien.filter(x => x !== ohne && text.includes(x.name)).slice(0, 8).map(x => [x.name + ", " + x.kurz, "BIOGRAFIE " + x.name])
    .concat(w.faelle.filter(x => x !== ohne && text.includes(x.name)).slice(0, 8).map(x => [x.name + ", " + x.kurz, "FÄLLE " + x.name]))
    .concat(w.objekte.filter(x => x !== ohne && text.includes(x.name)).map(x => [x.name + ", " + x.kurz, "OBJEKTE " + x.name]))
    .concat(["Hohenschönhausen", "Bautzen II"].filter(o => text.includes(o)).concat(text.includes("Haftanstalt Karl-Marx-Stadt") ? ["Karl-Marx-Stadt"] : []).map(o => ["HAFTANSTALT " + o, "HAFT " + o]));
  if (auch.length) { zeile(""); zeile("KOMMT DARIN VOR:", "dim"); wahl(auch); }
}
/** Lebenslauf als Blatt: Vorspann, Kapitel, Tabelle der Jahre, offene Fragen, Quellen. */
function lebensbild(b) {
  const kapitel = b.kapitel || [], offen = b.offen || [], q = b.q || "", texte = [b.vorspann, ...kapitel.map(k => k[1])].filter(Boolean);
  const block = blatt([strich("═"), "  B I O G R A F I E   –   " + b.name.toUpperCase(), strich("═"),
    "  " + fuellen("GEBOREN", 14, 14) + b.geboren, "  " + fuellen("GESTORBEN", 14, 14) + (b.gestorben || "nicht angegeben"),
    ...(b.grab || b.gestorben ? ["  " + fuellen("BEIGESETZT", 14, 14) + (b.grab || "nicht belegt")] : []),
    "  " + fuellen("FUNKTION", 14, 14) + b.amt, strich("─"),
    ...(b.vorspann ? [b.vorspann, strich("─")] : []),
    ...[].concat(...kapitel.map(k => ["  " + k[0], k[1], ""])),
    ...(kapitel.length ? [strich("─"), "  LEBENSDATEN"] : []),
    ...b.leben.map(([jahr, text]) => "  " + fuellen(jahr, 14, 14) + text), strich("─"),
    ...(offen.length ? ["  WIDERSPRÜCHE UND OFFENE FRAGEN", ...offen.map(t => "  - " + t), strich("─")] : []),
    "  QUELLEN: MfS-Lexikon (Bundesarchiv)" + (q.includes("H") ? "; Gieseke, Wer war wer im MfS (MfS-Handbuch)" : "") + (q.includes("R") ? "; Regionalbände des Bundesarchivs" : "") + (q.includes("W") || b.grab ? "; Wikipedia" : "") + ". Eigene Zusammenfassung.", strich("═")]);
  absaetze(block, texte);
}
// Kreise an der Grenze zur Bundesrepublik, nach derselben Liste der Wikipedia
const GRENZKREISE = "Eisenach|Mühlhausen|Heiligenstadt|Worbis|Nordhausen|Saalfeld|Schleiz|Lobenstein|Plauen|Oelsnitz|Wernigerode|Halberstadt|Oschersleben|Haldensleben|Klötze|Salzwedel|Osterburg|Grevesmühlen|Gadebusch|Hagenow|Ludwigslust|Perleberg|Bad Salzungen|Meiningen|Hildburghausen|Sonneberg|Neuhaus".split("|");
/** Was bedeutet die Zahl der IM? Vergleich mit allen Kreisdienststellen, dazu die Hauptamtlichen laut Mitarbeiterliste. */
function imDeutung(w, k, haupt) {
  const im = Number(k[3]), alle = [].concat(...Object.values(w.kreise)).filter(x => /^KD/.test(x[0]) && Number(x[3])), zahl = n => n.toLocaleString("de-DE");
  const mitte = l => { const z = l.map(x => Number(x[3])).sort((a, b) => a - b), m = z.length >> 1; return z.length % 2 ? z[m] : Math.round((z[m - 1] + z[m]) / 2); }, anGrenze = x => GRENZKREISE.includes(x[0].slice(3));
  if (!im && !haupt) return;
  zeile(""); zeile("ZU DEN ZAHLEN", "dim");
  if (im) {
    const platz = alle.filter(x => Number(x[3]) > im).length + 1, grenze = alle.filter(anGrenze), andere = alle.filter(x => !anGrenze(x));
    schluss(zahl(im) + " IM führte diese Kreisdienststelle 1988 oder 1989. Gemeint sind alle dort erfassten inoffiziellen Mitarbeiter, nicht die Zahl der hier namentlich bekannten.");
    schluss("Das ist Platz " + platz + " von " + alle.length + " Kreisdienststellen mit bekannter Zahl; im Mittel (Median) waren es " + zahl(mitte(alle)) + ".", "Liste der Einrichtungen, berechnet.");
    if (anGrenze(k)) schluss("Der Kreis grenzte an die Bundesrepublik. Kreisdienststellen an dieser Grenze führten im Mittel " + zahl(mitte(grenze)) + " IM, die übrigen " + zahl(mitte(andere)) + ".", grenze.length + " und " + andere.length + " Kreisdienststellen mit bekannter Zahl.");
  }
  if (haupt) schluss("In der Mitarbeiterliste stehen " + zahl(haupt) + " Hauptamtliche dieser Dienststelle" + (im ? ", rechnerisch " + Math.round(im / haupt) + " IM je Hauptamtlichem" : "") + ".", "Einträge mit ihrer Nummer. Die Liste ist nicht vollständig.");
}
function kreis(ort) {
  mitWissen("KREIS", ort || "", w => {
    linie();
    const bezirke = Object.keys(w.kreise);
    const quellen = () => quelle("Liste der Einrichtungen der Staatssicherheit (Wikipedia). Adressen und Zahlen sind lückenhaft, die Leitung ist ohne Jahr angegeben.");
    if (!ort) {
      zeile("KREIS- UND OBJEKTDIENSTSTELLEN NACH BEZIRKEN");
      wahl(abc(bezirke.map(b => [b + " (" + w.kreise[b].length + ")", "KREIS BEZIRK " + b])));
      return quellen();
    }
    const nurBezirk = /^bezirk\s+/i.test(ort), q = glatt(ort.replace(/^bezirk\s+/i, ""));
    const alle = [].concat(...bezirke.map(b => w.kreise[b].map(k => k.concat(b))));
    const name = k => glatt(k[0].slice(3));
    const genau = alle.filter(k => name(k) === q || glatt(k[0]) === q);
    const funde = nurBezirk ? [] : genau.length ? genau : alle.filter(k => enthaelt(k[0], q) || enthaelt(k[1], q));
    const bezirk = bezirke.filter(b => enthaelt(b, q));
    if (funde.length > 3) {
      zeile("MEHRERE DIENSTSTELLEN PASSEN:");
      wahl(abc(funde.map(k => [k[0] + " (" + k[4] + ")", "KREIS " + k[0]])));
      return quellen();
    }
    funde.forEach(k => {
      zeile("");
      zeile(k[0].replace(/^KD/, "KREISDIENSTSTELLE").replace(/^OD/, "OBJEKTDIENSTSTELLE").toUpperCase(), "invers");
      [["ADRESSE", k[1]], ["BEZIRK", k[4]], ["LEITUNG", w.kreisleiter[k[0]]], ["HAUPTAMTLICHE", k[2]], ["IM (1988/89)", k[3]]]
        .forEach(([titelText, wert]) => zeile("  " + fuellen(titelText, 18, 16) + (wert || "nicht angegeben")));
    });
    if (nurBezirk) bezirk.forEach(b => {
      const nr = EINTRAEGE.find(e => e[1] === "BV" && e[2] === b);
      zeile("BEZIRKSVERWALTUNG " + b.toUpperCase() + (nr ? "  (SCHLÜSSEL " + nr[0] + (nr[2].includes("*") ? ", VERMUTET" : "") + ")" : ""));
      wahl(abc(w.kreise[b].map(k => [k[0], "KREIS " + k[0]])));
      if (nr) wieWeiter([["ZAHLEN ZUM GANZEN BEZIRK", "EINHEIT " + nr[0]], ...querZu(nr[0]).slice(1)]);
    });
    if (!funde.length && !(nurBezirk && bezirk.length)) {
      zeile("KEINE DIENSTSTELLE MIT DIESEM NAMEN.");
      return zeile("Bitte die Kreisstadt eingeben. 'KREIS' zeigt alle Bezirke.", "dim");
    }
    quellen();
    const eine = funde.length === 1 ? funde[0] : null, eineNr = eine ? kreisNummer(eine[0], eine[4]) : "";
    const weiter = () => funde.length && wieWeiter([...funde.filter(k => w.kreisleiter[k[0]]).map(k => kreisleiterWahl(w, k)), ...(eineNr ? [["WER HIER ARBEITETE (NAMEN)", "MITGLIEDER " + punkte(eineNr)], ["ZAHLEN ZU DIESER DIENSTSTELLE", "EINHEIT " + punkte(eineNr)]] : []),
      ...(eine && /^KD/.test(eine[0]) ? [["WER HIER WOHNTE (ORTSPROFIL)", "ORTSPROFIL " + eine[0].slice(3)], ["ROLLE DER SED-KREISLEITUNG", "PARTEI KREISLEITUNGEN IN DEN KREISEN"], ["VERFOLGTE MIT BEZUG ZUM ORT", "VERFOLGTE ORT " + eine[0].slice(3)], ...(ersteIn(w, eine[0]).length ? [["ERSTE LEITER 1950 BIS 1951", "ANFANGSJAHRE " + ersteIn(w, eine[0])[0].ort]] : []), ["KREIS AUF DER KARTE", "KARTE KREIS " + eine[0].slice(3)], ["ZEITSTRAHL DES KREISES", "ZEITSTRAHL KREIS " + eine[0].slice(3)], ["FÜHRUNG DES BEZIRKES", "FÜHRUNG " + eine[4]]] : []), ...(eine ? dienteIn(w, eine[0]).map(b => ["HIER ZEITWEISE TÄTIG: " + b.name, "BIOGRAFIE " + b.name]) : []), ...(eineNr ? querZu(eineNr).slice(1) : [])].concat([...new Set(funde.map(k => k[4]))].map(b => ["ALLE OBJEKTE IM BEZIRK " + b.toUpperCase(), "OBJEKTE BEZIRK " + b])));
    if (!eine || !/^KD/.test(eine[0])) return weiter();
    server("webFuehrung", [sitzung, "KREIS " + eine[0].slice(3), eineNr], r => { if (!klappt(r)) return; imDeutung(w, eine, r.hauptamtliche); kreisSpitze(r, eine[0].slice(3), w.kreisleiter[eine[0]] && kreisleiterName(w, eine)); weiter(); });
  });
}
/** Absätze eines Blatts als Fließtext zeigen, ohne hängenden Einzug. */
function absaetze(block, texte) {
  [...block.children].forEach(e => { if (texte.includes(e.textContent)) { e.className = "absatz"; e.style.paddingLeft = e.style.textIndent = ""; } });
}
/** Was danach geschah: ohne Wort die Übersicht, sonst ein Abschnitt mit den Lebenswegen. */
const danachZu = (w, name) => w.danach.gruppen.filter(g => g[2].some(x => x[0] === name)).slice(0, 1).map(g => ["WAS DANACH GESCHAH: " + g[0], "DANACH " + g[0]]);
function danach(wort) {
  mitWissen("DANACH", wort || "", w => {
    linie();
    const g = wort && w.danach.gruppen.find(x => enthaelt(x[0], glatt(wort)));
    if (!g) {
      absaetze(blatt([strich("═"), "  WAS DANACH GESCHAH", strich("═"), w.danach.vorspann, strich("═")]), [w.danach.vorspann]);
      wahl(w.danach.gruppen.map(x => [x[0] + " (" + x[2].length + ")", "DANACH " + x[0]]));
      return quelle("eigene Zusammenstellung aus den Lebensläufen und Fällen, Belege stehen dort. Auswahl, nicht vollständig.");
    }
    const personen = g[2].slice().sort((a, b) => nachNachname(a[0], b[0]));
    absaetze(blatt([strich("═"), "  WAS DANACH GESCHAH", "  " + g[0], "  SORTIERUNG: " + NACH_NAMEN, strich("═"), g[1], strich("─"), ...[].concat(...personen.map(([name, text]) => ["  " + name.toUpperCase(), text, ""])).slice(0, -1), strich("═")]), [g[1], ...g[2].map(x => x[1])]);
    zeile(""); zeile("LEBENSLÄUFE DAZU, " + NACH_NAMEN, "dim");
    wahl(personen.map(([name]) => [name, (w.biografien.some(b => b.name === name) ? "BIOGRAFIE " : "FÄLLE ") + name]));
    const i = w.danach.gruppen.indexOf(g), naechste = w.danach.gruppen[i + 1];
    wieWeiter([...(naechste ? [["NÄCHSTER ABSCHNITT: " + naechste[0], "DANACH " + naechste[0]]] : []), ["ÜBERSICHT", "DANACH"], ["DRUCKEN", "DRUCKEN"]]);
  });
}
/* Mediathek des Bundesarchivs: Die App liest dort nichts aus, sie öffnet nach dem Antippen deren eigene Suche. */
const MEDIATHEK = "https://www.bundesarchiv.de/stasi-unterlagen-archiv/stasi-mediathek/";
const mediathekWort = name => name.replace(/ und .*$/, "").replace(/[„“"]/g, "").trim();
const mediathekSuche = name => ["MEDIATHEK: " + mediathekWort(name).toUpperCase().replace(/^(.{23}).{2,}$/, "$1…"), MEDIATHEK + "?q=" + encodeURIComponent(mediathekWort(name))];
const BEITRAEGE = [["AKTENSCHRANK NACH STILLERS FLUCHT", "https://www.stasi-mediathek.de/medien/bildbericht-zum-diebstahl-von-geheimen-unterlagen-durch-werner-stiller/", "Werner Stiller"],
  ["DISKUSSION IN DER BV COTTBUS (TON)", "https://www.stasi-mediathek.de/medien/diskussion-von-mitarbeitern-der-bv-cottbus-zu-aktuellen-politischen-problemen/"],
  ["HAUS 7 DER ZENTRALE (FOTO)", "https://www.stasi-mediathek.de/medien/westfluegel-von-haus-7-in-der-stasi-zentrale/"], ["HAUS 15 DER ZENTRALE (FOTO)", "https://www.stasi-mediathek.de/medien/ansicht-von-haus-15-vom-innenhof/"],
  ["OBSERVATION IN LEIPZIG (FILM)", "https://www.stasi-mediathek.de/medien/beobachtung-eines-mannes-auf-dem-leipziger-messegelaende/"],
  ["SCHEMA EINER GRENZÜBERGANGSSTELLE", "https://www.stasi-mediathek.de/medien/zusammenwirken-der-sicherheitsorgane-bei-der-sicherung-der-grenzuebergangsstellen/"],
  ["WOLF ZUR REFORM DES MFS 1989", "https://www.stasi-mediathek.de/medien/markus-wolf-ueber-eine-reform-des-ministeriums-fuer-staatssicherheit/", "Markus Wolf"]];
function mediathekZu(name) {
  zeile(""); zeile("DOKUMENTE, FOTOS, FILME, TON BEIM BUNDESARCHIV:", "dim");
  linkKnoepfe([...BEITRAEGE.filter(b => b[2] === name).map(b => [b[0], b[1]]), mediathekSuche(name)]);
}
function mediathek(wort) {
  vermerken("MEDIATHEK", wort || "");
  linie();
  zeile("MEDIATHEK DES BUNDESARCHIVS ZUM MFS", "invers");
  auswahl = [];
  if (wort) { zeile("Der Suchbegriff wird erst nach dem Antippen übermittelt.", "dim"); linkKnoepfe([mediathekSuche(wort)]); return wieWeiter([["ANDERER BEGRIFF", "MEDIATHEK"]]); }
  zeile("1.626 Beiträge, Stand Dezember 2026. Sie öffnen sich beim Bundesarchiv in einem neuen Fenster.", "dim");
  zeile(""); zeile("NACH ART, HÄUFIGSTE ZUERST", "dim");
  linkKnoepfe([["DOKUMENTE (1.342)", "document"], ["FOTOS (164)", "image"], ["FILME (50)", "video"], ["TONAUFNAHMEN (42)", "audio"]].map(([t, art]) => [t, MEDIATHEK + "?tx_solr%5Bfilter%5D%5B0%5D=mediaType%3A" + art]));
  zeile(""); zeile("EINZELNE BEITRÄGE, NACH TITEL SORTIERT", "dim");
  linkKnoepfe(BEITRAEGE.map(b => [b[0], b[1]]));
  zeile("");
  const knoepfe = auswahl.slice();
  fragen("ZAHL ODER SUCHBEGRIFF:", w => { const k = /^\d+$/.test(w.trim()) && knoepfe[w.trim() - 1]; if (!k) return befehl("MEDIATHEK " + w); k.click(); });
}
/** Herkunft der Mitarbeiterliste: ohne Wort die Übersicht, sonst ein Abschnitt. */
function liste(wort) {
  mitWissen("LISTE", wort || "", w => {
    linie();
    const g = wort && w.liste.gruppen.find(x => enthaelt(x[0], glatt(wort)));
    if (!g) {
      absaetze(blatt([strich("═"), "  HERKUNFT DER MITARBEITERLISTE", strich("═"), w.liste.vorspann, strich("═")]), [w.liste.vorspann]);
      zeile("ZEITLICHE FOLGE", "dim");
      return wahl(w.liste.gruppen.map(x => [x[0], "LISTE " + x[0]]).concat([["WER IN DER LISTE FEHLT", "LÜCKEN"]]));
    }
    absaetze(blatt([strich("═"), "  HERKUNFT DER MITARBEITERLISTE", "  " + g[0], strich("═"), ...[].concat(...g[1].map(t => [t, ""])).slice(0, -1), strich("═")]), g[1]);
    quelle(g[2] + ".");
    const naechste = w.liste.gruppen[w.liste.gruppen.indexOf(g) + 1];
    wieWeiter([...(naechste ? [["NÄCHSTER ABSCHNITT: " + naechste[0], "LISTE " + naechste[0]]] : [["WER IN DER LISTE FEHLT", "LÜCKEN"]]), ...g[3], ["ÜBERSICHT", "LISTE"], ["DRUCKEN", "DRUCKEN"]]);
  });
}
/** Was fehlt in der Mitarbeiterliste? Vergleich mit dem Personalstand von 1989 und mit den veröffentlichten Leitern. */
function luecken() {
  mitWissen("", "", w => {
    const bis = t => /(1989|1990)/.test(String(t).slice(-4)), umdrehen = n => { const x = n.replace(/^(Dr\.|Prof\.) /, "").split(" "); return [x.slice(1).join(" "), x[0]]; };
    const leute = {};
    alleLeiter(w).filter(l => bis(l.zeit)).forEach(l => { leute[l.name] = [...umdrehen(l.name), "", l.wo]; });
    w.biografien.filter(b => bis(b.amt || "")).forEach(b => { leute[b.name] = [...umdrehen(b.name), (String(b.geboren || "").match(/^\d\d\.\d\d\.\d{4}/) || [""])[0], b.kurz]; });
    server("webStatistik", [sitzung, "LÜCKEN", Object.values(leute).map(l => l.slice(0, 3))], r => {
      if (!klappt(r)) return;
      const AMTLICH = 91015, teile = { "9880": ["9880", "9881", "9882", "9883", "9884", "9885"], "9560": ["9560", "9545"] }, ohne = r.gesamt - r.dynamo;
      const paare = Object.keys(WERDEN).filter(k => k.length < 5).map(k => { const m = WERDEN[k][2].match(/1989:(\d+)/); return m && { nr: k, soll: +m[1], ist: (teile[k] || [k]).reduce((n, x) => n + (r.einheiten[x] || 0), 0) }; }).filter(x => x && x.ist && x.ist < x.soll).sort((a, b) => (b.soll - b.ist) - (a.soll - a.ist));
      linie(); zeile("WER IN DER MITARBEITERLISTE FEHLT", "invers");
      zeile(fuellen("AMTLICHER STAND 1989", 30, 30) + tausend(AMTLICH)); zeile(fuellen("PERSONEN IN DER LISTE", 30, 30) + tausend(r.gesamt)); zeile(fuellen("davon nur SV DYNAMO", 30, 30) + tausend(r.dynamo)); zeile(fuellen("BLEIBEN", 30, 30) + tausend(ohne));
      if (ohne < AMTLICH) schluss("Rechnerisch fehlen rund " + tausend(Math.round((AMTLICH - ohne) / 100) * 100) + " Mitarbeiter. Ihre Namen sind nicht bekannt, nur ihre Zahl.", "Personalstand vom 31. Oktober 1989, verglichen mit den Personen der Liste ohne SV Dynamo, jede Person einmal.");
      zeile("");
      if (r.tage) {
        const tag = x => Number(x.slice(0, 2)) + ". " + ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"][x.slice(3, 5) - 1];
        const erklaert = r.fehlt.filter(f => r.tage.tage.includes(f[2].slice(0, 5)));
        zeile("GEBURTSTAGE OHNE EINTRAG", "dim");
        zeile("  " + r.tage.tage.slice().sort((a, b) => (a.slice(3) + a.slice(0, 2) < b.slice(3) + b.slice(0, 2) ? -1 : 1)).map(tag).join(", "));
        schluss("An diesen Tagen Geborene stehen so gut wie nicht in der Liste, üblich sind rund " + r.tage.ueblich + " Personen je Tag. Das entspricht rund " + tausend(Math.round(r.tage.fehlen / 100) * 100) + " Mitarbeitern. Ein solches Muster entsteht nicht durch Entlassungen, sondern durch einen Ausfall bei der Übertragung der Datei.", "Auszählung aller Geburtsdaten der Liste. Schon „die andere“ nannte 1991 diese Lücke (Nr. 13, März bis August).");
        if (erklaert.length) schluss("Damit erklärt sich auch das Fehlen von: " + erklaert.map(f => f[1] + " " + f[0] + " (geboren am " + tag(f[2]) + ")").join(", ") + ".", "Geburtsdatum laut Lebenslauf.");
        if (r.fehlt.some(f => f[0] === "Rümmler")) zeile("  Auch Erich Rümmler ist nach Angabe der Zeitung an einem 17. dieser Monate geboren.", "dim");
        zeile("");
      }
      if (r.fehlt.length) {
        zeile("LEITER VON 1989, DIE NICHT IN DER LISTE STEHEN, " + NACH_NAMEN, "dim");
        wahl(r.fehlt.map(f => Object.keys(leute).find(n => leute[n][0] === f[0] && leute[n][1] === f[1])).filter(Boolean).sort(nachNachname).map(n => [n + ", " + leute[n][3], (w.biografien.some(b => b.name === n) ? "BIOGRAFIE " : "PERSON SUCHEN ") + n]));
        zeile("Geprüft: " + Object.keys(leute).length + " Leiter aus Handbüchern und Lebensläufen. Abweichende Schreibweisen sind möglich.", "dim");
      }
      if (paare.length) {
        zeile(""); zeile("DIENSTEINHEITEN, GRÖSSTE LÜCKE ZUERST", "dim");
        wahl(paare.map(x => [einheitName(x.nr).split(" (")[0] + ": " + tausend(x.soll - x.ist) + " fehlen (" + tausend(x.ist) + " von " + tausend(x.soll) + ")", "EINHEIT " + punkte(x.nr)]));
      }
      schluss("Die Liste ist eine Gehaltsdatei vom Jahresende 1989. Wer davor ausgeschieden war, kann fehlen. Nach Angabe der Zeitung „die andere“ enthielt die Urfassung zudem rund 7.000 Einträge, die nur aus einer Personenkennzahl bestanden, ohne Namen. Wer vor 1989 in Rente ging, starb oder die Seite wechselte, steht grundsätzlich nicht darin.", "Art der Quelle; für die einzelnen Personen nicht belegt.");
      wieWeiter([["HERKUNFT DER LISTE", "LISTE"], ["GESAMTZAHL ALLER PERSONEN", "ANZAHL PERSONEN"], ["DRUCKEN", "DRUCKEN"]]);
    });
  });
}
/** Die SED und das MfS: ohne Wort die Übersicht, sonst ein Abschnitt. */
const partei = wort => kapitel(wort, "PARTEI", "partei", "DIE SED UND DAS MFS", () => { wahl([["BESCHLÜSSE DER SED UND DER REGIERUNG", "BESCHLÜSSE"]]); linkKnoepfe([["BAND: DIE SED IM MFS", PDF + BAENDE["994100"][1]], ["FINDBUCH DER KREISLEITUNG", FINDBUCH_ADRESSE + "SED-KL/index.htm"]]); });
/** Das MfS in Berichten der CIA: gleicher Aufbau. */
const cia = wort => kapitel(wort, "CIA", "cia", "DAS MFS IN BERICHTEN DER CIA", () => wieWeiter([["DIE ERSTEN LEITER 1950 BIS 1951", "ANFANGSJAHRE"], ["CHRONIK 1950", "CHRONIK 1950"]]));
/** Das MfS im Ausland: gleicher Aufbau. */
const ausland = wort => kapitel(wort, "AUSLAND", "ausland", "DAS MFS IM AUSLAND", () => wieWeiter([["BEKANNTE FÄLLE", "FÄLLE"], ["DAS MFS IN BERICHTEN DER CIA", "CIA"]]));
function kapitel(wort, befehl, feld, titel, danach) {
  mitWissen(befehl, wort || "", w => {
    linie();
    const g = wort && w[feld].gruppen.find(x => enthaelt(x[0], glatt(wort)));
    if (!g) {
      absaetze(blatt([strich("═"), "  " + titel, strich("═"), w[feld].vorspann, strich("═")]), [w[feld].vorspann]);
      wahl(w[feld].gruppen.map(x => [x[0], befehl + " " + x[0]]));
      zeile("");
      return danach();
    }
    const texte = [].concat(...g[1].map(t => [t, ""])).filter((t, i, a) => t || !/^\d{4}: [\d.]+( |$)/.test(a[i - 1])).slice(0, -1);
    absaetze(blatt([strich("═"), "  " + titel, "  " + g[0], strich("═"), ...texte, strich("═")]), g[1]);
    quelle(g[3] + ".");
    const i = w[feld].gruppen.indexOf(g), naechste = w[feld].gruppen[i + 1], leben = w.biografien.filter(b => g[1].some(t => t.includes(b.name)) && !g[2].some(x => x[1].startsWith("BIOGRAFIE"))).map(b => b.name).sort(nachNachname);
    wieWeiter([...g[2], ...leben.map(n => ["LEBENSLAUF: " + n, "BIOGRAFIE " + n]), ...(naechste ? [["NÄCHSTER ABSCHNITT: " + naechste[0], befehl + " " + naechste[0]]] : []), ["ÜBERSICHT", befehl], ["DRUCKEN", "DRUCKEN"]]);
  });
}
/* ---------- Das MfS in Akten westlicher Stellen: nur Titel aus Findbüchern ---------- */
const WEST_STELLEN = { N: ["Bundesnachrichtendienst: Ausarbeitungen", "BND"], F: ["Bundesnachrichtendienst: Vorgänge mit Decknamen", "BND"], V: ["Bundesamt für Verfassungsschutz", "Verfassungsschutz"], J: ["Ausschuss Freiheitlicher Juristen", "Juristenausschuss"], G: ["Gesamtdeutsches Ministerium und Institut", "Gesamtdeutsches Ministerium"] };
function westakten(wort) {
  const frage = String(wort || "").trim(), q = glatt(frage), stelle = (frage.toUpperCase().match(/^STELLE ([A-Z])$/) || [])[1];
  mitWissen("", "", w => {
    if (q && w.west.gruppen.some(g => glatt(g[0]) === q)) return kapitel(frage, "WESTAKTEN", "west", "DAS MFS IN AKTEN DES WESTENS");
    vermerken("WESTAKTEN", frage);
    linie();
    const alle = w.west.akten.split("\n").map(z => { const [jahr, art, akte, titel] = z.split("|"); return { jahr, art, akte, titel, von: Number(jahr.slice(0, 4)), bis: Number(jahr.slice(-4)) }; });
    const hinweis = () => { zeile(""); zeile("Erfasst sind nur Titel, nicht der Inhalt. Namen von Agenten und Quellen sind weggelassen. Was westliche Stellen über das MfS festhielten, ist deren Kenntnisstand und kein Beleg.", "dim"); quelle("Findbücher des Bundesarchivs: B 137, B 206, B 209, B 285 und B 443."); };
    if (!q) {
      const arbeiten = alle.filter(a => a.art === "N"), datiert = arbeiten.filter(a => a.von && a.von === a.bis), jahre = {};
      datiert.forEach(a => { jahre[a.von] = (jahre[a.von] || 0) + 1; });
      zeile("DAS MFS IN AKTEN DES WESTENS  -  " + alle.length, "invers");
      absaetze(blatt([w.west.vorspann]), [w.west.vorspann]);
      zeile("KAPITEL", "dim"); wahl(w.west.gruppen.map(g => [g[0], "WESTAKTEN " + g[0]]));
      zeitbild("Ausarbeitungen des BND je Jahr", 1950, 1991, [{ name: "STELLEN, VON DER ERSTEN BIS ZUR LETZTEN AKTE", reihen: Object.keys(WEST_STELLEN).map(k => { const d = alle.filter(a => a.art === k && a.von); return { text: WEST_STELLEN[k][0], stuecke: [[Math.min(...d.map(a => a.von)), Math.max(...d.map(a => a.bis))]], ziel: "WESTAKTEN STELLE " + k }; }) }], jahre, 1979,
        jahr => ["AUSARBEITUNGEN DES BND: " + (jahre[jahr] || "KEINE VERZEICHNET")], "AUSARBEITUNGEN", "WESTAKTEN");
      zeile(""); zeile("NACH STELLE", "dim"); wahl(Object.keys(WEST_STELLEN).map(k => [WEST_STELLEN[k][0] + " (" + alle.filter(a => a.art === k).length + ")", "WESTAKTEN STELLE " + k]));
      zeile(""); zeile("NACH BEZIRK, A BIS Z", "dim"); wahl(WEST_BEZIRKE.map(b => [b + " (" + westFinden(alle, b).length + ")", "WESTAKTEN " + b]));
      zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
      const zahl = (von, bis) => datiert.filter(a => a.von >= von && a.von <= bis).length, hva = (von, bis) => datiert.filter(a => a.von >= von && a.von <= bis && /HV A|Hauptverwaltung Aufklärung/.test(a.titel)).length;
      schluss(zahl(1979, 1980) + " von " + datiert.length + " datierten Ausarbeitungen des BND stammen aus den Jahren 1979 und 1980, aus den fünf Jahren davor nur " + zahl(1974, 1978) + ". Am 18. Januar 1979 war Oberleutnant Werner Stiller übergetreten.", "Zählung der Titel nach Jahr. Das Findbuch nennt Stiller bei diesen Akten nicht.");
      schluss(hva(1979, 1980) + " dieser " + zahl(1979, 1980) + " Arbeiten nennen im Titel die HV A, Stillers Diensteinheit. In allen Jahren davor waren es zusammen " + hva(1950, 1978) + ".", "Vergleich der Titel nach Diensteinheit und Jahr.");
      hinweis(); zeile("SUCHE:  WESTAKTEN <WORT>,  Z. B. WESTAKTEN FUNK", "dim");
      return wieWeiter([["LEBENSLAUF: Werner Stiller", "BIOGRAFIE Werner Stiller"], ["DAS MFS IN BERICHTEN DER CIA", "CIA"], ["BEKANNTE FÄLLE", "FÄLLE"]]);
    }
    const jahr = /^\d{4}$/.test(frage) ? Number(frage) : 0, liste = jahr ? alle.filter(a => a.von && a.von <= jahr && a.bis >= jahr) : stelle ? alle.filter(a => a.art === stelle) : westFinden(alle, frage);
    zeile("AKTEN DES WESTENS: " + (WEST_STELLEN[stelle] ? WEST_STELLEN[stelle][0] : frage).toUpperCase() + "  -  " + liste.length, "invers");
    if (!liste.length) { zeile("KEIN TITEL GEFUNDEN."); return wieWeiter([["AKTEN DES WESTENS: ÜBERSICHT", "WESTAKTEN"]]); }
    sortiert("JAHR, AKTEN OHNE JAHR AM ENDE");
    liste.forEach(a => {
      const d = zeile((a.jahr || "ohne Jahr").padEnd(9) + "  " + a.titel + " (" + (stelle ? "" : WEST_STELLEN[a.art][1] + ", ") + a.akte + ")");
      d.style.paddingLeft = "11ch"; d.style.textIndent = "-11ch";
    });
    hinweis();
    const bezirk = WEST_BEZIRKE.find(b => glatt(b) === q), nr = bezirk && (EINTRAEGE.find(e => e[1] === "BV" && e[2] === bezirk) || [])[0];
    wieWeiter([...(nr ? [["BEZIRKSVERWALTUNG " + bezirk.toUpperCase(), "ORGANISATION " + nr], ["FÜHRUNG DES BEZIRKS", "FÜHRUNG " + bezirk]] : []),
      ...(jahr >= 1950 && jahr <= 1989 ? [["CHRONIK " + jahr, "CHRONIK " + jahr], ["WER LEITETE WAS IM JAHR " + jahr + "?", "STICHTAG " + jahr]] : []), ["AKTEN DES WESTENS: ÜBERSICHT", "WESTAKTEN"], ["DRUCKEN", "DRUCKEN"]]);
  });
}
/** Titel, in denen alle Wörter vorkommen (Wortanfang); Bezirke nur als ganzes Wort, sonst fände Gera auch Geräte. */
const westFinden = (alle, frage) => { const q = glatt(frage), worte = q.split(" ").filter(Boolean); if (WEST_BEZIRKE.some(b => glatt(b) === q)) return alle.filter(a => glatt(a.titel).split(" ").includes(q)); return worte.length ? alle.filter(a => enthaelt(a.titel, glatt(frage)) || (worte.length > 1 && worte.every(x => x.length > 2 && enthaelt(a.titel, x)))) : []; };
/* ---------- Was Politbüro, Sekretariat und Regierung über das MfS berieten: nur Tagesordnungspunkte ---------- */
const BES_STELLEN = { P: "Politbüro", S: "Sekretariat des ZK", M: "Regierung" };
const BES_THEMEN = { A: "Aufbau, Leitung und Arbeit", E: "Ernennungen und Beförderungen", X: "Entlassungen von Generalen", J: "Jahrestage und Auszeichnungen", P: "Partei und Sicherheitsfragen", Z: "Auflösung 1989 und 1990" };
const besTag = d => d.slice(8) + "." + d.slice(5, 7) + "." + d.slice(0, 4);
const besListe = w => w.beschluesse.akten.split("\n").map(z => { const [tag, art, thema, titel, akte] = z.split("|"); return { tag, art, thema, titel, akte, jahr: Number(tag.slice(0, 4)) }; });
/** Ränge aus den Lebensläufen, die zu einer Ernennungsrunde des Politbüros passen. Runden im Dezember galten für das folgende Jahr. */
function besRaenge(w, alle) {
  const runden = alle.filter(a => a.art === "P" && a.thema.includes("E") && a.jahr >= 1960), raenge = [];
  w.biografien.forEach(b => (b.leben || []).forEach(l => {
    const rang = (l[1].match(/General(?:major|leutnant|oberst)/) || [])[0];
    if (!rang || !/^19[6-8]\d$/.test(l[0]) || /Ausscheiden/.test(l[1])) return;
    raenge.push({ name: b.name, jahr: l[0], rang, runden: runden.filter(a => String(a.tag.slice(5, 7) === "12" ? a.jahr + 1 : a.jahr) === l[0] && (a.titel.includes(rang) || !/General(?:major|leutnant|oberst)/.test(a.titel))) });
  }));
  return raenge.sort((a, b) => nachNachname(a.name, b.name));
}
function beschluesse(wort) {
  const frage = String(wort || "").trim(), q = glatt(frage), gross = frage.toUpperCase(), thema = (gross.match(/^THEMA ([A-Z])$/) || [])[1], stelle = (gross.match(/^STELLE ([A-Z])$/) || [])[1];
  mitWissen("", "", w => {
    if (q && w.beschluesse.gruppen.some(g => glatt(g[0]) === q)) return kapitel(frage, "BESCHLÜSSE", "beschluesse", "DIE FÜHRUNG DER DDR UND DAS MFS");
    vermerken("BESCHLÜSSE", frage);
    linie();
    const alle = besListe(w), hinweis = () => { zeile(""); zeile("Erfasst sind nur Tagesordnungspunkte, die das MfS oder seine Leitung nennen, in der Schreibweise der Quelle. Was beschlossen wurde, steht in den Protokollen. Punkte zu Urlaub, Gesundheit und Familie sind weggelassen.", "dim"); quelle("Findbücher des Bundesarchivs: DY 30 und DC 20-I."); };
    const zeige = a => { const d = zeile(besTag(a.tag) + "  " + a.titel + " (" + (stelle ? "" : BES_STELLEN[a.art] + ", ") + a.akte + ")"); d.style.paddingLeft = "12ch"; d.style.textIndent = "-12ch"; };
    if (!q) {
      const jahre = {}; alle.forEach(a => { jahre[a.jahr] = (jahre[a.jahr] || 0) + 1; });
      zeile("DIE FÜHRUNG DER DDR UND DAS MFS  -  " + alle.length, "invers");
      absaetze(blatt([w.beschluesse.vorspann]), [w.beschluesse.vorspann]);
      zeile("KAPITEL", "dim"); wahl([...w.beschluesse.gruppen.map(g => [g[0], "BESCHLÜSSE " + g[0]]), ["DIE GENERALE: ERNANNT UND ENTLASSEN", "BESCHLÜSSE GENERALE"], ["ERST DIE PARTEI, DANN DIE REGIERUNG", "BESCHLÜSSE REIHENFOLGE"]]);
      zeitbild("Tagesordnungspunkte je Jahr", 1950, 1990, [{ name: "STELLEN, VOM ERSTEN BIS ZUM LETZTEN PUNKT", reihen: Object.keys(BES_STELLEN).map(k => { const d = alle.filter(a => a.art === k); return { text: BES_STELLEN[k], stuecke: [[d[0].jahr, d[d.length - 1].jahr]], ziel: "BESCHLÜSSE STELLE " + k }; }) }], jahre, 1953,
        jahr => ["TAGESORDNUNGSPUNKTE: " + (jahre[jahr] || "KEINE ERFASST")], "TAGESORDNUNGSPUNKTE", "BESCHLÜSSE");
      zeile(""); zeile("NACH THEMA", "dim"); wahl(Object.keys(BES_THEMEN).map(k => [BES_THEMEN[k] + " (" + alle.filter(a => a.thema.includes(k)).length + ")", "BESCHLÜSSE THEMA " + k]));
      zeile(""); zeile("NACH STELLE", "dim"); wahl(Object.keys(BES_STELLEN).map(k => [BES_STELLEN[k] + " (" + alle.filter(a => a.art === k).length + ")", "BESCHLÜSSE STELLE " + k]));
      hinweis(); zeile("SUCHE:  BESCHLÜSSE <JAHR ODER WORT>", "dim");
      return wieWeiter([["DIE SED UND DAS MFS", "PARTEI"], ["BEFEHLE UND WEISUNGEN 1950 BIS 1971", "WEISUNGEN"], ["CHRONIK DES MFS", "CHRONIK"]]);
    }
    const zurueck = ["BESCHLÜSSE: ÜBERSICHT", "BESCHLÜSSE"];
    if (q === "reihenfolge") {
      const tage = w.beschluesse.paare.map(p => Math.round((Date.parse(p[1]) - Date.parse(p[0])) / 864e5));
      zeile("ERST DIE PARTEI, DANN DIE REGIERUNG  -  " + tage.length, "invers");
      zeile("Vorgänge, die sowohl in einer Tagesordnung der SED als auch in einem Protokoll der Regierung stehen.", "dim");
      sortiert("DATUM");
      w.beschluesse.paare.forEach((p, i) => {
        const a = alle.find(x => x.tag === p[0] && x.art !== "M"), b = alle.find(x => x.tag === p[1] && x.art === "M");
        zeile(""); zeile(p[2]);
        zeile("  " + besTag(p[0]) + "  " + BES_STELLEN[a.art] + " (" + a.akte + ")"); zeile("  " + besTag(p[1]) + "  Regierung (" + b.akte + ")"); zeile("  Abstand: " + tage[i] + " Tage", "dim");
      });
      zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
      schluss("In allen " + tage.length + " Vorgängen stand die Sache zuerst bei der SED und " + Math.min(...tage) + " bis " + Math.max(...tage) + " Tage später bei der Regierung. Ein Fall mit umgekehrter Folge fand sich nicht.", "Vergleich der Sitzungsdaten. Nicht zu jedem Beschluss der Regierung ist ein Gegenstück der SED verzeichnet. Die Zuordnung der Titel zueinander ist ein Schluss aus Gegenstand und Datum.");
      schluss("Die Regierung vollzog demnach, was die Partei vorher behandelt hatte; die Ernennung eines Ministers und seiner Generale eingeschlossen.", "Dieselben " + tage.length + " Vorgänge. Was in den Sitzungen gesagt wurde, geht aus den Titeln nicht hervor.");
      hinweis(); return wieWeiter([["DIE SED UND DAS MFS", "PARTEI"], zurueck, ["DRUCKEN", "DRUCKEN"]]);
    }
    if (q === "generale") {
      const raenge = besRaenge(w, alle), passt = raenge.filter(r => r.runden.length), offen = raenge.filter(r => !r.runden.length), ab = alle.filter(a => a.thema.includes("X")), runden = alle.filter(a => a.art === "P" && a.thema.includes("E") && a.jahr >= 1960);
      const jahrestag = runden.filter(a => /Jahrestag/.test(a.titel)).length, wolf = ab.find(a => /Generaloberst/.test(a.titel));
      zeile("DIE GENERALE: ERNANNT UND ENTLASSEN  -  " + (runden.length + ab.filter(a => !runden.includes(a)).length), "invers");
      zeile("Die Tagesordnungen nennen meist keine Namen. Ergänzt sind Personen, deren Rang und Jahr laut Lebenslauf zur Runde passen.", "dim");
      sortiert("DATUM, NAMEN A BIS Z"); zeile(""); zeile("ERNENNUNGSRUNDEN IM POLITBÜRO", "dim");
      runden.forEach(a => { zeige(a); passt.filter(r => r.runden.includes(a)).forEach(r => zeile("    " + (r.runden.length > 1 ? "möglich: " : "passt: ") + r.name + ", " + r.rang + " " + r.jahr)); });
      zeile(""); zeile("ENTLASSUNGEN AUS DEM AKTIVEN DIENST", "dim"); ab.forEach(zeige);
      zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
      schluss(jahrestag + " von " + runden.length + " Runden nennen den Jahrestag des MfS am 8. Februar als Anlass. Generale wurden in der Regel einmal im Jahr ernannt.", "Zählung der Tagesordnungspunkte ab 1960.");
      schluss("Von " + raenge.length + " Generalsrängen mit Jahresangabe in den Lebensläufen passen " + passt.length + " zu einer dieser Runden.", "Vergleich von Rang und Jahr. Die Namen stehen nicht in den Titeln. Da fast jedes Jahr eine Runde stattfand, stützt das die Regel, belegt aber nicht den Einzelfall.");
      if (offen.length) schluss("Ohne passende Runde bleiben: " + offen.map(r => r.name + " (" + r.rang + " " + r.jahr + ")").join(", ") + ".", "Die Titel sind nicht vollständig; für 1982 nennt das Findbuch keine Ernennung im MfS.");
      schluss("Entlassungen von Generalen stehen erst ab " + ab[0].jahr + " auf der Tagesordnung, bis Juni 1989 dann " + ab.length + "-mal. Die Gründergeneration schied in diesen Jahren aus.", "Zählung der Tagesordnungspunkte; für die Zeit davor nennt das Findbuch keine. Der Bezug zur Gründergeneration ist ein Schluss.");
      if (wolf) schluss("Der am " + besTag(wolf.tag) + " behandelte Generaloberst war wahrscheinlich Markus Wolf. Er gab die Leitung der HV A 1986 ab.", "Rang und Jahr. Der Titel nennt keinen Namen.");
      hinweis(); return wieWeiter([["LEBENSLAUF: Markus Wolf", "BIOGRAFIE Markus Wolf"], ["LEBENSLÄUFE DER FÜHRUNG", "BIOGRAFIE"], zurueck, ["DRUCKEN", "DRUCKEN"]]);
    }
    const jahr = /^\d{4}$/.test(frage) ? Number(frage) : 0, liste = jahr ? alle.filter(a => a.jahr === jahr) : thema ? alle.filter(a => a.thema.includes(thema)) : stelle ? alle.filter(a => a.art === stelle) : westFinden(alle, frage);
    zeile("BESCHLÜSSE: " + (BES_THEMEN[thema] || BES_STELLEN[stelle] || frage).toUpperCase() + "  -  " + liste.length, "invers");
    if (!liste.length) { zeile("KEIN TAGESORDNUNGSPUNKT GEFUNDEN."); return wieWeiter([zurueck]); }
    sortiert("DATUM"); liste.forEach(zeige); hinweis();
    wieWeiter([...(jahr >= 1950 && jahr <= 1989 ? [["CHRONIK " + jahr, "CHRONIK " + jahr], ["WER LEITETE WAS IM JAHR " + jahr + "?", "STICHTAG " + jahr]] : []), ...(thema === "E" || thema === "X" ? [["DIE GENERALE: ERNANNT UND ENTLASSEN", "BESCHLÜSSE GENERALE"]] : []), zurueck, ["DRUCKEN", "DRUCKEN"]]);
  });
}
/* ---------- Die Auflösung des MfS 1989/90 nach Aktentiteln: wer, wann, was blieb ---------- */
const AUFL_STELLEN = { R: "Zentraler Runder Tisch", C: "Regierung, Beschlüsse", M: "Ministerpräsident und Ministerrat, Akten", B: "Regierungsbevollmächtigte und Komitee", V: "Volkskammer", I: "Ministerium des Innern", W: "Weitere Stellen" };
const AUFL_THEMEN = { L: "Leitung und Kontrolle", A: "Akten und Daten", G: "Gebäude, Betriebe und Technik", P: "Personal und Versorgung", B: "Bürgerkomitees und Zuschriften", N: "Ausland und Nachfolge", J: "Ermittlungen und Überprüfungen" };
/** Akten und die Beschlüsse der Regierung (aus BESCHLÜSSE) in einer Liste, Akten ohne Datum am Ende. */
const auflListe = w => w.aufloesung.akten.split("\n").map(z => { const [sort, zeit, art, thema, titel, akte] = z.split("|"); return { sort, zeit: zeit || (sort ? besTag(sort) : "ohne Datum"), art, thema, titel, akte }; })
  .concat(besListe(w).filter(a => a.thema.includes("Z")).map(a => ({ sort: a.tag, zeit: besTag(a.tag), art: "C", titel: a.titel, akte: a.akte,
    thema: /Datenträger|Verpflichtungen/.test(a.titel) ? "A" : /sozialen? |Versorgungsordnung/.test(a.titel) ? "P" : /Nutzung|Rechtsträger/.test(a.titel) ? "G" : /Nachrichtendienst/.test(a.titel) ? "N" : "L" })))
  .sort((a, b) => (a.sort || "9").localeCompare(b.sort || "9"));
function aufloesung(wort) {
  const frage = String(wort || "").trim(), q = glatt(frage), gross = frage.toUpperCase(), thema = (gross.match(/^THEMA ([A-Z])$/) || [])[1], stelle = (gross.match(/^STELLE ([A-Z])$/) || [])[1];
  mitWissen("", "", w => {
    const d = w.aufloesung;
    if (q && d.gruppen.some(g => glatt(g[0]) === q)) return kapitel(frage, "AUFLÖSUNG", "aufloesung", "DIE AUFLÖSUNG DES MFS");
    vermerken("AUFLÖSUNG", frage);
    linie();
    const alle = auflListe(w), zurueck = ["AUFLÖSUNG: ÜBERSICHT", "AUFLÖSUNG"], tage = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
    const hinweis = () => { zeile(""); zeile("Erfasst sind nur Titel, nicht der Inhalt der Akten. Die Findbücher nennen nicht jeden Vorgang; was hier fehlt, kann dennoch stattgefunden haben.", "dim"); quelle("Findbücher des Bundesarchivs: DA 1, DA 3, DC 20, DC 20-I, DO 1, DO 104 und weitere, Signatur je Eintrag."); };
    const zeige = a => { zeile(a.zeit + (stelle ? "" : "  " + AUFL_STELLEN[a.art]), "dim"); const z = zeile("  " + a.titel + " (" + a.akte + ")"); z.style.paddingLeft = "2ch"; z.style.textIndent = "-2ch"; };
    if (!q) {
      zeile("DIE AUFLÖSUNG DES MFS  -  " + alle.length, "invers");
      absaetze(blatt([d.vorspann]), [d.vorspann]);
      zeile("KAPITEL", "dim"); wahl([["TAGEBUCH DER AUFLÖSUNG", "AUFLÖSUNG TAGEBUCH"], ["VERBLEIB DER GEBÄUDE UND BETRIEBE", "AUFLÖSUNG VERBLEIB"], ...d.gruppen.map(g => [g[0], "AUFLÖSUNG " + g[0]])]);
      zeile(""); zeile("NACH THEMA", "dim"); wahl(Object.keys(AUFL_THEMEN).map(k => [AUFL_THEMEN[k] + " (" + alle.filter(a => a.thema.includes(k)).length + ")", "AUFLÖSUNG THEMA " + k]));
      zeile(""); zeile("NACH STELLE", "dim"); wahl(Object.keys(AUFL_STELLEN).map(k => [AUFL_STELLEN[k] + " (" + alle.filter(a => a.art === k).length + ")", "AUFLÖSUNG STELLE " + k]));
      hinweis(); zeile("SUCHE:  AUFLÖSUNG <WORT>,  Z. B. AUFLÖSUNG GOSEN", "dim");
      return wieWeiter([["VORGANG: Besetzung der Dienststellen", "FÄLLE Besetzung der Dienststellen"], ["WAS DANACH GESCHAH", "DANACH"], ["BESCHLÜSSE DER SED UND DER REGIERUNG", "BESCHLÜSSE"]]);
    }
    if (q === "tagebuch") {
      const mit = alle.filter(a => a.sort.length === 10).concat(d.ereignisse.map(e => ({ sort: e[0], zeit: besTag(e[0]), titel: e[1] }))).sort((a, b) => a.sort.localeCompare(b.sort) || (a.art ? 1 : 0) - (b.art ? 1 : 0)), amtlich = mit.filter(a => a.art), wahltag = "1990-03-18";
      zeile("TAGEBUCH DER AUFLÖSUNG  -  " + mit.length, "invers"); zeile("Sitzungen, Beschlüsse, Gesetze und Ereignisse mit genauem Datum.", "dim");
      sortiert("DATUM"); let monat = "";
      mit.forEach(a => {
        if (a.sort.slice(0, 7) !== monat) { monat = a.sort.slice(0, 7); zeile(""); zeile(["JANUAR", "FEBRUAR", "MÄRZ", "APRIL", "MAI", "JUNI", "JULI", "AUGUST", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DEZEMBER"][Number(monat.slice(5)) - 1] + " " + monat.slice(0, 4), "dim"); }
        const z = zeile(a.sort.slice(8) + "." + a.sort.slice(5, 7) + ".  " + (a.art ? AUFL_STELLEN[a.art].split(",")[0] + ": " + a.titel + " (" + a.akte + ")" : "EREIGNIS: " + a.titel)); z.style.paddingLeft = "8ch"; z.style.textIndent = "-8ch";
      });
      zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
      const vor = amtlich.filter(a => a.sort < wahltag).length;
      schluss(vor + " von " + amtlich.length + " datierten Schritten liegen vor der Wahl vom 18. März 1990. Über die Auflösung entschieden damit überwiegend die Regierung Modrow und der Runde Tisch.", "Zählung der Einträge mit genauem Datum. Aus der Zeit nach der Wahl sind viele Akten nur nach Jahr oder Monat datiert.");
      schluss("In " + d.paare.length + " Fällen beriet der Runde Tisch zuerst, die Regierung folgte: " + d.paare.map(p => p[2] + ", nach " + tage(p[0], p[1]) + " Tagen").join("; ") + ".", "Vergleich der Sitzungsdaten; die Zuordnung ist ein Schluss aus Gegenstand und Datum.");
      hinweis(); return wieWeiter([["RUNDER TISCH UND REGIERUNG", "AUFLÖSUNG RUNDER TISCH UND REGIERUNG"], ["CHRONIK 1989", "CHRONIK 1989"], zurueck, ["DRUCKEN", "DRUCKEN"]]);
    }
    if (q === "verbleib") {
      const fest = d.verbleib.filter(v => v[4] === "V"), zahl = k => fest.filter(v => v[3] === k).length;
      zeile("VERBLEIB DER GEBÄUDE UND BETRIEBE  -  " + d.verbleib.length, "invers"); zeile("Was aus Einrichtungen des MfS wurde, soweit Aktentitel es nennen. Spätere Eigentümer sind nicht erfasst.", "dim");
      sortiert("EINRICHTUNG, A BIS Z");
      d.verbleib.forEach(v => { zeile(""); zeile(v[0] + (v[1] ? ", " + v[1] : "")); zeile("  " + (v[4] === "V" ? "AN: " : "GEPLANT ODER BERATEN: ") + v[2]); zeile("  " + v[5] + " (" + v[6] + ")", "dim"); });
      zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
      schluss(fest.length + " von " + d.verbleib.length + " Einrichtungen nennt ein Titel als übernommen: " + zahl("S") + " durch andere Stellen des Staates, " + zahl("G") + " durch das Gesundheitswesen, " + zahl("W") + " durch eine Hochschule. Einen privaten Erwerber nennt keiner der Titel.", "Zählung der Titel aus der Zeit bis Oktober 1990. Was danach geschah, zeigen diese Akten nicht.");
      schluss("Das MfS verfügte über eigene Betriebe, eine Druckerei, ein Krankenhaus und eigene Funktechnik. Die Übergaben zeigen, wie unabhängig es von anderen Stellen des Staates war.", "Art der übergebenen Einrichtungen.");
      hinweis(); return wieWeiter([...d.verbleib.filter(v => v[7]).map(v => [v[0].split(",")[0].toUpperCase() + ": NACHSCHLAGEN", v[7]]), ["OBJEKTE: ANSCHRIFTEN UND LEITER", "OBJEKTE"], zurueck, ["DRUCKEN", "DRUCKEN"]]);
    }
    const liste = thema ? alle.filter(a => a.thema.includes(thema)) : stelle ? alle.filter(a => a.art === stelle) : /^\d{4}$/.test(frage) ? alle.filter(a => a.sort.startsWith(frage)) : westFinden(alle, frage);
    zeile("AUFLÖSUNG: " + (AUFL_THEMEN[thema] || AUFL_STELLEN[stelle] || frage).toUpperCase() + "  -  " + liste.length, "invers");
    if (!liste.length) { zeile("KEINE AKTE GEFUNDEN."); return wieWeiter([zurueck]); }
    sortiert("DATUM, AKTEN OHNE DATUM AM ENDE"); liste.forEach(zeige); hinweis();
    wieWeiter([...(thema === "G" ? [["VERBLEIB DER GEBÄUDE UND BETRIEBE", "AUFLÖSUNG VERBLEIB"]] : []), ["TAGEBUCH DER AUFLÖSUNG", "AUFLÖSUNG TAGEBUCH"], zurueck, ["DRUCKEN", "DRUCKEN"]]);
  });
}
/* ---------- Die ersten Leiter 1950 bis 1951 nach der Liste der CIA ---------- */
const ERSTE_LAENDER = [["M", "Ministerium"], ["E", "Verwaltung Berlin"], ["B", "Brandenburg"], ["K", "Mecklenburg"], ["S", "Sachsen"], ["A", "Sachsen-Anhalt"], ["T", "Thüringen"]];
const ersteLeiter = w => w.anfang.split("\n").map(z => { const [land, ort, nach, vor, grad, zeit, hinweis] = z.split("|"); return { land, amt: ort[0] === "*", ort: ort.replace("*", ""), nach, vor, name: (vor + " " + nach).trim(), grad, zeit, hinweis }; });
const ersteText = e => e.nach + (e.vor ? ", " + e.vor : "") + (e.grad ? ", " + e.grad : "") + " (" + e.zeit + ")";
const landName = e => ERSTE_LAENDER.find(l => l[0] === e.land)[1];
const ersterOrt = kd => { const o = glatt(kd.replace(/^KD /, "")).replace(/ (stadt|land)$/, ""); return /^karl marx/.test(glatt(kd.slice(3))) ? "chemnitz" : /^frankfurt/.test(o) ? "frankfurt oder" : o.replace(/^lutherstadt /, ""); };
const ersteIn = (w, kd) => ersteLeiter(w).filter(e => !e.amt && glatt(e.ort) === ersterOrt(kd));
// Allerweltsnamen ohne Vornamen werden nicht verglichen.
const ALLERWELT = /^(mueller|schmidt|schneider|schul[t]?[sz]e?|lehmann|me[iy]er|koch|richter|krueger|walter|wagner|zimmermann|hartmann|koenig|koehler|schaefer|weber|braun|becker|guenther)$/;
/** Dieselben Namen in späteren Leitungen: [erster Leiter, spätere Leitung, sicher]. Vorname gleich: derselbe Name; ohne Vornamen nur bei seltenem Namen und Amtsantritt bis 1958. */
function spaeterLeiter(w, erste) {
  const kurz = v => ({ willi: "wilhelm", willy: "wilhelm", rudi: "rudolf", sepp: "josef", joseph: "josef" }[glatt(v)] || glatt(v)), alle = alleLeiter(w).map(l => { const t = l.name.split(" "); return Object.assign({ n: glatt(t[t.length - 1]), v: kurz(t[0]) }, l); }).sort((a, b) => a.von - b.von), funde = [];
  erste.forEach(e => alle.forEach(l => {
    const n = glatt(e.nach), weit = n === l.n ? 0 : n.length < 7 ? 9 : abstand(n, l.n), mit = e.vor && kurz(e.vor) === l.v;
    if (!l.von || l.von > (mit ? 1975 : 1958) || (e.vor && !mit) || weit > (mit ? 2 : 1) || (!mit && ALLERWELT.test(n))) return;
    const schon = funde.find(f => f[0] === e && f[1].name === l.name), stelle = l.wo + " (" + l.zeit + ")";
    if (!schon) funde.push([e, l, mit, weit, [stelle]]); else if (!schon[4].includes(stelle)) schon[4].push(stelle);
  }));
  return funde.sort((a, b) => a[0].nach.localeCompare(b[0].nach, "de") || a[1].von - b[1].von);
}
function spaeterZeigen(funde) {
  zeile("SPÄTER IN HÖHERER FUNKTION (SCHLUSS, KEIN BELEG), NACH NACHNAMEN", "dim");
  funde.forEach(([e, l, mit, weit, stellen]) => schluss(e.nach + (e.vor ? ", " + e.vor : "") + ": " + e.ort + (e.amt ? ", " + landName(e) : "") + " (" + e.zeit + "), später " + stellen.join(", ") + (l.name === e.name ? "." : ", dort " + l.name + "."), (mit ? "Vor- und Nachname stimmen überein" : "Nur der Nachname stimmt überein, Zuordnung möglich") + (weit ? ", Schreibweise weicht ab." : ".")));
}
function anfangsjahre(wort) {
  mitWissen("ANFANGSJAHRE", wort || "", w => {
    const alle = ersteLeiter(w), q = glatt(wort || ""), titel = t => { linie(); zeile(t, "invers"); }, zurueckWahl = ["ÜBERSICHT: DIE ERSTEN LEITER", "ANFANGSJAHRE"];
    const schlusszeile = () => { zeile(""); zeile("Unbewertete Meldungen: Die CIA hat sie gesammelt, nicht geprüft. Schreibweisen sind unsicher, Amtszeiten nur über die Meldemonate bekannt. Der Dienstgrad folgt der Volkspolizei.", "dim"); quelle("CIA, DDR Ministry of State Security, 26.11.1952 (CIA-RDP83-00415R009700160001-6)."); };
    const zeigeMit = l => l.forEach(e => { wahl([[(e.zeigeOrt ? e.ort + ": " : "") + ersteText(e), "PERSON SUCHEN " + (e.vor ? e.name : e.nach)]]); if (e.hinweis) zeile("     " + e.hinweis, "dim"); });
    if (!q) {
      titel("DIE ERSTEN LEITER 1950 BIS 1951  -  " + alle.length + " EINTRÄGE");
      zeile("Im November 1952 stellte die CIA zusammen, wen ihr Meldungen als Leiter des MfS in den Ländern und Kreisen nannten. Die Mitarbeiterliste von 1989 kennt diese Generation kaum noch.", "dim");
      wahl(ERSTE_LAENDER.map(l => [l[1] + " (" + alle.filter(e => e.land === l[0]).length + ")", "ANFANGSJAHRE " + l[1]]));
      const orte = {}; alle.filter(e => !e.amt).forEach(e => { (orte[e.ort] = orte[e.ort] || new Set()).add(e.nach); });
      const namen = Object.keys(orte), wechsel = namen.filter(o => orte[o].size > 1), frauen = alle.filter(e => /in$/.test(e.grad) && !e.amt);
      zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
      schluss("In " + wechsel.length + " von " + namen.length + " Dienststellen nennen die Meldungen mehr als einen Leiter innerhalb von rund zwei Jahren. Das deutet auf häufige Wechsel in der Aufbauzeit hin.", "Zählung der Nachnamen je Ort; ein Teil kann auf Hörfehlern beruhen.");
      if (frauen.length) schluss(frauen.length + " Kreisdienststellen standen zeitweise unter der Leitung einer Frau: " + frauen.map(e => e.ort).sort((a, b) => a.localeCompare(b, "de")).join(", ") + ".", "Weibliche Form des Dienstgrades in der Quelle.");
      zeile(""); spaeterZeigen(spaeterLeiter(w, alle)); schlusszeile();
      zeile("SUCHE:  ANFANGSJAHRE <ORT ODER NAME>", "dim");
      return wieWeiter([["DAS MFS IN BERICHTEN DER CIA", "CIA"], ["KREISE UND BEZIRKE", "KREIS"], ["DRUCKEN", "DRUCKEN"]]);
    }
    const land = ERSTE_LAENDER.find(l => glatt(l[1]) === q || (l[0] === "E" && q === "berlin"));
    if (land) {
      const hier = alle.filter(e => e.land === land[0]), orte = [...new Set(hier.filter(e => !e.amt).map(e => e.ort))].sort((a, b) => a.localeCompare(b, "de"));
      titel("DIE ERSTEN LEITER: " + land[1].toUpperCase() + "  -  " + hier.length);
      zeile(orte.length ? "LANDESVERWALTUNG, NACH ABTEILUNG" : "NACH ABTEILUNG", "dim"); hier.filter(e => e.amt).forEach(e => { zeile("  " + e.ort); zeigeMit([e]); });
      if (orte.length) { zeile(""); zeile("KREISE, A BIS Z", "dim"); wahl(orte.map(o => [o + ": " + [...new Set(hier.filter(e => !e.amt && e.ort === o).map(e => e.nach))].join(", "), "ANFANGSJAHRE " + o])); }
      schlusszeile(); return wieWeiter([zurueckWahl]);
    }
    const ort = alle.filter(e => !e.amt && (glatt(e.ort) === q || ersterOrt("KD " + wort) === glatt(e.ort)));
    if (ort.length) {
      titel("DIE ERSTEN LEITER: " + ort[0].ort.toUpperCase()); zeile("Land " + landName(ort[0]) + ". Reihenfolge nach den Meldungen.", "dim"); zeigeMit(ort);
      const s = spaeterLeiter(w, ort); if (s.length) { zeile(""); spaeterZeigen(s); }
      const kd = [].concat(...Object.values(w.kreise)).find(k => /^KD/.test(k[0]) && ersterOrt(k[0]) === glatt(ort[0].ort));
      schlusszeile(); return wieWeiter([...(kd ? [["KREISDIENSTSTELLE SPÄTER", "KREIS " + kd[0]]] : []), ["LAND " + landName(ort[0]).toUpperCase(), "ANFANGSJAHRE " + landName(ort[0])], zurueckWahl]);
    }
    const funde = alle.filter(e => q.split(" ").every(t => (" " + glatt(e.name)).includes(" " + t))).sort((a, b) => (a.nach + a.vor).localeCompare(b.nach + b.vor, "de"));
    titel("DIE ERSTEN LEITER: " + wort.toUpperCase() + "  -  " + funde.length);
    if (!funde.length) { zeile("KEIN ORT UND KEIN NAME GEFUNDEN. FÜR VIELE KREISE KENNT DIE QUELLE KEINEN LEITER."); return wieWeiter([zurueckWahl]); }
    funde.forEach(e => { zeile("  " + e.ort + (e.amt ? ", " : ", Land ") + landName(e)); zeigeMit([e]); });
    const s = spaeterLeiter(w, funde); if (s.length) { zeile(""); spaeterZeigen(s); }
    schlusszeile(); wieWeiter([...[...new Set(funde.filter(e => !e.amt).map(e => e.ort))].map(o => ["ORT: " + o, "ANFANGSJAHRE " + o]), zurueckWahl]);
  });
}
/** Bekannte Fälle: ohne Name die Übersicht nach Gruppen, sonst ein Blatt zum Fall. */
/* OBJEKTE: Dienstsitze, Dienststellen, Haftanstalten, Schulen, Bunker und Ferienheime an einer Stelle, je Bezirk mit Leitern und Auswertung.
   Anschriften und Leiter: DOSSIER, BV_DOSSIER, WISSEN.kreise, HAFT, WERDEN; Schulen: Gieseke, Die hauptamtlichen Mitarbeiter; Ferienheime: Bundesarchiv. */
const LEHRE = [["Juristische Hochschule", "Potsdam-Eiche", "1951 bis 1989", "Potsdam", "ORGANISATION 17"], ["Schule Eberswalde", "Eberswalde", "1953 bis 1955", "Frankfurt/Oder"], ["Schule Teterow", "Teterow", "1956 bis 1958", "Neubrandenburg"],
  ["Schule Gransee", "Gransee", "1958 bis 1989", "Potsdam"], ["Schule der HV A, erster Sitz", "Belzig", "bis 1986", "Potsdam", "ORGANISATION 96 15"], ["Schule der HV A, zweiter Sitz", "Gosen, Eichwalder Straße 100", "ab 1986", "Frankfurt/Oder", "ORGANISATION 96 15"],
  ["Fremdsprachenschule", "Dammsmühle", "1967 bis 1986", ""]];
const HEIME = [["Arbeitsgruppe Baabe", "Baabe, Rügen", "Rostock"], ["Rosa Luxemburg", "Graal-Müritz", "Rostock"], ["Erwin Fischer", "Prerow", "Rostock"], ["Artur Becker", "Kuhlmühle", "Potsdam"], ["Ernst Thälmann", "Schierke", "Magdeburg"], ["Habichtstein", "Alexisbad", "Halle"],
  ["Kapellmühle", "Günserode", "Halle"], ["Magnus Poser", "Friedrichroda", "Erfurt"], ["Am Rennsteig", "Masserberg", "Suhl"], ["Katzenstein", "Zella/Rhön", "Suhl"], ["Zeughaus", "Ottendorf", "Dresden"], ["Am Lugstein", "Zinnwald", "Dresden"], ["Am Lift", "Bärenburg", "Dresden"], ["Dr. Richard Sorge", "Oberwiesenthal", "Karl-Marx-Stadt"]];
/* Weitere Ausweichführungsstellen, Grenzschleusen und konspirative Wohnungen: Liste der Einrichtungen (Wikipedia), dort meist nach Bundesarchiv. */
const AUSWEICH = [["Sonderobjekt 001", "Schwosdorf", "Dresden"], ["Objekt „Fasan“, gebaut 1969 bis 1971", "Ostrau", "Halle"], ["Sonderobjekt I „Tanne“, gebaut 1972 bis 1978", "Ort nicht angegeben", "Karl-Marx-Stadt"], ["Ausweichführungsstelle", "Wörmlitz", "Magdeburg"], ["Objekt „Sternwarte“", "Ort nicht angegeben", "Rostock"], ["K 81/1 der HV A, übergeben 10.05.1984", "Gosen, am Seddinsee", "Frankfurt/Oder"]];
const SCHLEUSEN = [["Alex, auch Urwald", "zwischen Bad Hersfeld und Eschwege"], ["Autobahn", "an der heutigen A 4, Wildeck"], ["Hecke", "Elbeufer"], ["Zwerg", "Harz, Großer Ehrenberg"], ["Wurzel", "Harz, Großer Ehrenberg"], ["Grenzstelle Waldmann", "Meiningen"], ["Kreutz", "Böckwitz und Zicherie"], ["Weißwasser", "Werra"], ["ohne Namen", "Lübeck-Schlutup"], ["ohne Namen", "südwestlich von Lichtentanne"], ["ohne Namen", "Gobert, unter dem Kolonnenweg"], ["ohne Namen", "Ratzeburger See"]];
const WOHNUNGEN = { "Berlin": "4.200 Standorte, darunter 3.459 Privatwohnungen und Häuser", "Erfurt": "481 Wohnungen, 26 weitere Objekte", "Gera": "422 Wohnungen", "Halle": "447 Wohnungen, 68 Dienst- und Ferienobjekte", "Karl-Marx-Stadt": "3.857 Wohnungen", "Leipzig": "817 Wohnungen, 46 Arbeitsräume", "Potsdam": "1.160 Wohnungen", "Schwerin": "435 Wohnungen" };
const ARTEN = [["ZENTRALE", /^(zentrale[n]?|dienstsitze?|berliner? zentrale)$/], ["BEZIRKSVERWALTUNGEN", /^(bv|bezirksverwaltung(en)?|bezirke?)$/], ["OBJEKTDIENSTSTELLEN", /^(od|objektdienststellen?)$/], ["SCHULEN", /^schulen?$/], ["SIEDLUNGEN", /^siedlung(en)?$/], ["VERDECKT", /^(verdeckte?( objekte)?|grenzschleusen?|konspirative wohnungen)$/], ["BUNKER", /^bunkern?$/], ["FERIENHEIME", /^ferienheime?$/], ["ERKENNTNISSE", /^(erkenntnisse?|auswertung)$/]];
/** Leiter der Bezirksverwaltungen und der zentralen Einheiten: { name, von, bis, wo, nr } */
function alleLeiter(w) {
  const jahre = t => (String(t).match(/\d{4}/g) || []).map(Number);
  const eins = (name, zeit, wo, nr) => { const j = jahre(zeit); return { name, zeit, von: j[0] || 0, bis: j[1] || j[0] || 0, wo, nr }; };
  return [].concat(...Object.keys(w.bv).sort().map(nr => w.bv[nr][1].map(l => eins(l[0], l[1], "BV " + bezirkName(nr), nr))),
    ...Object.keys(WERDEN).map(nr => WERDEN[nr][3].split("|").filter(Boolean).map(l => { const m = l.match(/^(.+?) (\d{4}.*)$/); return m ? eins(m[1], m[2], einheitName(nr).split(" (")[0], nr) : null; }).filter(Boolean)));
}
const bezirkName = nr => (EINTRAEGE.find(e => e[1] === "BV" && e[0] === nr) || ["", "", ""])[2];
const ueberlappt = l => l.some((a, i) => l.some((b, k) => k > i && a.von < b.bis && b.von < a.bis));
const leiterWahl = (w, l, vorn) => [(vorn || "") + l.name + ", " + l.zeit + (w.biografien.some(b => b.name === l.name) ? " (LEBENSLAUF)" : ""), (w.biografien.some(b => b.name === l.name) ? "BIOGRAFIE " : "PERSON SUCHEN ") + l.name];
const kreisleiterName = (w, k) => (w.kreisleiter[k[0]] || "").replace(/^(Oberstleutnant|Oberst|Major) (Dr\. )?/, "");
const kreisleiterWahl = (w, k) => ["LEITER SUCHEN: " + kreisleiterName(w, k), (w.biografien.some(b => b.name === kreisleiterName(w, k)) ? "BIOGRAFIE " : "PERSON SUCHEN ") + kreisleiterName(w, k)];
const dienteIn = (w, kd) => { const ort = kd.replace(/^KD (?:Berlin-)?/, "").replace(/[-/]Stadt$/, x => (/^KD Karl-Marx/.test(kd) ? "-Stadt" : "")).replace("Karl-Marx-Stadt-Stadt", "Karl-Marx-Stadt");
  if (/^OD Wismut/.test(kd)) return w.biografien.filter(b => JSON.stringify([b.leben, b.kapitel]).includes("Objektverwaltung Wismut"));
  return /^OD|Land$/.test(kd) ? [] : w.biografien.filter(b => new RegExp("Kreisdienststelle (?:Berlin-)?" + ort.replace(/[.()]/g, "\\$&") + "(?![-\\wäöüß])").test(JSON.stringify([b.leben, b.kapitel]))); };
const staerke = t => { const z = [...String(t).matchAll(/(\d[\d.]*)\s*(hauptamtliche|inoffizielle)/g)], n = a => { const m = z.find(x => x[2] === a); return m ? Number(m[1].replace(/\./g, "")) : 0; }; return { ha: n("hauptamtliche"), im: n("inoffizielle") }; };
const imZahl = k => Number(String(k[3]).replace(/\D/g, "")) || 0, tausend = n => String(n).replace(/\B(?=(\d{3})+$)/g, "."), komma = n => n.toFixed(1).replace(".", ",");
const schluss = (satz, grundlage) => { zeile(""); zeile("  " + satz); if (grundlage) zeile("  Grundlage: " + grundlage, "dim"); };
const eigeneObjekte = (w, gruppe) => w.objekte.filter(o => gruppe.test(o.gruppe));
const objektZeile = o => [o.name + ", " + o.daten.find(d => d[0] === "LAGE" || d[0] === "ZUSTÄNDIG" || d[0] === "ERÖFFNET")[1], "OBJEKTE " + o.name];
const heimWahl = (w, h) => { const o = w.objekte.find(x => x.name === "Ferienheim " + h[0]); return [h[0] + ", " + h[1] + " (" + h[2] + ")", "OBJEKTE " + (o ? o.name : "BEZIRK " + h[2])]; };
function objekte(eingabeText) {
  const text = String(eingabeText || "").trim(), q = glatt(text);
  mitWissen("OBJEKTE", text, w => {
    const art = ARTEN.find(a => a[1].test(q));
    if (!q) return objektArten(w);
    if (art) return objektArt(w, art[0]);
    const bezirke = Object.keys(w.bv).map(bezirkName), b = bezirke.find(x => glatt(x) === q.replace(/^(bezirk|bezirksverwaltung|bv) /, "")) || (/^frankfurt/.test(q) && "Frankfurt/Oder") || (/^(bezirk|bezirksverwaltung|bv) /.test(q) && bezirke.find(x => enthaelt(x, q.replace(/^\S+ /, ""))));
    if (b) return objektBezirk(w, b);
    if (w.objekte.some(o => q.split(" ").every(x => enthaelt(o.name, x)))) return sammlung(text, "OBJEKTE", "OBJEKT", "objekte", "OBJEKTE DES MFS");
    const hat = (...t) => t.some(x => enthaelt(x || "", q)), funde = [
      ...[].concat(...Object.keys(w.kreise).map(k => w.kreise[k].filter(x => hat(x[0], x[1], w.kreisleiter[x[0]])).map(x => [x[0] + (x[1] ? ", " + x[1] : "") + (hat(w.kreisleiter[x[0]]) ? ", Leitung " + w.kreisleiter[x[0]] : ""), "KREIS " + x[0]]))),
      ...Object.keys(w.haft).filter(n => hat(n, w.haft[n][0])).map(n => ["Haftanstalt " + n + ", " + w.haft[n][0], "HAFT " + n]),
      ...w.sitze.filter(x => hat(x[1])).map(x => [einheitName(x[0]) + ", " + x[1], "ORGANISATION " + punkte(x[0])]),
      ...LEHRE.filter(x => hat(x[0], x[1])).map(x => [x[0] + ", " + x[1], x[4] || "OBJEKTE BEZIRK " + x[3]]),
      ...HEIME.filter(x => hat(x[0], x[1])).map(x => heimWahl(w, x)), ...AUSWEICH.filter(x => hat(x[0], x[1])).map(x => [x[0] + ", " + x[1], "OBJEKTE BUNKER"]), ...SCHLEUSEN.filter(x => hat(x[0], x[1])).map(x => ["Grenzschleuse „" + x[0] + "“, " + x[1], "OBJEKTE VERDECKT"]), ...w.objekte.filter(o => o.daten.some(d => hat(d[1]))).map(objektZeile)];
    linie(); zeile(funde.length ? "OBJEKTE ZU " + text.toUpperCase() : "KEIN OBJEKT ZU " + text.toUpperCase() + ".");
    wahl(funde); wieWeiter([["ALLE OBJEKTE", "OBJEKTE"]]);
  });
}
/** Wer an einem Standort arbeitete: alle Namen der Diensteinheiten mit Sitz dort. nrn: Nummern; filter: { name, von, bis } */
const NAMEN_HINWEIS = "Zugeordnet über den Sitz der Diensteinheit 1989. Einzelne Referate können in anderen Gebäuden untergebracht gewesen sein. Offiziere im besonderen Einsatz sind nicht enthalten.";
function standort(titelText, nrn, ohneKreise, filter = {}, hinweis = "") {
  const anfrage = { einheiten: nrn, ohneKreise: !!ohneKreise, ...filter }, neu = (f, n) => { neueSeite(); standort(titelText, n || nrn, ohneKreise, f, hinweis); };
  const text = [filter.name && "NAME " + filter.name.toUpperCase(), jahreText(filter) && "JAHRGANG " + jahreText(filter)].filter(Boolean).join(", ");
  const eingrenzenHier = () => {
    zeile("NAMEN: " + titelText.toUpperCase(), "invers");
    zeile("WONACH EINGRENZEN?", "dim");
    const jahrgang = () => { neueSeite(); zeile("BEISPIEL:  1950  ODER  1950-1960", "dim"); const stellen = () => fragen("JAHRGANG:", t => { const j = jahre(t); if (j) return neu({ ...filter, ...j }); zeile("DAS IST KEIN JAHRGANG: " + t.toUpperCase()); stellen(); }); stellen(); };
    wahl([["NACHNAME ODER ANFANG DAVON", () => { neueSeite(); fragen("NACHNAME:", t => neu({ ...filter, name: t })); }], ["JAHRGANG", jahrgang], ...(text ? [["EINGRENZUNG AUFHEBEN", () => neu({})]] : [])]);
    if (nrn.length > 1) { zeile(""); zeile("EINZELNE DIENSTEINHEIT", "dim"); wahl(nrn.map(nr => [einheitName(nr) || punkte(nr), () => neu(filter, [nr])])); }
  };
  server("webMerkmale", [sitzung, anfrage, 0], r => {
    if (!klappt(r)) return;
    linie();
    zeile("NAMEN: " + titelText.toUpperCase() + "  -  " + r.gesamt.toLocaleString("de-DE"), "invers");
    zeile("DIENSTEINHEITEN: " + nrn.map(nr => (einheitGanz(nr) || punkte(nr)).split(" (")[0]).join(", "));
    zeile((hinweis ? hinweis + " " : "") + NAMEN_HINWEIS, "dim");
    if (text) zeile("EINGEGRENZT: " + text);
    if (r.gesamt > 20) zeile("ZU VIELE?  EINGRENZEN  NACH NAME, JAHRGANG" + (nrn.length > 1 ? " ODER EINHEIT." : "."), "dim");
    personenZeigen(r, [], ab => aufruf("webMerkmale", [sitzung, anfrage, ab]));
    treffer.filtern = eingrenzenHier;
    if (!r.gesamt) { zeile("KEIN EINTRAG."); eingrenzenHier(); }
    leiste();
  });
}
const standortWahl = (text, titelText, nrn, ohneKreise, hinweis) => [text, () => { neueSeite(); standort(titelText, nrn, ohneKreise, {}, hinweis); }];
function objektArten(w) {
  const od = [].concat(...Object.values(w.kreise)).filter(k => /^OD/.test(k[0])).length, kd = [].concat(...Object.values(w.kreise)).length - od;
  linie(); zeile("OBJEKTE DES MFS");
  zeile(""); zeile("DIENSTSTELLEN", "dim");
  wahl([["ZENTRALE DIENSTEINHEITEN NACH ANSCHRIFT (" + w.sitze.length + ")", "OBJEKTE ZENTRALE"], ["BEZIRKSVERWALTUNGEN (" + Object.keys(w.bv).length + ")", "OBJEKTE BEZIRKSVERWALTUNGEN"], ["KREISDIENSTSTELLEN (" + kd + ")", "KREIS"], ["OBJEKTDIENSTSTELLEN IN BETRIEBEN (" + od + ")", "OBJEKTE OBJEKTDIENSTSTELLEN"]]);
  zeile(""); zeile("HAFT, AUSBILDUNG, SPERRGEBIETE", "dim");
  wahl([["HAFTANSTALTEN (" + Object.keys(w.haft).length + ")", "HAFT"], ["SCHULEN (" + LEHRE.length + ")", "OBJEKTE SCHULEN"], ["GESPERRTE SIEDLUNGEN (" + (eigeneObjekte(w, /SIEDLUNG/).length + 1) + ")", "OBJEKTE SIEDLUNGEN"], ["GRENZSCHLEUSEN, VERDECKTE WOHNUNGEN", "OBJEKTE VERDECKT"]]);
  zeile(""); zeile("BUNKER UND FERIENHEIME", "dim");
  wahl([["BUNKER (" + (eigeneObjekte(w, /BUNKER/).length + AUSWEICH.length) + ")", "OBJEKTE BUNKER"], ["FERIENHEIME (" + HEIME.length + ")", "OBJEKTE FERIENHEIME"]]);
  zeile(""); zeile("AUSWERTUNG", "dim");
  wahl([["ERKENNTNISSE AUS ALLEN OBJEKTEN", "OBJEKTE ERKENNTNISSE"]]);
  zeile("ALLES ZU EINEM BEZIRK ODER ORT:  OBJEKTE <NAME>", "dim");
}
function objektArt(w, art) {
  linie();
  const fertig = (text, mehr) => { zeile(""); quelle(text); wieWeiter([...(mehr || []), ["ALLE OBJEKTE", "OBJEKTE"]]); };
  if (art === "ZENTRALE") {
    zeile("ZENTRALE DIENSTEINHEITEN NACH ANSCHRIFT"); sortiert("ANSCHRIFT MIT DEN MEISTEN EINHEITEN ZUERST"); const orte = {};
    w.sitze.forEach(x => { const o = x[1].replace(/,\s*$/, "").replace(/Rusche-\/Gotlinde-\/Normannenstraße|Normannen-\/Gotlindestraße.*/, "Normannen-/Gotlindestraße").replace(/^Berlin-Köpenick, Wuhlheide$|^Zentralobjekt Wuhlheide.*/, "Berlin-Köpenick, Zentralobjekt Wuhlheide"); (orte[o] = orte[o] || []).push(x[0]); });
    Object.keys(orte).sort((a, b) => orte[b].length - orte[a].length).forEach(o => { zeile(""); zeile(o.toUpperCase(), "dim");
      wahl([standortWahl("WER HIER ARBEITETE (NAMEN)", o, orte[o])].concat(orte[o].map(nr => { const l = (kundeZu(nr) && kundeZu(nr).nr === nr ? kundeZu(nr).leiter : []).slice(-1)[0] || (nr === "9615" ? "Werner Großmann" : ""); return [einheitName(nr) + (l ? ", zuletzt " + l.replace(/ \d{4}.*$/, "") : ""), "ORGANISATION " + punkte(nr)]; }))); });
    return fertig("MfS-Handbuch, Organisationsstruktur 1989 und Wiedmann (Bundesarchiv).", [["BUNKER UNTER HAUS 9", "OBJEKTE Bunker unter Haus 9"], ["KGB-ZENTRALE KARLSHORST", "FÄLLE KGB-Zentrale Karlshorst"]]);
  }
  if (art === "BEZIRKSVERWALTUNGEN") {
    zeile("BEZIRKSVERWALTUNGEN MIT ANSCHRIFT UND LETZTEM LEITER");
    wahl(Object.keys(w.bv).sort((a, b) => bezirkName(a).localeCompare(bezirkName(b), "de")).map(nr => [bezirkName(nr) + ": " + w.bv[nr][0] + ". Zuletzt " + w.bv[nr][1].slice(-1)[0][0], "OBJEKTE BEZIRK " + bezirkName(nr)]));
    return fertig("Regionalbände des Bundesarchivs.", [["ERKENNTNISSE AUS ALLEN OBJEKTEN", "OBJEKTE ERKENNTNISSE"]]);
  }
  if (art === "OBJEKTDIENSTSTELLEN") {
    zeile("OBJEKTDIENSTSTELLEN IN BETRIEBEN UND EINRICHTUNGEN");
    wahl([].concat(...Object.keys(w.kreise).map(b => w.kreise[b].filter(k => /^OD/.test(k[0])).map(k => [k[0].slice(3) + " (" + b + ")" + (k[1] ? ", " + k[1] : "") + (k[3] ? ", " + tausend(imZahl(k)) + " IM" : "") + (w.kreisleiter[k[0]] ? ", Leitung " + w.kreisleiter[k[0]] : ""), "KREIS " + k[0]]))));
    return fertig("Liste der Einrichtungen der Staatssicherheit (Wikipedia).");
  }
  if (art === "SCHULEN") {
    zeile("SCHULEN DES MFS");
    wahl(abc(LEHRE.map(x => [x[0] + ", " + x[1] + ", " + x[2], x[4] || "OBJEKTE BEZIRK " + (x[3] || "Berlin")]).filter(x => !/^Fremdsprachen/.test(x[0]))));
    LEHRE.filter(x => !x[3]).forEach(x => zeile("  " + x[0] + ", " + x[1] + ", " + x[2]));
    zeile(""); zeile("EIGENE SCHULEN EINZELNER HAUPTABTEILUNGEN (ORT NICHT BELEGT)", "dim");
    wahl(abc(Object.keys(SCHULEN).filter(nr => nr !== "9615").map(nr => [SCHULEN[nr], "ORGANISATION " + punkte(nr)])));
    return fertig("Gieseke, Die hauptamtlichen Mitarbeiter (MfS-Handbuch, Bundesarchiv).", [standortWahl("WER AN DER HOCHSCHULE ARBEITETE (NAMEN)", "Hochschule Potsdam-Eiche", ["17"]), ["LEITER DER HOCHSCHULE: Willi Opitz", "BIOGRAFIE Willi Opitz"], ["ABSCHLUSSARBEITEN IN DER LISTE", "FUNDE ABSCHLUSSARBEIT"], ["DOKTORARBEITEN IN DER LISTE", "FUNDE DOKTORARBEIT"]]);
  }
  if (art === "SIEDLUNGEN") {
    zeile("GESPERRTE SIEDLUNGEN UND OBJEKTE");
    wahl(abc([...eigeneObjekte(w, /SIEDLUNG/).map(objektZeile), ["KGB-Zentrale Karlshorst, Zwieseler Straße 40", "FÄLLE KGB-Zentrale Karlshorst"]]));
    return fertig("steht bei jedem Objekt. Auswahl, nicht vollständig.");
  }
  if (art === "VERDECKT") {
    zeile("GRENZSCHLEUSEN"); zeile("Geheime Übergänge für Personen und Material, den Grenztruppen nicht bekannt.", "dim");
    abc(SCHLEUSEN).forEach(x => zeile("  " + x[0] + ": " + x[1]));
    zeile(""); zeile("KONSPIRATIVE WOHNUNGEN UND OBJEKTE JE BEZIRK", "dim"); wahl(Object.keys(WOHNUNGEN).map(b => [b + ": " + WOHNUNGEN[b], "OBJEKTE BEZIRK " + b]));
    zeile("Für die übrigen Bezirke liegen keine Zahlen vor.", "dim");
    return fertig("Liste der Einrichtungen (Wikipedia).");
  }
  if (art === "BUNKER") {
    zeile("BUNKER"); wahl(abc(eigeneObjekte(w, /BUNKER/).map(objektZeile)));
    zeile(""); zeile("WEITERE AUSWEICHFÜHRUNGSSTELLEN", "dim"); wahl(abc(AUSWEICH.map(x => [x[0] + ", " + x[1] + " (" + x[2] + ")", "OBJEKTE BEZIRK " + x[2]])));
    return fertig("steht bei jedem Objekt; weitere Stellen: Liste der Einrichtungen (Wikipedia).");
  }
  if (art === "FERIENHEIME") {
    const o = w.objekte.find(x => x.name === "Ferienheime des MfS");
    zeile("ZENTRALE FERIENHEIME, STAND 1989"); wahl(abc(HEIME.map(h => heimWahl(w, h))));
    zeile(""); o.daten.forEach(([k, t]) => zeile("  " + fuellen(k, 16, 16) + t)); zeile(""); o.text.slice(2).concat(o.offen.slice(-1)).forEach(t => zeile("  " + t));
    return fertig(o.q + ".", [["ZUSTÄNDIG: VERWALTUNG RÜCKWÄRTIGE DIENSTE", "ORGANISATION 98 80"]]);
  }
  objektErkenntnisse(w);
}
/** Alles zu einem Bezirk: Anschrift, Leiter, Haft, Betriebe, Schulen, Bunker, Heime und was sich daraus schließen lässt. */
function objektBezirk(w, b) {
  const nr = Object.keys(w.bv).find(x => bezirkName(x) === b), [adresse, leiter, personal] = w.bv[nr], alle = alleLeiter(w), eigene = alle.filter(l => l.nr === nr), kreise = w.kreise[b] || [];
  linie(); zeile("OBJEKTE IM BEZIRK " + b.toUpperCase(), "invers"); zeile("");
  zeile("  " + fuellen("VERWALTUNG", 14, 14) + adresse); zeile("  " + fuellen("PERSONAL", 14, 14) + (personal || "nicht angegeben"));
  if (WOHNUNGEN[b]) zeile("  " + fuellen("KONSPIRATIV", 14, 14) + WOHNUNGEN[b]);
  zeile(""); zeile("NAMEN", "dim"); wahl([standortWahl("WER IN DER BEZIRKSVERWALTUNG ARBEITETE", "Bezirksverwaltung " + b, [nr], true, "Ohne Kreis- und Objektdienststellen; deren Namen stehen auf der Seite der jeweiligen Dienststelle.")]);
  zeile(""); zeile("LEITER DER BEZIRKSVERWALTUNG, NACH AMTSZEIT", "dim"); wahl(eigene.slice().sort((x, y) => x.von - y.von).map(l => leiterWahl(w, l)));
  const orte = [...Object.keys(w.haft).filter(n => n === b || (b === "Berlin" && /Hohenschönhausen|Lager X|Magdalenen/.test(n)) || (b === "Dresden" && n === "Bautzen II")).map(n => ["Haftanstalt " + (n === b ? "" : n + ", ") + w.haft[n][0], "HAFT " + n]),
    ...kreise.filter(k => /^OD/.test(k[0])).map(k => [(/Wismut/.test(k[0]) ? "Objektverwaltung " : "Objektdienststelle ") + k[0].slice(3) + (k[1] ? ", " + k[1] : ""), "KREIS " + k[0]]), ...LEHRE.filter(x => x[3] === b).map(x => [x[0] + ", " + x[1] + ", " + x[2], x[4] || "OBJEKTE SCHULEN"]),
    ...w.objekte.filter(o => o.bezirk === b && !/^Ferienheim/.test(o.name)).map(objektZeile), ...AUSWEICH.filter(x => x[2] === b).map(x => [x[0] + ", " + x[1], "OBJEKTE BUNKER"]), ...HEIME.filter(h => h[2] === b).map(h => { const x = heimWahl(w, h); return ["Ferienheim " + h[0] + ", " + h[1], /BEZIRK/.test(x[1]) ? "OBJEKTE FERIENHEIME" : x[1]]; }), ...(b === "Berlin" ? [["Zentrale und Dienstsitze", "OBJEKTE ZENTRALE"], ["KGB-Zentrale Karlshorst", "FÄLLE KGB-Zentrale Karlshorst"]] : [])];
  zeile(""); zeile("WEITERE OBJEKTE MIT ANSCHRIFT", "dim"); wahl([["Kreisdienststellen (" + kreise.filter(k => /^KD/.test(k[0])).length + ")", "KREIS BEZIRK " + b], ...orte]);
  const s = staerke(personal), im = kreise.filter(imZahl).sort((x, y) => imZahl(y) - imZahl(x)), lang = eigene.slice().sort((x, y) => y.bis - y.von - (x.bis - x.von))[0], wechsel = eigene.map(l => [l, alle.filter(x => x.name === l.name && x.nr !== nr)]).filter(x => x[1].length), aus = [].concat(...kreise.map(k => dienteIn(w, k[0]).map(p => [p, k[0]])));
  zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
  if (s.ha && s.im) schluss("Auf einen hauptamtlichen Mitarbeiter kamen rechnerisch " + komma(s.im / s.ha) + " inoffizielle.", "Personalangaben des Bezirks, teils gerundet.");
  if (im.length) schluss("Das größte bekannte Netz inoffizieller Mitarbeiter führte " + im[0][0] + " mit " + tausend(imZahl(im[0])) + " Personen.", "Zahlen zu " + im.length + " von " + kreise.length + " Dienststellen.");
  schluss("Am längsten leitete " + lang.name + " den Bezirk, " + (lang.bis - lang.von) + " Jahre. " + eigene.length + " Leiter sind verzeichnet.", "Amtszeiten nach Jahren.");
  wechsel.forEach(([l, x]) => schluss(l.name + " leitete außerdem: " + x.map(y => y.wo + " (" + y.zeit + ")").join(", ") + "." + (ueberlappt([l, ...x]) ? " Die Amtszeiten überschneiden sich, es kann sich um zwei Personen gleichen Namens handeln." : ""), "Vergleich aller Leiterlisten nach Namen."));
  aus.forEach(([p, k]) => schluss(p.name + ", " + p.kurz + ", war zuvor oder zeitweise in der Dienststelle " + k.slice(3) + " tätig.", "Lebenslauf in dieser App."));
  zeile(""); quelle("Regionalbände des Bundesarchivs; Liste der Einrichtungen (Wikipedia); MfS-Handbuch.");
  wieWeiter([["FÜHRUNG: PARTEI, RAT UND MFS", "FÜHRUNG " + b], ["VERFOLGTE MIT BEZUG ZUM BEZIRK", "VERFOLGTE ORT BEZIRK " + b], ["WER HIER ARBEITETE: ZAHLEN ZUM BEZIRK", "EINHEIT " + nr], ...[...new Set(aus.map(x => x[0].name))].map(n => ["LEBENSLAUF: " + n, "BIOGRAFIE " + n]), ["ANDERER BEZIRK", "OBJEKTE BEZIRKSVERWALTUNGEN"], ["VERGLEICH ALLER BEZIRKE", "OBJEKTE ERKENNTNISSE"], ["ALLE OBJEKTE", "OBJEKTE"]]);
}
function objektErkenntnisse(w) {
  const alle = alleLeiter(w), nrn = Object.keys(w.bv), kd = [].concat(...Object.keys(w.kreise).map(b => w.kreise[b].map(k => k.concat(b))));
  zeile("ERKENNTNISSE AUS ALLEN OBJEKTEN"); zeile("Schlüsse aus dem Vergleich der Daten, keine Belege.", "dim");
  const dichte = nrn.map(n => [bezirkName(n), staerke(w.bv[n][2])]).filter(x => x[1].ha && x[1].im).map(x => [x[0], x[1].im / x[1].ha]).sort((a, b) => b[1] - a[1]);
  zeile(""); zeile("INOFFIZIELLE JE HAUPTAMTLICHEM MITARBEITER, HÖCHSTER WERT ZUERST", "dim"); wahl(dichte.map(x => [komma(x[1]) + "  " + x[0], "OBJEKTE BEZIRK " + x[0]]));
  schluss(dichte[0][0] + " stützte sich am stärksten auf inoffizielle Mitarbeiter, " + dichte[dichte.length - 1][0] + " am wenigsten.", "Personalangaben von " + dichte.length + " der " + nrn.length + " Bezirke, teils gerundet und aus verschiedenen Stichjahren.");
  zeile(""); zeile("GRÖSSTE BEKANNTE NETZE EINZELNER DIENSTSTELLEN, GRÖSSTES ZUERST", "dim"); wahl(kd.filter(imZahl).sort((a, b) => imZahl(b) - imZahl(a)).slice(0, 6).map(k => [tausend(imZahl(k)) + "  " + k[0] + " (" + k[4] + ")", "KREIS " + k[0]]));
  const mehrere = {}; alle.forEach(l => { (mehrere[l.name] = mehrere[l.name] || []).push(l); });
  zeile(""); zeile("PERSONEN MIT MEHREREN LEITUNGSÄMTERN, " + NACH_NAMEN, "dim");
  const viele = Object.keys(mehrere).filter(n => new Set(mehrere[n].map(l => l.nr)).size > 1).sort(nachNachname);
  wahl(viele.map(n => [mitNachname(n) + ": " + mehrere[n].slice().sort((a, b) => a.von - b.von).map(l => l.wo + " " + l.zeit).join(", ") + (ueberlappt(mehrere[n]) ? " (Zeiten überschneiden sich, Namensgleichheit möglich)" : ""), leiterWahl(w, mehrere[n][0])[1]]));
  schluss(viele.length + " von " + Object.keys(mehrere).length + " verzeichneten Leitern führten mehr als eine Diensteinheit. Die Wechsel zwischen Bezirken liegen überwiegend in den Fünfzigerjahren.", "Leiterlisten aller Bezirke und der erfassten zentralen Einheiten, verglichen nach Namen.");
  const lang = alle.filter(l => /^\d\d$/.test(l.nr) && w.bv[l.nr]).sort((a, b) => b.bis - b.von - (a.bis - a.von)).slice(0, 5);
  zeile(""); zeile("LÄNGSTE AMTSZEITEN IN DEN BEZIRKEN, LÄNGSTE ZUERST", "dim"); wahl(lang.map(l => leiterWahl(w, l, (l.bis - l.von) + " Jahre  " + bezirkName(l.nr) + ": ")));
  const auf = [].concat(...kd.filter(k => /^KD/.test(k[0])).map(k => dienteIn(w, k[0]).map(p => [p, k])));
  zeile(""); zeile("VOM KREIS IN DIE FÜHRUNG, " + NACH_NAMEN, "dim"); wahl(auf.sort((a, b) => nachNachname(a[0].name, b[0].name)).map(([p, k]) => [mitNachname(p.name) + " (" + k[0] + "): " + p.kurz, "BIOGRAFIE " + p.name]));
  zeile(""); quelle("Regionalbände und MfS-Handbuch (Bundesarchiv); Liste der Einrichtungen (Wikipedia).");
  wieWeiter([["ALLE OBJEKTE", "OBJEKTE"], ["DRUCKEN", "DRUCKEN"]]);
}
const faelle = name => sammlung(name, "FÄLLE", "FALL", "faelle", "BEKANNTE FÄLLE");
function sammlung(name, wort, einzahl, feldName, titel) {
  mitWissen(wort, name || "", w => {
    const alle = w[feldName];
    linie();
    const q = glatt(name || ""), passt = alle.filter(f => q && q.split(" ").every(x => enthaelt(f.name, x)));
    const eintrag = f => [(wort === "FÄLLE" ? f.jahr + "  " : "") + f.name + ", " + f.kurz, wort + " " + f.name];
    if (!q) {
      zeile(titel);
      sortiert(wort === "FÄLLE" ? "JAHR, JE GRUPPE" : "NAME, JE GRUPPE");
      [...new Set(alle.map(f => f.gruppe))].forEach(g => { zeile(""); zeile(g, "dim"); wahl(alle.filter(f => f.gruppe === g).sort((a, b) => (wort === "FÄLLE" ? a.jahr - b.jahr : 0) || a.name.localeCompare(b.name, "de")).map(eintrag)); });
      const mehr = ["Günter Guillaume", "Werner Stiller", "Werner Teske"].map(n => w.biografien.find(b => b.name === n)).filter(Boolean);
      zeile(""); zeile("MIT EIGENEM LEBENSLAUF, " + NACH_NAMEN, "dim"); wahl(mehr.map(b => [mitNachname(b.name) + ", " + b.kurz, "BIOGRAFIE " + b.name]));
      return zeile("Auswahl, nicht vollständig. Quellen stehen bei jedem Fall.", "dim");
    }
    if (!passt.length) {
      const b = w.biografien.find(x => q.split(" ").every(y => (" " + glatt(x.name) + " ").includes(" " + y + " ")));
      zeile("KEIN " + einzahl + " ZU " + name.toUpperCase() + ".");
      return wieWeiter([...(b ? [["LEBENSLAUF: " + b.name, "BIOGRAFIE " + b.name]] : []), ["ALLE " + wort, wort]]);
    }
    if (passt.length > 1) return wahl(passt.map(eintrag));
    const f = passt[0];
    absaetze(blatt([strich("═"), "  " + f.name.toUpperCase(), "  " + f.kurz, strich("═"), ...f.daten.map(([k, t]) => "  " + fuellen(k, 16, 16) + t),
      ...(f.daten.some(d => /^(GESTORBEN|ERSCHOSSEN|HINGERICHTET)$/.test(d[0])) && !f.daten.some(d => d[0] === "BEIGESETZT") ? ["  " + fuellen("BEIGESETZT", 16, 16) + "nicht belegt"] : []), strich("─"),
      ...[].concat(...f.text.map((t, i) => (i ? ["", t] : [t]))), strich("─"),
      ...(f.offen.length ? ["  WIDERSPRÜCHE UND OFFENE FRAGEN", ...f.offen.map(t => "  - " + t), strich("─")] : []),
      "  QUELLEN: " + f.q + ". Eigene Zusammenfassung.", strich("═")]), f.text);
    kommtVor(w, f.text.concat(f.offen, f.daten.map(d => d[1])).join(" "), f);
    if (wort === "FÄLLE") mediathekZu(f.name);
    const da = wort === "OBJEKTE" && { "Waldsiedlung Wandlitz": ["9943", "Hauptabteilung Personenschutz"], "Ferienheime des MfS": ["9880", "Verwaltung Rückwärtige Dienste"] }[f.name];
    if (wort === "OBJEKTE" && !da) zeile("NAMEN: Die Mitarbeiterliste nennt zu diesem Standort keine Diensteinheit.", "dim");
    wieWeiter([...(da ? [standortWahl("NAMEN DER ZUSTÄNDIGEN EINHEIT", da[1], [da[0]], false, "Gezeigt wird die gesamte zuständige Einheit. Wer davon an diesem Standort tätig war, ist nicht verzeichnet.")] : []), ...(f.gruppe === "AUFLÖSUNG DES MFS" ? [["DIE AUFLÖSUNG IN DEN AKTEN", "AUFLÖSUNG"]] : []), ...danachZu(w, f.name), ...Object.keys(FALL_ZU).filter(k => wort === "FÄLLE" && FALL_ZU[k].includes(f.name)).map(k => { const stelle = k.length === 6 && KREISSTELLEN[k.slice(0, 2)].split("|")[k.slice(4) - 40]; return stelle ? ["ZUSTÄNDIG: " + einheitGanz(k), "KREIS " + (Object.keys(KREIS_ANDERS).find(x => KREIS_ANDERS[x] === stelle) || stelle)] : ["ZUSTÄNDIG: " + einheitName(k).split(" (")[0], "ORGANISATION " + punkte(k)]; }), ["ALLE " + wort, wort], ...(wort === "FÄLLE" ? [["CHRONIK " + f.jahr, "CHRONIK " + f.jahr]] : f.bezirk ? [["BEZIRK " + f.bezirk.toUpperCase() + ": LEITER UND OBJEKTE", "OBJEKTE BEZIRK " + f.bezirk]] : []), ["DRUCKEN", "DRUCKEN"]]);
  });
}
/** Gefängnisse des MfS: ohne Ort die Liste, sonst ein Blatt. */
function haft(ort) {
  mitWissen("HAFT", ort || "", w => {
    linie();
    const q = glatt(ort || ""), namen = Object.keys(w.haft), genau = namen.filter(n => glatt(n) === q);
    const passt = genau.length ? genau : namen.filter(n => q && (enthaelt(n, q) || enthaelt(w.haft[n][0], q)));
    if (passt.length !== 1) {
      zeile(!q ? "HAFTANSTALTEN DES MFS" : passt.length ? "MEHRERE PASSEN:" : "KEINE HAFTANSTALT ZU " + ort.toUpperCase() + ". ES GIBT:");
      wahl((passt.length ? passt : namen).slice().sort((a, b) => a.localeCompare(b, "de")).map(n => [n + (w.haft[n][2] ? ", " + w.haft[n][2] : ""), "HAFT " + n]));
      return quelle("Abteilung XIV: Haftvollzug (MfS-Handbuch, Bundesarchiv).");
    }
    const n = passt[0], [wo, wann, platz, text] = w.haft[n], bezirk = EINTRAEGE.find(e => e[1] === "BV" && e[2] === n);
    absaetze(blatt([strich("═"), "  HAFTANSTALT DES MFS   –   " + n.toUpperCase(), strich("═"), "  " + fuellen("WO", 12, 12) + wo, "  " + fuellen("WANN", 12, 12) + wann,
      ...(platz ? ["  " + fuellen("GRÖSSE", 12, 12) + platz] : []), strich("─"), text, strich("─"),
      "  QUELLE: Abteilung XIV: Haftvollzug (MfS-Handbuch, Bundesarchiv)" + (n === "Lager X" ? "; Wikipedia" : "") + ". Eigene Zusammenfassung.", strich("═")]), [text]);
    const stichwort = { Gera: "Haftanstalt Gera", "Karl-Marx-Stadt": "Haftanstalt Karl-Marx-Stadt", "Hohenschönhausen": n, "Bautzen II": n }[n]; // andere Ortsnamen stehen auch in Texten ohne Bezug zum Gefängnis
    const hier = !stichwort ? [] : w.faelle.filter(f => f.text.concat(f.offen, f.daten.map(d => d[1])).some(t => t.includes(stichwort)));
    if (hier.length) { zeile(""); zeile("VORGÄNGE MIT BEZUG ZU DIESER HAFTANSTALT, NACH JAHR:", "dim"); wahl(hier.slice().sort((a, b) => a.jahr - b.jahr).map(f => [f.jahr + "  " + f.name + ", " + f.kurz, "FÄLLE " + f.name])); }
    const haftNr = bezirk ? bezirk[0] + "14" : n === "Bautzen II" ? "" : "9914";
    wieWeiter([...(haftNr ? [standortWahl("WER IM HAFTVOLLZUG ARBEITETE (NAMEN)", "Abteilung XIV, " + n, [haftNr], false, bezirk ? "" : "Die Liste trennt die Berliner Haftanstalten des Ministeriums nicht; gezeigt wird die gesamte Abteilung XIV.")] : []), ...(bezirk ? [["ABTEILUNG XIV IN " + n.toUpperCase(), "ORGANISATION " + punkte(bezirk[0] + "1400")], ["DIENSTSTELLEN IM BEZIRK " + n.toUpperCase(), "KREIS BEZIRK " + n], ["LEITER UND ALLE OBJEKTE IM BEZIRK", "OBJEKTE BEZIRK " + n]] : [["ABTEILUNG XIV IN BERLIN", "ORGANISATION 99 14"]]), ["ALLE HAFTANSTALTEN", "HAFT"], ["DRUCKEN", "DRUCKEN"]]);
  });
}
/* Befehle und Weisungen: Die Quelle fasst das MfS und die ihm zeitweilig unterstellten Polizeitruppen zusammen. Jede Zeile nennt deshalb die Stelle. */
const WEISUNG_STELLEN = { M: "MfS / Staatssekretariat", H: "Hauptverwaltung Innere Sicherheit", W: "Wachregiment und Wacheinheiten", K: "S-Kommando Berlin", I: "Innere Truppen", G: "Deutsche Grenzpolizei", B: "Bereitschaftspolizei", T: "Transportpolizei", D: "Ministerium des Innern" };
function weisungen(text) {
  const frage = String(text || "").trim(), stelle = (frage.toUpperCase().match(/^STELLE ([A-Z])$/) || [])[1];
  const hinweis = () => { zeile(""); zeile("Erfasst sind nur Titel, nicht der Wortlaut. Die Aufstellung enthält auch Weisungen der Polizeitruppen aus Jahren, in denen sie nicht dem MfS unterstanden. Grundlegende geheime Befehle des Ministers verwahrt das Bundesarchiv unter den Unterlagen des MfS; sie fehlen hier.", "dim"); quelle("Bundesarchiv, DO 1 (Ministerium des Innern), Findbuch, Abschnitt 2.3.2.5."); };
  server("webWeisungen", [sitzung, stelle ? "STELLE " + stelle : frage], r => {
    if (!klappt(r)) return;
    linie();
    if (r.jahre) {
      const jahre = Object.keys(r.jahre).sort(), meist = jahre.reduce((a, b) => (r.jahre[b] > r.jahre[a] ? b : a)), stellen = Object.keys(WEISUNG_STELLEN).filter(k => r.stellen[k]);
      zeile("BEFEHLE UND WEISUNGEN " + jahre[0] + " BIS " + jahre[jahre.length - 1] + "  -  " + r.gesamt.toLocaleString("de-DE"), "invers");
      zeile("Titel der Weisungen des MfS und der Polizeitruppen, die ihm in den Fünfzigerjahren zeitweilig unterstanden.", "dim");
      zeitbild("Weisungen je Jahr", 1950, 1971, [{ name: "STELLEN, VON DER ERSTEN BIS ZUR LETZTEN WEISUNG", reihen: stellen.map(k => ({ text: WEISUNG_STELLEN[k], stuecke: [[+r.stellen[k][1], +r.stellen[k][2]]], ziel: "WEISUNGEN STELLE " + k })) }], r.jahre, 1956,
        jahr => ["WEISUNGEN: " + (r.jahre[jahr] || "KEINE ERFASST")], "WEISUNGEN", "WEISUNGEN");
      zeile(""); zeile("NACH JAHR", "dim"); wahl(jahre.map(j => [j + "  (" + r.jahre[j] + ")", "WEISUNGEN " + j]));
      zeile(""); zeile("NACH STELLE", "dim"); wahl(stellen.map(k => [WEISUNG_STELLEN[k] + " (" + r.stellen[k][0] + ")", "WEISUNGEN STELLE " + k]));
      zeile(""); zeile("RUND UM EIN EREIGNIS (14 TAGE DAVOR UND DANACH), NACH DATUM", "dim"); wahl(r.tage.map(t => [t[0] + "  " + t[1] + " (" + t[2] + ")", "WEISUNGEN " + t[0]]));
      zeile(""); zeile("NACH STICHWORT, A BIS Z", "dim"); wahl(r.themen.filter(t => t[1]).sort((a, b) => a[0].localeCompare(b[0], "de")).map(t => [t[0] + " (" + t[1] + ")", "WEISUNGEN " + t[0]]));
      zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim");
      schluss("Die meisten Weisungen stammen aus dem Jahr " + meist + " (" + r.jahre[meist] + ").", "Zählung der erfassten Titel; das Findbuch ist nicht vollständig.");
      if (r.stellen.M) schluss("Nur " + Math.round(r.stellen.M[0] / r.gesamt * 100) + " von 100 Weisungen gab das MfS oder Staatssekretariat selbst heraus. Überwiegend geht es um Ausbildung, Versorgung und Wachdienst der unterstellten Truppen.", "Zuordnung des Findbuchs zu den Stellen; Inhalt nach den Titeln.");
      hinweis(); zeile("SUCHE:  WEISUNGEN <WORT>,  Z. B. WEISUNGEN 1956 GRENZPOLIZEI", "dim");
      return wieWeiter([["CHRONIK DES MFS", "CHRONIK"], ["STICHTAG: EIN JAHR IM QUERSCHNITT", "STICHTAG"]]);
    }
    const jahr = /^\d{4}$/.test(frage) ? Number(frage) : 0, tag = /^\d{1,2}\.\d{1,2}\.\d{4}$/.test(frage), ueber = stelle ? (WEISUNG_STELLEN[stelle] || stelle) : frage;
    zeile("WEISUNGEN" + (tag ? " UM DEN " : ": ") + ueber.toUpperCase() + "  -  " + r.liste.length, "invers");
    if (!r.liste.length) { zeile("KEIN TITEL GEFUNDEN. ERFASST SIND DIE JAHRE 1950 BIS 1971."); return wieWeiter([["WEISUNGEN: ÜBERSICHT", "WEISUNGEN"]]); }
    if (tag) zeile("14 Tage davor bis 14 Tage danach. Der zeitliche Zusammenhang allein belegt keinen sachlichen.", "dim");
    sortiert("DATUM");
    let zuletzt = "";
    r.liste.forEach(z => {
      if (!jahr && z[0].slice(0, 4) !== zuletzt) { zuletzt = z[0].slice(0, 4); zeile(""); zeile(zuletzt); }
      const wann = z[0].slice(4, 6) === "00" ? "ohne Tag" : (z[0].slice(6) === "00" ? "" : z[0].slice(6) + ".") + z[0].slice(4, 6) + ".";
      const d = zeile(wann.padEnd(8) + "  " + z[2] + (z[3] ? " Nr. " + z[3] : "") + (stelle ? "" : ", " + WEISUNG_STELLEN[z[1]]) + ": " + z[4] + " (DO 1/" + z[5] + ")");
      d.style.paddingLeft = "10ch"; d.style.textIndent = "-10ch";
    });
    hinweis();
    const mitte = jahr || Number((frage.match(/19\d\d/) || [0])[0]);
    wieWeiter([...(jahr > 1950 ? [["JAHR DAVOR: " + (jahr - 1), "WEISUNGEN " + (jahr - 1)]] : []), ...(jahr && jahr < 1971 ? [["JAHR DANACH: " + (jahr + 1), "WEISUNGEN " + (jahr + 1)]] : []),
      ...(mitte >= 1950 && mitte <= 1989 ? [["CHRONIK " + mitte, "CHRONIK " + mitte], ["WER LEITETE WAS IM JAHR " + mitte + "?", "STICHTAG " + mitte]] : []), ["WEISUNGEN: ÜBERSICHT", "WEISUNGEN"]]);
  });
}
const weisungWahl = jahr => [...(jahr === 1989 ? [["DIE AUFLÖSUNG 1989 UND 1990", "AUFLÖSUNG"]] : []), ...(jahr >= 1950 && jahr <= 1962 ? [["BEFEHLE UND WEISUNGEN " + jahr, "WEISUNGEN " + jahr]] : []), ...(wissen && wissen.beschluesse.akten.includes(jahr + "-") ? [["BESCHLÜSSE DER SED UND DER REGIERUNG " + jahr, "BESCHLÜSSE " + jahr]] : [])];
function chronik(jahr) {
  mitWissen("CHRONIK", jahr || "", w => {
    linie();
    const funde = w.chronik.filter(c => !jahr || c[0].slice(-4) === jahr);
    zeile("CHRONIK DES MFS" + (jahr ? " " + jahr : ""));
    if (!funde.length) {
      const nah = [...new Set(w.chronik.map(c => c[0].slice(-4)))].sort((a, b) => Math.abs(a - jahr) - Math.abs(b - jahr)).slice(0, 2);
      return zeile("KEIN EINTRAG ZU DIESEM JAHR. NÄCHSTE JAHRE: " + nah.sort().join(" UND ") + ".");
    }
    funde.forEach(c => zeile(fuellen(c[0], 13, 13) + c[1]));
    quelle("MfS-Lexikon (Bundesarchiv), Wikipedia. Auswahl, nicht vollständig.");
    kommtVor(w, funde.map(c => c[1]).join(" "));
    if (jahr >= 1950 && jahr <= 1989) wieWeiter([["WER LEITETE WAS IM JAHR " + jahr + "?", "STICHTAG " + jahr], ...weisungWahl(Number(jahr))]);
  });
}
function akteneinsicht() {
  mitWissen("AKTENEINSICHT", "", w => {
    linie();
    zeile("EINSICHT IN UNTERLAGEN DES MFS", "invers");
    w.akteneinsicht.forEach(([ueberschrift, punkte]) => {
      zeile("");
      zeile(ueberschrift.toUpperCase());
      punkte.forEach(t => zeile("  - " + t));
    });
    zeile("");
    verweise([["INFORMATIONEN UND PAPIERANTRAG (PDF)", "akteneinsicht-fuer-privatpersonen/"], ["ONLINE-ANTRAG", "akteneinsicht-fuer-privatpersonen/online-antrag/"]]);
    zeile("STAND: 27.12.2026. Maßgeblich sind die Angaben des Bundesarchivs.", "dim");
  });
}

/* ---------- Befehle und Eingabe ---------- */
function fragen(text, dann, leerErlaubt) {
  erwartet = { text, dann, leerErlaubt };
  frage(text);
  fokus();
}
function suchen(name) {
  if (name) return abfrage(name);
  zeile("NACHNAME ODER NACHNAME, VORNAME. ZUM EINGRENZEN AUCH DAS GEBURTSJAHR.", "dim");
  zeile("DURCHSUCHT WERDEN HAUPTAMTLICHE, INOFFIZIELLE MITARBEITER UND VERFOLGTE.", "dim");
  fragen("NAME DER PERSON:", abfrage);
}
function imSuchen(name) {
  if (name) return imAbfrage(name);
  zeile("NAME, DECKNAME, DIENSTSTELLE ODER FÜHRUNGSOFFIZIER. GESUCHT WIRD IM BLATT 'IM' IHRER TABELLE.", "dim");
  fragen("NAME DES IM:", imAbfrage);
}
/* ---------- Recherche ---------- */
// Wer aus dem Blatt IM stammt, wird nicht zur Suche im Netz angeboten.
const ausIm = s => fremd() || !!feld(s, "Abgleich") || !!feld(s, "Angaben aus dem Blatt IM");
const klappt = r => r.ok || (r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase()), false);
function personenZeigen(r, gruppenTitel, holen, folge) {
  kopf = r.kopf;
  treffer = [];
  letzte = 0;
  auswahl = [];
  if (r.gesamt) zeile("EINZELHEITEN: ZAHL EINGEBEN ODER ANTIPPEN.", "dim");
  namensliste(r.gruppen, r.zahlen, gruppenTitel, holen, folge);
  zumEnde();
}

/* Auffällige Einträge: Kürzel des Rechners, Kurzwort für den Befehl, Titel, Erläuterung */
const AUFFAELLIGES = [["HOCH", "hoch", "VERGÜTUNG AUFFÄLLIG HOCH", "Mindestens das Eineinhalbfache des mittleren Betrags Gleichaltriger und höher als bei 95 % von ihnen. Dies deutet auf eine herausgehobene Dienststellung oder auf Zulagen hin."],
  ["NIEDRIG", "niedrig", "VERGÜTUNG AUFFÄLLIG NIEDRIG", "Höchstens die Hälfte des mittleren Betrags Gleichaltriger. In Betracht kommt eine Vergütung nur für einen Teil des Jahres, etwa bei Eintritt oder Ausscheiden."],
  ["ZWEIFACH", "zweifach", "ZWEI EINTRÄGE MIT GLEICHER PKZ", "Die Liste führt diese Personen in zwei Zeilen. Die Ursache ist nicht angegeben; denkbar ist eine geänderte Vergütung im Jahresverlauf."],
  ["OHNE", "ohne", "OHNE VERGÜTUNG, KEIN OIBE", "Bei Offizieren im besonderen Einsatz fehlt der Betrag in der Regel. Diese Personen sind nicht als solche verzeichnet."],
  ["DATUM", "datum", "ABWEICHENDES GEBURTSDATUM", "Name und Diensteinheit stimmen in beiden Listen überein, das Geburtsdatum weicht in einer Ziffer ab. Vermutlich handelt es sich um einen Schreibfehler."],
  ["FRUEH", "früh", "SEHR FRÜH REGISTRIERT", "Nach der Reg.-Nr. läge die Erfassung vor dem 17. Lebensjahr. Die Nummer kann auch aus einem übernommenen Vorgang stammen."],
  ["ALTER", "alter", "1989 IM RENTENALTER", "Männer ab 65, Frauen ab 60 Jahren."],
  ["PKZ", "pkz", "PKZ FEHLERHAFT", "Die Prüfziffer ist falsch, oder die PKZ passt nicht zum Geburtsdatum."]];
function auffaellig(wort) {
  const a = wort && AUFFAELLIGES.find(x => glatt(x[1]) === glatt(wort));
  if (a) return server("webAuffaellig", [sitzung, a[0]], r => { if (klappt(r)) auffaelligFilter(a, r.merkmale, {}); });
  server("webAuffaellig", [sitzung], r => {
    if (!klappt(r)) return;
    linie();
    zeile("AUFFÄLLIGE EINTRÄGE", "invers");
    if (wort) zeile("NICHT BEKANNT: " + wort.toUpperCase() + ". ZUR AUSWAHL STEHEN:");
    zeile("Geprüft: " + r.geprueft.toLocaleString("de-DE") + " Zeilen der Mitarbeiterliste.", "dim");
    const zahl = Object.fromEntries(r.zahlen), da = AUFFAELLIGES.filter(x => zahl[x[0]]), leer = AUFFAELLIGES.filter(x => !zahl[x[0]]);
    wahl(da.map(x => [x[2] + ": " + zahl[x[0]].toLocaleString("de-DE"), "AUFFÄLLIG " + x[1].toUpperCase()]));
    if (leer.length) { zeile(""); zeile("OHNE BEFUND: " + leer.map(x => x[2]).join(", "), "dim"); }
    zeile("");
    zeile("Eine Auffälligkeit ist ein Anlass zur Prüfung, kein Beleg. Ursache kann auch ein Fehler der Liste sein.", "dim");
  });
}

/* Verknüpfungen: Der Rechner zerlegt alle Funde in Jahr, Dienstgrad, Einheit und Amt und vergleicht sie untereinander und mit der Liste. */
const VERKNUEPFTES = [["WEGE", "wege", "MEHRFACH GEMEINSAMER WEG", "Personen, die laut Quellen mindestens zweimal zur selben Zeit in derselben Einheit dienten. Dies deutet auf eine Bekanntschaft hin."],
  ["GEMEINSAM", "gemeinsam", "GEMEINSAMER WECHSEL", "Personen, die laut Quellen höchstens ein Jahr nacheinander von derselben Einheit in dieselbe andere wechselten. Ob dies abgesprochen war, ist nicht belegt. Mehrere Stationen mit Jahr sind nur bei wenigen Personen bekannt."],
  ["ARBEIT", "arbeit", "GEMEINSAME ABSCHLUSS- ODER DOKTORARBEIT", "Mehrere Personen werden als Verfasser derselben Arbeit genannt."],
  ["POSTEN", "posten", "IM AMT AUFEINANDER GEFOLGT", "Verschiedene Personen werden zu verschiedenen Jahren als Leiter derselben Einheit genannt. Dazwischen können weitere Leiter im Amt gewesen sein."],
  ["WECHSEL", "wechsel", "VON EINEM BEZIRK IN EINE ANDERE EINHEIT", "Quellen nennen für frühere Jahre eine Bezirksverwaltung, die Liste von 1989 eine andere Diensteinheit."],
  ["GRADE", "grade", "DIENSTGRAD IM VERLAUF", "Mehrere Quellen oder Jahre nennen verschiedene Dienstgrade."],
  ["QUELLEN", "quellen", "IN MINDESTENS DREI QUELLEN GENANNT", "Je mehr Quellen übereinstimmen, desto sicherer ist die Zuordnung."],
  ["WIDERSPRUCH", "widerspruch", "WIDERSPRUCH ZWISCHEN DEN QUELLEN", "Die Angaben schließen einander aus. Eine Verwechslung mit einer Person gleichen Namens ist zu prüfen."],
  ["ANGEHOERIGE", "angehörige", "MÖGLICHE ANGEHÖRIGE", "Seltener Nachname (höchstens zehn Personen in der ganzen Liste), um 1970 derselbe Kreis außerhalb Berlins, 1989 dieselbe zentrale Diensteinheit. Ob Ehe, Geschwister, andere Verwandtschaft oder Zufall, bleibt offen. Schluss, kein Beleg."]];
const mitGrund = x => (x.ok && x.personen.forEach((s, i) => { s.zusatz = x.texte[i][0].replace(/\{(\d{6})\}/, (_, nr) => einheitName(nr) || punkte(nr)); }), x);
function verknuepfungen(wort) {
  const a = wort && VERKNUEPFTES.find(x => glatt(x[1]) === glatt(wort));
  if (wort && !a) { zeile("NICHT BEKANNT: " + wort.toUpperCase()); return verknuepfungen(); }
  if (a) return verknuepftZeigen(["VERKNUEPFT:" + a[0]], a[2], a[3], "KEIN EINTRAG.");
  server("webMerkliste", [sitzung, "VERKNUEPFT"], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    const zahl = Object.fromEntries(r.zahlen);
    linie();
    zeile("VERKNÜPFUNGEN ZWISCHEN PERSONEN", "invers");
    zeile("Funde zu " + r.geprueft.toLocaleString("de-DE") + " Personen, miteinander und mit der Mitarbeiterliste verglichen. Neue Funde sind sofort einbezogen. Es handelt sich um Schlüsse, nicht um Belege.", "dim");
    zeile("");
    zeile("ZAHL DER PERSONEN", "dim");
    wahl(VERKNUEPFTES.filter(x => zahl[x[0]]).map(x => [x[2] + ": " + zahl[x[0]].toLocaleString("de-DE"), "VERKNÜPFUNGEN " + x[1].toUpperCase()]));
    zeile("");
    zeile("AUS DER GANZEN MITARBEITERLISTE", "dim");
    wahl(VERKNUEPFTES.filter(x => x[0] === "ANGEHOERIGE").map(x => [x[2], "VERKNÜPFUNGEN " + x[1].toUpperCase()]));
    const ohne = VERKNUEPFTES.filter(x => zahl[x[0]] === 0);
    if (ohne.length) zeile("OHNE BEFUND: " + ohne.map(x => x[2]).join(", "), "dim");
  });
}
function verknuepftMit(nr) {
  const s = nimmTreffer(nr);
  if (!s) return zeile("ERST EINE LISTE AUFRUFEN, DANN Z. B.  VERKNÜPFUNGEN 2");
  if (fremd()) return zeile(NUR_LISTE);
  verknuepftZeigen(["VERKNUEPFT", person(s)], "VERKNÜPFUNGEN VON " + titel(s).toUpperCase(), "Personen mit gemeinsamer Station zur selben Zeit, gemeinsamer Arbeit oder demselben Amt, laut veröffentlichten Quellen. Persönliche Bekanntschaft ist damit nicht belegt.", "KEINE VERKNÜPFUNG GEFUNDEN. ZU DIESER PERSON LIEGEN KEINE ODER ZU WENIGE FUNDE MIT EINHEIT UND JAHR VOR.");
}
function verknuepftZeigen([art, wer], ueber, grundlage, leer) {
  const holen = ab => [sitzung, art, ab].concat(wer ? [wer] : []);
  server("webMerkliste", holen(0), r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    kopf = r.kopf; treffer = []; auswahl = []; letzte = 0;
    linie();
    zeile(ueber + "  -  " + r.gesamt.toLocaleString("de-DE") + (r.gesamt === 1 ? " PERSON" : " PERSONEN"), "invers");
    zeile(grundlage, "dim");
    if (!r.gesamt) { zeile(leer); return wieWeiter([["ALLE VERKNÜPFUNGEN", "VERKNÜPFUNGEN"]]); }
    zeile("EINZELHEITEN: ZAHL EINGEBEN ODER ANTIPPEN.", "dim");
    namensliste([mitGrund(r).personen], [r.gesamt], [], ab => aufruf("webMerkliste", holen(ab)).then(mitGrund));
    zumEnde();
  });
}
/* Filter für auffällige Einträge. Er läuft im Browser: Der Rechner schickt je Person nur Merkmale, die Namen kommen erst mit der Auswahl.
   Merkmal: [Zeile, Vielfaches, Rang, Einheit, Alter, Geschlecht, Wohnkreis, veröffentlichte Angaben] */
const zwischen = (n, von, bis) => x => x[n] >= von && x[n] < bis;
const AUFF_FILTER = [
  ["HÖHE DES BETRAGS", "HOCH", [["DAS DOPPELTE ODER MEHR", zwischen(1, 2, 1e9)], ["DAS 1,75- BIS 2-FACHE", zwischen(1, 1.75, 2)], ["DAS 1,5- BIS 1,75-FACHE", zwischen(1, 0, 1.75)]]],
  ["HÖHE DES BETRAGS", "NIEDRIG", [["BIS EIN VIERTEL", zwischen(1, 0, 0.25)], ["EIN VIERTEL BIS DIE HÄLFTE", zwischen(1, 0.25, 9)]]],
  ["RANG IN DER EIGENEN DIENSTEINHEIT", "HOCH", [["HÖCHSTER BETRAG", zwischen(2, 1, 2)], ["PLATZ 2 BIS 10", zwischen(2, 2, 11)], ["AB PLATZ 11", zwischen(2, 11, 1e9)]]],
  ["ALTER IM JAHR 1989", "", [["UNTER 30", zwischen(4, 1, 30)], ["30 BIS 39", zwischen(4, 30, 40)], ["40 BIS 49", zwischen(4, 40, 50)], ["50 BIS 59", zwischen(4, 50, 60)], ["AB 60", zwischen(4, 60, 200)]]],
  ["VERÖFFENTLICHTE ANGABEN ZUR PERSON", "", [["VORHANDEN", x => x[7]], ["KEINE", x => !x[7]]]],
  ["GESCHLECHT", "", [["MÄNNLICH", x => x[5] === "m"], ["WEIBLICH", x => x[5] === "w"]]]];
const AUFF_FOLGE = { HOCH: "HÖCHSTES VIELFACHES DES MITTLEREN BETRAGS ZUERST", NIEDRIG: "NIEDRIGSTER ANTEIL AM MITTLEREN BETRAG ZUERST", ALTER: "ÄLTESTE ZUERST" };
const AUFF_DIREKT = 20; // so wenige Namen erscheinen gleich
const auffEinheit = nr => einheitGanz(nr) || "EINHEIT " + punkte(nr);
/** filter: { Gruppe: [Text, Prüfung] }; jede Gruppe höchstens einmal, alle gelten zusammen. offen: Filterseite auch bei wenigen Namen zeigen. */
function auffaelligFilter(a, alle, filter, offen) {
  const passt = alle.filter(x => Object.values(filter).every(f => f[1](x))), gesetzt = Object.keys(filter), text = gesetzt.map(k => filter[k][0]).join(", ");
  const auf = neu => () => { neueSeite(); auffaelligFilter(a, alle, neu); }, dazu = (gruppe, wert, pruefung) => auf({ ...filter, [gruppe]: [wert, pruefung] });
  const kopfzeilen = () => {
    linie();
    zeile(a[2] + ": " + passt.length.toLocaleString("de-DE") + (gesetzt.length ? " VON " + alle.length.toLocaleString("de-DE") : ""), "invers");
    zeile(a[3], "dim");
    if (text) zeile("FILTER: " + text);
  };
  // Die Namen kommen in Portionen zu 100, jede Anfrage bleibt so unter der Längengrenze.
  const teil = ab => [sitzung, a[0], passt.slice(ab, ab + 100).map(x => x[0])], ganz = r => { if (r.ok) { r.gesamt = passt.length; r.zahlen = [passt.length]; } return r; };
  const namen = () => server("webAuffaellig", teil(0), r => {
    if (!klappt(ganz(r))) return;
    kopfzeilen();
    personenZeigen(r, [], ab => aufruf("webAuffaellig", teil(ab)).then(ganz), AUFF_FOLGE[a[0]]);
    if (alle.length > AUFF_DIREKT) treffer.filtern = () => auffaelligFilter(a, alle, filter, true);
    zumEnde();
  });
  // Namenssuche: immer in der ganzen Liste, gesetzte Filter entfallen.
  const nameSuchen = () => {
    neueSeite();
    zeile(a[2], "invers");
    zeile("Gesucht wird unter allen " + alle.length.toLocaleString("de-DE") + " Einträgen dieser Liste. Gesetzte Filter entfallen.", "dim");
    zeile("NACHNAME ODER NACHNAME, VORNAME", "dim");
    fragen("NAME:", name => server("webAuffaellig", [sitzung, a[0], null, name], r => {
      if (!klappt(r)) return;
      const nr = new Set(r.stellen), wer = name.toUpperCase();
      if (nr.size) return auffaelligFilter(a, alle, { NAME: ["NAME " + wer, x => nr.has(x[0])] });
      linie();
      zeile(wer + ": NICHT IN DIESER LISTE", "invers");
      zeile(r.da ? "Der Name ist in der Mitarbeiterliste verzeichnet, dieses Merkmal liegt dort aber nicht vor." : "Auch in der gesamten Mitarbeiterliste ist der Name so nicht verzeichnet.");
      wieWeiter([[r.da ? "PERSON ANZEIGEN" : "NACH ÄHNLICHEN NAMEN SUCHEN", "PERSON SUCHEN " + name], ["ANDEREN NAMEN SUCHEN", nameSuchen], ["ZURÜCK ZUM FILTER", auf(filter)]]);
    }));
  };
  // Lange Listen (Dienststellen, Wohnkreise) auf eigener Seite, die häufigsten zuerst.
  const liste = (gruppe, wert, name, pruefung) => () => {
    neueSeite();
    kopfzeilen();
    zeile("");
    zeile(gruppe, "dim");
    sortiert("HÄUFIGSTE ZUERST");
    const zahl = {};
    passt.forEach(x => { const k = wert(x); if (k) zahl["_" + k] = (zahl["_" + k] || 0) + 1; });
    wahl(Object.keys(zahl).map(k => k.slice(1)).sort((x, y) => zahl["_" + y] - zahl["_" + x] || name(x).localeCompare(name(y), "de")).map(k => [name(k) + ": " + zahl["_" + k], dazu(gruppe, name(k), pruefung(k))]));
  };
  // Beim ersten Öffnen kurzer Listen und nach einem Filter mit wenigen Treffern: gleich die Namen.
  if (passt.length && passt.length <= AUFF_DIREKT && !offen) return namen();
  kopfzeilen();
  if (!passt.length) { zeile("KEIN EINTRAG."); return wieWeiter([...(gesetzt.length ? [["FILTER AUFHEBEN", auf({})]] : []), ["ALLE AUFFÄLLIGKEITEN", "AUFFÄLLIG"]]); }
  zeile("");
  wahl([["NAMEN ANZEIGEN (" + passt.length.toLocaleString("de-DE") + ")", () => { neueSeite(); namen(); }], ["NAMEN SUCHEN", nameSuchen], ...(gesetzt.length ? [["LETZTEN FILTER ZURÜCKNEHMEN: " + filter[gesetzt[gesetzt.length - 1]][0], auf(Object.fromEntries(Object.entries(filter).slice(0, -1)))], ["ALLE FILTER AUFHEBEN", auf({})]] : [])]);
  AUFF_FILTER.forEach(([gruppe, art, werte]) => {
    if ((art && art !== a[0]) || filter[gruppe]) return;
    const da = werte.map(([wert, f]) => [wert, f, passt.filter(f).length]).filter(w => w[2]);
    if (da.length < 2) return;
    zeile("");
    zeile(gruppe, "dim");
    wahl(da.map(([wert, f, n]) => [wert + ": " + n.toLocaleString("de-DE"), dazu(gruppe, wert, f)]));
  });
  const haupt = x => x[3].slice(0, x[3][0] === "9" ? 4 : 2), mehr = [];
  if (!filter["DIENSTSTELLE"]) mehr.push(["DIENSTSTELLE (LISTE)", liste("DIENSTSTELLE", haupt, auffEinheit, k => x => x[3].startsWith(k))]);
  else if (!filter["DIENSTEINHEIT"] && new Set(passt.map(x => x[3])).size > 1) mehr.push(["DIENSTEINHEIT (LISTE)", liste("DIENSTEINHEIT", x => x[3], auffEinheit, k => x => x[3] === k)]);
  if (!filter["WOHNKREIS UM 1970"]) mehr.push(["WOHNKREIS UM 1970 (LISTE)", liste("WOHNKREIS UM 1970", x => x[6], k => k, k => x => x[6] === k)]);
  if (mehr.length) { zeile(""); zeile("ORT UND DIENSTSTELLE", "dim"); wahl(mehr); }
}

let merkmale = {};
const merkmaleText = m => [m.ort && "STADT " + m.ort.toUpperCase(), jahreText(m) && "JAHRGANG " + jahreText(m), m.einheit && "EINHEIT " + punkte(m.einheit),
  m.geschlecht && m.geschlecht.toUpperCase(), m.vorname && "VORNAME " + m.vorname.toUpperCase()].filter(Boolean).join(", ");
function merkmaleSuche() {
  const m = merkmale, zurueckZurMaske = () => { neueSeite(); merkmaleSuche(); };
  const frageNach = (text, hinweis, setzen) => () => {
    neueSeite();
    zeile("SUCHE OHNE NAMEN", "invers");
    const stellen = () => {
      zeile(hinweis + "  WEGLASSEN MIT:  -", "dim");
      fragen(text, t => {
        if (setzen(t === "-" ? "" : t) !== false) return zurueckZurMaske();
        zeile("DAS PASST NICHT: " + t.toUpperCase());
        stellen();
      });
    };
    stellen();
  };
  zeile("SUCHE OHNE NAMEN", "invers");
  zeile("MERKMALE EINTRAGEN, DANN SUCHEN. ALLE GELTEN ZUSAMMEN.", "dim");
  wahl([["STADT: " + (m.ort || "EGAL").toUpperCase(), frageNach("STADT:", "WOHNKREIS UM 1970, Z. B. ZITTAU.", t => { m.ort = t; })],
    ["JAHRGANG: " + (jahreText(m) || "EGAL"), frageNach("JAHRGANG:", "Z. B. 1950 ODER 1950-1960.", t => {
      const j = t ? jahre(t) : { von: 0, bis: 0 };
      if (!j) return false;
      Object.assign(m, j);
    })],
    ["DIENSTEINHEIT: " + (m.einheit ? punkte(m.einheit) : "EGAL"), frageNach("NUMMER DER EINHEIT:", "Z. B. 97 01 ODER 08 FÜR DIE BV HALLE.", t => {
      const nr = t.replace(/\s/g, "");
      if (!/^(?:\d\d){0,3}$/.test(nr)) return false;
      m.einheit = nr;
    })],
    ["GESCHLECHT: " + (m.geschlecht || "EGAL").toUpperCase(), frageNach("MANN ODER FRAU:", "M ODER F.", t => {
      const g = /^m/i.test(t) ? "männlich" : /^[fw]/i.test(t) ? "weiblich" : "";
      if (t && !g) return false;
      m.geschlecht = g;
    })],
    ["VORNAME: " + (m.vorname || "EGAL").toUpperCase(), frageNach("VORNAME:", "ANFANG GENÜGT, Z. B. HANS.", t => { m.vorname = t; })],
    ["SUCHEN", () => { neueSeite(); merkmaleFinden(); }]].concat(merkmaleText(m) ? [["ALLES LEEREN", () => { merkmale = {}; zurueckZurMaske(); }]] : []));
}
function merkmaleFinden() {
  const m = { ...merkmale };
  server("webMerkmale", [sitzung, m, 0], r => {
    if (!klappt(r)) return;
    linie();
    zeile("SUCHE OHNE NAMEN: " + r.gesamt.toLocaleString("de-DE") + " TREFFER", "invers");
    zeile(merkmaleText(m));
    zeile("ÄNDERN MIT:  MERKMALE", "dim");
    if (!r.gesamt) return zeile("NIEMAND MIT DIESEN MERKMALEN GEFUNDEN.");
    personenZeigen(r, [], ab => aufruf("webMerkmale", [sitzung, m, ab]));
  });
}

function namenslistePruefen() {
  zeile("NAMENSLISTE PRÜFEN", "invers");
  zeile("JE ZEILE EIN NAME, Z. B.  MEIER, HANS 1950", "dim");
  zeile("Die Angabe des Geburtsjahres ist freiwillig, erhöht jedoch die Zuverlässigkeit des Ergebnisses erheblich. Die Liste wird nicht gespeichert.", "dim");
  const feldchen = document.createElement("textarea"), knopf = document.createElement("button");
  feldchen.setAttribute("aria-label", "Namen, je Zeile einer");
  feldchen.spellcheck = false;
  knopf.type = "button";
  knopf.textContent = "LISTE PRÜFEN";
  schirm.append(feldchen, knopf);
  knopf.onclick = () => {
    if (wartet) return;
    const namen = [...new Set(feldchen.value.split(/[\n;]+/).map(t => t.replace(/^\s*(?:\d{1,3}[.)]\s+|[-*•]\s*)/, "").replace(/\s+/g, " ").trim().slice(0, 80)).filter(t => glatt(t).replace(/[^a-z]/g, "").length > 1))];
    if (!namen.length) return zeile("BITTE ZUERST NAMEN EINTRAGEN.");
    if (namen.length > 500) return zeile("HÖCHSTENS 500 NAMEN AUF EINMAL. ES SIND " + namen.length + ".");
    neueSeite();
    const zahlen = [];
    // In Portionen, damit eine Anfrage klein bleibt.
    const weiter = () => {
      const teil = [];
      for (const n of namen.slice(zahlen.length, zahlen.length + 60)) if (!teil.length || JSON.stringify(teil).length + n.length < 2500) teil.push(n); else break;
      server("webNamensliste", [sitzung, teil], r => {
        if (!klappt(r)) return;
        zahlen.push(...r.zahlen);
        zahlen.length < namen.length ? weiter() : namenslisteZeigen(namen, zahlen);
      });
    };
    weiter();
  };
}
function namenslisteZeigen(namen, zahlen) {
  const mit = art => namen.map((n, i) => [n, zahlen[i][art]]).filter(x => x[1]).sort((a, b) => ordnen(a[0], b[0]));
  const ohne = namen.filter((n, i) => !zahlen[i][0] && !zahlen[i][1]);
  const wie = n => (/,/.test(n) ? n : mitNachname(n.replace(/\s+\d[\d.]*$/, ""))), ordnen = (a, b) => wie(a).localeCompare(wie(b), "de");
  zeile(namen.length + (namen.length === 1 ? " NAME" : " NAMEN") + " GEPRÜFT, " + (namen.length - ohne.length) + " MIT TREFFER", "invers");
  zeile("Ein Treffer belegt lediglich das Vorkommen des Namens. Personenidentität ist damit nicht festgestellt.", "dim");
  [["MITARBEITERLISTE", mit(0), "PERSON SUCHEN "], ["BLATT IM", mit(1), "PERSON SUCHEN IM "]].forEach(([ueber, liste, befehlText]) => {
    if (!liste.length) return;
    zeile("");
    zeile(ueber + " (" + liste.length + ")" + (liste.length > 1 ? ", " + NACH_NAMEN : ""));
    wahl(liste.map(([n, zahl]) => [n.toUpperCase() + " (" + zahl + ")", befehlText + n]));
  });
  if (!ohne.length) return;
  zeile("");
  zeile("OHNE GENAUEN TREFFER (" + ohne.length + ")");
  ohne.sort(ordnen).forEach(n => zeile("  " + n, "dim"));
  zeile("Abweichende Schreibweisen sind über die Einzelsuche zu ermitteln.", "dim");
}

function abgleichen() {
  server("webAbgleich", [sitzung, 0], r => {
    if (!klappt(r)) return;
    if (r.leer) return zeile("DAS BLATT 'IM' IST NOCH LEER.", "invers");
    linie();
    zeile("IN BEIDEN LISTEN: " + r.gesamt + (r.gesamt === 1 ? " PERSON" : " PERSONEN"), "invers");
    zeile("Näheren Aufschluss gibt ausschließlich die Akte. Das Blatt IM erfasst nur einen Teil des Landes.", "dim");
    if (r.gesamt) personenZeigen(r, ["GLEICHE PKZ, ALSO DIESELBE PERSON", "NUR NAME UND GEBURTSDATUM GLEICH"], ab => aufruf("webAbgleich", [sitzung, ab]));
  });
}

// Wege von Person zu Person: Der bisherige Weg hängt an der Trefferliste, damit er auch nach ZURÜCK stimmt.
const UMFELD_TEXT = {
  NAME_ORT: ["FAMILIE?  GLEICHER NACHNAME, GLEICHER KREIS", "Verwandtschaft möglich. Die Namensgleichheit allein ist kein Beleg."],
  NAME_STELLE: ["FAMILIE?  GLEICHER NACHNAME, GLEICHE DIENSTSTELLE", "Verwandtschaft oder Ehe möglich. Die Namensgleichheit allein ist kein Beleg."],
  EINHEIT_ORT: ["MITARBEITER AUS DEMSELBEN KREIS", "Gleiche Einheit und um 1970 derselbe Wohnkreis."],
  EINHEIT_ALTER: ["MITARBEITER GLEICHEN ALTERS (2 JAHRE)", "Gleiche Einheit, höchstens 2 Jahre älter oder jünger."],
  EINHEIT: ["ALLE MITARBEITER DER EINHEIT", "Die Zugehörigkeit zur selben Einheit belegt keine persönliche Bekanntschaft."],
  JAHRGANG_ORT: ["GLEICHER JAHRGANG, GLEICHER KREIS", "Gleicher Geburtsjahrgang und um 1970 gleicher Wohnkreis. Eine Bekanntschaft ist nicht belegt."]
};
function umfeld(eingabe) {
  if (!eingabe && treffer[letzte - 1]) return umfeldVon(treffer[letzte - 1]);
  if (/^\d+$/.test(eingabe || "")) {
    const s = treffernummer(eingabe);
    return s ? umfeldVon(s) : undefined;
  }
  if (eingabe) return umfeldSuche(eingabe);
  zeile("UMFELD EINER PERSON", "invers");
  zeile("KOLLEGEN, NAMENSVETTERN UND GLEICHALTRIGE. BEISPIEL:  RITTER, HANS", "dim");
  fragen("NAME DER PERSON:", name => umfeldSuche(name));
}
/** art: UMFELD oder NETZ; beide beginnen mit derselben Personensuche. */
function umfeldSuche(name, art) {
  const weiter = art === "NETZ" ? netzVon : umfeldVon;
  const holen = ab => aufruf("webSuche", [sitzung, name, ab]);
  server("webSuche", [sitzung, name, 0], r => {
    if (!klappt(r)) return;
    if (!r.gesamt) {
      zeile("KEINE PERSON GEFUNDEN: " + name.toUpperCase());
      return wieWeiter([["ANDEREN NAMEN EINGEBEN", () => { neueSeite(); treffer = []; letzte = 0; art === "NETZ" ? netz() : umfeld(); }]]);
    }
    kopf = r.kopf;
    letzte = 0;
    if (r.zahlen[0] === 1) {
      treffer = [r.gruppen[0][0]];
      return weiter(treffer[0]);
    }
    treffer = [];
    treffer.ziel = art === "NETZ" ? "NETZ " : "UMFELD ";
    auswahl = [];
    linie();
    zeile((art === "NETZ" ? "WESSEN NETZ?  " : "WESSEN UMFELD?  ") + r.gesamt + (r.gesamt === 1 ? " TREFFER" : " TREFFER ZUR AUSWAHL"), "invers");
    zeile("ZAHL EINGEBEN ODER ANTIPPEN.", "dim");
    namensliste(r.gruppen, r.zahlen, ["GENAUE TREFFER", "TEIL DES NAMENS", "ÄHNLICHE NAMEN"], holen);
    zumEnde();
  });
}
function umfeldVon(s) {
  if (fremd() || feld(s, "Angaben aus dem Blatt IM")) return zeile(NUR_LISTE);
  letzte = treffer.indexOf(s) + 1;
  const wer = person(s), name = titel(s), bisher = treffer.weg || [], schon = bisher.indexOf(name);
  const weg = (schon < 0 ? bisher : bisher.slice(0, schon)).concat(name);
  server("webUmfeld", [sitzung, wer, 0], r => {
    if (!klappt(r)) return;
    linie();
    zeile("UMFELD VON " + name.toUpperCase(), "invers");
    if (weg.length > 1) zeile("WEG: " + weg.map(t => t.split("   ")[0]).join(" > "), "dim");
    zeile("  " + fuellen("WOHNKREIS UM 1970", 22, 20) + (r.kreis || "nicht bekannt"));
    zeile("  " + fuellen("DIENSTEINHEIT", 22, 20) + (r.einheit ? (punkte(r.einheit) + " " + einheitGanz(r.einheit)).trim() : "nicht bekannt"));
    if (r.kreis) zeile("Wohnkreis: aus der PKZ abgeleitet, eigene Zuordnung, nicht amtlich.", "dim");
    umfeldBild(wer, weg);
    const zahl = Object.fromEntries(r.zahlen), a = r.alter, mit = a.aelter + a.gleich + a.juenger;
    if (r.einheit) zeile("  " + fuellen("KOLLEGEN DORT", 22, 20) + zahl.EINHEIT.toLocaleString("de-DE"));
    if (mit) {
      zeile("");
      zeile("KOLLEGEN IM VERGLEICH (JAHRGANG " + r.jahr + ")");
      balken([["älter", a.aelter], ["gleicher Jahrgang", a.gleich], ["jünger", a.juenger]].filter(x => x[1]), mit, k => k);
    }
    const da = r.zahlen.filter(x => x[1]);
    zeile("");
    if (!da.length && !r.im) return zeile("IM UMFELD NIEMAND GEFUNDEN.");
    zeile("WEN ANSEHEN?  ZAHL EINGEBEN ODER ANTIPPEN", "dim");
    wahl(da.map(([k, n]) => [UMFELD_TEXT[k][0] + ": " + n.toLocaleString("de-DE"), () => { neueSeite(); umfeldKreis(wer, name, k, weg); }])
      .concat(r.im ? [["GLEICHER NACHNAME IM BLATT IM: " + r.im, "PERSON SUCHEN IM " + wer[0]]] : [])
      .concat(r.einheit ? [["DIE DIENSTEINHEIT SELBST", "EINHEIT " + r.einheit]] : [])
      .concat([["BEZIEHUNGSNETZ MIT NAMEN UND GRÜNDEN", "NETZ"], ["AUSKUNFT ZU DIESER PERSON", "AUSKUNFT"], ["IN EINE MAPPE LEGEN", "ABLEGEN"]]));
  });
}
/** Das Beziehungsnetz als Bild im Umfeld: wird nachgeladen, die Zahlen darunter stehen sofort da. */
function umfeldBild(wer, weg) {
  const platz = zeile("BEZIEHUNGSNETZ WIRD GEZEICHNET …", "dim");
  platz.classList.add("netzplatz");
  (wissen ? Promise.resolve({}) : aufruf("webWissen", [sitzung])).then(x => { if (x.ok) wissen = wissen || x.wissen; return aufruf("webNetz", [sitzung, wer]); }).then(r => {
    if (!platz.isConnected) return;
    if (!r.ok || !wissen) return platz.remove();
    const n = netzKnoten(wissen, r, false, () => befehl("AUSKUNFT"), z => { neueSeite(); kopf = r.kopf; treffer = [z]; treffer.weg = weg; umfeldVon(z); });
    if (n.knoten.length < 2) return platz.remove();
    netzbild(n.knoten, n.quer, platz, "Antippen zeigt das Umfeld dieser Person, auf die Mitte tippen öffnet ihre Auskunft. Die Verbindungen sind Schlüsse, keine Belege.");
  }).catch(() => platz.remove());
}
function umfeldKreis(wer, name, k, weg) {
  server("webUmfeld", [sitzung, wer, 0, k], r => {
    if (!klappt(r)) return;
    linie();
    zeile("UMFELD VON " + name.toUpperCase(), "invers");
    zeile(UMFELD_TEXT[k][1], "dim");
    zeile("Aus jeder Auskunft führt UMFELD zur nächsten Person.", "dim");
    personenZeigen(r, [UMFELD_TEXT[k][0]], ab => aufruf("webUmfeld", [sitzung, wer, ab, k]));
    treffer.weg = weg;
  });
}

/* ---------- Beziehungsnetz: eine Person in der Mitte, gezeichnet mit SVG ---------- */
const NETZ_ART = {
  LEITUNG: ["LEITUNG DER EIGENEN DIENSTSTELLEN", "Leitung", "Amtszeiten der Leiter, verglichen mit Einheit und Stationen der Person."],
  QUELLE: ["GEMEINSAME STATION, ARBEIT ODER AMT", "laut Quellen", "Laut veröffentlichten Quellen zur selben Zeit am selben Ort oder mit derselben Arbeit genannt."],
  EINHEIT: ["KOLLEGEN DERSELBEN EINHEIT", "gleiche Einheit", "Gezeigt sind die Nächsten nach Alter und Wohnkreis. Die Einheit allein belegt keine Bekanntschaft."],
  HAUS: ["GLEICHE ANSCHRIFT", "Anschrift", "Gleiche Anschrift laut Liste, auch Häuser mit Dienstwohnungen."],
  NAME: ["GLEICHER NACHNAME", "Nachname", "Nur bei seltenen Namen oder gleichem Kreis und gleicher Dienststelle. Die Namensgleichheit allein ist kein Beleg."]
};
function netz(eingabe) {
  if (!eingabe && treffer[letzte - 1]) return netzVon(treffer[letzte - 1]);
  if (/^\d+$/.test(eingabe || "")) { const s = treffernummer(eingabe); return s ? netzVon(s) : undefined; }
  if (eingabe) return umfeldSuche(eingabe, "NETZ");
  zeile("BEZIEHUNGSNETZ EINER PERSON", "invers");
  zeile("VORGESETZTE, KOLLEGEN UND GEMEINSAME STATIONEN ALS BILD. BEISPIEL:  RITTER, HANS", "dim");
  fragen("NAME DER PERSON:", name => umfeldSuche(name, "NETZ"));
}
/** Leiter, unter denen die Person diente: [Name, Grund, Befehl]. Grundlage sind die eigene Einheit 1989 und die Stationen laut Quellen. */
function netzLeitung(w, r, selbst) {
  const liste = [], da = {}, dazu = (l, von, bis, was) => {
    const k = glatt(l.name); if (k === selbst) return;
    if (da[k]) { da[k].von = Math.min(da[k].von, von); da[k].bis = Math.max(da[k].bis, bis); return; }
    liste.push(da[k] = { name: l.name, von, bis, was, ziel: leiterWahl(w, l)[1] });
  }, leiter = alleLeiter(w).filter(l => l.von && !/komm/.test(l.zeit));
  const stelle = r.einheit ? (r.einheit[0] === "9" ? r.einheit.slice(0, 4) : r.einheit.slice(0, 2)) : "";
  r.wege.forEach(([ort, von, bis]) => { const m = String(ort).match(/^BV ([^,]+)/), b = m && bezirkFinden(m[1].replace(" (Oder)", "")); if (b) leiter.filter(l => l.nr === bezirkNr(b) && l.von <= bis && l.bis >= von).forEach(l => dazu(l, Math.max(von, l.von), Math.min(bis, l.bis), "Leiter der BV " + b)); });
  leiter.filter(l => stelle && l.nr === stelle && l.bis >= 1989).forEach(l => dazu(l, 1989, 1989, "Leiter der " + l.wo));
  const kd = /^(0[1-9]|1[0-5])00[4-6]\d$/.test(r.einheit) && [].concat(...Object.keys(w.kreise).map(b => w.kreise[b].map(k => k.concat(b)))).find(k => w.kreisleiter[k[0]] && kreisNummer(k[0], k[4]) === r.einheit);
  if (kd && glatt(kreisleiterName(w, kd)) !== selbst) liste.push({ name: kreisleiterName(w, kd), was: "Leiter der " + kd[0] + ", in der Quelle ohne Jahr", ziel: kreisleiterWahl(w, kd)[1] });
  return liste.sort((a, b) => (b.bis - b.von || 0) - (a.bis - a.von || 0)).slice(0, 5).sort((a, b) => (a.von || 9999) - (b.von || 9999)).map(l => [l.name, l.was + (l.von ? (l.bis > l.von ? ", gemeinsame Zeit " + l.von + "-" + l.bis : ", " + l.von) : ""), l.ziel]);
}
/** knoten: [{ art, nr, name, grund, auf }], quer: [[Stelle, Stelle, Grund]]. Die Mitte ist knoten[0]. */
function netzbild(knoten, quer, wohin, hinweis) {
  const rahmen = document.createElement("div"); rahmen.className = "netzwerk";
  const klein = schmal(), b = Math.max(280, Math.min(900, schirm.clientWidth - 32)), schrift = klein ? 11.5 : 15, rund = klein ? 12 : 15, aussen = knoten.slice(1), n = aussen.length;
  const h = Math.max(klein ? 330 : 420, Math.min(klein ? Math.max(430, innerHeight - 350) : 640, n * (klein ? 30 : 34) + 120)), mx = b / 2, my = h / 2 - 4, rx = b / 2 - (klein ? 46 : 90), ry = h / 2 - rund - schrift - 10;
  // Gleiche Abstände auf der Ellipse, damit sich die Namen nicht überdecken.
  const bogen = [0]; for (let i = 1; i <= 720; i++) { const a = (i - 1) / 360 * Math.PI, c = i / 360 * Math.PI; bogen.push(bogen[i - 1] + Math.hypot(rx * (Math.cos(a) - Math.cos(c)), ry * (Math.sin(a) - Math.sin(c)))); }
  const ort = i => { const ziel = bogen[720] * i / n; let k = 0; while (bogen[k] < ziel) k++; const a = k / 360 * Math.PI - Math.PI / 2, nahe = klein && n > 12 && i % 2 ? .68 : 1; return [mx + rx * Math.cos(a) * (nahe < 1 ? .96 : 1), my + ry * Math.sin(a) * nahe]; };
  const platz = [[mx, my]].concat(aussen.map((k, i) => ort(i)));
  const kurz = name => (name.length > 16 && klein ? name.slice(0, 15) + "…" : name), halb = knoten.map(k => Math.max(rund, kurz(k.name).length * schrift * .31)), hoch = 2 * rund + schrift + 6;
  // Wo sich Kreis und Name zweier Personen noch überdecken, rücken beide auseinander; die Mitte bleibt stehen.
  for (let runde = 0, bewegt = true; runde < 300 && bewegt; runde++) {
    bewegt = false;
    for (let i = 0; i < platz.length; i++) for (let k = i + 1; k < platz.length; k++) {
      const a = platz[i], c = platz[k], dx = c[0] - a[0], dy = c[1] - a[1], zx = halb[i] + halb[k] + 4 - Math.abs(dx), zy = hoch + (i ? 0 : 10) - Math.abs(dy);
      if (zx <= 0 || zy <= 0) continue;
      bewegt = true;
      const achse = zx < zy ? 0 : 1, weg = ((achse ? zy : zx) / 2 + .5) * ((achse ? dy : dx) < 0 ? -1 : 1);
      if (i) a[achse] -= weg;
      c[achse] += i ? weg : 2 * weg;
    }
    for (let i = 1; i < platz.length; i++) platz[i] = [Math.max(halb[i], Math.min(b - halb[i], platz[i][0])), Math.max(rund + 2, Math.min(h - rund - schrift - 4, platz[i][1]))];
  }
  const bild = svg("svg", { viewBox: "0 0 " + b + " " + h, width: b, height: h, "font-size": schrift, role: "group", "aria-label": "Beziehungsnetz von " + knoten[0].name });
  const linien = svg("g", {}), punkte2 = svg("g", {}), stand = document.createElement("div"); stand.className = "stand";
  const verbinde = (i, k, klasse, grund) => { const l = svg("line", { x1: platz[i][0], y1: platz[i][1], x2: platz[k][0], y2: platz[k][1], "class": klasse, "data-a": i, "data-b": k }); l.appendChild(svg("title", {}, grund)); linien.appendChild(l); };
  quer.forEach(q => verbinde(q[0], q[1], "quer", q[2]));
  aussen.forEach((k, i) => verbinde(0, i + 1, "art" + k.art, k.grund));
  const zeige = i => {
    linien.querySelectorAll("line").forEach(l => l.classList.toggle("an", i > 0 && (Number(l.getAttribute("data-a")) === i || Number(l.getAttribute("data-b")) === i)));
    stand.textContent = i > 0 ? knoten[i].name + ": " + knoten[i].grund : hinweis || "Antippen stellt eine Person in die Mitte, auf die Mitte tippen öffnet ihre Auskunft.";
  };
  knoten.forEach((k, i) => {
    const [x, y] = platz[i], g = svg("g", { "class": "knoten art" + k.art + (i ? "" : " mitte"), role: "button", tabindex: "0", "aria-label": k.name + (k.grund ? ": " + k.grund : "") }), r = i ? rund : rund + 5;
    g.append(svg("title", {}, k.name + (k.grund ? ": " + k.grund : "")), k.art === "LEITUNG" ? svg("rect", { x: x - r, y: y - r, width: 2 * r, height: 2 * r }) : svg("circle", { cx: x, cy: y, r }), svg("text", { x, y: y + schrift * .36, "text-anchor": "middle", "class": "zahl" }, k.nr),
      svg("text", { x: Math.max(halb[i], Math.min(b - halb[i], x)), y: y + r + schrift, "text-anchor": "middle" }, kurz(k.name)));
    const auf = () => { if (!wartet) k.auf(); };
    g.addEventListener("click", auf); g.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); auf(); } });
    g.addEventListener("pointerenter", () => zeige(i)); g.addEventListener("focus", () => zeige(i)); g.addEventListener("pointerleave", () => zeige(0));
    punkte2.appendChild(g);
  });
  const legende = document.createElement("div"); legende.className = "legende";
  Object.keys(NETZ_ART).filter(a => aussen.some(k => k.art === a)).concat(quer.length ? ["quer"] : []).forEach(a => {
    const s = document.createElement("span"), z = svg("svg", { width: 30, height: 12, viewBox: "0 0 30 12", "aria-hidden": "true" }); z.appendChild(svg("line", { x1: 0, y1: 6, x2: 30, y2: 6, "class": a === "quer" ? "quer" : "art" + a }));
    s.append(z, a === "quer" ? "untereinander" : NETZ_ART[a][1]); legende.appendChild(s);
  });
  bild.append(linien, punkte2); rahmen.append(stand, legende, bild); zeige(0);
  if (wohin) return wohin.replaceWith(rahmen);
  schirm.appendChild(rahmen); zumEnde();
}
/** Antwort von webNetz in Knoten für das Bild übersetzen. nummern: Die Zahlen entsprechen der Namensliste darunter. */
function netzKnoten(w, r, nummern, mitte, auf) {
  const feldVon = (z, k) => String(z[r.kopf.indexOf(k)] || ""), rufname = z => (feldVon(z, "Vorname").split(" ")[0].slice(0, 1) + ". " + feldVon(z, "Name")).replace(/^\. /, ""), arten = ["QUELLE", "EINHEIT", "HAUS", "NAME"];
  const leitung = netzLeitung(w, r, glatt(feldVon(r.selbst, "Vorname") + " " + feldVon(r.selbst, "Name"))), personen = [], nr = n => (nummern ? String(n) : "");
  arten.forEach((a, g) => r.gruppen[g].forEach((z, i) => { z.zusatz = r.texte[a][i]; personen.push([a, z]); }));
  const knoten = [{ art: "MITTE", nr: nr(1), name: rufname(r.selbst), grund: "", auf: mitte }].concat(personen.map(([a, z], i) => ({ art: a, nr: nr(i + 2), name: rufname(z), grund: z.zusatz, auf: () => auf(z) })),
    leitung.map((l, i) => ({ art: "LEITUNG", nr: nr(personen.length + 2 + i), name: l[0], grund: l[1], auf: () => befehl(l[2]) })));
  return { knoten, leitung, personen, arten, rufname, quer: r.quer.map(q => [q[0] + 1, q[1] + 1, q[2]]) };
}
function netzVon(s, bisher) {
  if (fremd() || feld(s, "Angaben aus dem Blatt IM")) return zeile(NUR_LISTE);
  const wer = person(s), name = titel(s), weg = (bisher || []).filter(x => x !== name).concat(name);
  mitWissen("", "", w => server("webNetz", [sitzung, wer], r => {
    if (!klappt(r)) return;
    const { knoten, leitung, personen, arten, rufname, quer } = netzKnoten(w, r, true, () => befehl("AUSKUNFT 1"), z => { const k = r.kopf; neueSeite(); kopf = k; netzVon(z, weg); });
    linie(); zeile("BEZIEHUNGSNETZ VON " + name.toUpperCase().replace(/ +\* /, " *\u00a0"), "invers");
    if (weg.length > 1) zeile("WEG: " + weg.slice(-5).map(t => t.split("   ")[0]).join(" > "), "dim");
    kopf = r.kopf; letzte = 0; treffer = []; auswahl = [];
    if (knoten.length > 1) netzbild(knoten, quer);
    else zeile("KEINE VERBINDUNG GEFUNDEN. ZU DIESER PERSON FEHLEN EINHEIT, WOHNKREIS UND VERÖFFENTLICHTE ANGABEN.");
    zeile("Alle Verbindungen sind Schlüsse aus der Liste und aus veröffentlichten Quellen. Persönliche Bekanntschaft ist damit nicht belegt.", "dim");
    const zahl = (a, n) => NETZ_ART[a][0] + (r.zahlen[a] > n ? ", DIE NÄCHSTEN VON " + r.zahlen[a].toLocaleString("de-DE") : "");
    namensliste([[r.selbst]].concat(r.gruppen), [1].concat(r.gruppen.map(g => g.length)), ["IN DER MITTE"].concat(arten.map((a, g) => zahl(a, r.gruppen[g].length))), () => Promise.resolve({ ok: false }));
    letzte = 1;
    if (leitung.length) { zeile(""); zeile(NETZ_ART.LEITUNG[0] + ", NACH ZEIT", "dim"); wahl(leitung.map(l => [l[0] + ": " + l[1], l[2]])); }
    const schluesse = [], grad = {}; r.quer.forEach(q => [q[0], q[1]].forEach(i => { grad[i] = (grad[i] || 0) + 1; }));
    const kern = Object.keys(grad).map(Number).sort((a, b) => grad[b] - grad[a] || a - b)[0], mehrfach = personen.filter(([, z]) => z.zusatz.split("; ").length > 1);
    if (r.quer.length) schluesse.push(["Auch untereinander verbunden sind " + r.quer.length + (r.quer.length === 1 ? " Paar" : " Paare") + " der gezeigten Personen" + (grad[kern] > 1 ? ". Die meisten Verbindungen hat " + rufname(personen[kern][1]) + " (" + grad[kern] + ")" : "") + ".", "Vergleich der Stationen, Arbeiten und Ämter laut Quellen."]);
    if (mehrfach.length) schluesse.push(["Mehrere Verbindungen zugleich bestehen zu " + mehrfach.slice(0, 5).map(([, z]) => rufname(z)).join(", ") + (mehrfach.length > 5 ? " und " + (mehrfach.length - 5) + " weiteren" : "") + ". Das macht eine Bekanntschaft wahrscheinlicher.", "Gründe in der Liste oben."]);
    const lang = leitung.map(l => [l, (l[1].match(/(\d{4})-(\d{4})$/) || []).slice(1)]).filter(x => x[1].length).sort((a, b) => (b[1][1] - b[1][0]) - (a[1][1] - a[1][0]))[0];
    if (lang) schluesse.push(["Am längsten diente die Person unter " + lang[0][0] + ": " + lang[1].join(" bis ") + ".", "Stationen laut Quellen, verglichen mit den Amtszeiten. Zwischen zwei belegten Jahren ist die Station angenommen."]);
    if (schluesse.length) { zeile(""); zeile("ERKENNTNISSE (SCHLÜSSE, KEINE BELEGE)", "dim"); schluesse.forEach(x => schluss(x[0], x[1])); }
    zeile(""); arten.filter((a, g) => r.gruppen[g].length).forEach(a => zeile(NETZ_ART[a][1].toUpperCase() + ": " + NETZ_ART[a][2], "dim"));
    wieWeiter([["AUSKUNFT ZUR PERSON IN DER MITTE", "AUSKUNFT 1"], ["GANZES UMFELD MIT ALLEN KOLLEGEN", "UMFELD 1"], ...(r.zahlen.QUELLE > r.gruppen[0].length ? [["ALLE " + r.zahlen.QUELLE + " VERBINDUNGEN LAUT QUELLEN", "VERKNÜPFUNGEN 1"]] : []), ...(r.im ? [["VORGÄNGE DIESES FÜHRUNGSOFFIZIERS", "PERSON SUCHEN IM " + wer[0]]] : []), ["IN EINE MAPPE LEGEN", "ABLEGEN 1"], ["ANDERE PERSON", () => { neueSeite(); treffer = []; letzte = 0; netz(); }]]);
  }));
}

function ortsprofil(ort) {
  if (!ort) {
    zeile("ZAHLEN ZU ALLEN MITARBEITERN AUS EINER STADT. BEISPIEL:  GOTHA  ODER  BEZIRK GERA", "dim");
    return fragen("STADT:", ortsprofil);
  }
  server("webOrtsprofil", [sitzung, ort], r => {
    if (!klappt(r)) return;
    linie();
    zeile("ORTSPROFIL " + ort.toUpperCase(), "invers");
    if (!r.gesamt && !r.im) {
      zeile("ZU DIESEM ORT GIBT ES KEINE ANGABEN.");
      return zeile("Erfasst ist nur der Kreis. Anzugeben ist die Kreisstadt.", "dim");
    }
    zeile("  " + fuellen("HAUPTAMTLICHE VON HIER", 28, 26) + r.gesamt.toLocaleString("de-DE"));
    zeile("  " + fuellen("PERSONEN IM BLATT IM", 28, 26) + r.im.toLocaleString("de-DE"));
    zeile("Erfasst sind Personen mit Wohnsitz um 1970 (aus der PKZ), nicht mit Dienstort.", "dim");
    [["KREISE", r.orte.length > 1 ? r.orte : []], ["WO SIE DIENST TATEN", r.einheiten, k => punkte(k) + " " + einheitName(k)], ["GEBURTSJAHRZEHNT", r.jahrzehnte], ["GESCHLECHT", r.geschlecht], ["HÄUFIGSTE NACHNAMEN", r.namen]].forEach(([ueber, werte, name]) => {
      if (!werte.length) return;
      zeile("");
      zeile(ueber);
      balken(werte, r.gesamt, name || (k => k));
    });
    wieWeiter([["PERSONEN VON HIER SUCHEN", () => { merkmale = { ort: ort }; neueSeite(); merkmaleSuche(); }], ["DIENSTSTELLE VOR ORT", "KREIS " + ort]]);
  });
}

function archive(n) {
  const s = treffernummer(n);
  if (!s) return;
  if (ausIm(s)) return zeile("NAMEN AUS DEM BLATT IM GIBT ARGUS NICHT INS NETZ.");
  const name = [feld(s, "Vorname"), feld(s, "Name")].filter(Boolean).join(" "), q = encodeURIComponent('"' + name + '"');
  const beiStartpage = seite => "https://www.startpage.com/sp/search?query=" + encodeURIComponent('"' + name + '" site:' + seite);
  vermerken("ARCHIVE", name);
  linie();
  zeile("ARCHIVE ZU " + name.toUpperCase());
  zeile("Der Name wird erst nach dem Antippen übermittelt. 3 und 4 suchen über Startpage.", "dim");
  auswahl = [];
  linkKnoepfe([["ARCHIVPORTAL-D", "https://www.archivportal-d.de/objekte?query=" + q], ["DEUTSCHE DIGITALE BIBLIOTHEK", "https://www.deutsche-digitale-bibliothek.de/searchresults?query=" + q],
    ["MEDIATHEK DES BUNDESARCHIVS ZUM MFS", beiStartpage("stasi-mediathek.de")], ["UNTERLAGEN DES STAATSSICHERHEITSDIENSTES", beiStartpage("stasi-unterlagen-archiv.de")]]);
  zeile("ZAHL EINGEBEN ODER ANTIPPEN. FUNDSTELLE AUFHEBEN:  MAPPEN", "dim");
  zumEnde();
}

/* Mappen: Personen und Fundstellen zu einem Thema, am Ende ein Bericht zum Drucken */
const mappeOeffnen = name => { neueSeite(); mappe(name); };
function mappeAnlegen(dann) {
  zeile("BEISPIEL:  FALL ZITTAU", "dim");
  fragen("NAME DER MAPPE:", name => server("webMappe", [sitzung, "NEU", name], r => { if (klappt(r)) dann(r.mappe); }));
}
function mappen(wohin) {
  server("webMappe", [sitzung, "LISTE"], r => {
    if (!klappt(r)) return;
    zeile(wohin ? "IN WELCHE MAPPE?" : "RECHERCHE-MAPPEN", "invers");
    if (!r.mappen.length) zeile("NOCH KEINE MAPPE VORHANDEN.");
    wahl(abc(r.mappen).map(([name, n]) => [name.toUpperCase() + " (" + n + ")", () => { if (!wohin) return mappeOeffnen(name); neueSeite(); wohin(name); }])
      .concat([["NEUE MAPPE ANLEGEN", () => { neueSeite(); mappeAnlegen(wohin || mappeOeffnen); }]]));
  });
}
function ablegen(n) {
  const s = treffernummer(n);
  if (!s) return;
  if (istVerfolgt() || istStaat()) return zeile("IN MAPPEN KOMMEN NUR MITARBEITER UND IM.");
  const im = istIm() || !!feld(s, "Angaben aus dem Blatt IM");
  const text = !im ? "" : feld(s, "Angaben aus dem Blatt IM") || ["Deckname", "Kategorie", "Diensteinheit", "Zeitraum", "Ort", "Quelle"].filter(k => feld(s, k)).map(k => k + ": " + feld(s, k)).join(", ").slice(0, 480);
  const daten = { person: person(s), im: im, text: text }, name = titel(s);
  mappen(ziel => server("webMappe", [sitzung, "PERSON", ziel, daten], r => {
    if (!klappt(r)) return;
    zeile(name.toUpperCase());
    zeile(r.vorher ? "LIEGT SCHON IN DER MAPPE " + r.mappe.toUpperCase() + "." : "LIEGT JETZT IN DER MAPPE " + r.mappe.toUpperCase() + ".", "invers");
    wieWeiter([["MAPPE ÖFFNEN", () => mappeOeffnen(r.mappe)]]);
  }));
}
function mappe(name) {
  server("webMappe", [sitzung, "ZEIGEN", name], r => {
    if (!klappt(r)) return;
    if (r.fehlt) {
      zeile("DIESE MAPPE GIBT ES NICHT: " + name.toUpperCase());
      return wieWeiter([["ALLE MAPPEN", "MAPPEN"]]);
    }
    kopf = r.kopf;
    treffer = r.personen;
    letzte = 0;
    auswahl = [];
    linie();
    zeile("MAPPE " + r.mappe.toUpperCase(), "invers");
    if (!treffer.length && !r.texte.length) zeile("NOCH LEER. PERSONEN KOMMEN AUS DER AUSKUNFT MIT:  ABLEGEN", "dim");
    if (treffer.length) zeile("PERSONEN (" + treffer.length + ")" + (treffer.length > 1 ? ", " + NACH_NAMEN : ""));
    treffer.forEach((s, i) => wahl([[titel(s) + (ausIm(s) ? "  [IM-LISTE]" : ""), "AUSKUNFT " + (i + 1)]]));
    if (r.texte.length) { zeile(""); zeile("TEXTE UND FUNDSTELLEN (" + r.texte.length + ")"); }
    r.texte.forEach(([tag, text], i) => zeile("  T" + (i + 1) + "  " + tag + "  " + text));
    const leer = !treffer.length && !r.texte.length;
    wieWeiter([["TEXT ODER FUNDSTELLE HINZUFÜGEN", () => { neueSeite(); mappeText(r.mappe); }],
      ...(leer ? [] : [["BERICHT ZUM DRUCKEN", () => { neueSeite(); mappeBericht(r); }], ["EINTRAG ENTFERNEN", () => mappeWeg(r)]]),
      ["MAPPE LÖSCHEN", () => frageJN("MAPPE " + r.mappe.toUpperCase() + " MIT ALLEN EINTRÄGEN LÖSCHEN", () => server("webMappe", [sitzung, "LOESCHEN", r.mappe], a => { if (klappt(a)) { zeile("GELÖSCHT.", "invers"); wieWeiter([["ALLE MAPPEN", "MAPPEN"]]); } }), () => zeile("NICHTS GELÖSCHT."))]]);
  });
}
function mappeText(name) {
  zeile("MAPPE " + name.toUpperCase());
  zeile("NOTIZ, SIGNATUR ODER ADRESSE EINER FUNDSTELLE. HÖCHSTENS 500 ZEICHEN.", "dim");
  fragen("TEXT:", t => server("webMappe", [sitzung, "TEXT", name, { text: t }], r => { if (klappt(r)) mappeOeffnen(name); }));
}
function mappeWeg(r) {
  zeile("NUMMER DER PERSON ODER T1, T2 ... FÜR EINEN TEXT", "dim");
  fragen("WELCHER EINTRAG:", t => {
    const m = t.match(/^(t?)\s*(\d+)$/i), i = m && m[2] - 1, text = m && m[1];
    const x = !m ? null : text ? r.texte[i] && { zeile: r.texte[i][2], probe: r.texte[i][1] } : r.personen[i] && { zeile: r.zeilen[i], probe: feld(r.personen[i], "Name") };
    if (!x) return zeile("DIESEN EINTRAG GIBT ES NICHT: " + t.toUpperCase());
    server("webMappe", [sitzung, "WEG", r.mappe, x], a => { if (klappt(a)) mappeOeffnen(r.mappe); });
  });
}
function mappeBericht(r) {
  const teile = [];
  r.personen.forEach((s, i) => teile.push("  " + (i + 1) + ". " + titel(s).toUpperCase(), angaben(s, [], "  "),
    ...(einheitName(feld(s, "Diensteinheit-Nr.")) ? ["  " + fuellen("EINHEIT (SCHLÜSSEL)", 26, 22) + einheitGanz(feld(s, "Diensteinheit-Nr."))] : []),
    ...(m => [...m.zeilen, ...(m.rest.length ? ["  NOTIZEN:", ...notizZeilen(m.rest)] : [])])(mitStationen(s, lebensweg(s), r.notizen[i])), strich("─")));
  blatt([strich("═"), "  B E R I C H T   –   " + r.mappe.toUpperCase(), strich("═"),
    "  PERSONEN: " + r.personen.length + ", TEXTE UND FUNDSTELLEN: " + r.texte.length, strich("─"), ...teile,
    ...(r.texte.length ? ["  TEXTE UND FUNDSTELLEN", ...notizZeilen(r.texte), strich("─")] : []),
    "  Namensgleichheit ist kein Identitätsnachweis. Eine Registrierung als IM belegt keine tatsächliche Zusammenarbeit.",
    "  ERSTELLT VON: " + benutzer + "   " + new Date().toLocaleString("de-DE"), strich("═")]);
  wieWeiter([["DRUCKEN", "DRUCKEN"], ["ZURÜCK ZUR MAPPE", () => mappeOeffnen(r.mappe)]]);
}
function hilfe() {
  linie();
  [["MENÜ", "Übersicht aller Themen zum Auswählen"],
    ["ENTER", "eine Bildschirmseite weiter (auch: WEITER)"],
    ["ZURÜCK", "vorige Seite (auch: Z oder ESC)"],
    ["PERSON SUCHEN <NAME>", "in allen Listen suchen: Hauptamtliche, IM, Verfolgte, Partei und Staat; z. B. PERSON SUCHEN MEIER, HANS"],
    ["NAME SUCHEN <NAME> <JAHR>", "eingrenzen, auch mit 12.03.1950"],
    ["PERSON SUCHEN IM <NAME>", "im Blatt IM suchen, auch nach Deckname, Dienststelle oder Führungsoffizier (auch: IM SUCHEN)"],
    ["VERFOLGTE", "Verfolgte und Opfer aus veröffentlichten Listen (auch: VERFOLGTE <NAME>)"],
    ["STAAT", "Personen aus Parteien, Volkskammer, Staatsapparat und Opposition (auch: STAAT <NAME>)"],
    ["EINGRENZEN", "Treffer nach Stadt oder Jahrgang eingrenzen (zurück: EINGRENZEN AUFHEBEN)"],
    ["EINGRENZEN HALLE 1950-1960", "beides in einem Schritt, auch einzeln möglich"],
    ["FILTER", "alle Orte und Altersgruppen der Suche mit Trefferzahlen (aufheben: FILTER AUS)"],
    ["ORT HALLE", "wie FILTER, gleich mit Ort (ALTER 35-45: Alter im Jahr 1989)"],
    ["MERKMALE", "Suche ohne Namen: Stadt, Jahrgang, Einheit, Geschlecht, Vorname"],
    ["NAMENSLISTE", "viele Namen auf einmal prüfen"],
    ["ABGLEICH", "Abgleich der Mitarbeiterliste mit dem Blatt IM"],
    ["UMFELD <NAME>", "Mitarbeiter derselben Einheit, Namensgleiche, Gleichaltrige; nach einer Auskunft genügt UMFELD"],
    ["ORTSPROFIL <STADT>", "Zahlen zu allen Mitarbeitern aus einer Stadt"],
    ["AUFFÄLLIG", "ungewöhnliche Vergütung und Widersprüche in der Liste"],
    ["VERKNÜPFUNGEN", "alle Funde miteinander und mit der Liste kombiniert: gemeinsame Stationen, Arbeiten, Ämter, Widersprüche; mit <NUMMER> zu einer Person"],
    ["FUNDE <WORT>", "Leitungsposten, Abschluss- und Doktorarbeiten, Nennungen in Fachbänden, Lebensläufe und Sterbedaten aus veröffentlichten Quellen, unbestätigt"],
    ["QUELLEN", "Verzeichnis der ausgewerteten Bände des Bundesarchivs"],
    ["LEBENSDATEN <NUMMER>", "Sterbedatum, Beruf oder Wohnort ergänzen, Recherche nach Traueranzeigen"],
    ["GESCHICHTE <EINHEIT>", "Entstehung, Personalbestand und Leitung einer Einheit, z. B. HA VI"],
    ["LAUFBAHN <NUMMER>", "Dienstbeginn und Dienstgrad aus dem Betrag errechnen, mögliche Studienjahre"],
    ["ARCHIVE <NUMMER>", "Recherche in Archivportal, Digitaler Bibliothek und Bundesarchiv"],
    ["MAPPEN", "Personen und Fundstellen zu einem Thema zusammenstellen, Bericht drucken"],
    ["ABLEGEN <NUMMER>", "Person in eine Mappe legen (öffnen: MAPPE <NAME>)"],
    ["AUSKUNFT <NUMMER>", "Auskunft zu einem Treffer, z. B. AUSKUNFT 2"],
    ["AKTE <NUMMER>", "Person und Einheit auf einem Blatt"],
    ["DRUCKEN <NUMMER>", "Auskunft drucken (ohne Nummer: die letzte)"],
    ["WEBSUCHE <NUMMER>", "Recherche mit Claude oder Startpage (ohne Nummer: letzte Auskunft). Zusatzwörter möglich: WEBSUCHE 2 BERLIN"],
    ["ORGANISATION", "Aufbau des MfS mit Zahlen"],
    ["ORGANISATION <NUMMER>", "Angaben zu einer Diensteinheit, Schritt für Schritt (J/N)"],
    ["EINHEITEN", "Grafik aller Diensteinheiten"],
    ["EINHEIT <NUMMER>", "Grafik einer Einheit, z. B. EINHEIT 97 01 00"],
    ["MITGLIEDER <NUMMER>", "Namen einer Einheit, z. B. MITGLIEDER 97 01 00"],
    ["MITGLIEDER <NUMMER> M 1950", "nur Namen mit M und Jahrgang 1950 (beides oder eines davon)"],
    ["VERGLEICH <NR.> <NR.>", "zwei Treffer gegenüberstellen, z. B. VERGLEICH 2 5"],
    ["MERKEN <NUMMER>", "Person auf die Merkliste setzen (streichen: VERGESSEN)"],
    ["MERKLISTE", "alle gemerkten Personen"],
    ["NOTIZEN", "alle Personen mit Notiz"],
    ["ANZAHL PERSONEN", "Gesamtzahl aller erfassten Personen"],
    ["LISTE", "Herkunft der Mitarbeiterliste: wie sie 1990/91 öffentlich wurde"],
    ["LÜCKEN", "Was in der Mitarbeiterliste fehlt: Einheiten und Leiter"],
    ["MEHRFACH", "Personen, die in mehreren Listen stehen"],
    ["FÜHRUNG <BEZIRK>", "SED, Rat und MfS an der Spitze eines Bezirkes"],
    ["NETZ <NAME>", "Beziehungsnetz einer Person als Bild, auch mit <NUMMER>"],
    ["KARTE <ORT>", "Bezirke und Kreise auf der Karte, mit Zahlen"],
    ["ZEITSTRAHL <ORT>", "Amtszeiten eines Bezirkes oder Kreises als Bild"],
    ["STICHTAG <JAHR>", "wer in einem Jahr was leitete und was geschah"],
    ["VERFOLGTE ORT <ORT>", "Verfolgte mit Bezug zu einem Ort"],
    ["VERFOLGTE TAG <DATUM>", "Urteile und Hinrichtungen eines Tages"],
    ["KOMMANDEURE <EINHEIT>", "Kommandeure der Grenztruppen und der Volksarmee in ihrer Folge"],
    ["VOLKSKAMMER <WORT>", "Mitglieder nach Wahlperiode, Fraktion, Name"],
    ["JUSTIZ", "Oberstes Gericht, Staatsanwälte und Gerichte der Bezirke"],
    ["VERFAHREN <JAHR>", "Verfolgte, die mutmaßlich gemeinsam vor Gericht standen (auch mit Datum)"],
    ["PROFIL <NUMMER>", "Alter, Frauenanteil und Vergütung einer Einheit im Vergleich, z. B. PROFIL 99 02"],
    ["STATISTIK", "Namen, Alter und Beträge im ganzen Bestand"],
    ["NOTIZ <NUMMER> <TEXT>", "eigene Notiz zur Person speichern (ohne Text: Notizen zeigen, ändern, löschen)"],
    ["PKZ <NUMMER>", "Personenkennzahl eines Treffers erklären und prüfen"],
    ["LEXIKON <WORT>", "Begriffe und Abkürzungen, z. B. LEXIKON OIBE"],
    ["BIOGRAFIE <NAME>", "Lebensläufe der MfS-Führung, z. B. BIOGRAFIE MIELKE"],
    ["KREIS <ORT>", "Kreisdienststelle und Bezirk, z. B. KREIS GOTHA"],
    ["CHRONIK <JAHR>", "Geschichte des MfS (ohne Jahr: alles)"],
    ["WEISUNGEN <JAHR|WORT>", "Titel früher Befehle, 1950 bis 1971"],
    ["FÄLLE <NAME>", "Entführungen, Übertritte, Spionage und Verfolgung, z. B. FÄLLE LINSE"],
    ["OBJEKTE <ORT>", "Dienstsitze, Haftanstalten, Schulen, Bunker, Ferienheime mit Anschrift und Leitern, z. B. OBJEKTE SUHL oder Name eines Leiters"],
    ["DANACH", "Was danach geschah: der weitere Lebensweg der Führung"],
    ["MEDIATHEK <WORT>", "Dokumente, Fotos, Filme und Tonaufnahmen beim Bundesarchiv suchen"],
    ["ANFANGSJAHRE <ORT|NAME>", "Die ersten Leiter in Ländern und Kreisen, 1950 bis 1951"],
    ["BESCHLÜSSE <JAHR|WORT>", "Was Politbüro und Regierung berieten"],
    ["AUFLÖSUNG <WORT>", "Wie das MfS 1989/90 aufgelöst wurde"],
    ["WESTAKTEN <JAHR|WORT>", "Das MfS in Akten von BND und anderen"],
    ["AUSLAND <LAND>", "Das MfS im Ausland, z. B. AUSLAND POLEN"],
    ["CIA", "Das MfS in freigegebenen Berichten der CIA"],
    ["PARTEI", "Die SED und das MfS: Kreisleitung im Ministerium, Kreisleitungen in den Kreisen, Parteisekretäre (auch: SED)"],
    ["HAFT <ORT>", "Haftanstalten des MfS, z. B. HAFT GERA"],
    ["DIENSTGRADE", "Ränge des MfS, früher und später"],
    ["AKTENEINSICHT", "Antrag auf Einsicht in Unterlagen des Staatssicherheitsdienstes"],
    ["FARBE", "Zwischen Grün und Gelb wechseln"],
    ["PFEIL HOCH", "letzten Befehl wiederholen"],
    ["GERÄT MERKEN", "künftig per Fingerabdruck anmelden (aufheben: GERÄT VERGESSEN)"],
    ["CLS", "Bildschirm löschen"],
    ["HILFE", "Diese Liste (auch: BEFEHLE, DIR, ?)"],
    ["ABMELDEN", "Sitzung beenden (auch: EXIT)"]
  ].forEach(([befehl, wirkung]) => {
    if (schmal()) { zeile(befehl); return zeile("  " + wirkung, "dim"); }
    const d = zeile(befehl.padEnd(28) + wirkung);
    d.style.paddingLeft = "28ch";
    d.style.textIndent = "-28ch";
  });
  linie();
}
function drucken(nr) {
  if (nr) {
    if (!treffer[nr - 1]) return zeile("KEIN TREFFER MIT DIESER NUMMER.");
    auskunft(Number(nr));
  }
  if (!schirm.querySelector(".druckbar")) return zeile("ZUERST EINE AUSKUNFT AUFRUFEN.");
  window.print();
}
// Jeder Befehl: Muster und Aktion. Ohne Befehl tut der Computer nichts.
const befehle = [
  [/^(?:person|name)\s+suchen\s+im(?:\s+(.+))?$/i, m => imSuchen(m[1])],
  [/^(?:gesamt)?(?:an)?zahl(?:\s+(?:der\s+|aller\s+)?personen)?$/i, anzahl],
  [/^(?:mehrfach|in mehreren listen)(?:\s+(.+))?$/i, m => mehrfach(m[1])],
  [/^(?:verfolgte|opfer)\s+ort\s+(.+)$/i, m => verfolgteOrt(m[1])],
  [/^(?:verfolgte|opfer)\s+tag\s+(\d\d\.\d\d\.\d{4})$/i, m => verfolgteTag(m[1])],
  [/^verfahren(?:\s+(.+))?$/i, m => verfahren(m[1])],
  [/^kommandeure?(?:\s+(.+))?$/i, m => kommandeure(m[1])],
  [/^(?:volkskammer|abgeordnete)(?:\s+(.+))?$/i, m => volkskammer(m[1])],
  [/^justiz(?:\s+(.+))?$/i, m => justiz(m[1])],
  [/^weisung(?:en)?(?:\s+(.+))?$/i, m => weisungen(m[1])],
  [/^profile?(?:\s+(.+))?$/i, m => profil(m[1])],
  [/^(?:beziehungs)?netz(?:\s+(?:von\s+)?(.+))?$/i, m => netz(m[1])],
  [/^(?:land)?karte(?:\s+(.+))?$/i, m => karte(m[1])],
  [/^zeitstrahl(?:\s+(.+))?$/i, m => zeitstrahl(m[1])],
  [/^stichtag(?:\s+(.+))?$/i, m => stichtag(m[1])],
  [/^(?:führung|fuehrung)(?:\s+(.+))?$/i, m => fuehrung(m[1])],
  [/^(?:verfolgte|opfer)(?:\s+(.+))?$/i, m => verfolgte(m[1])],
  [/^(?:partei und staat|staat)(?:\s+(.+))?$/i, m => staat(m[1])],
  [/^im(?:\s+suchen)?(?:\s+(.+))?$/i, m => imSuchen(m[1])],
  [/^(?:person|name)\s+suchen(?:\s+(.+))?$/i, m => suchen(m[1])],
  [/^(?:eingrenzen|eingrenzung|filter)\s+(?:aus|aufheben)$/i, () => (gefunden() ? enger() : eingrenzen())],
  [/^(?:merkmale|suchen?\s+ohne\s+namen?)$/i, merkmaleSuche],
  [/^namenslisten?$/i, namenslistePruefen],
  [/^abgleich(?:en)?$/i, abgleichen],
  [/^umfeld(?:\s+(?:von\s+)?(.+))?$/i, m => umfeld(m[1])],
  [/^ortsprofil(?:\s+(.+))?$/i, m => ortsprofil(m[1])],
  [/^auff(?:ä|ae)llig(?:e|es|keiten)?(?:\s+(.{2,20}))?$/i, m => auffaellig(m[1])],
  [/^archive?(?:\s+(\d+))?$/i, m => archive(m[1])],
  [/^verkn(?:ü|ue)pfung(?:en)?(?:\s+(\d+))?$/i, m => (m[1] ? verknuepftMit(Number(m[1])) : verknuepfungen())],
  [/^verkn(?:ü|ue)pfung(?:en)?\s+(\S+)$/i, m => verknuepfungen(m[1])],
  [/^sterbedaten$/i, () => merkliste("FUNDE", "gestorben")],
  [/^funde(?:\s+(.{2,50}))?$/i, m => merkliste("FUNDE", m[1])],
  [/^quellen$/i, quellen],
  [/^lebensdaten(?:\s+(\d+))?$/i, m => lebensdaten(m[1])],
  [/^(?:geschichte|werdegang)(?:\s+(.+))?$/i, m => geschichte(/^alle$/i.test(m[1] || "") ? "?" : m[1])],
  [/^laufbahn(?:\s+(\d+))?$/i, m => laufbahn(m[1])],
  [/^(?:mappen|mappe)$/i, () => mappen()],
  [/^mappe\s+(.+)$/i, m => mappe(m[1])],
  [/^ablegen(?:\s+(\d+))?$/i, m => ablegen(m[1])],
  [/^filter$/i, filtern],
  [/^ort(?:\s+(.+))?$/i, m => nachOrt(m[1])],
  [/^alter(?:\s+(\d{2,4})(?:\s*(?:-|bis)\s*(\d{2,4}))?)?$/i, m => nachAlter(m[1], m[2])],
  [/^eingrenzen(?:\s+(.+))?$/i, m => eingrenzen(m[1])],
  [/^stadt(?:\s+(.+))?$/i, m => nachStadt(m[1])],
  [/^jahrgang(?:\s+(.+))?$/i, m => nachJahrgang(m[1])],
  [/^merken(?:\s+(\d+))?$/i, m => merkenPerson(m[1], true)],
  [/^vergessen(?:\s+(\d+))?$/i, m => merkenPerson(m[1], false)],
  [/^merkliste$/i, () => merkliste("MERKLISTE")],
  [/^(?:alle\s+)?notizen$/i, () => merkliste("NOTIZEN")],
  [/^vergleich(?:en)?(?:\s+(\d+)\s*(?:und|mit|,)?\s+(\d+))?$/i, m => vergleich(Number(m[1]), Number(m[2]))],
  [/^statistik$/i, statistik],
  [/^dienstgrade?$/i, dienstgrade],
  [/^ger(?:ä|ae)t\s+merken$/i, geraetMerken],
  [/^ger(?:ä|ae)t\s+vergessen$/i, geraetVergessen],
  [/^auskunft(?:\s+(\d+))?$/i, m => auskunft(Number(m[1] || letzte))],
  [/^drucken(?:\s+(\d+))?$/i, m => drucken(m[1])],
  [/^web-?suche(?:\s+zu)?(?:\s+auskunft)?(?:\s+(\d+))?(?:\s+(.+))?$/i, m => websuche(m[1], m[2])],
  [/^akte(?:\s+(\d+))?$/i, m => akte(m[1])],
  [/^(?:organisation|organigramm)$/i, organigramm],
  [/^(?:organisation|organigramm)\s+([\d ]+)$/i, m => dossier(m[1])],
  [/^diens\S*(?:heit|eit)\s+([\d ]+)$/i, m => dossier(m[1])],
  [/^einheiten$/i, () => einheit("")],
  [/^einheit\s+([\d ]+)$/i, m => einheit(m[1])],
  [/^mitglieder\s+([\d ]+?)((?:\s+(?:19\d\d|[a-zäöüß-]+))*)$/i, m => mitglieder(m[1], m[2].trim())],
  [/^notiz(?:en)?(?:\s+(\d+))?(?:\s+([\s\S]+))?$/i, m => notiz(m[1], m[2])],
  [/^pkz\s+([\d ]+)$/i, m => pkz(m[1])],
  [/^pkz$/i, () => pkz("")],
  [/^lexikon(?:\s+(.+))?$/i, m => lexikon(m[1])],
  [/^(?:biografie|biographie)n?(?:\s+(.+))?$/i, m => biografie(m[1])],
  [/^kreise?(?:\s+(.+))?$/i, m => kreis(m[1])],
  [/^chronik(?:\s+(\d{4}))?$/i, m => chronik(m[1])],
  [/^f(?:ä|ae)lle?(?:\s+(.+))?$/i, m => faelle(m[1])],
  [/^(?:haft|gef(?:ä|ae)ngniss?e?|haftanstalt(?:en)?)(?:\s+(.+))?$/i, m => haft(m[1])],
  [/^(?:objekte?)(?:\s+(.+))?$/i, m => objekte(m[1])],
  [/^grenzschleusen?$/i, () => objekte("grenzschleusen")],
  [/^(bunker|ferienheime?)(?:\s+(.+))?$/i, m => objekte(m[2] || m[1])],
  [/^(?:die\s+|herkunft(?:\s+der)?\s+)?(?:mitarbeiter|gehalts)?liste(?:\s+(.+))?$/i, m => liste(m[1])],
  [/^(?:lücken?|luecken?|fehlende?(?:\s+namen)?|wer\s+fehlt)$/i, () => luecken()],
  [/^(?:was\s+)?danach(?:\s+geschah)?(?:\s+(.+))?$/i, m => danach(m[1])],
  [/^(?:anfangsjahre?|erste leiter|anfang)(?:\s+(.+))?$/i, m => anfangsjahre(m[1])],
  [/^cia(?:\s+(.+))?$/i, m => cia(m[1])],
  [/^ausland(?:\s+(.+))?$/i, m => ausland(m[1])],
  [/^beschl(?:ü|ue)sse?(?:\s+(.+))?$/i, m => beschluesse(m[1])],
  [/^aufl(?:ö|oe)sung(?:\s+(.+))?$/i, m => aufloesung(m[1])],
  [/^westakten?(?:\s+(.+))?$/i, m => westakten(m[1])],
  [/^(?:partei|sed|sed-kreisleitung(?:en)?|kreisleitung(?:en)?)(?:\s+(.+))?$/i, m => partei(m[1])],
  [/^mediathek(?:\s+(.+))?$/i, m => mediathek(m[1])],
  [/^akteneinsicht$/i, akteneinsicht],
  [/^(?:men(?:ü|ue|u)|m)$/i, menue],
  [/^(?:zur(?:ü|ue)ck|z)$/i, zurueck],
  [/^(?:weiter|w)$/i, blaettern],
  [/^farbe$/i, () => document.body.classList.toggle("gelb")],
  [/^cls$/i, () => { schirm.textContent = ""; }],
  [/^(?:hilfe|befehle|dir|help|\?)$/i, hilfe],
  [/^(?:abmelden|exit)$/i, () => abmelden("ABGEMELDET.")]
];
function ausfuehren(t) {
  for (const [muster, aktion] of befehle) {
    const m = t.match(muster);
    if (m) return aktion(m);
  }
  const besser = berichtigt(t);
  if (besser) {
    return frageJN("MEINTEN SIE  " + besser.toUpperCase(), () => ausfuehren(besser),
      () => zeile("GUT. 'HILFE' ZEIGT ALLE BEFEHLE."));
  }
  zeile("UNBEKANNTER BEFEHL. 'HILFE' ZEIGT ALLE BEFEHLE.");
}

const OHNE_SEITE = /^(?:farbe|cls|drucken|zur(?:ü|ue)ck|z|weiter|w|abmelden|exit)$/i;
function befehl(t) {
  if (verlauf[verlauf.length - 1] !== t) verlauf.push(t);
  stelle = verlauf.length;
  if (!OHNE_SEITE.test(t)) {
    neueSeite();
    anker = zeile("BEFEHL: " + t.toUpperCase(), "dim");
  }
  ausfuehren(t);
  leiste();
}
function antworten(ja) {
  if (!dialog || wartet) return;
  const d = dialog;
  dialog = null;
  frage("BEFEHL:");
  ankern(zeile(d.text + " (J/N)? " + (ja ? "J" : "N"), "dim"));
  ja ? d.ja() : d.nein();
  zumEnde();
}
$("ja").onclick = () => antworten(true);
$("nein").onclick = () => antworten(false);
$("zurueck").onclick = () => { if (!wartet) zurueck(); };
$("filter").onclick = () => { if (!wartet) befehl("EINGRENZEN"); };
$("menue").onclick = () => { if (!wartet) $("neu").hidden ? befehl("MENÜ") : location.reload(); }; // nach dem Neuladen steht ohnehin das Menü da
$("mehr").onclick = blaettern;
addEventListener("keydown", e => { if (e.key === "Escape" && sitzung && !wartet && seiten.length) zurueck(); });

// Bei Tippfehlern im ersten Wort nachfragen (vertauschte, fehlende, falsche Buchstaben).
const WOERTER = ["organisation", "verfolgte", "staat", "führung", "stichtag", "zeitstrahl", "kommandeure", "justiz", "volkskammer", "weisungen", "karte", "netz", "verfahren", "profil", "anzahl", "diensteinheit", "einheiten", "einheit", "auskunft", "mitglieder",
  "drucken", "name", "person", "websuche", "web-suche", "hilfe", "befehle", "akte", "farbe", "abmelden",
  "notiz", "notizen", "pkz", "lexikon", "biografie", "biographie", "kreis", "kreise", "chronik", "fälle", "objekte", "bunker", "ferienheime", "grenzschleusen", "danach", "partei", "anfangsjahre", "ausland", "westakten", "beschlüsse", "auflösung", "liste", "lücken", "mediathek", "sed", "kreisleitung", "haft", "gefängnisse", "haftanstalten", "akteneinsicht",
  "menü", "zurück", "weiter", "merken", "vergessen", "merkliste", "vergleich", "statistik", "mehrfach", "dienstgrade", "gerät", "eingrenzen", "jahrgang", "stadt", "filter", "alter",
  "merkmale", "namensliste", "abgleich", "umfeld", "ortsprofil", "auffällig", "verknüpfungen", "archive", "laufbahn", "geschichte", "quellen", "lebensdaten", "funde", "sterbedaten", "mappe", "mappen", "ablegen"];
function abstand(a, b) {
  const d = [];
  for (let i = 0; i <= a.length; i++) {
    d[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      if (!i) { d[i][j] = j; continue; }
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
function berichtigt(t) {
  const m = t.match(/^(\S+)(.*)$/);
  if (!m) return "";
  const wort = m[1].toLowerCase();
  if (wort.length < 4 || WOERTER.includes(wort)) return "";
  const nah = WOERTER.map(w => [abstand(wort, w), w]).sort((x, y) => x[0] - y[0])[0];
  return nah[0] <= (nah[1].length >= 7 ? 2 : 1) ? nah[1] + m[2] : "";
}

// Spiegel und Cursor dem Eingabefeld nachführen (Passwort als Sternchen).
let gezeigt = "";
function zeigeCursor() {
  const roh = eingabe.value;
  const text = eingabe.type === "password" ? "*".repeat(roh.length) : roh;
  const ort = eingabe.selectionStart === null ? text.length : eingabe.selectionStart;
  const stand = ort + ":" + text;
  if (stand === gezeigt) return;
  gezeigt = stand;
  $("vor").textContent = text.slice(0, ort);
  $("cursor").textContent = text.charAt(ort) || " ";
  $("nach").textContent = text.slice(ort + 1);
  const spiegel = $("spiegel");
  spiegel.scrollLeft = Math.max(0, $("cursor").offsetLeft + $("cursor").offsetWidth - spiegel.clientWidth);
}
setInterval(zeigeCursor, 40);

// Pfeil hoch/runter blättert durch die letzten Befehle (nie Name oder Passwort der Anmeldung).
let verlauf = [], stelle = 0;
eingabe.addEventListener("keydown", e => {
  if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || !sitzung) return;
  e.preventDefault();
  stelle = Math.max(0, Math.min(verlauf.length, stelle + (e.key === "ArrowUp" ? -1 : 1)));
  eingabe.value = verlauf[stelle] || "";
});

$("eingabezeile").addEventListener("submit", e => {
  e.preventDefault();
  if (wartet) return;
  const roh = eingabe.value, t = roh.trim();
  eingabe.value = "";
  if (sitzung && erwartet) {
    const e = erwartet;
    erwartet = null;
    frage("BEFEHL:");
    if (!t && !e.leerErlaubt) return zeile("ABGEBROCHEN.");
    if (handy) eingabe.blur();
    ankern(zeile(e.text + " " + t.toUpperCase(), "dim"));
    return e.dann(t);
  }
  if (sitzung && handy) eingabe.blur();
  if (sitzung && !t) return blaettern();
  // Alles außer J und N gilt als neuer Befehl; die Frage wartet dann auf der vorigen Seite.
  if (dialog && /^(?:j|ja|n|nein)$/i.test(t)) return antworten(/^j/i.test(t));
  if (!t) return !sitzung && !vorgang && !benutzer ? fingerAnmelden() : undefined;
  if (!sitzung && vorgang) {
    if (/^abbruch$/i.test(t)) return abmelden("ANMELDUNG ABGEBROCHEN.");
    const code = t.replace(/\s/g, "");
    if (!/^\d{6}$/.test(code)) return zeile("BITTE DIE 6 ZIFFERN AUS DER MAIL EINGEBEN.  ZURÜCK MIT: ABBRUCH", "invers");
    return server("webCode", [vorgang, code], r => {
      if (r.gesperrt) return sperren(r.gesperrt);
      if (!r.ok) {
        zeile(r.grund.toUpperCase(), "invers");
        return r.neu ? anmeldung() : undefined;
      }
      angemeldet(r);
    });
  }
  if (!sitzung) {
    if (!benutzer) {
      if (/^[12]$/.test(t) && auswahl[t - 1]) return auswahl[t - 1].click();
      benutzer = t;
      zeile("BENUTZERNAME: " + t, "dim");
      eingabe.type = "password";
      return frage("PASSWORT:");
    }
    return server("webAnmelden", [benutzer, roh, schluessel()], r => {
      if (r.gesperrt) return sperren(r.gesperrt);
      if (r.geraete) { anmeldung(); return aufruf("webStatus", [schluessel()]).then(x => geraetHinweis(x.anfrage), () => geraetHinweis()); }
      if (!r.ok) { zeile(r.grund.toUpperCase(), "invers"); return anmeldung(); }
      codeMerken(r.vorgang);
      zeile("PASSWORT RICHTIG. EIN CODE WURDE AN IHR POSTFACH GESENDET.");
      zeile("ER GILT 10 MINUTEN.", "dim");
      codeFrage(r.vorgang);
    });
  }
  if (/^\d{1,5}$/.test(t) && auswahl[t - 1]) return auswahl[t - 1].click();
  befehl(t);
});
addEventListener("click", e => { if (!String(getSelection()) && !e.target.closest("textarea") && !(handy && e.target.closest("button, a"))) fokus(); });

// Datenbestand vorab bereitlegen. Die wöchentliche Sicherung kopiert alles und bremst jede Suche: Sie wartet auf eine Minute Pause, höchstens fünf Minuten.
let zuletztBenutzt = 0, pflegeUhr = null;
function imHintergrund() {
  const beginn = zuletztBenutzt = Date.now(), fuer = sitzung;
  aufruf("webVorbereiten", [sitzung]).catch(() => {});
  clearInterval(pflegeUhr);
  pflegeUhr = setInterval(() => {
    if (sitzung !== fuer) return clearInterval(pflegeUhr);
    if (wartet || (Date.now() - zuletztBenutzt < 60000 && Date.now() - beginn < 300000)) return;
    clearInterval(pflegeUhr);
    aufruf("webPflege", [sitzung]).catch(() => {});
  }, 5000);
}
["keydown", "pointerdown"].forEach(art => addEventListener(art, () => { zuletztBenutzt = Date.now(); }));

// Begrüßung nach der Anmeldung, Buchstabe für Buchstabe.
function begruessen(name) {
  const stunde = new Date().getHours();
  const gruss = stunde < 5 || stunde >= 18 ? "GUTEN ABEND" : stunde < 11 ? "GUTEN MORGEN" : "GUTEN TAG";
  const zeilen = [gruss + (name ? ", " + name.toUpperCase() : "") + ".",
    "WILLKOMMEN BEI KC2027 - SYSTEM ARGUS.",
    "WAS WOLLEN SIE TUN?  'HILFE' ZEIGT ALLE BEFEHLE."];
  imHintergrund();
  wartet = true;
  $("eingabezeile").classList.add("wartet");
  let z = 0, i = 0, d = null;
  const weiter = () => {
    if (!d) { d = zeile(""); d.textContent = ""; }
    d.textContent = zeilen[z].slice(0, ++i);
    if (i >= zeilen[z].length) { z++; i = 0; d = null; }
    if (z < zeilen.length) return setTimeout(weiter, d ? 25 : 250);
    wartet = false;
    $("eingabezeile").classList.remove("wartet");
    anker = schirm.firstChild; // das Menü ist länger als ein Bildschirm: von oben lesen
    menue();
    fokus();
    geraetFragen();
  };
  weiter();
}

// Auf der eigenen Seite steht die Sperre nicht im HTML und wird im Hintergrund erfragt.
if (!(window.google && google.script)) {
  zeile("STAND 02.01.27, 13:46", "dim");
  aufruf("webStatus", [schluessel()]).then(r => { if (r.gesperrt && !sitzung) sperren(r.gesperrt); else if (r.geraete && !sitzung && !geraet()) geraetHinweis(r.anfrage); }, () => {});
}

// Liegt eine neue Fassung bereit? Vor der Anmeldung lädt sie sich selbst, danach erscheint ein Knopf; die Sitzung bleibt dabei bestehen.
const fassung = text => (text.match(/app\.js\?v=(\w+)/) || [])[1];
function fassungPruefen() {
  const hier = [...document.scripts].map(x => fassung(x.src)).find(Boolean);
  if (!hier) return;
  fetch(location.pathname, { cache: "reload", credentials: "omit" }).then(r => (r.ok ? r.text() : "")).then(text => {
    const neu = fassung(text);
    if (!neu || neu === hier) return;
    $("neu").hidden = false;
    let schon = "";
    try { schon = sessionStorage.getItem("argus_fassung"); sessionStorage.setItem("argus_fassung", neu); } catch (e) { return; }
    if (schon !== neu && !sitzung && !vorgang && !benutzer && !wartet && !eingabe.value) location.reload();
  }).catch(() => {});
}
$("neu").onclick = () => location.reload();
document.addEventListener("visibilitychange", () => { if (!document.hidden) fassungPruefen(); });
fassungPruefen();
setInterval(fassungPruefen, 300000);

// Startmeldung
["KC2027 - SYSTEM ARGUS", "BEREIT."].forEach((t, i) => zeile(t, i ? "" : "invers"));

if (gemerkt()) {
  server("webSitzung", [gemerkt()], r => {
    if (!r.ok) { merken(""); anmeldung(); return fingerAnmelden(); }
    sitzung = gemerkt();
    benutzer = r.name;
    frage("BEFEHL:");
    $("status").textContent = "ANGEMELDET: " + benutzer.toUpperCase();
    uhrStarten(r.rest);
    zeile("SITZUNG FORTGESETZT, " + benutzer.toUpperCase() + ".");
    imHintergrund();
    menue();
  });
} else if (codeGemerkt() && sperreBis <= Date.now()) {
  $("status").textContent = "NICHT ANGEMELDET";
  zeile("BITTE DEN CODE AUS DER MAIL EINGEBEN.  ZURÜCK MIT: ABBRUCH");
  codeFrage(codeGemerkt());
} else {
  anmeldung();
  fingerAnmelden();
}
