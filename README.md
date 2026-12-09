# <img src="assets/icons/icon.svg" alt="" width="40" height="40" align="center"> Problemon for Zabbix

<!-- web:skip -->
[English](#english) · [Deutsch](#deutsch)
<!-- /web:skip -->

## English

Problemon is a browser extension for Chrome and Edge that shows the current problems of your self-hosted [Zabbix](https://www.zabbix.com) 8.0 in the toolbar. The icon shows the number of problems in the colour of the most severe one, the popup lists them like the problem view of Zabbix, and new problems can show a desktop notification.

> **Work in progress:** Problemon is at an early stage of development. Features and settings may still change.

> Feedback and bug reports are welcome as [issues](../../issues). Zabbix is a registered trademark of Zabbix LLC. Problemon is not affiliated with or endorsed by Zabbix LLC.

<p>
  <img src="assets/screenshot-light.png" alt="Problemon popup in light mode with severity tiles and a list of nine problems of test hosts from different host groups" width="49%">
  <img src="assets/screenshot-dark.png" alt="Problemon popup in dark mode with severity tiles and a list of nine problems of test hosts from different host groups" width="49%">
</p>

### Features
- Number of problems on the icon, in the colour of the most severe problem; `?` until Problemon is set up and `!` if Zabbix cannot be reached
- Popup with tiles per severity (click to filter), a search and the problems with time, host, operational data, duration and acknowledgement status
- Links to the event, to the problems of a host and to the problem view in Zabbix
- The same problems as the problem view of Zabbix 8.0: without problems of disabled hosts and triggers, without problems hidden by dependencies and, if you want, without suppressed problems and symptoms
- Filters for severities, acknowledgement status and host groups, including nested groups
- Desktop notifications for new problems from a chosen severity
- Severity names and colours from your Zabbix, light and dark mode in the colours of the Zabbix themes, English and German

### Installation

Problemon will be offered free of charge in the Chrome Web Store and in Edge Add-ons. Until then you can load it as an unpacked extension:

1. Download `problemon-<version>.zip` from [Releases](../../releases) and extract it to a folder that stays in place, because the browser loads the extension from there.
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge) and switch on developer mode.
3. Click "Load unpacked" and choose the extracted folder.

Instead of the ZIP you can also build Problemon as described under [Building](#building) and choose the `extension` folder. Problemon needs Chrome or Edge 123 or newer.

Versions 0.x are published as pre-releases. Each ZIP has a `.sha256` file to verify the download, and the release notes link a VirusTotal scan. Changes are listed in the [changelog](CHANGELOG.md).

### Usage

After the installation the settings open. Enter the address you open Zabbix with, for example `https://zabbix.example.com` or `http://zabbix.example.com:8080/zabbix`, and an API token. You create the token in Zabbix under *User settings → API tokens*; the user of the token needs read access to the hosts whose problems you want to see. When you click *Save and connect*, the browser asks for access to the address of your Zabbix server. Problemon only works with this permission.

The settings are saved automatically:

| Setting | Meaning |
|---|---|
| Severities | Which severities are shown and counted |
| Acknowledgement status | All, only unacknowledged or only acknowledged problems |
| Show suppressed problems | Also problems of hosts in maintenance |
| Show symptoms | Also problems that Zabbix marked as symptoms of a cause |
| Host groups | *Show* limits the problems to the marked groups, *Hide* always leaves groups out; nested groups follow their parent group, as in Zabbix |
| Check every | 30 seconds to 15 minutes |
| Number on the icon | All or only unacknowledged problems |
| Desktop notification | For new problems from the chosen severity; clicking it opens the event in Zabbix |
| Theme and language | Automatic follows the browser |

Click the icon to open the popup. A click on a severity tile shows only the problems of this severity, a click on a problem opens the event, a click on a host its problems in Zabbix.

### How it works

Problemon is a Manifest V3 extension without libraries. A service worker asks the [Zabbix API](https://www.zabbix.com/documentation/8.0/en/manual/api) at the chosen interval with the same parameters the problem view of Zabbix 8.0 uses (`problem.get` and `trigger.get`), keeps the result for the popup and updates the icon. The popup and the settings page only read this result; the popup asks for a new check when it opens.

The texts are in [`extension/lang`](extension/lang) as `key = text` files, so that anyone can translate them; see [LANGUAGES.md](LANGUAGES.md).

### Privacy

Problemon only connects to the Zabbix server you enter, and only after you have allowed the browser to access its address. It sends JSON-RPC requests to `api_jsonrpc.php` with your API token in the `Authorization` header and without cookies:

- `apiinfo.version` when you connect, to show the version
- `settings.get` for the names and colours of the severities
- `hostgroup.get` for the list of host groups and the group filter, `host.get` if you hide host groups
- `problem.get` and `trigger.get` for the problems

The address, the token and the settings are stored in the local storage of the extension in your browser profile and are not synced. The problems are kept in the session storage of the browser until it is closed. There are no other network accesses, no telemetry and no update check; updates come through the browser's extension store.

### Building

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm ci
npm run build   # compiles src to extension/scripts
npm test        # unit tests
npm run check   # format and lint with Biome
```

`npm run watch` compiles on every change. The icons are rendered from [`assets/icons/icon.svg`](assets/icons/icon.svg) with [`render-icons.mjs`](https://github.com/TripleT3005/TripleT3005/blob/main/scripts/render-icons.mjs).

#### Test environment

[`tests/zabbix/compose.yaml`](tests/zabbix/compose.yaml) starts Zabbix 8.0 with PostgreSQL in Docker at `http://localhost:8090`. The seed script creates host groups, hosts and problems of every severity, an API token for Problemon and a user for the web frontend; both are written to `tests/zabbix/output/`.

```sh
docker compose -f tests/zabbix/compose.yaml up -d --wait
node tests/zabbix/seed.mjs
```

The end-to-end tests load the extension into Chromium with [Playwright](https://playwright.dev) in a container, connect it to the test Zabbix and save screenshots to `tests/e2e/output/`:

```sh
docker compose -f tests/zabbix/compose.yaml --profile e2e run --rm e2e
```

`docker compose -f tests/zabbix/compose.yaml down -v` removes the test environment again.

### License

[MIT](LICENSE)

Zabbix is a registered trademark of Zabbix LLC. Problemon is not affiliated with or endorsed by Zabbix LLC.

## Deutsch

Problemon ist eine Browser-Erweiterung für Chrome und Edge, die die aktuellen Probleme deines selbst gehosteten [Zabbix](https://www.zabbix.com) 8.0 in der Symbolleiste anzeigt. Das Symbol zeigt die Zahl der Probleme in der Farbe des schwersten, das Popup listet sie wie die Problemansicht von Zabbix auf, und neue Probleme können eine Desktop-Benachrichtigung anzeigen.

> **In Entwicklung:** Problemon steht noch am Anfang. Funktionen und Einstellungen können sich noch ändern.

> Rückmeldungen und Fehlerberichte sind als [Issues](../../issues) willkommen. Zabbix ist eine eingetragene Marke der Zabbix LLC. Problemon steht in keiner Verbindung zur Zabbix LLC und wird von ihr nicht unterstützt.

<p>
  <img src="assets/screenshot-light.png" alt="Problemon-Popup im hellen Modus mit Kacheln je Schweregrad und einer Liste von neun Problemen von Testhosts aus verschiedenen Hostgruppen" width="49%">
  <img src="assets/screenshot-dark.png" alt="Problemon-Popup im dunklen Modus mit Kacheln je Schweregrad und einer Liste von neun Problemen von Testhosts aus verschiedenen Hostgruppen" width="49%">
</p>

### Funktionen
- Zahl der Probleme am Symbol, in der Farbe des schwersten Problems; `?`, solange Problemon nicht eingerichtet ist, und `!`, wenn Zabbix nicht erreichbar ist
- Popup mit Kacheln je Schweregrad (zum Filtern anklicken), einer Suche und den Problemen mit Zeit, Host, Betriebsdaten, Dauer und Bestätigungsstatus
- Links zum Ereignis, zu den Problemen eines Hosts und zur Problemansicht in Zabbix
- Dieselben Probleme wie in der Problemansicht von Zabbix 8.0: ohne Probleme deaktivierter Hosts und Trigger, ohne durch Abhängigkeiten verdeckte Probleme und auf Wunsch ohne unterdrückte Probleme und Symptome
- Filter für Schweregrade, Bestätigungsstatus und Hostgruppen, auch verschachtelte Gruppen
- Desktop-Benachrichtigungen für neue Probleme ab einem gewählten Schweregrad
- Namen und Farben der Schweregrade aus deinem Zabbix, heller und dunkler Modus in den Farben der Zabbix-Designs, Englisch und Deutsch

### Installation

Problemon wird kostenlos im Chrome Web Store und bei Edge-Add-ons angeboten. Bis dahin kannst du es als entpackte Erweiterung laden:

1. Lade `problemon-<Version>.zip` unter [Releases](../../releases) herunter und entpacke es in einen Ordner, der bestehen bleibt, denn der Browser lädt die Erweiterung von dort.
2. Öffne `chrome://extensions` (Chrome) oder `edge://extensions` (Edge) und schalte den Entwicklermodus ein.
3. Klicke auf „Entpackte Erweiterung laden“ und wähle den entpackten Ordner.

Statt der ZIP kannst du Problemon auch wie unter [Bauen](#bauen) beschrieben selbst bauen und den Ordner `extension` wählen. Problemon braucht Chrome oder Edge 123 oder neuer.

Versionen 0.x erscheinen als Vorabversionen. Zu jeder ZIP gibt es eine `.sha256`-Datei zum Prüfen des Downloads, und die Release-Notizen verlinken einen VirusTotal-Scan. Die Änderungen stehen im [Changelog](CHANGELOG.md).

### Bedienung

Nach der Installation öffnen sich die Einstellungen. Trag die Adresse ein, mit der du Zabbix öffnest, zum Beispiel `https://zabbix.example.com` oder `http://zabbix.example.com:8080/zabbix`, und ein API-Token. Das Token legst du in Zabbix unter *Benutzereinstellungen → API-Token* an; der Benutzer des Tokens braucht Lesezugriff auf die Hosts, deren Probleme du sehen willst. Wenn du auf *Speichern und verbinden* klickst, fragt der Browser nach dem Zugriff auf die Adresse deines Zabbix-Servers. Ohne diese Berechtigung funktioniert Problemon nicht.

Die Einstellungen werden automatisch gespeichert:

| Einstellung | Bedeutung |
|---|---|
| Schweregrade | Welche Schweregrade angezeigt und gezählt werden |
| Bestätigungsstatus | Alle, nur unbestätigte oder nur bestätigte Probleme |
| Unterdrückte Probleme zeigen | Auch Probleme von Hosts in Wartung |
| Symptome zeigen | Auch Probleme, die Zabbix als Symptom einer Ursache markiert hat |
| Hostgruppen | *Zeigen* beschränkt die Probleme auf die markierten Gruppen, *Ausblenden* lässt Gruppen immer weg; verschachtelte Gruppen folgen wie in Zabbix ihrer übergeordneten Gruppe |
| Prüfen alle | 30 Sekunden bis 15 Minuten |
| Zahl am Symbol | Alle oder nur unbestätigte Probleme |
| Desktop-Benachrichtigung | Für neue Probleme ab dem gewählten Schweregrad; ein Klick öffnet das Ereignis in Zabbix |
| Design und Sprache | Automatisch folgt dem Browser |

Ein Klick auf das Symbol öffnet das Popup. Ein Klick auf eine Schweregrad-Kachel zeigt nur die Probleme dieses Schweregrads, ein Klick auf ein Problem öffnet das Ereignis, ein Klick auf einen Host seine Probleme in Zabbix.

### Funktionsweise

Problemon ist eine Erweiterung nach Manifest V3 ohne Bibliotheken. Ein Service Worker fragt die [Zabbix-API](https://www.zabbix.com/documentation/8.0/en/manual/api) im gewählten Abstand mit denselben Parametern ab, die die Problemansicht von Zabbix 8.0 nutzt (`problem.get` und `trigger.get`), hält das Ergebnis für das Popup bereit und aktualisiert das Symbol. Popup und Einstellungsseite lesen nur dieses Ergebnis; das Popup fordert beim Öffnen eine neue Prüfung an.

Die Texte liegen in [`extension/lang`](extension/lang) als Dateien im Format `Schlüssel = Text`, damit jede und jeder sie übersetzen kann; siehe [LANGUAGES.md](LANGUAGES.md).

### Datenschutz

Problemon verbindet sich nur mit dem Zabbix-Server, den du einträgst, und erst, nachdem du dem Browser den Zugriff auf dessen Adresse erlaubt hast. Es sendet JSON-RPC-Anfragen an `api_jsonrpc.php`, mit deinem API-Token im Header `Authorization` und ohne Cookies:

- `apiinfo.version` beim Verbinden, um die Version anzuzeigen
- `settings.get` für Namen und Farben der Schweregrade
- `hostgroup.get` für die Liste der Hostgruppen und den Gruppenfilter, `host.get`, wenn du Hostgruppen ausblendest
- `problem.get` und `trigger.get` für die Probleme

Adresse, Token und Einstellungen liegen im lokalen Speicher der Erweiterung in deinem Browserprofil und werden nicht synchronisiert. Die Probleme bleiben im Sitzungsspeicher des Browsers, bis er geschlossen wird. Weitere Netzwerkzugriffe, Telemetrie oder eine Update-Prüfung gibt es nicht; Updates kommen über den Erweiterungs-Store des Browsers.

### Bauen

Du brauchst [Node.js](https://nodejs.org) 22 oder neuer.

```sh
npm ci
npm run build   # übersetzt src nach extension/scripts
npm test        # Unit-Tests
npm run check   # Format und Lint mit Biome
```

`npm run watch` übersetzt bei jeder Änderung neu. Die Symbole werden aus [`assets/icons/icon.svg`](assets/icons/icon.svg) mit [`render-icons.mjs`](https://github.com/TripleT3005/TripleT3005/blob/main/scripts/render-icons.mjs) erzeugt.

#### Testumgebung

[`tests/zabbix/compose.yaml`](tests/zabbix/compose.yaml) startet Zabbix 8.0 mit PostgreSQL in Docker unter `http://localhost:8090`. Das Seed-Skript legt Hostgruppen, Hosts und Probleme aller Schweregrade an, dazu ein API-Token für Problemon und einen Benutzer für die Weboberfläche; beides landet in `tests/zabbix/output/`.

```sh
docker compose -f tests/zabbix/compose.yaml up -d --wait
node tests/zabbix/seed.mjs
```

Die End-to-End-Tests laden die Erweiterung mit [Playwright](https://playwright.dev) in einem Container in Chromium, verbinden sie mit dem Test-Zabbix und speichern Screenshots in `tests/e2e/output/`:

```sh
docker compose -f tests/zabbix/compose.yaml --profile e2e run --rm e2e
```

`docker compose -f tests/zabbix/compose.yaml down -v` entfernt die Testumgebung wieder.

### Lizenz

[MIT](LICENSE)

Zabbix ist eine eingetragene Marke der Zabbix LLC. Problemon steht in keiner Verbindung zur Zabbix LLC und wird von ihr nicht unterstützt.
