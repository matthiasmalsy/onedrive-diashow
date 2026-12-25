# OneDrive-Diashow

Vollbild-Diashow mit Bildern aus deinem privaten OneDrive, als Web-App auf dem Android-Tablet (Chrome). Die App speichert keine Bilder und legt keinen eigenen Cache an.

## 1. Einmalige Entra-App-Registrierung

1. https://entra.microsoft.com öffnen und mit deinem persönlichen Microsoft-Konto anmelden.
2. App-Registrierung neu anlegen, Name `OneDrive Diashow`.
3. Unterstützte Kontotypen: "Persönliche Microsoft-Konten (nur)".
4. Plattform "Single-page application", Redirect-URI `https://<benutzer>.github.io/<repo>/`.
5. API-Berechtigungen, Microsoft Graph, delegiert: `Files.Read`.
6. Die Application (client) ID kopieren.

Die Client-ID ist öffentlich und darf ins Repository.

## 2. Konfiguration

In `config.js`:

- `clientId`: die Client-ID aus Schritt 1.
- `source`: `'album'` (Standard, Albumliste in der App), `'folder'` (Ordner aus `folderPath`), oder `'photos'` (alle Bilder).
- `folderPath`: Ordnerpfad, z. B. `/Bilder/Diashow`. Nur im Ordner-Modus.
- `recursive`: Unterordner einbeziehen (Standard `true`).
- `intervalSeconds`: Wechselintervall in Sekunden (Standard `10`).
- `shuffle`: zufällige Reihenfolge (Standard `true`).

Der Fotos-Modus sucht über Graph nach den Dateiendungen `jpg`, `jpeg`, `png`, `gif`, `webp`. Die Suche ist eine Textsuche, daher können einzelne Dateien fehlen oder zusätzlich auftauchen.

## 3. Veröffentlichung auf GitHub Pages

1. Repository öffentlich machen (im Code stehen keine Geheimnisse).
2. Settings, Pages, Quelle: Branch `main`, Ordner `/ (root)`.
3. Die URL `https://<benutzer>.github.io/<repo>/` muss mit der Redirect-URI aus Schritt 1 übereinstimmen.

## 4. Installation auf dem Tablet

1. Seite in Chrome öffnen und anmelden.
2. Menü (drei Punkte), "Zum Startbildschirm hinzufügen".
3. Das Icon startet die Diashow im Vollbild.

Im Album-Modus öffnet der Button unten rechts die Albumliste. Die Albumwahl wird im Browser gespeichert.

## Hinweis zum Cache

Die App selbst cacht keine Bilder. Chrome darf Bilder im eigenen Cache halten, das lässt sich in den Chrome-Einstellungen über "Browserdaten löschen" leeren. Die Anmeldung wird im Browser gespeichert (MSAL-Token), damit sie Neustarts übersteht. Das ist Authentifizierungszustand, kein Bildcache.

## Tests

```
npm test
```
