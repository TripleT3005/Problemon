# Changelog

All notable changes to Problemon for Zabbix, grouped by version in the style of [Keep a Changelog](https://keepachangelog.com/). The section of each version is used as its release notes (tag `v<version>`). Changes on `dev` that are not released yet are collected under [Unreleased] and move into the section of the next version.

Alle wichtigen Änderungen an Problemon for Zabbix, gegliedert nach Version im Stil von [Keep a Changelog](https://keepachangelog.com/de/). Der Abschnitt einer Version wird als ihre Release-Notizen verwendet (Tag `v<Version>`). Änderungen auf `dev`, die noch nicht veröffentlicht sind, stehen unter [Unreleased] und wandern mit der nächsten Version in deren Abschnitt.

## [Unreleased]

### English

#### Added
- The number on the icon can count only problems from a chosen severity.
- *Send test notification* in the settings shows whether your system displays notifications.

#### Changed
- Desktop notifications stay off until you switch them on; only then does the browser ask for the permission. Problemon can therefore also be installed where a policy blocks notifications. After an update, notifications that were on stay on.
- The acknowledgement status shows only unacknowledged problems by default; "All" moved to the end of the list.

#### Fixed
- A click on the card beside a setting no longer opens its list again or switches the desktop notification.
- Edge no longer shows its own reveal button in the API token field next to the Show button.

### Deutsch

#### Neu
- Die Zahl am Symbol kann nur Probleme ab einem gewählten Schweregrad zählen.
- *Testbenachrichtigung senden* in den Einstellungen zeigt, ob dein System Benachrichtigungen anzeigt.

#### Geändert
- Desktop-Benachrichtigungen bleiben aus, bis du sie einschaltest; erst dann fragt der Browser nach der Berechtigung. Dadurch lässt sich Problemon auch installieren, wo eine Richtlinie Benachrichtigungen sperrt. Nach einem Update bleiben eingeschaltete Benachrichtigungen an.
- Der Bestätigungsstatus zeigt standardmäßig nur unbestätigte Probleme; „Alle“ steht jetzt am Ende der Liste.

#### Behoben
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
