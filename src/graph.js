import { folderChildrenPath, isImageName, collectPages } from './logic.js';

const BASE = 'https://graph.microsoft.com/v1.0';
const SEL = '?$select=id,name,file,folder';
// Fotos-Modus: Suche je Bildendung, weil es keinen Endpunkt für "alle Bilder" gibt.
// special/photos liefert nur den Kamera-Ordner und wurde deshalb verworfen.
const PHOTO_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp'];

export function createGraph({ getToken, fetchImpl = fetch }) {
  async function authorizedFetch(url) {
    const token = await getToken();
    const res = await fetchImpl(url.startsWith('http') ? url : BASE + url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw Object.assign(new Error(`Graph-Fehler ${res.status}`), { status: res.status });
    }
    return res;
  }

  async function request(url) {
    return (await authorizedFetch(url)).json();
  }

  const fetchJson = (url) => request(url);
  const imagesOnly = (items) => items.filter((i) => i.file && isImageName(i.name));

  async function listChildrenImages(url, recursive) {
    const children = await collectPages(url, fetchJson);
    const images = imagesOnly(children);
    if (!recursive) return images;
    const folders = children.filter((i) => i.folder);
    for (const folder of folders) {
      images.push(...await listChildrenImages(`/me/drive/items/${folder.id}/children${SEL}`, true));
    }
    return images;
  }

  return {
    listFolderImages(path, recursive) {
      return listChildrenImages(folderChildrenPath(path) + SEL, recursive);
    },

    async listAlbums() {
      console.log('[albums] Lade Bundles von /me/drive/bundles …');
      const bundles = await collectPages(`/me/drive/bundles?$select=id,name,bundle`, fetchJson);
      console.log(`[albums] ${bundles.length} Bundles empfangen`, JSON.stringify(bundles, null, 2));
      const albums = bundles
        .filter((b) => !b.bundle || b.bundle.album)
        .map((b) => ({ id: b.id, name: b.name, childCount: b.bundle?.childCount }));
      console.log(`[albums] ${albums.length} davon sind Alben`, albums);
      return albums;
    },


    listAlbumImages(albumId) {
      return listChildrenImages(`/me/drive/items/${albumId}/children${SEL}`, false);
    },

    async listPhotos() {
      const seen = new Map();
      for (const ext of PHOTO_EXTENSIONS) {
        const url = `/me/drive/root/search(q='.${ext}')${SEL}`;
        for (const item of imagesOnly(await collectPages(url, fetchJson))) {
          seen.set(item.id, item);
        }
      }
      return [...seen.values()];
    },

    async downloadImage(item) {
      console.log('[albums] Download startet', item.id, item.name);
      try {
        const meta = await request(`/me/drive/items/${item.id}`);
        const downloadUrl = meta['@microsoft.graph.downloadUrl'];
        console.log('[albums] Item-Metadaten', item.id, { keys: Object.keys(meta), hasDownloadUrl: Boolean(downloadUrl) });

        let res;
        if (downloadUrl) {
          res = await fetchImpl(downloadUrl);
        } else {
          console.warn('[albums] Keine downloadUrl, lade über /content', item.id);
          res = await authorizedFetch(`/me/drive/items/${item.id}/content`);
        }
        console.log('[albums] Antwort', item.id, { status: res.status, type: res.headers?.get?.('content-type') });
        if (!res.ok) {
          throw Object.assign(new Error(`Download fehlgeschlagen (${res.status})`), { status: res.status });
        }
        const blob = await res.blob();
        console.log('[albums] Download fertig', item.id, { bytes: blob.size, type: blob.type });
        return blob;
      } catch (err) {
        console.error('[albums] Download fehlgeschlagen', item.id, err.status ?? '', err.message, err);
        throw err;
      }
    },

  };
}
