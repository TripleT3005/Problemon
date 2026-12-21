# Chrome Web Store – Eintrag

## Paket
- `problemon-<Version>-chromium.zip` aus dem neuesten GitHub-Release hochladen, nicht neu packen
- Name und Kurzbeschreibung kommen aus der ZIP (`_locales`), auf Englisch und Deutsch

## Store-Eintrag (Store listing)

**Kategorie:** Productivity → Developer Tools
**Sprache (Standard):** English, zusätzlich Deutsch anlegen

### Beschreibung – English
```
Problemon shows the current problems of your self-hosted Zabbix 8.0 in the browser toolbar. The icon shows the number of problems in the colour of the most severe one, the popup lists them like the problem view of Zabbix, and new problems can show a desktop notification, play a sound or open the popup.

Features
• Number of problems on the icon, in the colour of the most severe problem; "?" until Problemon is set up and "!" if Zabbix cannot be reached
• Popup with tiles per severity (click to filter), a search and the problems with time, host, operational data, duration and acknowledgement status, sorted by time, severity or host
• Links to the event, to the problems of a host and to the problem view in Zabbix
• Acknowledge problems from the popup, with an optional message
• The same problems as the problem view of Zabbix 8.0: without problems of disabled hosts and triggers, without problems hidden by dependencies and, if you want, without suppressed problems and symptoms
• Filters for severities, acknowledgement status and host groups, including nested groups, and wildcard filters for hosts, problems and tags
• For new problems, as you choose: desktop notifications, a sound and the popup opening by itself, each from its own severity
• Severity names and colours from your Zabbix, light and dark mode in the colours of the Zabbix themes, English and German

Setup
Enter the address you open Zabbix with and an API token, which you create in Zabbix under User settings → API tokens. The browser then asks for access to this one address.

Privacy
Problemon only connects to the Zabbix server you enter. The address, the API token, the settings and an own sound file stay in your browser profile and are not synced. There is no telemetry and no other network access. With an https address the requests are encrypted; the settings warn you about http.

Problemon is at an early stage of development; features and settings may still change.

Website: https://ckass.de/problemon/
Open source: https://github.com/TripleT3005/Problemon

Zabbix is a registered trademark of Zabbix LLC. Problemon is not affiliated with or endorsed by Zabbix LLC.
```

### Beschreibung – Deutsch
```
Problemon zeigt die aktuellen Probleme deines selbst gehosteten Zabbix 8.0 in der Symbolleiste des Browsers. Das Symbol zeigt die Zahl der Probleme in der Farbe des schwersten, das Popup listet sie wie die Problemansicht von Zabbix auf, und neue Probleme können eine Desktop-Benachrichtigung anzeigen, einen Ton abspielen oder das Popup öffnen.

Funktionen
• Zahl der Probleme am Symbol, in der Farbe des schwersten Problems; „?“, solange Problemon nicht eingerichtet ist, und „!“, wenn Zabbix nicht erreichbar ist
• Popup mit Kacheln je Schweregrad (zum Filtern anklicken), einer Suche und den Problemen mit Zeit, Host, Betriebsdaten, Dauer und Bestätigungsstatus, sortiert nach Zeit, Schweregrad oder Host
• Links zum Ereignis, zu den Problemen eines Hosts und zur Problemansicht in Zabbix
• Probleme im Popup bestätigen, auf Wunsch mit Nachricht
• Dieselben Probleme wie in der Problemansicht von Zabbix 8.0: ohne Probleme deaktivierter Hosts und Trigger, ohne durch Abhängigkeiten verdeckte Probleme und auf Wunsch ohne unterdrückte Probleme und Symptome
• Filter für Schweregrade, Bestätigungsstatus und Hostgruppen, auch verschachtelte Gruppen, sowie Platzhalter-Filter für Hosts, Probleme und Tags
• Bei neuen Problemen, je nach Wahl: Desktop-Benachrichtigungen, ein Ton und das Popup, das sich von selbst öffnet, jeweils ab einem eigenen Schweregrad
• Namen und Farben der Schweregrade aus deinem Zabbix, heller und dunkler Modus in den Farben der Zabbix-Designs, Englisch und Deutsch

Einrichtung
Trag die Adresse ein, unter der du Zabbix öffnest, und ein API-Token, das du in Zabbix unter Benutzereinstellungen → API-Token anlegst. Der Browser fragt dann nach dem Zugriff auf genau diese Adresse.

Datenschutz
Problemon verbindet sich nur mit dem Zabbix-Server, den du einträgst. Adresse, API-Token, Einstellungen und eine eigene Tondatei bleiben in deinem Browserprofil und werden nicht synchronisiert. Es gibt keine Telemetrie und keine weiteren Netzwerkzugriffe. Mit einer https-Adresse sind die Anfragen verschlüsselt; vor http warnen die Einstellungen.

Problemon steht noch am Anfang der Entwicklung; Funktionen und Einstellungen können sich noch ändern.

Website: https://ckass.de/problemon/
Open Source: https://github.com/TripleT3005/Problemon

Zabbix ist eine eingetragene Marke der Zabbix LLC. Problemon steht in keiner Verbindung zur Zabbix LLC und wird von ihr nicht unterstützt.
```

### Grafiken
- Händlersymbol (128 × 128): `../extension/icons/icon-128.png`
- Screenshots (1280 × 800, 24 Bit ohne Alpha): `images/en/1` bis `5` als globale Screenshots, `images/de/1` bis `5` als Screenshots für Deutsch
- Kleine Werbekachel (440 × 280): `images/promo-small-440x280.png`
- Große Werbekachel (1400 × 560), Werbevideo: leer lassen

### Weitere Felder
- Offizielle URL: ckass.de, sobald die Domain in der Google Search Console bestätigt ist, sonst „Keine“
- URL der Startseite: https://ckass.de/problemon/
- Support-URL: https://github.com/TripleT3005/Problemon/issues
- Mature content: Nein

## Datenschutz (Privacy practices)

**Single purpose:**
```
Shows the current problems of the user's own self-hosted Zabbix monitoring server in the browser: as a number on the toolbar icon, as a list in the popup and, if the user switches them on, as desktop notifications, a sound or by opening the popup for new problems. From the list the user can acknowledge a problem in Zabbix, optionally with a message. All settings (severities, acknowledgement status, host groups, filters, interval, theme, language) only serve this view.
```

**Begründung `alarms`:**
```
Checks the user's Zabbix server for problems at the interval chosen in the settings (30 seconds to 15 minutes), so that the number on the toolbar icon stays current while the popup is closed.
```

**Begründung `storage`:**
```
Stores the Zabbix address, the API token and the settings in chrome.storage.local (not synced), and the result of the last check in chrome.storage.session, so that the popup can show it at once.
```

**Begründung `notifications` (optionale Berechtigung):**
```
Requested only when the user switches desktop notifications on in the settings. Shows a notification for each new problem from the chosen severity; a click opens the event in Zabbix. A test button lets the user check that the system displays them.
```

**Begründung `offscreen`:**
```
Plays the alarm sound for new problems, which the user can switch on in the settings and play with a test button. The service worker has no audio output, so an offscreen document with the reason AUDIO_PLAYBACK plays the built-in sound or the MP3 file the user chose. It does nothing else.
```

**Begründung Host-Berechtigung (optional `http://*/*`, `https://*/*`):**
```
Zabbix is self-hosted, so the address of the user's server is only known when the user enters it in the settings. The patterns are only optional host permissions: when the user clicks "Save and connect", the extension requests access to this single host. It uses the access only for JSON-RPC requests to the Zabbix API (api_jsonrpc.php) of that host, with the API token and without cookies. The extension has no content scripts and does not read or change any web page.
```

**Remote Code:** „No, I am not using remote code.“

**Datennutzung (Data usage) – ankreuzen:**
- Authentication information: das API-Token für den Zabbix-Server, lokal gespeichert und nur an diesen Server gesendet
- Personal communications: nur die optionale Nachricht, die man beim Bestätigen eines Problems schreibt; sie geht nur an den eigenen Zabbix-Server
- Website content: Namen von Problemen, Hosts und Hostgruppen aus dem eigenen Zabbix, im Sitzungsspeicher des Browsers für das Popup

Nichts davon verlässt den Browser außer zum eigenen Zabbix-Server. Die drei Bestätigungen am Ende ankreuzen (kein Verkauf an Dritte, keine Nutzung für andere Zwecke, keine Bonitätsprüfung).

**Datenschutzerklärung (URL):** https://ckass.de/problemon/en/#privacy

## Testanweisungen (Zugriff → Testanweisungen)
- Nutzername und Passwort: leer lassen, es gibt keinen öffentlichen Testzugang
- Zusätzliche Anweisungen (höchstens 500 Zeichen):
```
No public test server: Problemon needs a self-hosted Zabbix 8.0 and an API token. Without one, the icon shows "?" and the popup links to the settings.
Test setup from github.com/TripleT3005/Problemon (README, "Test environment"):
1. docker compose -f tests/zabbix/compose.yaml up -d --wait
2. node tests/zabbix/seed.mjs
3. In the settings enter http://localhost:8090 and the token from tests/zabbix/output/api-token.txt, click "Save and connect" and allow the access.
```

## Verteilung
- Sichtbarkeit: „Öffentlich“
- Regionen: Alle
- Preis: Kostenlos
