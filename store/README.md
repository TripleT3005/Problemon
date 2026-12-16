# Store-Unterlagen

Unterlagen für den Chrome Web Store, Microsoft Edge Add-ons und Firefox-Add-ons. Der Ordner gehört nicht zur Erweiterung und ist nicht Teil der Release-ZIPs.

| Datei | Inhalt |
|---|---|
| `CHROME.md` | Eintrag, Texte und Datenschutz-Angaben für den Chrome Web Store |
| `EDGE.md` | Eintrag, Suchbegriffe und Prüfhinweis für Edge Add-ons |
| `FIREFOX.md` | Eintrag, Quellcode, Datenschutzrichtlinie und Prüfhinweis für Firefox-Add-ons |
| `screenshots.mjs` | Erzeugt alle Bilder in `images/` aus dem Test-Zabbix |
| `images/en/`, `images/de/` | Screenshots mit Bildunterschrift auf Englisch und Deutsch |
| `images/promo-small-440x280.png` | Kleine Werbekachel |
| `images/store-logo-300.png` | Store-Logo für Edge |

## Format
- Screenshots: 1280 × 800, PNG mit 24 Bit ohne Alpha (Chrome lehnt Bilder mit Alphakanal ab)
- Kleine Werbekachel: 440 × 280, ebenfalls ohne Alpha
- Chrome: bis zu 5 Screenshots, Händlersymbol 128 × 128 aus `../extension/icons/icon-128.png`
- Edge: bis zu 6 Screenshots, Store-Logo 300 × 300 (mit transparenten Ecken)
- Firefox: Screenshots aus `images/en`, das Symbol kommt aus dem Manifest

## Bilder neu erstellen

Die Bilder entstehen mit Testdaten aus dem Test-Zabbix in Docker, im selben Browser-Container wie die End-to-End-Tests. Die Adresse im Bild der Einstellungen ist durch `https://zabbix.example.com` ersetzt. Vorher die Testumgebung neu aufsetzen, weil die End-to-End-Tests ein zusätzliches Problem anlegen:

```
docker compose -f tests/zabbix/compose.yaml down -v
docker compose -f tests/zabbix/compose.yaml up -d --wait
node tests/zabbix/seed.mjs
docker compose -f tests/zabbix/compose.yaml --profile store run --rm store
```

Die Bildunterschriften stehen oben in `screenshots.mjs`. Danach die Bilder ansehen: Die Dauer und die Uhrzeit in den Bildern hängen vom Zeitpunkt der Aufnahme ab.

### Liste (Reihenfolge = Reihenfolge im Store)
| Datei | Inhalt |
|---|---|
| `1-problems.png` | Popup hell mit den unbestätigten Problemen |
| `2-filter.png` | Popup dunkel, gefiltert auf den Schweregrad „Hoch“ |
| `3-settings.png` | Einstellungen: Verbindung und Probleme |
| `4-groups.png` | Einstellungen: Hostgruppen, eine gezeigt und eine ausgeblendet |
| `5-alerts.png` | Einstellungen: neue Probleme mit Benachrichtigung, Popup und Ton |
