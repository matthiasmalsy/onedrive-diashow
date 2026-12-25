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
