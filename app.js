
"use strict";
if (window.top !== window.self) { document.body.textContent = "ARGUS läuft nicht in fremden Seiten."; throw new Error("Rahmen"); }

const $ = id => document.getElementById(id);
const schirm = $("schirm"), eingabe = $("eingabe");
let letzte = 0, sitzung = "", benutzer = "", treffer = [], kopf = [], wartet = false, nameErwartet = false, vorgang = "";

// Immer ganz ans Ende rollen: sofort, nach dem Umbruch und bei jeder Größenänderung.
// Gerollt wird nur so weit, bis die Eingabezeile über der Fußzeile steht. Passt alles auf den Schirm, bleibt es oben.
const runter = () => {
  const zeile = $("eingabezeile");
  const ende = wartet ? schirm.getBoundingClientRect().bottom : zeile.getBoundingClientRect().bottom;
  const platz = window.innerHeight - document.querySelector("footer").offsetHeight;
  window.scrollTo(0, Math.max(0, Math.ceil(window.scrollY + ende - platz)));
};
const zumEnde = () => { runter(); requestAnimationFrame(runter); setTimeout(runter, 150); };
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
  const n = text.match(/^(?:[^.]*\.{2,} | *(?:[-·] )?)/)[0].length;
  if (!n || text.includes("\n")) return;
  d.style.paddingLeft = n + "ch";
  d.style.textIndent = -n + "ch";
}
function blatt(zeilen) {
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
function server(funktion, args, weiter) {
  wartet = true;
  $("eingabezeile").classList.add("wartet");
  const text = funktion === "webSuche" || funktion === "webEinheit" || funktion === "webOrganigramm" || funktion === "webDossier" ? "SUCHE IM DATENBESTAND" : "SYSTEM ARBEITET";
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
    eingabe.focus({ preventScroll: true });
    zumEnde();
  };
  aufruf(funktion, args).then(r => { fertig(); weiter(r); }, () => {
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
  return fetch(API, { method: "POST", credentials: "omit", body: JSON.stringify({ f: funktion, a: args }) }).then(r => r.json());
}

/* ---------- Anmeldung ---------- */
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
  if (!rest) abmelden("15 MINUTEN SIND UM. BITTE NEU ANMELDEN.");
}
setInterval(zeigeUhr, 500);
function codeFrage(id) {
  vorgang = id;
  eingabe.type = "text";
  eingabe.inputMode = "numeric";
  frage("CODE:");
}
function anmeldung() {
  ende = 0;
  vorgang = "";
  codeMerken("");
  eingabe.inputMode = "text";
  $("uhr").textContent = "NUR FÜR BERECHTIGTE NUTZER";
  sitzung = ""; benutzer = ""; treffer = []; letzte = 0; nameErwartet = false;
  eingabe.type = "text";
  eingabe.style.textTransform = "none";
  $("status").textContent = "NICHT ANGEMELDET";
  eingabe.disabled = sperreBis > Date.now();
  frage(eingabe.disabled ? "GESPERRT" : "BENUTZERNAME:");
  if (eingabe.disabled) return zeigeUhr();
  eingabe.focus({ preventScroll: true });
}
function abmelden(meldung) {
  verlauf = []; stelle = 0; dialog = null; auswahl = [];
  if (sitzung) aufruf("webAbmelden", [sitzung]).catch(() => {});
  merken("");
  schirm.textContent = "";
  zeile(meldung, "invers");
  anmeldung();
}

/* ---------- Abfrage ---------- */
const feld = (satz, name) => satz[kopf.indexOf(name)] || "";
function titel(s) {
  const geb = feld(s, "Geburtsdatum");
  return [feld(s, "Name"), feld(s, "Vorname")].filter(Boolean).join(", ") + (geb ? "   * " + geb : "");
}
const angaben = (s, ohne, rand) => kopf
  .map((k, i) => s[i] && !ohne.includes(k) ? rand + fuellen(k.toUpperCase(), 26, 22) + s[i] : "")
  .filter(Boolean).join("\n");
function abfrage(name) {
  server("webSuche", [sitzung, name], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    kopf = r.kopf;
    treffer = [].concat(...r.gruppen);
    letzte = 0;
    linie();
    zeile("ABFRAGE: " + name.toUpperCase() + "   " + new Date().toLocaleString("de-DE"));
    if (r.lueckenhaft) {
      zeile('ACHTUNG: KEIN NAME IN DER MITARBEITERLISTE BEGINNT MIT "' + r.lueckenhaft + '".', "invers");
      zeile("Der Datenbestand ist an dieser Stelle vermutlich unvollständig.");
    }
    if (!treffer.length) {
      zeile("KEIN EINTRAG IM DATENBESTAND.", "invers");
      zeile("Das ist kein Nachweis, dass die Person nicht für das MfS tätig war.", "dim");
      return;
    }
    let nr = 0;
    ["EXAKTE NAMENSTREFFER", "TEILTREFFER", "ÄHNLICHE SCHREIBWEISEN"].forEach((ueberschrift, g) => {
      if (!r.gruppen[g].length) return;
      zeile(ueberschrift + " (" + r.gruppen[g].length + ")");
      r.gruppen[g].forEach(s => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "treffer";
        const i = ++nr;
        b.textContent = String(i).padStart(4) + "  " + titel(s);
        b.onclick = () => auskunft(i);
        schirm.appendChild(b);
      });
    });
    if (r.gesamt > treffer.length) zeile("... " + (r.gesamt - treffer.length) + " WEITERE. BITTE ANFRAGE EINGRENZEN.");
    zeile("EINZELHEITEN MIT:  AUSKUNFT <NUMMER>", "dim");
    zumEnde();
  });
}

const vermerken = (aktion, text) => aufruf("webVermerk", [sitzung, aktion, text])
  .then(r => { if (r.abgemeldet && sitzung) abmelden(r.grund.toUpperCase()); }, () => {});
function auskunft(nr) {
  const s = treffer[nr - 1];
  if (!s) return zeile("KEIN TREFFER MIT DIESER NUMMER.");
  vermerken("AUSKUNFT", titel(s));
  blatt([
    strich("═"),
    "  A U S K U N F T   –   TREFFER " + nr,
    strich("═"),
    angaben(s, [], "  "),
    ...(einheitName(feld(s, "Diensteinheit-Nr.")) ? ["  " + fuellen("EINHEIT LT. SCHLÜSSEL", 26, 22) + einheitName(feld(s, "Diensteinheit-Nr."))] : []),
    strich("─"),
    "  ABGEFRAGT VON: " + benutzer,
    "  STAND DER ABFRAGE: " + new Date().toLocaleString("de-DE"),
    "  HINWEIS: Namensgleichheit ist kein Identitätsnachweis. Bitte Geburtsdatum und weitere Angaben prüfen.",
    strich("═")
  ]);
  letzte = nr;
  netzLink(s, "");
  zumEnde();
}

/* ---------- Akte: Person und Diensteinheit auf einem Blatt ---------- */
function akte(n) {
  const nummer = n ? Number(n) : letzte;
  const s = treffer[nummer - 1];
  if (!s) return zeile(n ? "KEIN TREFFER MIT DIESER NUMMER." : "ZUERST EINE AUSKUNFT AUFRUFEN.");
  const nr = String(feld(s, "Diensteinheit-Nr.")).replace(/\D/g, "");
  const e = nr && EINTRAEGE.filter(x => nr.indexOf(x[0]) === 0).sort((a, b) => b[0].length - a[0].length)[0];
  server("webDossier", [sitzung, nr, e ? e[0] : "", titel(s)], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    const info = r.info;
    let teil = ["  Zu dieser Einheit liegen keine Angaben aus dem Handbuch vor."];
    if (info) teil = ["  DIENSTSITZ: " + info.sitz]
      .concat(info.aufgaben.length ? ["", "  AUFGABEN:"].concat(info.aufgaben.map(a => "  - " + a)) : [])
      .concat(info.leitung.length ? ["", "  LEITUNG:"].concat(info.leitung.map(l => "  " + l)) : [])
      .concat(info.personal ? ["", "  PERSONALBESTAND: " + info.personal] : [])
      .concat(["", "  Quelle: MfS-Handbuch 1989 (BStU / Bundesarchiv), S. " + info.seite]);
    blatt([
      strich("═"), "  A K T E   –   " + titel(s).toUpperCase(), strich("═"),
      "  ANGABEN ZUR PERSON", angaben(s, [], "  "),
      strich("─"),
      "  DIENSTEINHEIT " + (nr ? punkte(nr) + "  " + einheitName(nr) : "nicht angegeben"),
    ].concat(nr ? teil : [], [
      strich("─"),
      "  Die Angaben zur Diensteinheit beschreiben die Einheit, nicht die Tätigkeit dieser Person.",
      "  Namensgleichheit ist kein Identitätsnachweis.",
      "  ERSTELLT VON: " + benutzer + "   " + new Date().toLocaleString("de-DE"),
      strich("═")]));
    letzte = nummer;
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = "[ AKTE DRUCKEN ]";
    b.onclick = () => window.print();
    schirm.appendChild(b);
    zumEnde();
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
  ["BEZIRKSVERWALTUNGEN  (* = Zuordnung der Nummer vermutet)", [
    ["01", "BV", "Rostock"], ["02", "BV", "Schwerin"], ["03", "BV", "Neubrandenburg *"],
    ["04", "BV", "Potsdam *"], ["05", "BV", "Frankfurt/Oder"], ["06", "BV", "Cottbus"],
    ["07", "BV", "Magdeburg"], ["08", "BV", "Halle *"], ["09", "BV", "Erfurt *"],
    ["10", "BV", "Gera *"], ["11", "BV", "Suhl *"], ["12", "BV", "Dresden"],
    ["13", "BV", "Leipzig"], ["14", "BV", "Karl-Marx-Stadt"], ["15", "BV", "Berlin"]]]
];
// Weitere Schlüsselnummern der Leitung (volle sechs Ziffern)
const LEITUNG = { "949411": "Sekretariat StM Schwanitz", "949907": "StM Schwanitz", "979711": "Sekretariat StM Neiber",
  "979904": "StM Neiber", "989811": "Sekretariat StM Mittig", "989903": "StM Mittig", "999901": "Minister", "994100": "SED-Kreisleitung im MfS" };
const EINTRAEGE = [].concat(...GLIEDERUNG.map(g => g[1]));
function einheitName(nr) {
  const n = String(nr).replace(/\D/g, "");
  if (!n) return "";
  if (LEITUNG[n]) return LEITUNG[n];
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
        b.onclick = () => { if (wartet) return; zeile("BEFEHL: EINHEIT " + punkte(nr), "dim"); einheit(nr); };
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
    eingabe.focus({ preventScroll: true });
    dann();
    zumEnde();
  };
  naechste();
}
function dossier(eingegeben) {
  const nr = String(eingegeben).replace(/\D/g, "");
  if (nr.length < 2 || nr.length > 6) return zeile("BITTE SO:  DIENSTEINHEIT 97 01 00");
  const e = EINTRAEGE.filter(x => nr.indexOf(x[0]) === 0).sort((a, b) => b[0].length - a[0].length)[0];
  server("webDossier", [sitzung, nr, e ? e[0] : ""], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    const info = r.info, schritte = [];
    if (info && info.aufgaben.length) schritte.push(["AUFGABEN ANZEIGEN", "AUFGABEN",
      info.aufgaben.map(a => "  - " + a)]);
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
    const ende = () => { zeile("ENDE DER AUSKUNFT ZUR DIENSTEINHEIT."); frage("BEFEHL:"); };

    linie();
    const kopfzeilen = ["DIENSTEINHEIT " + punkte(r.nr) + "  " + einheitName(r.nr), ""];
    if (e && e[1] !== "BV" && e[0] !== r.nr.slice(0, e[0].length)) kopfzeilen.pop();
    if (info) kopfzeilen.push(fuellen("DIENSTSITZ", 24, 21) + info.sitz);
    kopfzeilen.push(fuellen("EINTRÄGE IM BESTAND", 24, 21) + r.gesamt);
    if (info) kopfzeilen.push(fuellen("QUELLE", 24, 21) + "MfS-Handbuch 1989, S. " + info.seite);
    else kopfzeilen.push("ZU DIESER NUMMER LIEGEN KEINE ANGABEN AUS DEM HANDBUCH VOR.");
    stueckweise(kopfzeilen, () => weiter(0));
  });
}

/* ---------- Grafik der Diensteinheiten ---------- */
const punkte = nr => nr.replace(/(\d\d)(?=\d)/g, "$1 ");
// Balkendiagramm aus Blockzeichen; mit "klick" wird jede Zeile anwählbar.
function balken(werte, gesamt, name, klick) {
  const max = Math.max(...werte.map(w => w[1]));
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
    zeile(r.nr ? ("DIENSTEINHEIT " + punkte(r.nr) + "  " + einheitName(r.nr)).trim() : "ALLE DIENSTEINHEITEN", "invers");
    if (!r.gesamt) return zeile("KEINE EINTRÄGE.");
    zeile("EINTRÄGE: " + r.gesamt.toLocaleString("de-DE") + (r.mittel ? "    BETRAG IM MITTEL (LAUT LISTE): " + r.mittel.toLocaleString("de-DE") : ""));
    if (r.gruppen.length) {
      zeile("");
      zeile("VERTEILUNG (ANKLICKEN ODER  EINHEIT <NUMMER>):");
      const oben = r.gruppen.slice(0, 20);
      balken(oben, r.gesamt, k => (punkte(k) + "  " + einheitName(k)).trim(), k => { zeile("BEFEHL: EINHEIT " + punkte(k), "dim"); einheit(k); });
      const rest = r.gruppen.slice(20);
      if (rest.length) zeile("  ... " + rest.length + " WEITERE MIT ZUSAMMEN " + rest.reduce((a, g) => a + g[1], 0) + " EINTRÄGEN");
    }
    zeile("");
    zeile("GESCHLECHT:");
    balken(r.geschlecht, r.gesamt, k => k);
    zeile("");
    zeile("GEBURTSJAHRZEHNT:");
    balken(r.jahrzehnte, r.gesamt, k => k);
    if (r.nr.length === 6 && !dann) zeile("NAMEN DIESER EINHEIT:  MITGLIEDER " + punkte(r.nr), "dim");
    if (dann) dann();
    zumEnde();
  });
}
function mitglieder(nr) {
  server("webEinheit", [sitzung, nr, true], r => {
    if (!r.ok) return r.abgemeldet ? abmelden(r.grund.toUpperCase()) : zeile(r.grund.toUpperCase());
    kopf = r.kopf;
    treffer = r.personen;
    letzte = 0;
    linie();
    zeile("DIENSTEINHEIT " + punkte(r.nr) + "  -  " + r.gesamt + " EINTRÄGE", "invers");
    treffer.forEach((s, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "treffer";
      b.textContent = String(i + 1).padStart(4) + "  " + titel(s);
      b.onclick = () => auskunft(i + 1);
      schirm.appendChild(b);
    });
    if (r.gesamt > treffer.length) zeile("... ANGEZEIGT WERDEN DIE ERSTEN " + treffer.length + ".");
    if (treffer.length) zeile("EINZELHEITEN MIT:  AUSKUNFT <NUMMER>", "dim");
    zumEnde();
  });
}

/* ---------- Web-Suche ---------- */
// An Startpage geht nur der Name (plus selbst eingegebene Wörter), nie PKZ oder Anschrift.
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
  a.textContent = "[ WEB-SUCHE BEI STARTPAGE" + (zusatz ? " + " + zusatz.toUpperCase() : "") + " ]";
  schirm.appendChild(a);
  return a;
}
// Die Frage geht an Claude (claude.ai, eigenes Abo). Übergeben werden nur Name und eigene Zusatzwörter.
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
  const s = treffer[(nr ? Number(nr) : letzte) - 1];
  if (!s) return zeile(nr ? "KEIN TREFFER MIT DIESER NUMMER." : "ZUERST EINE AUSKUNFT AUFRUFEN.");
  zusatz = zusatz || "";
  const name = [feld(s, "Vorname"), feld(s, "Name")].filter(Boolean).join(" ");
  vermerken("WEB-SUCHE", name + (zusatz ? " / " + zusatz : ""));
  const frageText = [
    'Was weißt du über "' + name + '"?' + (zusatz ? " Stichworte zur Eingrenzung: " + zusatz + "." : ""),
    "",
    "Suche gründlich im Netz und antworte auf Deutsch in genau diesem Aufbau:",
    "1. Zwei bis drei Sätze: welche Personen unter genau diesem Namen öffentlich auftreten und woraus du schließt,",
    "   dass die Fundstellen dieselbe Person meinen.",
    "2. Je Person eine Überschrift (Name, Wirkungsstätte) und darunter eine Liste nach Jahren:",
    "   \"Jahr: Angabe\" mit Link zur Quelle. Ohne Datum steht \"Undatiert\". Abgeleitete Jahre kennzeichnen.",
    "   Danach ein Satz: wozu du nichts gefunden hast und von wann der jüngste Beleg ist.",
    "3. \"Nicht verwechseln\": ähnlich heißende andere Personen.",
    "4. \"Nicht zuzuordnen\": Treffer, die keiner Person sicher gehören.",
    "5. \"Zur Quellenlage\": was du nur aus Auszügen kennst oder was aus eigener Darstellung stammt.",
    "",
    "Nenne keine Privatanschriften, Telefonnummern oder Familienangehörigen. Stelle keine Vermutungen an.",
    "Findest du nichts Verlässliches, sage genau das."
  ].join("\n");
  linie();
  zeile('FRAGE: WAS WEISST DU ÜBER "' + name.toUpperCase() + '"?' + (zusatz ? "  (" + zusatz.toUpperCase() + ")" : ""));
  const a = document.createElement("a");
  a.className = "netz";
  a.href = "https://claude.ai/new?q=" + encodeURIComponent(frageText);
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.textContent = "[ FRAGE AN CLAUDE STELLEN ]";
  alsFenster(a);
  auswahl = [a, alsFenster(netzLink(s, zusatz))];
  auswahl.forEach((link, i) => {
    const d = zeile("  " + (i + 1) + "  ");
    d.appendChild(link);
  });
  zeile("AUSWAHL: 1 ODER 2 EINGEBEN.", "dim");
  zumEnde();
}

/* ---------- Befehle und Eingabe ---------- */
function suchen(name) {
  if (name) return abfrage(name);
  nameErwartet = true;
  frage("NAME DER PERSON:");
}
function hilfe() {
  linie();
  [["PERSON SUCHEN <NAME>", "Person suchen, z. B. PERSON SUCHEN MEIER, HANS (auch: NAME SUCHEN)"],
    ["NAME SUCHEN <NAME> <JAHR>", "eingrenzen, auch mit 12.03.1950"],
    ["AUSKUNFT <NUMMER>", "Auskunft zu einem Treffer, z. B. AUSKUNFT 2"],
    ["AKTE <NUMMER>", "Person und Einheit auf einem Blatt"],
    ["DRUCKEN <NUMMER>", "Auskunft drucken (ohne Nummer: die letzte)"],
    ["WEBSUCHE <NUMMER>", "Claude oder Startpage fragen (ohne Nummer: letzte Auskunft). Zusatzwörter möglich: WEBSUCHE 2 BERLIN"],
    ["ORGANISATION", "Aufbau des MfS mit Zahlen"],
    ["ORGANISATION <NUMMER>", "Angaben zu einer Diensteinheit, Schritt für Schritt (J/N)"],
    ["EINHEITEN", "Grafik aller Diensteinheiten"],
    ["EINHEIT <NUMMER>", "Grafik einer Einheit, z. B. EINHEIT 97 01 00"],
    ["MITGLIEDER <NUMMER>", "Namen einer Einheit, z. B. MITGLIEDER 97 01 00"],
    ["FARBE", "Zwischen Grün und Gelb wechseln"],
    ["PFEIL HOCH", "letzten Befehl wiederholen"],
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
  [/^(?:person|name)\s+suchen(?:\s+(.+))?$/i, m => suchen(m[1])],
  [/^auskunft\s+(\d+)$/i, m => auskunft(Number(m[1]))],
  [/^drucken(?:\s+(\d+))?$/i, m => drucken(m[1])],
  [/^web-?suche(?:\s+zu)?(?:\s+auskunft)?(?:\s+(\d+))?(?:\s+(.+))?$/i, m => websuche(m[1], m[2])],
  [/^akte(?:\s+(\d+))?$/i, m => akte(m[1])],
  [/^(?:organisation|organigramm)$/i, organigramm],
  [/^(?:organisation|organigramm)\s+([\d ]+)$/i, m => dossier(m[1])],
  [/^diens\S*(?:heit|eit)\s+([\d ]+)$/i, m => dossier(m[1])],
  [/^einheiten$/i, () => einheit("")],
  [/^einheit\s+([\d ]+)$/i, m => einheit(m[1])],
  [/^mitglieder\s+([\d ]+)$/i, m => mitglieder(m[1])],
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

// Bei Tippfehlern im ersten Wort nachfragen (vertauschte, fehlende, falsche Buchstaben).
const WOERTER = ["organisation", "diensteinheit", "einheiten", "einheit", "auskunft", "mitglieder",
  "drucken", "name", "person", "websuche", "web-suche", "hilfe", "befehle", "akte", "farbe", "abmelden"];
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
  if (sitzung && nameErwartet) {
    nameErwartet = false;
    frage("BEFEHL:");
    zeile("NAME DER PERSON: " + t.toUpperCase(), "dim");
    if (!t) return;
    return abfrage(t);
  }
  if (dialog) {
    const d = dialog, a = t.toUpperCase();
    if (!a) return;
    dialog = null;
    frage("BEFEHL:");
    zeile(d.text + " (J/N)? " + a, "dim");
    if (a === "J" || a === "JA") return d.ja();
    if (a === "N" || a === "NEIN") return d.nein();
    // Alles andere beendet den Dialog und gilt als neuer Befehl.
  }
  if (!t) return;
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
      vorgang = "";
      codeMerken("");
      sitzung = r.sitzung;
      benutzer = r.name;
      merken(sitzung);
      uhrStarten(r.rest);
      eingabe.inputMode = "text";
      eingabe.style.textTransform = "";
      schirm.textContent = "";
      frage("BEFEHL:");
      $("status").textContent = "ANGEMELDET: " + benutzer.toUpperCase();
      begruessen(benutzer);
    });
  }
  if (!sitzung) {
    if (!benutzer) {
      benutzer = t;
      zeile("BENUTZERNAME: " + t, "dim");
      eingabe.type = "password";
      return frage("PASSWORT:");
    }
    return server("webAnmelden", [benutzer, roh], r => {
      if (r.gesperrt) return sperren(r.gesperrt);
      if (!r.ok) { zeile(r.grund.toUpperCase(), "invers"); return anmeldung(); }
      codeMerken(r.vorgang);
      zeile("PASSWORT RICHTIG. EIN CODE WURDE AN IHR POSTFACH GESENDET.");
      zeile("ER GILT 10 MINUTEN.", "dim");
      codeFrage(r.vorgang);
    });
  }
  zeile("BEFEHL: " + t.toUpperCase(), "dim");
  if (/^\d$/.test(t) && auswahl[t - 1]) return auswahl[t - 1].click();
  auswahl = [];
  if (verlauf[verlauf.length - 1] !== t) verlauf.push(t);
  stelle = verlauf.length;
  ausfuehren(t);
});
addEventListener("click", () => { if (!String(getSelection())) eingabe.focus({ preventScroll: true }); });

// Begrüßung nach der Anmeldung, Buchstabe für Buchstabe.
function begruessen(name) {
  const stunde = new Date().getHours();
  const gruss = stunde < 5 || stunde >= 18 ? "GUTEN ABEND" : stunde < 11 ? "GUTEN MORGEN" : "GUTEN TAG";
  const zeilen = [gruss + (name ? ", " + name.toUpperCase() : "") + ".",
    "WILLKOMMEN BEI KC2027 - SYSTEM ARGUS.",
    "WAS WOLLEN SIE TUN?  'HILFE' ZEIGT ALLE BEFEHLE."];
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
    eingabe.focus({ preventScroll: true });
    zumEnde();
  };
  weiter();
}

// Auf der eigenen Seite steht die Sperre nicht im HTML und wird im Hintergrund erfragt.
if (!(window.google && google.script)) {
  zeile("STAND 27.12.26, 19:41", "dim");
  aufruf("webStatus", []).then(r => { if (r.gesperrt && !sitzung) sperren(r.gesperrt); }, () => {});
}

// Startmeldung
["KC2027 - SYSTEM ARGUS", "NAMENSAUSKUNFT MfS", "BEREIT."].forEach((t, i) => zeile(t, i ? "" : "invers"));

if (gemerkt()) {
  server("webSitzung", [gemerkt()], r => {
    if (!r.ok) { merken(""); return anmeldung(); }
    sitzung = gemerkt();
    benutzer = r.name;
    frage("BEFEHL:");
    $("status").textContent = "ANGEMELDET: " + benutzer.toUpperCase();
    uhrStarten(r.rest);
    zeile("SITZUNG FORTGESETZT, " + benutzer.toUpperCase() + ".");
  });
} else if (codeGemerkt() && sperreBis <= Date.now()) {
  $("status").textContent = "NICHT ANGEMELDET";
  zeile("BITTE DEN CODE AUS DER MAIL EINGEBEN.  ZURÜCK MIT: ABBRUCH");
  codeFrage(codeGemerkt());
} else {
  anmeldung();
}
