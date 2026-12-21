# Changelog

All notable changes to Problemon for Zabbix, grouped by version in the style of [Keep a Changelog](https://keepachangelog.com/). The section of each version is used as its release notes (tag `v<version>`). Changes on `dev` that are not released yet are collected under [Unreleased] and move into the section of the next version.

Alle wichtigen Änderungen an Problemon for Zabbix, gegliedert nach Version im Stil von [Keep a Changelog](https://keepachangelog.com/de/). Der Abschnitt einer Version wird als ihre Release-Notizen verwendet (Tag `v<Version>`). Änderungen auf `dev`, die noch nicht veröffentlicht sind, stehen unter [Unreleased] und wandern mit der nächsten Version in deren Abschnitt.

## [0.3.1] - 2026-12-21

### English

#### Added
- The desktop notification, the popup and the sound for new problems each have their own severity from which they start.
- The operational data can have a column of its own in the popup or be switched off, like in the problem widget of Zabbix.
- The problems in the popup can be sorted by time, severity or host.

#### Changed
- New problems are announced from *Warning* instead of *Average* by default; a severity saved by an earlier version stays and applies to all three.
- The popup shows the newest problems first instead of the most severe ones, like the dashboard of Zabbix; the settings bring the old order back.
- The settings button in the popup shows a gear instead of a symbol that looked like a sun.
- The settings point out that the filter by severity is gone when the severity tiles are switched off.
- The settings are divided into tabs, and the connection takes only one line once it works; *Change* opens it again.
- Releases contain one ZIP for Chrome and Edge and one for Firefox, each with only the manifest entries its browser reads; Edge Add-ons refused the shared ZIP.

#### Fixed
- Firefox checks regularly again after Problemon was switched off and on; before, the regular check stayed off until the browser was restarted.
- With more than 500 problems, an old problem that moves up into the list is no longer announced as new.
- When the address or the token is changed while the old server does not answer, its late error no longer replaces the new connection in the settings.
- In the popup, the keyboard focus stays on a severity tile or problem when the list is updated.

#### Security
- After a change of the Zabbix address, Problemon gives back the access to the old server.

### Deutsch

#### Neu
- Desktop-Benachrichtigung, Popup und Ton bei neuen Problemen haben jeweils einen eigenen Schweregrad, ab dem sie greifen.
- Die Betriebsdaten können im Popup eine eigene Spalte bekommen oder ganz wegfallen, wie im Problem-Widget von Zabbix.
- Die Probleme im Popup lassen sich nach Zeit, Schweregrad oder Host sortieren.

#### Geändert
- Neue Probleme werden standardmäßig ab *Warnung* statt ab *Durchschnittlich* gemeldet; ein von einer früheren Version gespeicherter Schweregrad bleibt und gilt für alle drei.
- Das Popup zeigt die neuesten Probleme zuerst statt der schwersten, wie das Dashboard von Zabbix; in den Einstellungen lässt sich die bisherige Sortierung wählen.
- Der Einstellungsknopf im Popup zeigt ein Zahnrad statt eines Symbols, das wie eine Sonne aussah.
- Die Einstellungen weisen darauf hin, dass mit ausgeschalteten Schweregrad-Kacheln auch der Filter nach Schweregrad wegfällt.
- Die Einstellungen sind in Reiter gegliedert, und die Verbindung nimmt nur noch eine Zeile ein, sobald sie steht; *Ändern* öffnet sie wieder.
- Releases enthalten eine ZIP-Datei für Chrome und Edge und eine für Firefox, jede nur mit den Manifest-Einträgen, die ihr Browser liest; Edge Add-ons hatte die gemeinsame ZIP-Datei abgelehnt.

#### Behoben
- Firefox fragt wieder regelmäßig ab, nachdem Problemon aus- und wieder eingeschaltet wurde; bisher blieb die regelmäßige Abfrage bis zum Neustart des Browsers aus.
- Bei mehr als 500 Problemen wird ein altes Problem, das in die Liste nachrückt, nicht mehr als neu gemeldet.
- Werden Adresse oder Token geändert, während der alte Server nicht antwortet, ersetzt dessen späte Fehlermeldung in den Einstellungen nicht mehr die neue Verbindung.
- Im Popup bleibt der Tastaturfokus auf einer Schweregrad-Kachel oder einem Problem, wenn die Liste aktualisiert wird.

#### Sicherheit
- Nach einer Änderung der Zabbix-Adresse gibt Problemon den Zugriff auf den alten Server zurück.

## [0.3.0] - 2026-12-16

### English

#### Added
- Problemon also runs in Firefox 140 or later and will be offered on Firefox Add-ons.
- The severity tiles in the popup can be slim, with only the numbers, or switched off in the settings.
- New problems blink in the popup for as long as Zabbix lets them blink; this can be switched off in the settings.
- The settings can show only or hide problems by host, problem name and tag, with `*` as a wildcard; the filters also apply to the number on the icon and to the notifications.
- A click on "No" in the popup acknowledges a problem in Zabbix, optionally with a message.
- The popup can open by itself for new problems, with only the new problems or with all problems and the new ones highlighted (Chrome and Edge 127 or later, Firefox 149 or later).
- New problems can play a sound: one of five built-in sounds or an own MP3 file.

#### Changed
- The settings collect everything about new problems in one section; the severity chosen for notifications now applies to the popup and the sound as well.

### Deutsch

#### Neu
- Problemon läuft auch in Firefox ab Version 140 und wird über die Firefox-Add-ons angeboten.
- Die Schweregrad-Kacheln im Popup lassen sich in den Einstellungen schmal, nur mit den Zahlen, darstellen oder ausschalten.
- Neue Probleme blinken im Popup so lange, wie Zabbix sie blinken lässt; das lässt sich in den Einstellungen abschalten.
- In den Einstellungen lassen sich Probleme nach Host, Problemname und Tag gezielt zeigen oder ausblenden, mit `*` als Platzhalter; die Filter gelten auch für die Zahl am Symbol und die Benachrichtigungen.
- Ein Klick auf „Nein“ im Popup bestätigt ein Problem in Zabbix, auf Wunsch mit einer Nachricht.
- Bei neuen Problemen kann sich das Popup von selbst öffnen, nur mit den neuen Problemen oder mit allen und den neuen hervorgehoben (Chrome und Edge ab Version 127, Firefox ab Version 149).
- Neue Probleme können einen Ton abspielen: einen von fünf eingebauten Tönen oder eine eigene MP3-Datei.

#### Geändert
- Die Einstellungen fassen alles zu neuen Problemen in einem Abschnitt zusammen; der für Benachrichtigungen gewählte Schweregrad gilt jetzt auch für Popup und Ton.

## [0.2.1] - 2026-12-09

### English

#### Fixed
- The host group summary in the settings no longer reads "1 groups".

### Deutsch

#### Behoben
- Die Zusammenfassung der Hostgruppen in den Einstellungen lautet nicht mehr „1 Gruppen“.

## [0.2.0] - 2026-12-09

### English

#### Added
- The settings warn below the address when it uses http, because the API token then travels through the network unencrypted.
- The number on the icon can count only problems from a chosen severity.
- *Send test notification* in the settings shows whether your system displays notifications.

#### Changed
- Desktop notifications stay off until you switch them on; only then does the browser ask for the permission. Problemon can therefore also be installed where a policy blocks notifications. After an update, notifications that were on stay on.
- The acknowledgement status shows only unacknowledged problems by default; "All" moved to the end of the list.
- Settings that only change how the problems are shown, such as the number on the icon, theme, language or notifications, take effect at once without asking Zabbix again.

#### Fixed
- Quick changes in a row in the settings, such as two severities clicked one after the other, are no longer lost.
- Switching a severity or a host group in the settings keeps the keyboard focus.
- If the server redirects to another address, for example from http to https, Problemon says so instead of reporting that the server cannot be reached.
- A click on the card beside a setting no longer opens its list again or switches the desktop notification.
- Edge no longer shows its own reveal button in the API token field next to the Show button.

### Deutsch

#### Neu
- Die Einstellungen warnen unter der Adresse, wenn sie http nutzt, weil das API-Token dann unverschlüsselt durchs Netz geht.
- Die Zahl am Symbol kann nur Probleme ab einem gewählten Schweregrad zählen.
- *Testbenachrichtigung senden* in den Einstellungen zeigt, ob dein System Benachrichtigungen anzeigt.

#### Geändert
- Desktop-Benachrichtigungen bleiben aus, bis du sie einschaltest; erst dann fragt der Browser nach der Berechtigung. Dadurch lässt sich Problemon auch installieren, wo eine Richtlinie Benachrichtigungen sperrt. Nach einem Update bleiben eingeschaltete Benachrichtigungen an.
- Der Bestätigungsstatus zeigt standardmäßig nur unbestätigte Probleme; „Alle“ steht jetzt am Ende der Liste.
- Einstellungen, die nur die Darstellung ändern, etwa Zahl am Symbol, Design, Sprache oder Benachrichtigungen, wirken sofort, ohne Zabbix erneut abzufragen.

#### Behoben
- Schnelle Änderungen hintereinander in den Einstellungen, etwa zwei direkt nacheinander angeklickte Schweregrade, gehen nicht mehr verloren.
- Beim Umschalten eines Schweregrads oder einer Hostgruppe in den Einstellungen bleibt der Tastaturfokus erhalten.
- Leitet der Server auf eine andere Adresse um, zum Beispiel von http auf https, meldet Problemon das, statt den Server als nicht erreichbar zu melden.
- Ein Klick auf die Karte neben einer Einstellung öffnet deren Liste nicht mehr erneut und schaltet die Desktop-Benachrichtigung nicht mehr um.
- Edge zeigt im Feld für das API-Token nicht mehr zusätzlich zum Knopf „Zeigen“ sein eigenes Auge an.

## [0.1.0] - 2026-12-09

### English

#### Added
- The toolbar icon shows the number of current problems in your Zabbix 8.0 in the colour of the most severe one, `?` until Problemon is set up and `!` if Zabbix cannot be reached.
- The popup lists the problems like the problem view of Zabbix, with time, host, operational data, duration and acknowledgement status. Tiles per severity filter the list, and a search finds hosts and problems.
- Links open the event, the problems of a host or the problem view in Zabbix.
- Problems hidden by dependencies and problems of disabled hosts and triggers are left out as in Zabbix; suppressed problems and symptoms only on request.
- Settings for the Zabbix address and API token, severities, acknowledgement status, host groups to show or hide (nested groups included), check interval and the number on the icon.
- Desktop notifications for new problems from a chosen severity.
- Severity names and colours come from your Zabbix. Light and dark mode use the colours of the Zabbix themes and follow the browser or your choice.
- English and German, following the browser or your choice.

### Deutsch

#### Neu
- Das Symbol in der Symbolleiste zeigt die Zahl der aktuellen Probleme deines Zabbix 8.0 in der Farbe des schwersten, `?`, solange Problemon nicht eingerichtet ist, und `!`, wenn Zabbix nicht erreichbar ist.
- Das Popup listet die Probleme wie die Problemansicht von Zabbix auf, mit Zeit, Host, Betriebsdaten, Dauer und Bestätigungsstatus. Kacheln je Schweregrad filtern die Liste, eine Suche findet Hosts und Probleme.
- Links öffnen das Ereignis, die Probleme eines Hosts oder die Problemansicht in Zabbix.
- Durch Abhängigkeiten verdeckte Probleme und Probleme deaktivierter Hosts und Trigger fehlen wie in Zabbix; unterdrückte Probleme und Symptome nur auf Wunsch.
- Einstellungen für Zabbix-Adresse und API-Token, Schweregrade, Bestätigungsstatus, ein- oder auszublendende Hostgruppen (auch verschachtelte), Prüfabstand und die Zahl am Symbol.
- Desktop-Benachrichtigungen für neue Probleme ab einem gewählten Schweregrad.
- Namen und Farben der Schweregrade kommen aus deinem Zabbix. Heller und dunkler Modus nutzen die Farben der Zabbix-Designs und folgen dem Browser oder deiner Wahl.
- Englisch und Deutsch, passend zum Browser oder nach deiner Wahl.
