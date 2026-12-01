/**
 * Renders the privacy notice (privacy.html / datenschutz.html) from publisher.config.mjs.
 * Plain static pages in the game's look; no scripts, no external requests.
 *
 * Keep the wording in step with what the game really does (src/game/core/save.ts, pwaInstall.ts,
 * src/pwa/sw.js): progress in localStorage, an install flag in sessionStorage, the offline cache,
 * no network requests, no cookies, no analytics. Change `privacyDate` in the config when it changes.
 */

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const FILE = { en: 'privacy.html', de: 'datenschutz.html' };

function fmtDate(iso, lang) {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return esc(iso);
  return d.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function content(pub, lang) {
  const p = pub.publisher;
  const h = pub.hosting ?? {};
  const mail = `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>`;
  const site = `<a href="${esc(pub.website)}/">${esc(pub.website.replace(/^https?:\/\//, ''))}</a>`;
  const controller = `<p class="addr">${[esc(p.name), ...p.address.map(esc)].join('<br>')}<br>${lang === 'de' ? 'E-Mail' : 'Email'}: ${mail}</p>`;
  const host = h.name
    ? `${esc(h.name)}${h.address ? `, ${esc(h.address)}` : ''}${h.privacyUrl ? ` (<a href="${esc(h.privacyUrl)}">${lang === 'de' ? 'Datenschutzerklärung' : 'privacy policy'}</a>)` : ''}`
    : '';

  if (lang === 'de') {
    return `
<h2>Kurz gesagt</h2>
<p><strong>Faith Invaders erhebt keine personenbezogenen Daten.</strong> Es gibt keine Konten, keine Werbung, keine Analyse- oder Tracking-Werkzeuge und keine Cookies, und das Spiel sendet nichts über dein Spiel irgendwohin. Dein Spielstand bleibt auf deinem Gerät.</p>

<h2>Verantwortlich</h2>
${controller}

<h2>Was auf deinem Gerät gespeichert wird</h2>
<p>Damit du später weiterspielen kannst, speichert das Spiel deinen Fortschritt und deine Einstellungen auf deinem Gerät: Rekord, beste Welle, Talente, gekaufte Verbesserungen und Waffen, die Einstellungen für Sound, Musik und Vibration und ob du die Einführung schon gesehen hast. Diese Daten verlassen dein Gerät nicht und werden nicht an uns übertragen.</p>
<ul>
  <li><strong>Im Browser oder als installierte Web-App</strong> im lokalen Speicher des Browsers (localStorage). Damit das Spiel offline läuft, legt ein Service Worker außerdem eine Kopie der Spieldateien im Browser ab. Beim Installationsaufruf (<code>?install=1</code>) merkt sich der Sitzungsspeicher (sessionStorage) diesen Wunsch bis zum Schließen des Tabs.</li>
  <li><strong>In einer App</strong> im Speicher dieser App auf deinem Gerät.</li>
</ul>
<p>Diese Speicherung ist unbedingt erforderlich, um dir das gewünschte Spiel bereitzustellen (§ 25 Abs. 2 Nr. 2 TDDDG), deshalb ist keine Einwilligung nötig. Du kannst die Daten jederzeit löschen: mit „Fortschritt zurücksetzen“ auf dem Startbildschirm, indem du die Websitedaten in deinem Browser löschst, oder indem du die App deinstallierst.</p>

<h2>Beim Besuch der Website</h2>
<p>Wenn du ${site} aufrufst, verbindet sich dein Browser mit dem Server unseres Hosting-Anbieters. Der Server protokolliert dabei automatisch technische Zugriffsdaten in Logdateien: IP-Adresse, Datum und Uhrzeit, die abgerufene Datei, den HTTP-Status, die übertragene Datenmenge, die zuvor besuchte Seite (Referrer) sowie Browser und Betriebssystem (User-Agent).</p>
<p>Das ist technisch notwendig, um die Website auszuliefern und sie sicher und stabil zu betreiben. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (unser berechtigtes Interesse an einer sicheren, funktionierenden Website). Wir führen diese Daten nicht mit anderen Daten zusammen und nutzen sie nicht, um dich zu identifizieren. Die Logdateien werden nur für begrenzte Zeit aufbewahrt und danach gelöscht.</p>
${host ? `<p>Hosting: ${host}. Der Anbieter verarbeitet diese Daten in unserem Auftrag (Art. 28 DSGVO).</p>` : ''}
<p>Wenn Faith Invaders in einer App läuft, wird das Spiel vollständig offline aus der App geladen; dabei wird keine Website aufgerufen.</p>

<h2>App Store und Google Play</h2>
<p>Wenn du das Spiel aus dem App Store oder von Google Play lädst, verarbeiten Apple bzw. Google dabei Daten (zum Beispiel zu deinem Konto und zum Download) nach ihren eigenen Datenschutzbestimmungen. Von ihnen erhalten wir höchstens zusammengefasste Statistiken (etwa Downloadzahlen) und, falls du der Weitergabe an Entwickler zugestimmt hast, Absturzberichte. Daraus können wir dich nicht identifizieren.</p>

<h2>In anderen Apps</h2>
<p>Faith Invaders kann Teil einer anderen App sein. Das Spiel verhält sich dort genauso: Es erhebt nichts und speichert den Spielstand nur auf dem Gerät. Es meldet der App Spielereignisse (zum Beispiel eine geschaffte Welle oder den Endstand), damit die App darauf reagieren kann. Für das, was diese App selbst tut, gilt zusätzlich deren Datenschutzerklärung.</p>

<h2>Kinder und Jugendliche</h2>
<p>Faith Invaders richtet sich an Spielerinnen und Spieler ab 16 Jahren. Da das Spiel von niemandem personenbezogene Daten erhebt, erhebt es auch keine von Kindern oder Jugendlichen, und es ist keine Einwilligung der Eltern nötig.</p>

<h2>Deine Rechte</h2>
<p>Nach der DSGVO hast du das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch (Art. 21). Da wir außer den kurzlebigen Server-Logs keine Daten über dich haben, gibt es meist nichts herauszugeben, aber frag gern nach: ${mail}. Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO), zum Beispiel bei der Behörde deines Wohnorts.</p>

<h2>Änderungen</h2>
<p>Wenn sich ändert, wie das Spiel mit Daten umgeht, passen wir diese Erklärung an. Das Datum oben zeigt den aktuellen Stand.</p>`;
  }

  return `
<h2>In short</h2>
<p><strong>Faith Invaders collects no personal data.</strong> There are no accounts, no ads, no analytics or tracking tools and no cookies, and the game never sends anything about your play anywhere. Your progress stays on your device.</p>

<h2>Who is responsible</h2>
${controller}

<h2>What is stored on your device</h2>
<p>So you can continue later, the game saves your progress and settings on your device: high score, best wave, Talents, purchased upgrades and weapons, your sound, music and vibration settings, and whether you have seen the introduction. This data never leaves your device and is not sent to us.</p>
<ul>
  <li><strong>In the browser or the installed web app</strong> in the browser's local storage (localStorage). To work offline, a service worker also keeps a copy of the game's files in the browser. When you open the install link (<code>?install=1</code>), session storage (sessionStorage) remembers that request until you close the tab.</li>
  <li><strong>In an app</strong> in that app's storage on your device.</li>
</ul>
<p>This storage is strictly necessary to provide the game you asked for (Section 25(2) no. 2 of the German TDDDG), so no consent is required. You can delete it at any time: with "Reset progress" on the title screen, by clearing the site data in your browser, or by uninstalling the app.</p>

<h2>Visiting the website</h2>
<p>When you open ${site}, your browser connects to our hosting provider's server. The server automatically records technical access data in log files: IP address, date and time, the requested file, the HTTP status, the amount of data transferred, the referring page and your browser and operating system (user agent).</p>
<p>This is technically necessary to deliver the website and to run it securely and reliably. The legal basis is Art. 6(1)(f) GDPR (our legitimate interest in a secure, working website). We don't combine this data with other data or use it to identify you. The log files are kept only for a limited time and then deleted.</p>
${host ? `<p>Hosting: ${host}. The provider processes this data on our behalf (Art. 28 GDPR).</p>` : ''}
<p>When Faith Invaders runs inside an app, the game loads entirely offline from the app; no website is contacted.</p>

<h2>App Store and Google Play</h2>
<p>If you download the game from the App Store or Google Play, Apple or Google process data (for example about your account and the download) under their own privacy policies. From them we receive at most aggregated statistics (such as download numbers) and, if you agreed to share them with developers, crash reports. These don't identify you to us.</p>

<h2>Inside other apps</h2>
<p>Faith Invaders can be part of another app. The game behaves the same there: it collects nothing and keeps your progress on the device only. It reports game events to that app (for example a cleared wave or the final score) so the app can respond. That app's own privacy policy also applies to what the app itself does.</p>

<h2>Children and young people</h2>
<p>Faith Invaders is aimed at players aged 16 and over. Because the game collects no personal data from anyone, it collects none from children or young people either, and no parental consent is needed.</p>

<h2>Your rights</h2>
<p>Under the GDPR you have the right of access (Art. 15), rectification (Art. 16), erasure (Art. 17), restriction of processing (Art. 18), data portability (Art. 20) and to object (Art. 21). As we hold no data about you apart from the short-lived server logs, there is usually nothing to hand over, but feel free to ask: ${mail}. You can also lodge a complaint with a data protection supervisory authority (Art. 77 GDPR), for example the one where you live.</p>

<h2>Changes</h2>
<p>If the way the game handles data changes, we'll update this notice. The date at the top shows the current version.</p>`;
}

/** @returns {{ file: string, html: string }} */
export function renderPrivacy(pub, lang, { fontFaceCss = '' } = {}) {
  const other = lang === 'de' ? 'en' : 'de';
  const t =
    lang === 'de'
      ? { title: 'Datenschutzerklärung', updated: 'Stand', back: 'Zurück zum Spiel', other: 'English version' }
      : { title: 'Privacy Notice', updated: 'Last updated', back: 'Back to the game', other: 'Deutsche Fassung' };
  const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${t.title} · Faith Invaders</title>
<meta name="robots" content="noindex">
<meta name="theme-color" content="#0b0a1f">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="alternate" hreflang="${other}" href="${FILE[other]}">
<style>
${fontFaceCss}
:root {
  --bg: #0b0a1f;
  --card: rgba(30, 26, 64, 0.72);
  --text: #ece6f5;
  --muted: rgba(236, 230, 245, 0.68);
  --gold: #f3cf7a;
  --line: rgba(243, 207, 122, 0.28);
  color-scheme: dark;
}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  min-height: 100vh;
  background: radial-gradient(1200px 600px at 20% -10%, #2a1c55 0%, transparent 60%), radial-gradient(900px 500px at 100% 0%, #13224a 0%, transparent 55%), var(--bg);
  color: var(--text);
  font: 16px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}
main {
  max-width: 720px;
  margin: 0 auto;
  padding: max(28px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(40px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
}
nav { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; font-size: 14px; }
a { color: var(--gold); text-underline-offset: 3px; }
a:hover { color: #fff0c4; }
.brand { font-family: Cinzel, Georgia, serif; font-weight: 700; letter-spacing: 0.06em; color: var(--gold); margin: 28px 0 4px; font-size: 15px; text-transform: uppercase; }
h1 { font-family: Cinzel, Georgia, serif; font-weight: 700; font-size: clamp(28px, 6vw, 40px); line-height: 1.15; margin: 0 0 6px; color: #fff3d6; }
.updated { color: var(--muted); font-size: 14px; margin: 0 0 24px; }
section { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: 8px 22px 14px; }
h2 { font-family: Cinzel, Georgia, serif; font-size: 18px; letter-spacing: 0.02em; color: var(--gold); margin: 22px 0 6px; }
p, li { color: var(--text); }
ul { padding-left: 20px; }
li { margin: 6px 0; }
code { white-space: nowrap; font-size: 0.92em; background: rgba(255, 255, 255, 0.08); padding: 1px 5px; border-radius: 5px; }
.addr { line-height: 1.55; }
footer { text-align: center; color: var(--muted); font-size: 13px; margin-top: 28px; }
</style>
</head>
<body>
<main>
<nav><a href="./">← ${t.back}</a><a href="${FILE[other]}" hreflang="${other}" lang="${other}">${t.other}</a></nav>
<p class="brand">Faith Invaders</p>
<h1>${t.title}</h1>
<p class="updated">${t.updated}: ${fmtDate(pub.privacyDate, lang)}</p>
<section>${content(pub, lang)}
</section>
<footer>${esc(pub.copyright)}</footer>
</main>
</body>
</html>
`;
  return { file: FILE[lang], html };
}
