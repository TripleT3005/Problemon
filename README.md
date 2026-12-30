# <img src="assets/icons/icon.svg" alt="" width="40" height="40" align="center"> Problemon for Zabbix

<!-- web:skip -->
[English](#english) · [Deutsch](#deutsch)
<!-- /web:skip -->

## English

Problemon is a browser extension for Chrome, Edge and Firefox that shows the current problems of your self-hosted [Zabbix](https://www.zabbix.com) 8.0 in the toolbar. The icon shows the number of problems in the colour of the most severe one, the popup lists them like the problem view of Zabbix, and new problems can show a desktop notification.

> **Work in progress:** Problemon is at an early stage of development. Features and settings may still change.

> Feedback and bug reports are welcome as [issues](../../issues). Zabbix is a registered trademark of Zabbix LLC. Problemon is not affiliated with or endorsed by Zabbix LLC.

<p>
  <img src="assets/screenshot-light.png" alt="Problemon popup in light mode with severity tiles and a list of nine problems of test hosts from different host groups" width="49%">
  <img src="assets/screenshot-dark.png" alt="Problemon popup in dark mode with severity tiles and a list of nine problems of test hosts from different host groups" width="49%">
</p>

### Features
- Number of problems on the icon, in the colour of the most severe problem; `?` until Problemon is set up and `!` if Zabbix cannot be reached
- Popup with tiles per severity (click to filter), a search and the problems with time, host, operational data, duration and acknowledgement status, sorted by time, severity or host
- Links to the event, to the problems of a host and to the problem view in Zabbix
- Acknowledge problems from the popup, with an optional message
- The same problems as the problem view of Zabbix 8.0: without problems of disabled hosts and triggers, without problems hidden by dependencies and, if you want, without suppressed problems and symptoms
- Filters for severities, acknowledgement status and host groups, including nested groups, and wildcard filters for hosts, problems and tags
- For new problems, as you choose: desktop notifications, a sound and the popup opening by itself, each from its own severity
- Severity names and colours from your Zabbix, light and dark mode in the colours of the Zabbix themes, English and German

### Installation
- **Chrome:** [Chrome Web Store](https://chromewebstore.google.com/detail/problemon-for-zabbix/edmdbedcnhkciedkadngpilijahmmbll)
- **Edge:** [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/problemon-for-zabbix/mbhhlgkpnbhpldkbcnddcochjjdjaleb)
- **Firefox:** [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/problemon/)

Requires Chrome or Edge 123 or later, or Firefox 140 or later.

Manual install from ZIP:
1. Download `problemon-<version>-chromium.zip` of the latest version from [Releases](../../releases) and extract it to a folder that stays in place, because the browser loads the extension from there
2. Open `chrome://extensions` (Edge: `edge://extensions`)
3. Enable "Developer mode"
4. Click "Load unpacked" and select the extracted folder

Firefox only keeps extensions that Mozilla has signed, so it gets Problemon from Firefox Add-ons. To try the ZIP for Firefox, `problemon-<version>-firefox.zip`, `about:debugging` → *This Firefox* → *Load Temporary Add-on* loads it until Firefox is closed. For computers without internet access, download the signed file (`.xpi`) from the [version list](https://addons.mozilla.org/firefox/addon/problemon/versions/) of Problemon on Firefox Add-ons and install it in `about:addons` with the gear menu → *Install Add-on From File*; such an installation does not update itself.

Versions 0.x are published as pre-releases. Changes are listed in the [changelog](CHANGELOG.md).

### Usage

After the installation the settings open. Enter the address you open Zabbix with, for example `https://zabbix.example.com` or `http://zabbix.example.com:8080/zabbix`, and an API token. You create the token in Zabbix under *User settings → API tokens*; the user of the token needs read access to the hosts whose problems you want to see, and to acknowledge problems in the popup a role that allows *Acknowledge problems* and, for a message, *Add problem comments*. When you click *Save and connect*, the browser asks for access to the address of your Zabbix server. Problemon only works with this permission.

Once connected, the settings show the connection in one line; *Change* opens the address and the token again. The other settings are divided into the tabs *Shown problems*, *New problems*, *Popup and icon* and *General* and are saved automatically:

| Setting | Meaning |
|---|---|
| Severities | Which severities are shown and counted |
| Acknowledgement status | Only unacknowledged (default), only acknowledged or all problems |
| Show suppressed problems | Also problems of hosts in maintenance |
| Show symptoms | Also problems that Zabbix marked as symptoms of a cause |
| Host groups | *Show* limits the problems to the marked groups, *Hide* always leaves groups out; nested groups follow their parent group, as in Zabbix |
| Hosts, problems and tags | One pattern per line, `*` for any text, upper and lower case do not matter; hosts by their visible name, tags as `name` or `name:value`. *Show only* needs a match in each filled field, *Hide* leaves out matching problems. The filters also apply to the number on the icon and to the notifications |
| New problems: from severity | From which severity new problems show a notification, open the popup or play the sound, set for each of them (default: *Warning*); a problem is new if it was not there at the last check, and a change of the filters starts anew |
| Desktop notification | Off until you switch it on; the browser then asks for permission. A click opens the event in Zabbix. *Send test notification* shows whether your system displays them |
| Open the popup | Off (default), with only the new problems (*Show all* shows the rest) or with all problems and the new ones highlighted; needs Chrome or Edge 127 or later, or Firefox 149 or later |
| Play a sound | Off (default), one of five built-in sounds or an own MP3 file of up to 1 MB, which stays in your browser profile; without a file the ding-dong plays. *Play* plays the chosen sound |
| Sort order | Newest first (default), oldest first, by severity or by host; with the same severity or host the newest problem comes first |
| Operational data | Behind the problem name (default), in a separate column or off |
| Severity tiles in the popup | Large (default), slim with only the numbers, or off; a click on a tile shows only its problems, so without the tiles this filter is gone too |
| Let new problems blink | On by default: new problems blink in the popup for as long as Zabbix lets them blink (*Administration → General → Trigger displaying options*, 2 minutes by default); if the system reduces motion, they are bold instead |
| Number on the icon | All or only unacknowledged problems, from a chosen severity (default: all) |
| Check every | 30 seconds to 15 minutes |
| Theme and language | Automatic follows the browser |

The operating system can still hold notifications back, for example with Do not disturb or with its notification settings for the browser, in companies also through a policy. Problemon cannot detect this; the test notification shows whether they get through. If a policy blocks the permission itself, Problemon works without notifications.

Click the icon to open the popup. A click on a severity tile shows only the problems of this severity, a click on a problem opens the event, a click on a host its problems in Zabbix. A click on *No* in the *Ack* column acknowledges the problem in Zabbix, optionally with a message.

### How it works

Problemon is a Manifest V3 extension without libraries. A background script (in Chrome and Edge a service worker) asks the [Zabbix API](https://www.zabbix.com/documentation/8.0/en/manual/api) at the chosen interval with the same parameters the problem view of Zabbix 8.0 uses (`problem.get` and `trigger.get`), keeps the result, at most the 500 newest problems, for the popup and updates the icon. The popup and the settings page only read this result; the popup asks for a new check when it opens. When you acknowledge a problem, the popup hands it to the background script, which sends it to Zabbix (`event.acknowledge`) and checks again. The built-in sounds are made in code with the Web Audio API and played as a WAV file, so that Problemon ships no sound files; Chrome and Edge play them in an offscreen document, because their service worker has no audio, Firefox in its background page.

The texts are in [`extension/lang`](extension/lang) as `key = text` files, so that anyone can translate them; see [LANGUAGES.md](LANGUAGES.md).

### Privacy

Problemon only connects to the Zabbix server you enter, and only after you have allowed the browser to access its address. It sends JSON-RPC requests to `api_jsonrpc.php` with your API token in the `Authorization` header and without cookies:

- `apiinfo.version` when you connect or open the settings, to show the version
- `settings.get` for the names and colours of the severities and the blink period
- `hostgroup.get` for the list of host groups and the group filter, `host.get` if you hide host groups
- `problem.get` and `trigger.get` for the problems, with their tags if you filter by tags; the filters for hosts, problems and tags work in the browser and are not sent
- `event.acknowledge` only when you acknowledge a problem in the popup, with the message you write

With an `https` address the requests are encrypted; with `http` the token travels through the network in plain text, which the settings point out below the address, so use `http` only in a network you trust. Problemon does not follow redirects, so that the token only goes to the address you entered.

The address, the token, the settings and an own sound file are stored in the local storage of the extension in your browser profile and are not synced. The problems are kept in the session storage of the browser until it is closed. There are no other network accesses, no telemetry and no update check; updates come through the browser's extension store.

Permissions: `storage` for the settings and the last result, `alarms` for the regular check, `notifications` for the desktop notifications, requested only when you switch them on, `offscreen` in Chrome and Edge for the hidden page that plays the sound, and access to the address of your Zabbix server, which the browser asks for when you connect and which Problemon gives back when you change the address.

When you install Problemon, Firefox shows that it transmits authentication information and personal communications: these are the API token and the optional message you write when you acknowledge a problem, and both only go to the Zabbix server you enter.

<!-- web:skip -->

### Building

You need [Node.js](https://nodejs.org) 22.18 or newer.

```sh
npm ci
npm run build     # compiles src to extension/scripts
npm test          # unit tests
npm run check     # format and lint with Biome
npm run package   # writes the add-on for Chrome and Edge and for Firefox to dist/
```

After the build, the folder `extension` loads unpacked in every browser. Its manifest names the background for Chrome and Edge and for Firefox, which Edge Add-ons refuses, so `npm run package` writes the packages of the release to `dist/chromium` and `dist/firefox`, each with only the entries of its browser.

`npm run watch` compiles on every change. The icons are rendered from [`assets/icons/icon.svg`](assets/icons/icon.svg) with [`render-icons.mjs`](https://github.com/TripleT3005/TripleT3005/blob/main/scripts/render-icons.mjs).

#### Test environment

[`tests/zabbix/compose.yaml`](tests/zabbix/compose.yaml) starts Zabbix 8.0 with PostgreSQL in Docker at `http://localhost:8090`. The seed script creates host groups, hosts and problems of every severity with tags, an API token for Problemon and a user for the web frontend; both are written to `tests/zabbix/output/`.

```sh
docker compose -f tests/zabbix/compose.yaml up -d --wait
node tests/zabbix/seed.mjs
```

If port 8090 is taken, or Windows has reserved it (`netsh interface ipv4 show excludedportrange protocol=tcp` lists the reserved ranges, which can change after a restart), set the environment variable `PROBLEMON_TEST_PORT` to a free port before these commands, for example `$env:PROBLEMON_TEST_PORT = "18090"` in PowerShell. Docker, the seed script and the tests then use this port; the test Zabbix is at `http://localhost:18090`.

The end-to-end tests load the extension into Chromium with [Playwright](https://playwright.dev) in a container, connect it to the test Zabbix and save screenshots to `tests/e2e/output/`:

```sh
docker compose -f tests/zabbix/compose.yaml --profile e2e run --rm e2e
```

Playwright cannot load extensions into Firefox, so shorter end-to-end tests check the main functions in Firefox with [Selenium WebDriver](https://www.selenium.dev). They drive Firefox in a container and install the extension as a temporary add-on; `FIREFOX_VERSION` picks the version, for example `140.0`:

```sh
docker compose -f tests/zabbix/compose.yaml --profile firefox up -d --wait
npm run test:e2e:firefox
```

The tests reach Firefox on port 4444. If it is taken or reserved, set `PROBLEMON_FIREFOX_PORT` to a free port before these commands, for example `$env:PROBLEMON_FIREFOX_PORT = "14444"` in PowerShell; Docker and the tests then use this port.

`docker compose -f tests/zabbix/compose.yaml --profile firefox down -v` removes the test environment again. The CI runs the same end-to-end tests on every pull request, in Firefox with the lowest version the manifest allows, the current ESR and the current release.

#### Releases

A release is created automatically when a new version in [`extension/manifest.json`](extension/manifest.json) reaches `main`. Each version needs a section with English and German notes in [CHANGELOG.md](CHANGELOG.md), which becomes the release notes; the release workflow checks it, also in its dry run in pull requests. The release has two ZIPs from `npm run package`: `problemon-<version>-chromium.zip` for Chrome and Edge and `problemon-<version>-firefox.zip` for Firefox, each with the content of the `extension` folder including the compiled scripts, but with the manifest of its browser, and the `LICENSE`. Each ZIP comes with a `.sha256` file, a VirusTotal scan link in the release notes and a build provenance attestation, which for example `gh attestation verify problemon-<version>-chromium.zip --repo TripleT3005/Problemon` checks.

<!-- /web:skip -->

### License

[MIT](LICENSE)

The extension contains no third-party code; TypeScript (build), Biome (formatting and lint), Playwright and Selenium WebDriver (end-to-end tests) are only used during development, and no package from `node_modules` is shipped.

Zabbix is a registered trademark of Zabbix LLC. Problemon is not affiliated with or endorsed by Zabbix LLC.

## Deutsch

Problemon ist eine Browser-Erweiterung für Chrome, Edge und Firefox, die die aktuellen Probleme deines selbst gehosteten [Zabbix](https://www.zabbix.com) 8.0 in der Symbolleiste anzeigt. Das Symbol zeigt die Zahl der Probleme in der Farbe des schwersten, das Popup listet sie wie die Problemansicht von Zabbix auf, und neue Probleme können eine Desktop-Benachrichtigung anzeigen.

> **In Entwicklung:** Problemon steht noch am Anfang. Funktionen und Einstellungen können sich noch ändern.

> Rückmeldungen und Fehlerberichte sind als [Issues](../../issues) willkommen. Zabbix ist eine eingetragene Marke der Zabbix LLC. Problemon steht in keiner Verbindung zur Zabbix LLC und wird von ihr nicht unterstützt.

<p>
  <img src="assets/screenshot-light.png" alt="Problemon-Popup im hellen Modus mit Kacheln je Schweregrad und einer Liste von neun Problemen von Testhosts aus verschiedenen Hostgruppen" width="49%">
  <img src="assets/screenshot-dark.png" alt="Problemon-Popup im dunklen Modus mit Kacheln je Schweregrad und einer Liste von neun Problemen von Testhosts aus verschiedenen Hostgruppen" width="49%">
</p>

### Funktionen
- Zahl der Probleme am Symbol, in der Farbe des schwersten Problems; `?`, solange Problemon nicht eingerichtet ist, und `!`, wenn Zabbix nicht erreichbar ist
- Popup mit Kacheln je Schweregrad (zum Filtern anklicken), einer Suche und den Problemen mit Zeit, Host, Betriebsdaten, Dauer und Bestätigungsstatus, sortiert nach Zeit, Schweregrad oder Host
- Links zum Ereignis, zu den Problemen eines Hosts und zur Problemansicht in Zabbix
- Probleme im Popup bestätigen, auf Wunsch mit Nachricht
- Dieselben Probleme wie in der Problemansicht von Zabbix 8.0: ohne Probleme deaktivierter Hosts und Trigger, ohne durch Abhängigkeiten verdeckte Probleme und auf Wunsch ohne unterdrückte Probleme und Symptome
- Filter für Schweregrade, Bestätigungsstatus und Hostgruppen, auch verschachtelte Gruppen, sowie Platzhalter-Filter für Hosts, Probleme und Tags
- Bei neuen Problemen, je nach Wahl: Desktop-Benachrichtigungen, ein Ton und das Popup, das sich von selbst öffnet, jeweils ab einem eigenen Schweregrad
- Namen und Farben der Schweregrade aus deinem Zabbix, heller und dunkler Modus in den Farben der Zabbix-Designs, Englisch und Deutsch

### Installation
- **Chrome:** [Chrome Web Store](https://chromewebstore.google.com/detail/problemon-for-zabbix/edmdbedcnhkciedkadngpilijahmmbll)
- **Edge:** [Edge-Add-ons](https://microsoftedge.microsoft.com/addons/detail/problemon-for-zabbix/mbhhlgkpnbhpldkbcnddcochjjdjaleb)
- **Firefox:** [Firefox-Add-ons](https://addons.mozilla.org/firefox/addon/problemon/)

Voraussetzung: Chrome oder Edge ab Version 123 oder Firefox ab Version 140.

Manuelle Installation aus der ZIP-Datei:
1. `problemon-<Version>-chromium.zip` der neuesten Version unter [Releases](../../releases) herunterladen und in einen Ordner entpacken, der bestehen bleibt, denn der Browser lädt die Erweiterung von dort
2. `chrome://extensions` öffnen (Edge: `edge://extensions`)
3. „Entwicklermodus“ aktivieren
4. „Entpackte Erweiterung laden“ und den entpackten Ordner auswählen

Firefox behält nur Erweiterungen, die Mozilla signiert hat, und bekommt Problemon deshalb über die Firefox-Add-ons. Zum Ausprobieren der ZIP-Datei für Firefox, `problemon-<Version>-firefox.zip`, lädt `about:debugging` → *Dieser Firefox* → *Temporäres Add-on laden* sie, bis Firefox geschlossen wird. Für Rechner ohne Internetzugang lädst du die signierte Datei (`.xpi`) aus der [Versionsliste](https://addons.mozilla.org/firefox/addon/problemon/versions/) von Problemon bei den Firefox-Add-ons herunter und installierst sie in `about:addons` über das Zahnradmenü → *Add-on aus Datei installieren*; eine solche Installation aktualisiert sich nicht von selbst.

Versionen 0.x erscheinen als Vorabversionen. Änderungen stehen im [Changelog](CHANGELOG.md).

### Bedienung

Nach der Installation öffnen sich die Einstellungen. Trag die Adresse ein, mit der du Zabbix öffnest, zum Beispiel `https://zabbix.example.com` oder `http://zabbix.example.com:8080/zabbix`, und ein API-Token. Das Token legst du in Zabbix unter *Benutzereinstellungen → API-Token* an; der Benutzer des Tokens braucht Lesezugriff auf die Hosts, deren Probleme du sehen willst, und zum Bestätigen im Popup eine Rolle, die Probleme bestätigen und, für eine Nachricht, kommentieren darf (*Acknowledge problems* und *Add problem comments*). Wenn du auf *Speichern und verbinden* klickst, fragt der Browser nach dem Zugriff auf die Adresse deines Zabbix-Servers. Ohne diese Berechtigung funktioniert Problemon nicht.

Steht die Verbindung, zeigen die Einstellungen sie in einer Zeile; *Ändern* öffnet Adresse und Token wieder. Die übrigen Einstellungen sind in die Reiter *Angezeigte Probleme*, *Neue Probleme*, *Popup und Symbol* und *Allgemein* gegliedert und werden automatisch gespeichert:

| Einstellung | Bedeutung |
|---|---|
| Schweregrade | Welche Schweregrade angezeigt und gezählt werden |
| Bestätigungsstatus | Nur unbestätigte (Standard), nur bestätigte oder alle Probleme |
| Unterdrückte Probleme zeigen | Auch Probleme von Hosts in Wartung |
| Symptome zeigen | Auch Probleme, die Zabbix als Symptom einer Ursache markiert hat |
| Hostgruppen | *Zeigen* beschränkt die Probleme auf die markierten Gruppen, *Ausblenden* lässt Gruppen immer weg; verschachtelte Gruppen folgen wie in Zabbix ihrer übergeordneten Gruppe |
| Hosts, Probleme und Tags | Ein Muster pro Zeile, `*` für beliebigen Text, Groß- und Kleinschreibung spielt keine Rolle; Hosts mit ihrem sichtbaren Namen, Tags als `Name` oder `Name:Wert`. *Nur zeigen* verlangt einen Treffer in jedem ausgefüllten Feld, *Ausblenden* lässt passende Probleme weg. Die Filter gelten auch für die Zahl am Symbol und die Benachrichtigungen |
| Neue Probleme: ab Schweregrad | Ab welchem Schweregrad neue Probleme eine Benachrichtigung zeigen, das Popup öffnen oder den Ton abspielen, für jedes einzeln (Standard: *Warnung*); ein Problem ist neu, wenn es bei der letzten Prüfung noch nicht da war, und nach einer Änderung der Filter beginnt die Zählung neu |
| Desktop-Benachrichtigung | Aus, bis du sie einschaltest; dann fragt der Browser nach der Berechtigung. Ein Klick öffnet das Ereignis in Zabbix. *Testbenachrichtigung senden* zeigt, ob dein System sie anzeigt |
| Popup öffnen | Aus (Standard), nur mit den neuen Problemen (*Alle zeigen* zeigt den Rest) oder mit allen Problemen und den neuen hervorgehoben; braucht Chrome oder Edge ab Version 127 oder Firefox ab Version 149 |
| Ton abspielen | Aus (Standard), einer von fünf eingebauten Tönen oder eine eigene MP3-Datei bis 1 MB, die in deinem Browserprofil bleibt; ohne Datei erklingt das Ding-dong. *Abspielen* spielt den gewählten Ton |
| Sortierung | Neueste zuerst (Standard), älteste zuerst, nach Schweregrad oder nach Host; bei gleichem Schweregrad oder Host steht das neueste Problem oben |
| Betriebsdaten | Hinter dem Problemnamen (Standard), in eigener Spalte oder aus |
| Schweregrad-Kacheln im Popup | Groß (Standard), schmal nur mit den Zahlen oder aus; ein Klick auf eine Kachel zeigt nur ihre Probleme, ohne die Kacheln fällt also auch dieser Filter weg |
| Neue Probleme blinken lassen | Standardmäßig an: Neue Probleme blinken im Popup so lange, wie Zabbix sie blinken lässt (*Administration → Allgemein*, standardmäßig 2 Minuten); reduziert das System Bewegungen, sind sie stattdessen fett |
| Zahl am Symbol | Alle oder nur unbestätigte Probleme, ab einem gewählten Schweregrad (Standard: alle) |
| Prüfen alle | 30 Sekunden bis 15 Minuten |
| Design und Sprache | Automatisch folgt dem Browser |

Das Betriebssystem kann Benachrichtigungen trotzdem zurückhalten, etwa mit „Nicht stören“ oder über seine Benachrichtigungseinstellungen für den Browser, in Unternehmen auch per Richtlinie. Das kann Problemon nicht erkennen; die Testbenachrichtigung zeigt, ob sie ankommen. Sperrt eine Richtlinie die Berechtigung selbst, funktioniert Problemon ohne Benachrichtigungen.

Ein Klick auf das Symbol öffnet das Popup. Ein Klick auf eine Schweregrad-Kachel zeigt nur die Probleme dieses Schweregrads, ein Klick auf ein Problem öffnet das Ereignis, ein Klick auf einen Host seine Probleme in Zabbix. Ein Klick auf *Nein* in der Spalte *Best.* bestätigt das Problem in Zabbix, auf Wunsch mit einer Nachricht.

### Funktionsweise

Problemon ist eine Erweiterung nach Manifest V3 ohne Bibliotheken. Ein Hintergrundskript (in Chrome und Edge ein Service Worker) fragt die [Zabbix-API](https://www.zabbix.com/documentation/8.0/en/manual/api) im gewählten Abstand mit denselben Parametern ab, die die Problemansicht von Zabbix 8.0 nutzt (`problem.get` und `trigger.get`), hält das Ergebnis, höchstens die 500 neuesten Probleme, für das Popup bereit und aktualisiert das Symbol. Popup und Einstellungsseite lesen nur dieses Ergebnis; das Popup fordert beim Öffnen eine neue Prüfung an. Bestätigst du ein Problem, gibt das Popup es an das Hintergrundskript weiter, das es an Zabbix sendet (`event.acknowledge`) und neu prüft. Die eingebauten Töne entstehen im Code mit der Web-Audio-API und werden als WAV-Datei abgespielt, damit Problemon keine Tondateien mitliefert; Chrome und Edge spielen sie in einem Offscreen-Dokument ab, weil ihr Service Worker keinen Ton ausgeben kann, Firefox in seiner Hintergrundseite.

Die Texte liegen in [`extension/lang`](extension/lang) als Dateien im Format `Schlüssel = Text`, damit jede und jeder sie übersetzen kann; siehe [LANGUAGES.md](LANGUAGES.md).

### Datenschutz

Problemon verbindet sich nur mit dem Zabbix-Server, den du einträgst, und erst, nachdem du dem Browser den Zugriff auf dessen Adresse erlaubt hast. Es sendet JSON-RPC-Anfragen an `api_jsonrpc.php`, mit deinem API-Token im Header `Authorization` und ohne Cookies:

- `apiinfo.version` beim Verbinden und beim Öffnen der Einstellungen, um die Version anzuzeigen
- `settings.get` für Namen und Farben der Schweregrade und die Blinkdauer
- `hostgroup.get` für die Liste der Hostgruppen und den Gruppenfilter, `host.get`, wenn du Hostgruppen ausblendest
- `problem.get` und `trigger.get` für die Probleme, mit ihren Tags, wenn du nach Tags filterst; die Filter für Hosts, Probleme und Tags wirken im Browser und werden nicht gesendet
- `event.acknowledge` nur, wenn du im Popup ein Problem bestätigst, mit der Nachricht, die du schreibst

Mit einer `https`-Adresse sind die Anfragen verschlüsselt; mit `http` geht das Token im Klartext durchs Netz, worauf die Einstellungen unter der Adresse hinweisen, nutze `http` daher nur in einem Netz, dem du vertraust. Problemon folgt keinen Weiterleitungen, damit das Token nur an die eingetragene Adresse geht.

Adresse, Token, Einstellungen und eine eigene Tondatei liegen im lokalen Speicher der Erweiterung in deinem Browserprofil und werden nicht synchronisiert. Die Probleme bleiben im Sitzungsspeicher des Browsers, bis er geschlossen wird. Weitere Netzwerkzugriffe, Telemetrie oder eine Update-Prüfung gibt es nicht; Updates kommen über den Erweiterungs-Store des Browsers.

Berechtigungen: `storage` für die Einstellungen und das letzte Ergebnis, `alarms` für die regelmäßige Prüfung, `notifications` für die Desktop-Benachrichtigungen, erst angefragt, wenn du sie einschaltest, `offscreen` in Chrome und Edge für die unsichtbare Seite, die den Ton abspielt, und Zugriff auf die Adresse deines Zabbix-Servers, nach dem der Browser beim Verbinden fragt und den Problemon zurückgibt, wenn du die Adresse änderst.

Bei der Installation zeigt Firefox an, dass Problemon Authentifizierungsdaten und persönliche Kommunikation überträgt: Das sind das API-Token und die optionale Nachricht, die du beim Bestätigen eines Problems schreibst, und beides geht nur an den Zabbix-Server, den du einträgst.

<!-- web:skip -->

### Bauen

Du brauchst [Node.js](https://nodejs.org) 22.18 oder neuer.

```sh
npm ci
npm run build     # übersetzt src nach extension/scripts
npm test          # Unit-Tests
npm run check     # Format und Lint mit Biome
npm run package   # schreibt das Add-on für Chrome und Edge und für Firefox nach dist/
```

Nach dem Bauen lässt sich der Ordner `extension` in jedem Browser entpackt laden. Sein Manifest nennt den Hintergrund für Chrome und Edge und für Firefox, was Edge Add-ons ablehnt; `npm run package` schreibt deshalb die Pakete des Releases nach `dist/chromium` und `dist/firefox`, jedes nur mit den Einträgen seines Browsers.

`npm run watch` übersetzt bei jeder Änderung neu. Die Symbole werden aus [`assets/icons/icon.svg`](assets/icons/icon.svg) mit [`render-icons.mjs`](https://github.com/TripleT3005/TripleT3005/blob/main/scripts/render-icons.mjs) erzeugt.

#### Testumgebung

[`tests/zabbix/compose.yaml`](tests/zabbix/compose.yaml) startet Zabbix 8.0 mit PostgreSQL in Docker unter `http://localhost:8090`. Das Seed-Skript legt Hostgruppen, Hosts und Probleme aller Schweregrade mit Tags an, dazu ein API-Token für Problemon und einen Benutzer für die Weboberfläche; beides landet in `tests/zabbix/output/`.

```sh
docker compose -f tests/zabbix/compose.yaml up -d --wait
node tests/zabbix/seed.mjs
```

Ist Port 8090 belegt oder von Windows reserviert (`netsh interface ipv4 show excludedportrange protocol=tcp` zeigt die reservierten Bereiche, die sich nach einem Neustart ändern können), setze vor diesen Befehlen die Umgebungsvariable `PROBLEMON_TEST_PORT` auf einen freien Port, in PowerShell etwa `$env:PROBLEMON_TEST_PORT = "18090"`. Docker, das Seed-Skript und die Tests nutzen dann diesen Port; das Test-Zabbix ist unter `http://localhost:18090` erreichbar.

Die End-to-End-Tests laden die Erweiterung mit [Playwright](https://playwright.dev) in einem Container in Chromium, verbinden sie mit dem Test-Zabbix und speichern Screenshots in `tests/e2e/output/`:

```sh
docker compose -f tests/zabbix/compose.yaml --profile e2e run --rm e2e
```

Playwright kann keine Erweiterungen in Firefox laden, deshalb prüfen kürzere End-to-End-Tests die wichtigsten Funktionen in Firefox mit [Selenium WebDriver](https://www.selenium.dev). Sie steuern Firefox in einem Container und installieren die Erweiterung als temporäres Add-on; `FIREFOX_VERSION` wählt die Version, zum Beispiel `140.0`:

```sh
docker compose -f tests/zabbix/compose.yaml --profile firefox up -d --wait
npm run test:e2e:firefox
```

Die Tests erreichen Firefox über Port 4444. Ist er belegt oder reserviert, setze vor diesen Befehlen `PROBLEMON_FIREFOX_PORT` auf einen freien Port, in PowerShell etwa `$env:PROBLEMON_FIREFOX_PORT = "14444"`; Docker und die Tests nutzen dann diesen Port.

`docker compose -f tests/zabbix/compose.yaml --profile firefox down -v` entfernt die Testumgebung wieder. Die CI führt dieselben End-to-End-Tests bei jedem Pull Request aus, in Firefox mit der niedrigsten vom Manifest erlaubten Version, der aktuellen ESR und der aktuellen Version.

#### Releases

Ein Release entsteht automatisch, sobald eine neue Version in [`extension/manifest.json`](extension/manifest.json) auf `main` landet. Jede Version braucht einen Abschnitt mit englischen und deutschen Notizen in [CHANGELOG.md](CHANGELOG.md), der zu den Release-Notizen wird; der Release-Workflow prüft ihn, auch in seinem Probelauf in Pull Requests. Das Release hat zwei ZIP-Dateien aus `npm run package`: `problemon-<Version>-chromium.zip` für Chrome und Edge und `problemon-<Version>-firefox.zip` für Firefox, jeweils mit dem Inhalt des Ordners `extension` samt übersetzten Skripten, aber mit dem Manifest ihres Browsers, und der `LICENSE`. Zu jeder ZIP gibt es eine `.sha256`-Datei, einen VirusTotal-Link in den Release-Notizen und einen Herkunftsnachweis, den zum Beispiel `gh attestation verify problemon-<Version>-chromium.zip --repo TripleT3005/Problemon` prüft.

<!-- /web:skip -->

### Lizenz

[MIT](LICENSE)

Die Erweiterung enthält keinen fremden Code; TypeScript (Bauen), Biome (Formatierung und Lint), Playwright und Selenium WebDriver (End-to-End-Tests) dienen nur der Entwicklung, kein Paket aus `node_modules` wird mitgeliefert.

Zabbix ist eine eingetragene Marke der Zabbix LLC. Problemon steht in keiner Verbindung zur Zabbix LLC und wird von ihr nicht unterstützt.
