# OneDrive-Diashow für Android-Tablet: Design

**Status:** vom Nutzer bestätigt (2026-12-25)

## Ziel

Ein Icon auf dem Android-Tablet startet eine Vollbild-Diashow mit Bildern aus dem privaten OneDrive des Nutzers. Die Anmeldung bei OneDrive erfolgt einmalig.

## Nicht-Ziele

- Keine Bearbeitung, kein Upload, kein Löschen von Bildern.
- Keine Offline-Nutzung.
- Kein Play-Store-Eintrag, keine APK.
- Keine Ordner- oder Albumauswahl über die Oberfläche außer der Albumliste (siehe Modi).

## Anti-Ziele

- Bilder dürfen nicht dauerhaft auf dem Gerät gespeichert werden und die App legt keinen eigenen Cache an (keine Service Worker, keine IndexedDB, kein Dateiablage). Der Browser darf selbst cachen.

## Einschränkungen

- Chrome auf Android. Die Seite muss über HTTPS laufen (GitHub Pages).
- Microsoft-Konto mit OneDrive. Die Entra-App-Registrierung (Typ SPA, Scope `Files.Read`) muss der Nutzer einmalig selbst anlegen, weil sie in seinem Microsoft-Konto liegt.

## Ansatz

Web-App (PWA): statische Seite ohne Build-Schritt, gehostet auf GitHub Pages, auf dem Tablet über "Zum Startbildschirm hinzufügen" installiert.

Verworfen:
- Native Android-App (Kotlin): mehr Aufwand, APK-Installation, für diesen Zweck unnötig.
- .NET MAUI: schwerer als eine Web-App, ebenfalls überdimensioniert.
- Fertige Diashow-App: Unterstützung für OneDrive und den Verzicht auf lokalen Speicher nicht sicher prüfbar.

## Modi

Standard ist **Album**. Der Modus wird in `config.js` gesetzt.

1. **Album** (Standard): Die App listet die OneDrive-Alben des Nutzers. Die Auswahl wird im Browser gespeichert. Ein Albumwechsel erfolgt in der App.
2. **Ordner**: Ein OneDrive-Ordnerpfad aus `config.js` (z. B. `/Bilder/Diashow`), optional mit Unterordnern.
3. **Fotos**: Alle Bilder im OneDrive. Der konkrete Graph-Endpunkt wird bei der Umsetzung geprüft.

## Ablauf

- Bilder in zufälliger Reihenfolge, Wechsel alle 10 Sekunden. Beides in `config.js` änderbar.
- Nur Dateien mit den Endungen jpg, jpeg, png, gif, webp.
- Bild wird per Graph geladen, als Blob-URL angezeigt und nach dem Wechsel per `URL.revokeObjectURL` freigegeben.
- Kleiner Button unten rechts öffnet die Albumliste (nur im Album-Modus).

## Anmeldung

- MSAL.js (browser), Redirect-Login, `cacheLocation: 'localStorage'`, damit das Login über Neustarts bestehen bleibt.
- Der MSAL-Token-Cache ist Authentifizierungszustand und kein Bildcache. Das ist meine Entscheidung und wird hier ausdrücklich genannt.

## Entscheidungen des Designers (zur Prüfung)

- Hosting auf GitHub Pages, öffentliches Repository. Im Code stehen keine Geheimnisse, nur die öffentliche Client-ID.
- Authority `consumers` (persönliche Microsoft-Konten).
- Unterordner im Ordner-Modus sind standardmäßig eingeschlossen.
- Die Albumwahl wird in `localStorage` unter dem Schlüssel `selectedAlbumId` gespeichert.

## Dateien

- `index.html`, `manifest.json`, `icon-192.png`, `icon-512.png`
- `config.js`: Konfiguration (Client-ID, Modus, Ordnerpfad, Intervall, Zufall)
- `src/logic.js`: reine Funktionen (Dateifilter, Reihenfolge, Pfad-URLs, Seitenabruf)
- `src/graph.js`: Graph-Aufrufe
- `src/auth.js`: MSAL-Anmeldung
- `src/app.js`: Oberfläche und Diashow
- `tests/logic.test.js`, `tests/graph.test.js`: Tests mit `node --test`
- `package.json` (nur `"type": "module"` und Testskript), `README.md`

## Offen, nur durch den Nutzer

- Client-ID der Entra-App in `config.js` eintragen (nach der einmaligen Registrierung).
- Ordnerpfad, falls der Ordner-Modus genutzt wird.
