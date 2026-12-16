# Firefox-Add-ons (addons.mozilla.org) – Eintrag

Eingereicht wird im Developer Hub unter https://addons.mozilla.org/developers/ mit „Neues Add-on einreichen“.

## 1. Verteilung und Paket
- Verteilung: „Auf dieser Website“ (gelistet), damit Firefox Updates selbst bekommt
- ZIP aus dem neuesten GitHub-Release hochladen, nicht neu packen; dieselbe ZIP wie für Chrome und Edge
- Kompatibilität: nur Firefox für Desktop, nicht Firefox für Android (dort nicht getestet)
- ID, niedrigste Version (140) und die Angaben zur Datenübertragung kommen aus `browser_specific_settings` im Manifest

## 2. Quellcode
Die Frage nach dem Quellcode mit „Ja“ beantworten: Die Skripte in `extension/scripts` sind mit TypeScript übersetzt. Hochladen: „Source code (zip)“ desselben Releases von GitHub.

## 3. Eintrag

**Name und Zusammenfassung** kommen aus der ZIP (`_locales`); die Zusammenfassung (höchstens 250 Zeichen) so ersetzen:

English:
```
Shows the current problems of your self-hosted Zabbix 8.0 in the toolbar: the number on the icon, a list like the problem view of Zabbix in the popup to acknowledge them and, if you want, notifications, a sound or the popup for new problems.
```

Deutsch (nach dem Einreichen unter „Produktseite bearbeiten“ → Sprache Deutsch):
```
Zeigt die aktuellen Probleme deines selbst gehosteten Zabbix 8.0 in der Symbolleiste: die Zahl am Symbol, eine Liste wie die Problemansicht von Zabbix im Popup zum Bestätigen und auf Wunsch Benachrichtigung, Ton oder Popup bei neuen Problemen.
```

**Adresse des Add-ons:** `problemon`

**Beschreibung:** die Texte aus `CHROME.md`, Englisch als Standard, Deutsch als Übersetzung

**Kategorien:** Alerts & Updates (Benachrichtigungen & Updates)

**Kostenpflichtige Dienste oder zusätzliche Hardware:** nicht ankreuzen; Zabbix ist freie Software

**Support-E-Mail:** leer lassen
**Support-Website:** https://github.com/TripleT3005/Problemon/issues
**Homepage:** https://ckass.de/problemon/

**Lizenz:** MIT License

**Datenschutzrichtlinie:** „Dieses Add-on hat eine Datenschutzrichtlinie“ ankreuzen und eintragen:

English:
```
Problemon only connects to the Zabbix server whose address you enter, and only after you have allowed Firefox to access this address. It sends JSON-RPC requests to the Zabbix API of this server with your API token in the Authorization header and without cookies, and receives the problems, hosts, host groups and severity settings it shows. When you acknowledge a problem in the popup, it sends the acknowledgement and the message you write to this server.

The address, the API token, the settings and an own sound file, if you choose one, are stored in the local storage of the add-on in your Firefox profile and are not synced. The last result of a check is kept in the session storage until Firefox is closed.

Nothing is sent to the developer or to third parties. There is no telemetry, no tracking and no other network access. Website: https://ckass.de/problemon/
```

Deutsch:
```
Problemon verbindet sich nur mit dem Zabbix-Server, dessen Adresse du einträgst, und erst, nachdem du Firefox den Zugriff auf diese Adresse erlaubt hast. Es sendet JSON-RPC-Anfragen an die Zabbix-API dieses Servers, mit deinem API-Token im Header Authorization und ohne Cookies, und empfängt die Probleme, Hosts, Hostgruppen und Schweregrad-Einstellungen, die es anzeigt. Wenn du im Popup ein Problem bestätigst, sendet es die Bestätigung und die Nachricht, die du schreibst, an diesen Server.

Adresse, API-Token, Einstellungen und eine eigene Tondatei, falls du eine wählst, liegen im lokalen Speicher des Add-ons in deinem Firefox-Profil und werden nicht synchronisiert. Das letzte Ergebnis einer Prüfung bleibt im Sitzungsspeicher, bis Firefox geschlossen wird.

Nichts wird an den Entwickler oder an Dritte gesendet. Es gibt keine Telemetrie, kein Tracking und keine weiteren Netzwerkzugriffe. Website: https://ckass.de/problemon/
```

**Experimentell:** nicht ankreuzen

## 4. Hinweise für die Prüfung (Notes to Reviewer)
```
Problemon needs a self-hosted Zabbix 8.0 server and an API token; there is no public demo server. Without a server, the toolbar icon shows "?" and the popup asks to open the settings.

To test with a server, the repository contains a test environment with Zabbix 8.0 in Docker and a script that creates hosts, problems of every severity and an API token (see "Test environment" in https://github.com/TripleT3005/Problemon#test-environment):
1. docker compose -f tests/zabbix/compose.yaml up -d --wait
2. node tests/zabbix/seed.mjs
3. In the settings of the extension, enter http://localhost:8090 and the token from tests/zabbix/output/api-token.txt, then click "Save and connect" and allow the access.

Source code: the uploaded source archive is the GitHub release of this version. The scripts in extension/scripts are compiled from src/ with the TypeScript compiler (tsc, without bundler or minifier); all other files in the folder extension are used as they are. To build, install Node.js 22 or newer and run "npm ci" and "npm run build" in the top folder of the archive. The folder extension then holds the add-on; the uploaded ZIP contains its content plus the LICENSE.

Acknowledging: a click on "No" in the Ack column of the popup opens a dialog; "Acknowledge" sends event.acknowledge with the optional message to the same server.

Manifest warnings: the validation reports the permission "offscreen" and "background.service_worker" as unsupported. Both are only for Chrome and Edge, which get the same package. Firefox runs the background script from "background.scripts" and plays the alarm sound in its background page, so it ignores both.

Opening the popup: only if the user chooses it under "New problems" in the settings (off by default), the background script calls action.openPopup() when a check finds new problems. This needs Firefox 149 or later; in older versions the setting is disabled.

Sound: off by default. The built-in sounds are generated in code; an own MP3 file of up to 1 MB that the user chooses is kept in storage.local and only played locally.

The extension only sends requests to the Zabbix address entered by the user. data_collection_permissions declares authenticationInfo because the API token is sent to this server, and personalCommunications for the optional message the user writes when acknowledging a problem, which goes to the same server; nothing is sent to the developer or to third parties.
```

## 5. Bilder (nach dem Einreichen unter „Produktseite bearbeiten“ → Medien)
- Symbol: kommt aus dem Manifest
- Screenshots: `images/en/1` bis `5` (1280 × 800); Firefox-Add-ons kennt keine Screenshots je Sprache
