import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGraph } from '../src/graph.js';

const BASE = 'https://graph.microsoft.com/v1.0';
const SEL = '?$select=id,name,file,folder';

function fakeFetch(map) {
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url, headers: opts.headers || {} });
    const entry = map[url];
    if (!entry) return { ok: false, status: 404, json: async () => ({}), blob: async () => null };
    if (entry.status && entry.status !== 200) {
      return { ok: false, status: entry.status, json: async () => ({}), blob: async () => null };
    }
    return { ok: true, status: 200, json: async () => entry.body, blob: async () => entry.blob };
  };
  return { fetchImpl, calls };
}

const graphWith = (map) => {
  const f = fakeFetch(map);
  const graph = createGraph({ getToken: async () => 'TOK', fetchImpl: f.fetchImpl });
  return { graph, calls: f.calls };
};

test('listFolderImages gibt nur Bilddateien zurück', async () => {
  const { graph } = graphWith({
    [`${BASE}/me/drive/root:/Bilder:/children${SEL}`]: {
      body: { value: [
        { id: 'a', name: 'a.jpg', file: {} },
        { id: 'h', name: 'h.heic', file: {} },
      ] },
    },
  });
  const items = await graph.listFolderImages('/Bilder', false);
  assert.deepEqual(items.map((i) => i.id), ['a']);
});

test('listFolderImages steigt in Unterordner ab, wenn recursive', async () => {
  const { graph } = graphWith({
    [`${BASE}/me/drive/root:/Bilder:/children${SEL}`]: {
      body: { value: [
        { id: 'f1', name: 'Sub', folder: {} },
        { id: 'a', name: 'a.png', file: {} },
      ] },
    },
    [`${BASE}/me/drive/items/f1/children${SEL}`]: {
      body: { value: [{ id: 'b', name: 'b.gif', file: {} }] },
    },
  });
  const items = await graph.listFolderImages('/Bilder', true);
  assert.deepEqual(items.map((i) => i.id).sort(), ['a', 'b']);
});

test('listAlbumImages gibt bei leerer Antwort []', async () => {
  const { graph } = graphWith({
    [`${BASE}/me/drive/items/x/children${SEL}`]: { body: { value: [] } },
  });
  assert.deepEqual(await graph.listAlbumImages('x'), []);
});

test('listAlbums gibt nur Bundles mit bundle.album-Facet zurück', async () => {
  const { graph } = graphWith({
    [`${BASE}/me/drive/bundles?$select=id,name,bundle`]: {
      body: { value: [
        { id: 'al1', name: 'Urlaub', bundle: { childCount: 3, album: {} } },
        { id: 'other', name: 'Ordner', bundle: { childCount: 1 } },
        { id: 'al2', name: 'April 2023' },
      ] },
    },
  });
  const albums = await graph.listAlbums();
  assert.deepEqual(albums, [
    { id: 'al1', name: 'Urlaub', childCount: 3 },
    { id: 'al2', name: 'April 2023', childCount: undefined },
  ]);
});

test('downloadImage holt downloadUrl und lädt ohne Bearer-Header', async () => {
  const dl = 'https://public.example/file?sig=abc';
  const { graph, calls } = graphWith({
    [`${BASE}/me/drive/items/a`]: {
      body: { id: 'a', '@microsoft.graph.downloadUrl': dl },
    },
    [dl]: { body: null, blob: 'BLOB' },
  });
  assert.equal(await graph.downloadImage({ id: 'a', name: 'a.jpg' }), 'BLOB');
  assert.equal(calls[0].headers.Authorization, 'Bearer TOK');
  assert.equal(calls[1].headers.Authorization, undefined);
});

test('downloadImage fällt ohne downloadUrl auf /content mit Bearer-Header zurück', async () => {
  const { graph, calls } = graphWith({
    [`${BASE}/me/drive/items/a`]: { body: { id: 'a' } },
    [`${BASE}/me/drive/items/a/content`]: { body: null, blob: 'BLOB' },
  });
  assert.equal(await graph.downloadImage({ id: 'a', name: 'a.jpg' }), 'BLOB');
  assert.equal(calls[1].headers.Authorization, 'Bearer TOK');
});

test('downloadImage wirft bei 401 mit status', async () => {
  const { graph } = graphWith({
    [`${BASE}/me/drive/items/a`]: { status: 401 },
  });
  await assert.rejects(
    () => graph.downloadImage({ id: 'a', name: 'a.jpg' }),
    (err) => err.status === 401
  );
});
