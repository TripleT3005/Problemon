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
- Beschreibung: aus CHROME.md (Englisch bzw. Deutsch); sie nennt keine anderen Browser, das ist bei Edge Pflicht
- Store-Logo (300 × 300): `images/store-logo-300.png`
- Kleine Werbekachel (440 × 280): `images/promo-small-440x280.png`
- Screenshots (1280 × 800): `images/en/1` bis `5` bzw. `images/de/1` bis `5`
- Große Werbekachel, YouTube-Video: leer lassen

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

## 5. Übermittlungsoptionen → Hinweise für die Zertifizierung
```
Problemon needs a self-hosted Zabbix 8.0 server and an API token; there is no public demo server. Without a server, the toolbar icon shows "?" and the popup asks to open the settings.

To test with a server, the repository contains a test environment with Zabbix 8.0 in Docker and a script that creates hosts, problems of every severity and an API token (see "Test environment" in https://github.com/TripleT3005/Problemon#test-environment):
1. docker compose -f tests/zabbix/compose.yaml up -d --wait
2. node tests/zabbix/seed.mjs
3. In the settings of the extension, enter http://localhost:8090 and the token from tests/zabbix/output/api-token.txt, then click "Save and connect" and allow the access.

The extension only sends requests to the Zabbix address entered by the user. It collects no data and has no telemetry.
```

## Datenschutz (Privacy)
- Single purpose und Begründungen für `alarms`, `storage`, `notifications` und `offscreen`: wie in CHROME.md
- Remote code: No
- Data usage: wie in CHROME.md (Authentication information, Personal communications, Website content), die drei Bestätigungen ankreuzen
- Privacy policy URL: https://ckass.de/problemon/en/#privacy
