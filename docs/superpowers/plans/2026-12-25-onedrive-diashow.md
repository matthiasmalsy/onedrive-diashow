# OneDrive-Diashow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine statische Web-App, die auf einem Android-Tablet als Vollbild-Diashow aus einem privaten OneDrive (Alben, Ordner oder alle Fotos) läuft und ohne eigenen Bildcache auskommt.

**Architecture:** Reine HTML/JS-Seite ohne Build-Schritt, ES-Module im Browser. Pure Logik in `src/logic.js` ist mit `node --test` testbar. Graph-Aufrufe in `src/graph.js` bekommen `fetch` und Token injiziert, damit sie ohne Netz getestet werden können. MSAL.js übernimmt Anmeldung und Token-Erneuerung.

**Tech Stack:** HTML, ES-Module, MSAL.js (browser, per CDN), Microsoft Graph v1.0, Node 18+ nur für Tests (`node --test`), GitHub Pages zum Hosten, Web-App-Manifest für Icon und Vollbild.

**Spec:** `docs/superpowers/specs/2026-12-25-onedrive-diashow-design.md`

## Global Constraints

- Die App legt keinen eigenen Bild- oder Datencache an: kein Service Worker, kein IndexedDB, keine Dateien. Bilder nur als Blob-URL im Speicher, nach dem Wechsel mit `URL.revokeObjectURL` freigeben.
- Erlaubte Bildendungen exakt: `jpg`, `jpeg`, `png`, `gif`, `webp` (Groß-/Kleinschreibung egal).
- Wechselintervall Standard: `10` Sekunden.
- Graph-Scope exakt: `Files.Read`.
- Authority exakt: `https://login.microsoftonline.com/consumers`.
- Standard-Modus exakt: `album`. Weitere Werte: `folder`, `photos`.
- Keine Abhängigkeiten außer MSAL.js (CDN) und Node-Testrunner.

## Review Focus

1. Album ohne Bilder: Die App zeigt "Keine Bilder in dieser Quelle" und stürzt nicht ab. Test: Task 1 (`nextIndex` mit Länge 0) und Task 2 (leere Liste → leere Auswahl).
2. Ordner oder Album mit mehr als einer Seite (über 200 Einträge, `@odata.nextLink`): Alle Einträge werden geladen. Test: Task 1 (`collectPages` mit zwei Seiten).
3. Nicht unterstützte Dateien (HEIC, Videos, Dokumente) im Ordner: werden übersprungen und nie als kaputtes Bild angezeigt. Test: Task 1 (`isImageName`).
4. Ordnerpfad mit Leerzeichen oder Umlauten (z. B. `/Bilder/Mein Urlaub/Äpfel`): wird korrekt kodiert. Test: Task 1 (`folderChildrenPath`).
5. Netz- oder Tokenfehler während der Diashow: Fehler wird als Meldung angezeigt, die Diashow läuft beim nächsten Intervall weiter, und ein 401 löst eine erneute Anmeldung aus. Test: Task 2 (`downloadImage` wirft bei 401 mit `status`).

---

### Task 1: Projekt-Grundgerüst und reine Logik

**Files:**
- Create: `package.json`
- Create: `src/logic.js`
- Create: `tests/logic.test.js`

**Interfaces:**
- Consumes: nichts
- Produces (aus `src/logic.js`):
  - `isImageName(name: string): boolean`
  - `shuffle<T>(items: T[], random?: () => number): T[]` gibt neue Liste zurück, Original unverändert
  - `nextIndex(current: number, length: number): number` gibt `0` zurück, wenn `length` 0 ist, sonst `(current + 1) % length`
  - `folderChildrenPath(path: string): string` gibt z. B. `/me/drive/root:/Bilder/Mein%20Urlaub/%C3%84pfel:/children` zurück
  - `collectPages(firstUrl: string, fetchJson: (url: string) => Promise<{value: any[], '@odata.nextLink'?: string}>): Promise<any[]>`

- [ ] **Step 1: Git-Repository und package.json anlegen**

Das Repository existiert bereits (Wurzel `/workspace/src/AndroidViewer`), kein `git init`. `package.json` im Projektwurzelverzeichnis mit exakt `{"type":"module","scripts":{"test":"node --test"}}` anlegen (ohne Verzeichnisargument: Node 22 akzeptiert `node --test tests/` nicht mehr, Discovery findet `tests/*.test.js`) (nur diese Felder, wie in der Spec festgelegt).
Expected: `package.json` existiert und `git status` zeigt sie als neue Datei.

- [ ] **Step 2: Failing tests schreiben**

In `tests/logic.test.js` mit `node:test` und `node:assert/strict`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isImageName, shuffle, nextIndex, folderChildrenPath, collectPages } from '../src/logic.js';

test('isImageName akzeptiert erlaubte Endungen unabhängig von Groß-/Kleinschreibung', () => {
  assert.equal(isImageName('A.JPG'), true);
  assert.equal(isImageName('b.webp'), true);
  assert.equal(isImageName('IMG.HEIC'), false);
  assert.equal(isImageName('clip.mp4'), false);
  assert.equal(isImageName('notiz.docx'), false);
});

test('shuffle liefert alle Elemente und verändert das Original nicht', () => {
  const src = [1, 2, 3, 4];
  const out = shuffle(src, () => 0.5);
  assert.deepEqual([...out].sort(), [1, 2, 3, 4]);
  assert.deepEqual(src, [1, 2, 3, 4]);
});

test('nextIndex wrappt und ist bei Länge 0 sicher', () => {
  assert.equal(nextIndex(0, 3), 1);
  assert.equal(nextIndex(2, 3), 0);
  assert.equal(nextIndex(0, 0), 0);
});

test('folderChildrenPath kodiert Leerzeichen und Umlaute', () => {
  assert.equal(
    folderChildrenPath('/Bilder/Mein Urlaub/Äpfel'),
    '/me/drive/root:/Bilder/Mein%20Urlaub/%C3%84pfel:/children'
  );
});

test('collectPages folgt @odata.nextLink über mehrere Seiten', async () => {
  const pages = {
    'u1': { value: [1, 2], '@odata.nextLink': 'u2' },
    'u2': { value: [3] },
  };
  const out = await collectPages('u1', async (url) => pages[url]);
  assert.deepEqual(out, [1, 2, 3]);
});
```

- [ ] **Step 3: Test ausführen, Fehlschlag prüfen**

Run: `npm test`
Expected: FAIL, Modul `../src/logic.js` nicht gefunden.

- [ ] **Step 4: `src/logic.js` implementieren**

Alle fünf Funktionen exakt wie in Interfaces. `isImageName` prüft die Endung per Regex `/\.(jpe?g|png|gif|webp)$/i`. `shuffle` kopiert, dann Fisher-Yates mit `random` (Standard `Math.random`). `folderChildrenPath` teilt den Pfad an `/`, verwirft leere Segmente, kodiert jedes Segment mit `encodeURIComponent`. `collectPages` sammelt `value` und folgt `@odata.nextLink`, bis keiner mehr da ist.

- [ ] **Step 5: Tests ausführen, Erfolg prüfen**

Run: `npm test`
Expected: PASS, alle fünf Tests grün.

- [ ] **Step 6: Commit**

```bash
git add package.json src/logic.js tests/logic.test.js
git commit -m "feat: add pure slideshow logic with tests"
```

---

### Task 2: Graph-Zugriff

**Files:**
- Create: `src/graph.js`
- Create: `tests/graph.test.js`

**Interfaces:**
- Consumes: `folderChildrenPath`, `isImageName`, `collectPages` aus `src/logic.js` (Task 1)
- Produces (aus `src/graph.js`):
  - `createGraph({ getToken: () => Promise<string>, fetchImpl?: typeof fetch }): Graph`
  - `Graph.listFolderImages(path: string, recursive: boolean): Promise<DriveItem[]>`
  - `Graph.listAlbums(): Promise<{id: string, name: string, childCount: number}[]>`
  - `Graph.listAlbumImages(albumId: string): Promise<DriveItem[]>`
  - `Graph.listPhotos(): Promise<DriveItem[]>`
  - `Graph.downloadImage(item: DriveItem): Promise<Blob>`
  - Fehler: `downloadImage` wirft `Error` mit Property `status` (Zahl) bei nicht-OK-Antwort.
  - `DriveItem` ist nur `{ id, name, file?, folder? }`, nur Bilddateien werden zurückgegeben.

- [ ] **Step 1: Verifizieren, welcher Endpunkt für Fotos funktioniert**

Über `web_fetch` die Graph-Doku zu `special folders` und zur Suche prüfen (`https://learn.microsoft.com/en-us/graph/api/driveitem-search`). Entscheiden: `GET /me/drive/special/photos/children` ist der Kandidat. Ist er nicht verfügbar oder leer, nimmt der Fotos-Modus `GET /me/drive/root/search(q='.jpg')` als Fallback und wird als Entscheidung im README vermerkt.
Expected: Ein konkreter Endpunkt steht fest und wird als Kommentar in `graph.js` an der Stelle von `listPhotos` festgehalten.

- [ ] **Step 2: Failing tests schreiben**

In `tests/graph.test.js` ein Fake-`fetchImpl` mit einer Map von URL auf Antwort. Tests:
- `listFolderImages('/Bilder', false)` gibt nur Bilddateien zurück (eine `.heic`-Datei fehlt im Ergebnis).
- `listFolderImages('/Bilder', true)` steigt in Unterordner ab (ein `folder`-Eintrag führt zu einem weiteren Abruf über `/me/drive/items/{id}/children`).
- `listAlbumImages('x')` bei leerer Antwort gibt `[]`.
- `listAlbums()` gibt nur Bundles mit gesetztem `album`-Facet zurück.
- `downloadImage` setzt `Authorization: Bearer <token>` und wirft bei 401 einen Error mit `status === 401`.

- [ ] **Step 3: Tests ausführen, Fehlschlag prüfen**

Run: `npm test`
Expected: FAIL, `src/graph.js` fehlt.

- [ ] **Step 4: `src/graph.js` implementieren**

Basis-URL `https://graph.microsoft.com/v1.0`. Jeder Aufruf holt das Token über `getToken()` und setzt `Authorization`. Listen nutzen `collectPages`. Endpunkte:
- Ordner: `folderChildrenPath(path)` plus `?$select=id,name,file,folder`.
- Unterordner: `/me/drive/items/{id}/children`.
- Alben: `/me/drive/bundles?$select=id,name,childCount,album`, Filter `album` client-seitig.
- Album-Bilder: `/me/drive/items/{id}/children?$select=id,name,file,folder`.
- Fotos: Endpunkt aus Step 1.
- Download: `/me/drive/items/{id}/content` mit `fetchImpl`, Antwort als `blob()`. Keine `cache`-Option setzen. Bei nicht-OK: `Object.assign(new Error(...), { status: res.status })` werfen.

Bilder nach jeder Liste mit `isImageName` filtern (nur Einträge mit `file`-Facet).

- [ ] **Step 5: Tests ausführen, Erfolg prüfen**

Run: `npm test`
Expected: PASS für alle Tests aus Task 1 und 2.

- [ ] **Step 6: Commit**

```bash
git add src/graph.js tests/graph.test.js
git commit -m "feat: add Microsoft Graph access for folders, albums and photos"
```

---

### Task 3: Konfiguration und Anmeldung

**Files:**
- Create: `config.js`
- Create: `src/auth.js`

**Interfaces:**
- Consumes: nichts aus anderen Tasks
- Produces:
  - `config.js` exportiert `config` mit den Feldern `clientId: string`, `authority: string`, `redirectUri: string`, `source: 'album' | 'folder' | 'photos'`, `folderPath: string`, `recursive: boolean`, `intervalSeconds: number`, `shuffle: boolean`.
  - `src/auth.js` exportiert `initAuth(config): Promise<{ getToken: () => Promise<string>, signIn: () => Promise<void> }>`.

- [ ] **Step 1: Manuell, durch den Nutzer: Entra-App registrieren**

Schritte (werden im README wiederholt):
1. https://entra.microsoft.com öffnen, mit dem persönlichen Microsoft-Konto anmelden.
2. App-Registrierung neu anlegen, Name `OneDrive Diashow`, Kontotypen "Personal Microsoft accounts only".
3. Plattform "Single-page application", Redirect-URI `https://<benutzer>.github.io/<repo>/`.
4. API-Berechtigungen, Microsoft Graph, delegiert: `Files.Read`.
5. Application (client) ID kopieren.
Expected: Client-ID liegt vor. Die Client-ID ist öffentlich und darf ins Repository.

- [ ] **Step 2: `config.js` anlegen**

```js
export const config = {
  clientId: 'HIER_CLIENT_ID_EINTRAGEN',
  authority: 'https://login.microsoftonline.com/consumers',
  redirectUri: window.location.origin + window.location.pathname,
  source: 'album',
  folderPath: '/Bilder/Diashow',
  recursive: true,
  intervalSeconds: 10,
  shuffle: true,
};
```

Kommentar nur bei `source` (Werte erklären), sonst keine Kommentare.

- [ ] **Step 3: `src/auth.js` implementieren**

`initAuth` lädt MSAL über das globale `msal` (Script-Tag in `index.html`, Version beim Einbinden auf dem CDN prüfen und fest eintragen). `PublicClientApplication` mit `clientId`, `authority`, `redirectUri`, `cache: { cacheLocation: 'localStorage' }`. Vor `getToken` ruft `handleRedirectPromise()` auf. `getToken` nutzt `acquireTokenSilent` mit Scope `Files.Read`, bei `InteractionRequiredAuthError` oder fehlendem Konto `acquireTokenRedirect`. `signIn` startet `loginRedirect` mit Scope `Files.Read`.

- [ ] **Step 4: Verifizieren**

Die Datei wird durch Task 4 im Browser geprüft. Hier nur Syntaxcheck: `node --check src/auth.js` schlägt bei ESM mit Browser-Globals nicht fehl, da nur Syntax geprüft wird.
Expected: Keine Syntaxfehler.

- [ ] **Step 5: Commit**

```bash
git add config.js src/auth.js
git commit -m "feat: add configuration and MSAL sign-in"
```

---

### Task 4: Oberfläche, Diashow und PWA-Icon

**Files:**
- Create: `index.html`
- Create: `manifest.json`
- Create: `icon-192.png`
- Create: `icon-512.png`
- Create: `src/app.js`

**Interfaces:**
- Consumes: `config` aus `config.js` (Task 3), `initAuth` aus `src/auth.js` (Task 3), `createGraph` aus `src/graph.js` (Task 2), `nextIndex`, `shuffle` aus `src/logic.js` (Task 1)
- Produces: Keine öffentlichen Exporte. `app.js` startet beim Laden von `index.html`.

- [ ] **Step 1: Icons erzeugen**

PowerShell mit `System.Drawing` erzeugt einfache PNGs (dunkler Hintergrund, weißer Kreis) in 192 und 512 Pixel. Expected: `icon-192.png` und `icon-512.png` existieren, Größe jeweils korrekt.

- [ ] **Step 2: `manifest.json`**

Felder: `name: "OneDrive Diashow"`, `short_name: "Diashow"`, `start_url: "./"`, `scope: "./"`, `display: "fullscreen"`, `background_color: "#000000"`, `theme_color: "#000000"`, Icons 192 und 512 mit `type: "image/png"`.

- [ ] **Step 3: `index.html`**

Body mit einem `<img id="photo">` (`object-fit: contain`, schwarzer Hintergrund, 100vw/100vh), einem `<div id="message">` für Meldungen, einem Button `#album-button` unten rechts (nur sichtbar im Album-Modus), einer Liste `#album-list` als Overlay. MSAL-Script per CDN vor `src/app.js`. `<link rel="manifest">`, `<meta name="viewport">`, `<meta name="apple-mobile-web-app-capable">` optional. `app.js` als `type="module"`.

- [ ] **Step 4: `src/app.js` implementieren**

Ablauf:
1. `initAuth(config)` aufrufen, `graph = createGraph({ getToken })` aufbauen.
2. Quelle laden je nach `config.source`: Album (gespeicherte `selectedAlbumId` aus `localStorage`, sonst Albumliste anzeigen), Ordner (`listFolderImages`), Fotos (`listPhotos`).
3. Liste mit `shuffle` mischen, wenn `config.shuffle`.
4. Timer alle `intervalSeconds`: `nextIndex`, Bild per `downloadImage` laden, Blob-URL setzen, alte Blob-URL mit `URL.revokeObjectURL` freigeben.
5. Bei leerer Liste: `#message` zeigt "Keine Bilder in dieser Quelle".
6. Bei Fehler im Timer: `#message` zeigt Fehlertext. Hat der Fehler `status === 401`, ruft die App `signIn()` auf. Sonst läuft der Timer weiter.
7. Albumliste: Tipp auf Album setzt `localStorage.selectedAlbumId` und lädt die Quelle neu.

Der Quellenlader, der Timer und die Fehlerbehandlung sind jeweils eine kleine Funktion.

- [ ] **Step 5: Im Browser prüfen**

Lokal `python -m http.server 8000` (oder `npx serve`) starten. Im Chrome-Devtools-Device-Modus (Pixel-Profil) öffnen, Anmeldung und Diashow durchspielen. Zusätzlich: Netz im Devtools auf "Offline" stellen, Meldung prüfen, dann wieder online, Diashow läuft weiter.
Expected: Bilder wechseln, Vollbild ohne Browserleiste nach Installation, Fehlermeldung bei Offline, kein Absturz.

- [ ] **Step 6: Commit**

```bash
git add index.html manifest.json icon-192.png icon-512.png src/app.js
git commit -m "feat: add fullscreen slideshow UI and PWA manifest"
```

---

### Task 5: README und Veröffentlichung

**Files:**
- Create: `README.md`

**Interfaces:**
- Consumes: alle Dateien aus Task 1 bis 4
- Produces: nichts

- [ ] **Step 1: `README.md` schreiben**

Inhalt in deutscher Sprache:
1. Einmalige Entra-App-Registrierung (Schritte aus Task 3, Step 1).
2. Client-ID in `config.js` eintragen. Ordnerpfad und Modus anpassen.
3. Veröffentlichung auf GitHub Pages (Repository öffentlich, Pages aus `main`, Root).
4. Installation auf dem Tablet: Seite in Chrome öffnen, Menü, "Zum Startbildschirm hinzufügen". Icon startet im Vollbild.
5. Hinweis zum Browser-Cache: Chrome darf Bilder zwischenspeichern, die App selbst nicht.
6. Tests: `npm test`.

- [ ] **Step 2: Gesamttest**

Run: `npm test`
Expected: Alle Tests grün.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: add setup and deployment guide"
```

---

## Self-Review Notes

- Spec-Abdeckung: Modi (Task 1 bis 2, 4), Anmeldung (Task 3), Ablauf und Vollbild (Task 4), Anti-Ziele (Global Constraints, Task 4), Hosting und Dokumentation (Task 5). Keine Lücke.
- Typen konsistent: `nextIndex`, `shuffle`, `isImageName`, `folderChildrenPath`, `collectPages` sind in Task 1 definiert und in Task 2 und 4 mit gleicher Signatur genutzt. `createGraph` und `initAuth` sind jeweils in Interfaces definiert.
- Offen bis zur Umsetzung: Fotos-Endpunkt (Task 2, Step 1) und MSAL-CDN-Version (Task 3, Step 3). Beides wird dort geprüft und festgehalten.
