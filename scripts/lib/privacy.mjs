/**
 * Renders the privacy notice (privacy.html / datenschutz.html) from publisher.config.mjs.
 * Plain static pages in the game's look; no scripts, no external requests.
 *
 * Keep the wording in step with what the game really does (src/game/core/save.ts, pwaInstall.ts,
 * leaderboard.ts, src/pwa/sw.js, server/api/scores.php): progress in localStorage, an install flag
 * in sessionStorage, the offline cache, the online highscore list (only when the player opens it or
 * submits a score), no cookies, no analytics. Change `privacyDate` in the config when it changes.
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
  // the online highscore list (publisher.config.mjs `leaderboard`); without it the notice says less
  const lb = !!pub.leaderboard?.url;
  const host = h.name
    ? `${esc(h.name)}${h.address ? `, ${esc(h.address)}` : ''}${h.privacyUrl ? ` (<a href="${esc(h.privacyUrl)}">${lang === 'de' ? 'Datenschutzerklärung' : 'privacy policy'}</a>)` : ''}`
    : '';

  if (lang === 'de') {
    return `
<h2>Kurz gesagt</h2>
${
  lb
    ? `<p><strong>Faith Invaders erhebt keine personenbezogenen Daten, außer du trägst dich selbst in die Online-Bestenliste ein oder legst eine Spieler-ID für die Sicherung an.</strong> Es gibt keine Anmeldung mit E-Mail oder Passwort, keine Werbung, keine Analyse- oder Tracking-Werkzeuge und keine Cookies. Dein Spielstand bleibt auf deinem Gerät, solange du keine Sicherung einrichtest. Mit unserem Server verbindet sich das Spiel nur, wenn du die Bestenliste öffnest, deinen Punktestand einträgst oder deinen Fortschritt sicherst bzw. wiederherstellst.</p>`
    : `<p><strong>Faith Invaders erhebt keine personenbezogenen Daten.</strong> Es gibt keine Konten, keine Werbung, keine Analyse- oder Tracking-Werkzeuge und keine Cookies, und das Spiel sendet nichts über dein Spiel irgendwohin. Dein Spielstand bleibt auf deinem Gerät.</p>`
}

<h2>Verantwortlich</h2>
${controller}

<h2>Was auf deinem Gerät gespeichert wird</h2>
<p>Damit du später weiterspielen kannst, speichert das Spiel deinen Fortschritt und deine Einstellungen auf deinem Gerät: Rekord, beste Welle, Talente, gekaufte Verbesserungen und Waffen, die Einstellungen für Sound, Musik und Vibration und ob du die Einführung schon gesehen hast${
  lb ? ', außerdem den Namen, den du für die Bestenliste eingegeben hast, und deine Spieler-ID mit Wiederherstellungscode (siehe unten)' : ''
}. Diese Daten verlassen dein Gerät nicht${lb ? ', außer beim Eintragen in die Bestenliste und bei der Sicherung, wenn du sie einrichtest' : ' und werden nicht an uns übertragen'}.</p>
<ul>
  <li><strong>Im Browser oder als installierte Web-App</strong> im lokalen Speicher des Browsers (localStorage). Damit das Spiel offline läuft, legt ein Service Worker außerdem eine Kopie der Spieldateien im Browser ab. Beim Installationsaufruf (<code>?install=1</code>) merkt sich der Sitzungsspeicher (sessionStorage) diesen Wunsch bis zum Schließen des Tabs.</li>
  <li><strong>In einer App</strong> im Speicher dieser App auf deinem Gerät.</li>
</ul>
<p>Diese Speicherung ist unbedingt erforderlich, um dir das gewünschte Spiel bereitzustellen (§ 25 Abs. 2 Nr. 2 TDDDG), deshalb ist keine Einwilligung nötig. Du kannst die Daten jederzeit löschen: mit „Fortschritt zurücksetzen“ auf dem Startbildschirm, indem du die Websitedaten in deinem Browser löschst, oder indem du die App deinstallierst.</p>

<h2>Beim Besuch der Website</h2>
<p>Wenn du ${site} aufrufst, verbindet sich dein Browser mit dem Server unseres Hosting-Anbieters. Der Server protokolliert dabei automatisch technische Zugriffsdaten in Logdateien: IP-Adresse, Datum und Uhrzeit, die abgerufene Datei, den HTTP-Status, die übertragene Datenmenge, die zuvor besuchte Seite (Referrer) sowie Browser und Betriebssystem (User-Agent).</p>
<p>Das ist technisch notwendig, um die Website auszuliefern und sie sicher und stabil zu betreiben. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (unser berechtigtes Interesse an einer sicheren, funktionierenden Website). Wir führen diese Daten nicht mit anderen Daten zusammen und nutzen sie nicht, um dich zu identifizieren. Die Logdateien werden nur für begrenzte Zeit aufbewahrt und danach gelöscht.</p>
${host ? `<p>Hosting: ${host}. Der Anbieter verarbeitet diese Daten in unserem Auftrag (Art. 28 DSGVO).</p>` : ''}
<p>Wenn Faith Invaders in einer App läuft, wird das Spiel vollständig offline aus der App geladen; dabei wird keine Website aufgerufen${lb ? ' (nur die Bestenliste und, mit einer Spieler-ID, die Sicherung verbinden sich mit unserem Server)' : ''}.</p>
${
  lb
    ? `
<h2>Online-Bestenliste</h2>
<p>Die Bestenliste hat drei Bereiche: Normal, Arcade und Hardcore. Öffnest du sie, lädt das Spiel sie von unserem Server. Dabei sendet es nur, welchen Bereich du sehen willst, und deine Spieler-ID (falls du eine hast), damit dein eigener Eintrag hervorgehoben wird.</p>
<p>Eingetragen wirst du nur, wenn du am Spielende einen Namen eingibst und auf „Eintragen“ tippst. Dann sendet das Spiel:</p>
<ul>
  <li>den Namen, den du eingegeben hast (wähle ruhig einen Spitznamen statt deines echten Namens),</li>
  <li>deinen Punktestand, die erreichte Welle und den Bereich (Normal, Arcade oder Hardcore),</li>
  <li>deine Spieler-ID und deinen Wiederherstellungscode. Beide sind Zufallscodes, die das Spiel beim ersten Eintragen (oder wenn du eine Spieler-ID anlegst) auf deinem Gerät erzeugt: Die ID kennzeichnet deinen Eintrag, der Code zeigt, dass er dir gehört. Sie verraten nichts über dich oder dein Gerät; den Code speichern wir nur als Einweg-Prüfwert.</li>
</ul>
<p><strong>Name, Punktestand und Welle sind öffentlich</strong>: Jeder, der die Bestenliste öffnet, sieht sie. Wir speichern pro Bereich deinen besten Punktestand mit dem zuletzt gesendeten Namen in einer Datenbank auf dem Server unseres Hosting-Anbieters (siehe oben). Eine E-Mail-Adresse, ein Passwort oder eine Gerätekennung brauchen und erheben wir nicht.</p>
<p>Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), die du mit dem Eintragen gibst. Du kannst sie jederzeit widerrufen: „Meinen Eintrag löschen“ in der Bestenliste entfernt deine Einträge aus allen Bereichen sofort. Hast du das Spiel inzwischen gelöscht, schreib uns (${mail}) mit Name und Punktestand des Eintrags. „Fortschritt zurücksetzen“ behält Spieler-ID und Code, damit du deinen Eintrag weiterhin selbst löschen kannst. Ansonsten bleibt ein Eintrag gespeichert, solange es die Bestenliste gibt. Anstößige Namen entfernen wir.</p>
<h2>Spieler-ID und Sicherung</h2>
<p>Unter „Spieler-ID &amp; Sicherung“ auf dem Startbildschirm kannst du eine Spieler-ID mit Wiederherstellungscode anlegen. Dann sichert das Spiel deinen Fortschritt auf unserem Server: Talente, Bank, Verbesserungen, Waffen, Rekorde, den laufenden Lauf und ähnliche Spieldaten. Deine Einstellungen (Sound, Vibration, …) gehören nicht dazu, und nichts über dich oder dein Gerät. Gesichert wird von selbst am Spielende, beim Zurückkehren zum Startbildschirm und beim Verlassen der App, und nur, wenn sich etwas geändert hat. Du kannst das automatische Sichern ausschalten.</p>
<p>Mit Spieler-ID und Wiederherstellungscode holst du den Fortschritt auf jedes Gerät zurück. Wir speichern die Sicherung zusammen mit der Spieler-ID und einem Einweg-Prüfwert des Codes, nie den Code selbst. Halte den Code geheim: Wer ihn kennt, kann den Fortschritt übernehmen.</p>
<p>Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO), die du mit dem Anlegen der Spieler-ID gibst. „Spieler-ID und Sicherung löschen“ entfernt Spieler-ID, Sicherung und deine Bestenlisten-Einträge sofort vom Server. Eine Sicherung, die zwei Jahre lang nicht mehr aktualisiert wurde, löschen wir.</p>
<h2 id="loeschen">Spieler-ID und Daten löschen</h2>
<p>Die Spieler-ID ist das einzige Konto, das es in Faith Invaders gibt. So löschst du sie mit allem, was dazu gespeichert ist:</p>
<ol>
  <li><strong>Im Spiel</strong>: Öffne auf dem Startbildschirm „Spieler-ID &amp; Sicherung“ und tippe auf „Spieler-ID und Sicherung löschen“. Das entfernt Spieler-ID, Sicherung und alle deine Bestenlisten-Einträge sofort von unserem Server.</li>
  <li><strong>Ohne das Spiel</strong> (zum Beispiel, wenn du es deinstalliert hast): Schreib uns an ${mail} mit deiner Spieler-ID oder dem Namen und Punktestand deines Bestenlisten-Eintrags. Wir löschen Spieler-ID, Sicherung und Einträge innerhalb eines Monats und geben dir Bescheid.</li>
</ol>
<p>Nur deine Bestenlisten-Einträge entfernst du mit „Meinen Eintrag löschen“ in der Bestenliste; Spieler-ID und Sicherung bleiben dann erhalten. Nach dem Löschen bleibt auf unserem Server nichts davon zurück. Der Spielstand auf deinem Gerät bleibt, bis du „Fortschritt zurücksetzen“ wählst oder das Spiel deinstallierst.</p>

<h2>Schutz vor Missbrauch</h2>
<p>Gegen Missbrauch (massenhaft gefälschte Einträge, Durchprobieren von Codes) zählt der Server Eintragungen, Sicherungen und Wiederherstellungsversuche pro Absender: Er speichert dafür nicht deine IP-Adresse, sondern einen mit einem geheimen Schlüssel gebildeten Prüfwert daraus, zusammen mit der Uhrzeit, und löscht ihn nach einer Stunde. Rechtsgrundlage ist unser berechtigtes Interesse an einer fairen Bestenliste und sicheren Sicherungen (Art. 6 Abs. 1 lit. f DSGVO).</p>`
    : ''
}

<h2>App Store und Google Play</h2>
<p>Wenn du das Spiel aus dem App Store oder von Google Play lädst, verarbeiten Apple bzw. Google dabei Daten (zum Beispiel zu deinem Konto und zum Download) nach ihren eigenen Datenschutzbestimmungen. Von ihnen erhalten wir höchstens zusammengefasste Statistiken (etwa Downloadzahlen) und, falls du der Weitergabe an Entwickler zugestimmt hast, Absturzberichte. Daraus können wir dich nicht identifizieren.</p>

<h2>In anderen Apps</h2>
<p>Faith Invaders kann Teil einer anderen App sein. Das Spiel verhält sich dort genauso: Es speichert den Spielstand nur auf dem Gerät${lb ? ' und sendet nur dann etwas an unseren Server, wenn du die Bestenliste oder die Sicherung nutzt (die App kann beides abschalten)' : ' und erhebt nichts'}. Es meldet der App Spielereignisse (zum Beispiel eine geschaffte Welle oder den Endstand), damit die App darauf reagieren kann. Für das, was diese App selbst tut, gilt zusätzlich deren Datenschutzerklärung.</p>

<h2>Kinder und Jugendliche</h2>
${
  lb
    ? `<p>Faith Invaders richtet sich an Spielerinnen und Spieler ab 16 Jahren. Personenbezogene Daten erhebt das Spiel nur, wenn jemand sich selbst in die Bestenliste einträgt oder eine Spieler-ID anlegt. Wer jünger als 16 ist, sollte das nur mit Zustimmung der Eltern tun und einen Spitznamen wählen, der nichts über die eigene Person verrät.</p>`
    : `<p>Faith Invaders richtet sich an Spielerinnen und Spieler ab 16 Jahren. Da das Spiel von niemandem personenbezogene Daten erhebt, erhebt es auch keine von Kindern oder Jugendlichen, und es ist keine Einwilligung der Eltern nötig.</p>`
}

<h2>Deine Rechte</h2>
<p>Nach der DSGVO hast du das Recht auf Auskunft (Art. 15), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch (Art. 21). Da wir außer ${lb ? 'einem Bestenlisten-Eintrag oder einer Sicherung, die du selbst angelegt hast, und ' : ''}den kurzlebigen Server-Logs keine Daten über dich haben, gibt es meist nichts herauszugeben, aber frag gern nach: ${mail}. Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO), zum Beispiel bei der Behörde deines Wohnorts.</p>

<h2>Änderungen</h2>
<p>Wenn sich ändert, wie das Spiel mit Daten umgeht, passen wir diese Erklärung an. Das Datum oben zeigt den aktuellen Stand.</p>`;
  }

  return `
<h2>In short</h2>
${
  lb
    ? `<p><strong>Faith Invaders collects no personal data unless you enter yourself in the online highscore list or create a player ID for backups.</strong> There is no sign-up with an email or password, no ads, no analytics or tracking tools and no cookies. Your progress stays on your device unless you set up a backup. The game only connects to our server when you open the highscore list, enter your score, or back up or restore your progress.</p>`
    : `<p><strong>Faith Invaders collects no personal data.</strong> There are no accounts, no ads, no analytics or tracking tools and no cookies, and the game never sends anything about your play anywhere. Your progress stays on your device.</p>`
}

<h2>Who is responsible</h2>
${controller}

<h2>What is stored on your device</h2>
<p>So you can continue later, the game saves your progress and settings on your device: high score, best wave, Talents, purchased upgrades and weapons, your sound, music and vibration settings, and whether you have seen the introduction${
  lb ? ', as well as the name you entered for the highscore list and your player ID with its recovery code (see below)' : ''
}. This data never leaves your device${lb ? ' except when you enter the highscore list, and for backups if you set them up' : ' and is not sent to us'}.</p>
<ul>
  <li><strong>In the browser or the installed web app</strong> in the browser's local storage (localStorage). To work offline, a service worker also keeps a copy of the game's files in the browser. When you open the install link (<code>?install=1</code>), session storage (sessionStorage) remembers that request until you close the tab.</li>
  <li><strong>In an app</strong> in that app's storage on your device.</li>
</ul>
<p>This storage is strictly necessary to provide the game you asked for (Section 25(2) no. 2 of the German TDDDG), so no consent is required. You can delete it at any time: with "Reset progress" on the title screen, by clearing the site data in your browser, or by uninstalling the app.</p>

<h2>Visiting the website</h2>
<p>When you open ${site}, your browser connects to our hosting provider's server. The server automatically records technical access data in log files: IP address, date and time, the requested file, the HTTP status, the amount of data transferred, the referring page and your browser and operating system (user agent).</p>
<p>This is technically necessary to deliver the website and to run it securely and reliably. The legal basis is Art. 6(1)(f) GDPR (our legitimate interest in a secure, working website). We don't combine this data with other data or use it to identify you. The log files are kept only for a limited time and then deleted.</p>
${host ? `<p>Hosting: ${host}. The provider processes this data on our behalf (Art. 28 GDPR).</p>` : ''}
<p>When Faith Invaders runs inside an app, the game loads entirely offline from the app; no website is contacted${lb ? ' (only the highscore list and, with a player ID, the backup connect to our server)' : ''}.</p>
${
  lb
    ? `
<h2>Online highscore list</h2>
<p>The highscore list has three sections: Normal, Arcade and Hardcore. When you open it, the game loads it from our server, sending only which section you want to see and your player ID (if you have one) so your own entry can be highlighted.</p>
<p>You are only entered when you type a name at the end of a game and tap "Submit". The game then sends:</p>
<ul>
  <li>the name you typed (feel free to pick a nickname rather than your real name),</li>
  <li>your score, the wave you reached and the section (Normal, Arcade or Hardcore),</li>
  <li>your player ID and recovery code. Both are random codes the game creates on your device the first time you submit (or when you create a player ID): the ID marks your entry, the code shows it is yours. They reveal nothing about you or your device; we store the code only as a one-way check value.</li>
</ul>
<p><strong>Name, score and wave are public</strong>: anyone who opens the highscore list can see them. For each section we store your best score with the name you sent last, in a database on our hosting provider's server (see above). We don't need or collect an email address, a password or a device identifier.</p>
<p>The legal basis is your consent (Art. 6(1)(a) GDPR), which you give by submitting. You can withdraw it at any time: "Remove my entry" in the highscore list removes your entries from all sections at once. If you have deleted the game since, email us (${mail}) with the name and score of the entry. "Reset progress" keeps your player ID and code, so you can still remove your entry yourself. Otherwise an entry is kept for as long as the highscore list exists. We remove offensive names.</p>
<h2>Player ID and backup</h2>
<p>Under "Player ID &amp; backup" on the title screen you can create a player ID with a recovery code. The game then backs up your progress on our server: Talents, bank, upgrades, weapons, best scores, the run in progress and similar game data. Your settings (sound, vibration, …) are not included, and nothing about you or your device. Backups happen by themselves at the end of a game, when you return to the title screen and when you leave the app, and only when something changed. You can turn automatic backups off.</p>
<p>With the player ID and recovery code you can bring your progress back on any device. We store the backup with the player ID and a one-way check value of the code, never the code itself. Keep the code secret: anyone who knows it can take over the progress.</p>
<p>The legal basis is your consent (Art. 6(1)(a) GDPR), which you give by creating the player ID. "Delete player ID and backup" removes the player ID, the backup and your highscore entries from the server at once. A backup that hasn't been updated for two years is deleted.</p>
<h2 id="delete">Deleting your player ID and data</h2>
<p>The player ID is the only kind of account in Faith Invaders. To delete it with everything stored for it:</p>
<ol>
  <li><strong>In the game</strong>: on the title screen, open "Player ID &amp; backup" and tap "Delete player ID and backup". This removes the player ID, the backup and all your highscore entries from our server at once.</li>
  <li><strong>Without the game</strong> (for example after uninstalling it): email us at ${mail} with your player ID, or with the name and score of your highscore entry. We delete the player ID, the backup and the entries within one month and let you know.</li>
</ol>
<p>To remove only your highscore entries, tap "Remove my entry" in the highscore list; the player ID and backup stay. After deletion nothing of it is kept on our server. The progress on your device stays until you use "Reset progress" or uninstall the game.</p>

<h2>Preventing abuse</h2>
<p>To prevent abuse (floods of fake entries, guessing codes), the server counts submissions, backups and restore attempts per sender. It doesn't store your IP address for this, only a check value derived from it with a secret key, together with the time, and deletes it after one hour. The legal basis is our legitimate interest in a fair highscore list and safe backups (Art. 6(1)(f) GDPR).</p>`
    : ''
}

<h2>App Store and Google Play</h2>
<p>If you download the game from the App Store or Google Play, Apple or Google process data (for example about your account and the download) under their own privacy policies. From them we receive at most aggregated statistics (such as download numbers) and, if you agreed to share them with developers, crash reports. These don't identify you to us.</p>

<h2>Inside other apps</h2>
<p>Faith Invaders can be part of another app. The game behaves the same there: it keeps your progress on the device only${lb ? ' and sends nothing to our server unless you use the highscore list or the backup (the app can turn both off)' : ' and collects nothing'}. It reports game events to that app (for example a cleared wave or the final score) so the app can respond. That app's own privacy policy also applies to what the app itself does.</p>

<h2>Children and young people</h2>
${
  lb
    ? `<p>Faith Invaders is aimed at players aged 16 and over. The game only collects personal data when someone enters themselves in the highscore list or creates a player ID. Anyone under 16 should only do so with a parent's consent, and with a nickname that says nothing about who they are.</p>`
    : `<p>Faith Invaders is aimed at players aged 16 and over. Because the game collects no personal data from anyone, it collects none from children or young people either, and no parental consent is needed.</p>`
}

<h2>Your rights</h2>
<p>Under the GDPR you have the right of access (Art. 15), rectification (Art. 16), erasure (Art. 17), restriction of processing (Art. 18), data portability (Art. 20) and to object (Art. 21). As we hold no data about you apart from ${lb ? 'a highscore entry or backup you made yourself and ' : ''}the short-lived server logs, there is usually nothing to hand over, but feel free to ask: ${mail}. You can also lodge a complaint with a data protection supervisory authority (Art. 77 GDPR), for example the one where you live.</p>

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
ul, ol { padding-left: 20px; }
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
