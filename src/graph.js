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
      const meta = await request(`/me/drive/items/${item.id}`);
      const downloadUrl = meta['@microsoft.graph.downloadUrl'];
      if (!downloadUrl) {
        console.warn('[albums] Keine downloadUrl für Bild, lade über /content', item.id);
        return (await authorizedFetch(`/me/drive/items/${item.id}/content`)).blob();
      }
      const res = await fetchImpl(downloadUrl);
      if (!res.ok) {
        throw Object.assign(new Error(`Download fehlgeschlagen (${res.status})`), { status: res.status });
      }
      return res.blob();
    },

  };
}
