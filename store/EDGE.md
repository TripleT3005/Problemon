# Microsoft Edge Add-ons – Eintrag

Das Partner-Center-Konto ist schon eingerichtet (siehe chat-below-for-twitch).

## 1. Paket
- Microsoft Edge → Overview → „Create new extension“ bzw. bei Updates „Packages → Replace“: `problemon-<Version>-chromium.zip` aus dem neuesten GitHub-Release, dieselbe ZIP wie für Chrome. Die ZIP für Firefox lehnt Edge ab, weil ihr Manifest `background.scripts` nennt

## 2. Verfügbarkeit
- Sichtbarkeit: zuerst „Ausgeblendet“ (nur per Link auffindbar), später „Öffentlich“
- Märkte: Alle

## 3. Eigenschaften
- Kategorie: Developer tools
- Datenschutzrichtlinie erforderlich: Ja (das API-Token zählt als Zugangsdaten)
- URL der Datenschutzrichtlinie: https://ckass.de/problemon/en/#privacy
- Website-URL: https://ckass.de/problemon/
- Support-Kontakt: https://github.com/TripleT3005/Problemon/issues
- Inhalte für Erwachsene: Nein

## 4. Store-Einträge (je Sprache: English, Deutsch)
- Beschreibung: aus CHROME.md (Englisch bzw. Deutsch), dazu als zweiter Absatz der Text unten; sie nennt keine anderen Browser, das ist bei Edge Pflicht
- Store-Logo (300 × 300): `images/store-logo-300.png`
- Kleine Werbekachel (440 × 280): `images/promo-small-440x280.png`
- Screenshots (1280 × 800): `images/en/1` bis `5` bzw. `images/de/1` bis `5`
- Große Werbekachel, YouTube-Video: leer lassen

### Zweiter Absatz der Beschreibung
Edge verlangt, dass der Zweck klar ist (Richtlinie 1.3) und die Abhängigkeit von anderer Software in der Beschreibung steht (1.2.3).

English:
```
Zabbix is an open-source monitoring system that administrators run on their own server to watch servers, networks and applications. Problemon is made for people who already use it: it needs the address of such a Zabbix server and an API token.
```

Deutsch:
```
Zabbix ist ein Open-Source-Monitoringsystem, mit dem Administratoren auf einem eigenen Server ihre Server, Netzwerke und Anwendungen überwachen. Problemon richtet sich an alle, die es bereits nutzen: Es braucht die Adresse eines solchen Zabbix-Servers und ein API-Token.
```

### Suchbegriffe (max. 7)
```
zabbix
monitoring
problems
alerts
notifications
sysadmin
infrastructure
```

## 5. Hinweise für die Zertifizierung (Notes for certification)
- Das Feld ist kein eigener Menüpunkt: „Store listings“ → „Publish“ oben rechts → Seite „Submit your extension“ → „Notes for certification“, danach noch einmal „Publish“
- Höchstens 2000 Zeichen
- „Publish“ lehnt ab, solange sich seit der letzten Einreichung nichts geändert hat; nach einer Ablehnung reicht eine gespeicherte Änderung am Store-Eintrag, eine neue Version ist nicht nötig
- Ohne ausführliche Testschritte lehnt Edge die Erweiterung ab (Richtlinie 1.3 „Product is Testable“)
- Die Prüfer laden den Quellcode von `main`; ändern sich Testumgebung oder Oberfläche, die Schritte und das erwartete Ergebnis anpassen

```
WHAT IT DOES
Zabbix is an open-source monitoring system that administrators run on their own server. Problemon shows the current problems of that server in the browser: their number on the toolbar icon, a list in the popup, and optional alerts for new problems.

WHY THERE IS NO TEST ACCOUNT
Problemon has no account and no service of its own. It only connects to the user's own Zabbix server, and we do not run a public one. Instead, you can start a test server with sample data on your computer (part B).

A) TEST WITHOUT A SERVER
1. Click the toolbar icon. It shows "?", and the popup asks for the address of a Zabbix server and an API token.
2. Click "Settings" in the popup.
3. Open the tab "New problems", switch on "Show a desktop notification", allow it and click "Send test notification". A notification appears.
4. Under "Sound", choose "Ding-dong" and click "Play". A sound plays.

B) TEST ALL FUNCTIONS WITH A LOCAL TEST SERVER
Requirements: Docker and Node.js 22 or later.
1. Download the source code: https://github.com/TripleT3005/Problemon (Code > Download ZIP), extract it and open a terminal in that folder.
2. Start the Zabbix test server: docker compose -f tests/zabbix/compose.yaml up -d --wait
3. Create sample hosts, problems and an API token: node tests/zabbix/seed.mjs
4. In the settings of the extension, enter the Zabbix address http://localhost:8090 and the API token from the file tests/zabbix/output/api-token.txt.
5. Click "Save and connect" and allow the access to this address.
Expected result: the settings show "Connected to Zabbix 8.0.0", the icon shows 7, and the popup lists 7 problems, for example "HTTP service is down" on web-02. You can filter them by clicking a severity tile, search them and acknowledge them.
To remove the test server: docker compose -f tests/zabbix/compose.yaml down -v

PRIVACY
The extension only sends requests to the Zabbix address entered by the user. No telemetry.

Changes: see CHANGELOG.md in the repository.
```

## Datenschutz (Privacy)
- Single purpose und Begründungen für `alarms`, `storage`, `notifications` und `offscreen`: wie in CHROME.md
- Remote code: No
- Data usage: wie in CHROME.md (Authentication information, Personal communications, Website content), die drei Bestätigungen ankreuzen
- Privacy policy URL: https://ckass.de/problemon/en/#privacy
