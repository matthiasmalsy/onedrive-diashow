import { config } from '../config.js';
import { initAuth } from './auth.js';
import { createGraph } from './graph.js';
import { nextIndex, shuffle } from './logic.js';

const ALBUM_KEY = 'selectedAlbumId';
const photo = document.getElementById('photo');
const message = document.getElementById('message');
const albumButton = document.getElementById('album-button');
const albumList = document.getElementById('album-list');

let auth;
let graph;
let items = [];
let index = -1;
let timer = null;
let currentUrl = null;
let generation = 0;

function setMessage(text) {
  message.textContent = text;
}

function clearPhoto() {
  photo.removeAttribute('src');
  if (currentUrl) URL.revokeObjectURL(currentUrl);
  currentUrl = null;
}

async function handleError(err) {
  if (err.status === 401) {
    setMessage('Anmeldung erforderlich …');
    await auth.signIn();
    return;
  }
  setMessage(`Fehler: ${err.message}`);
}

async function loadSource() {
  let list;
  if (config.source === 'album') {
    list = await graph.listAlbumImages(localStorage.getItem(ALBUM_KEY));
    console.log(`[albums] ${list.length} Bilder im Album ${localStorage.getItem(ALBUM_KEY)} geladen`);
  } else if (config.source === 'folder') {
    list = await graph.listFolderImages(config.folderPath, config.recursive);
  } else {
    list = await graph.listPhotos();
  }
  items = config.shuffle ? shuffle(list) : list;
  index = -1;
}

async function showNext() {
  const gen = generation;
  if (items.length === 0) {
    clearPhoto();
    setMessage('Keine Bilder in dieser Quelle');
    return;
  }
  index = nextIndex(index, items.length);
  try {
    const blob = await graph.downloadImage(items[index]);
    if (gen !== generation) return;
    const url = URL.createObjectURL(blob);
    const previous = currentUrl;
    currentUrl = url;
    photo.src = url;
    if (previous) URL.revokeObjectURL(previous);
    setMessage('');
  } catch (err) {
    if (gen === generation) await handleError(err);
  }
}

function restartTimer() {
  clearInterval(timer);
  timer = setInterval(showNext, config.intervalSeconds * 1000);
}

async function play() {
  generation++;
  clearInterval(timer);
  try {
    await loadSource();
  } catch (err) {
    await handleError(err);
    return;
  }
  restartTimer();
  showNext();
}


async function showAlbumList() {
  albumList.textContent = '';
  console.log('[albums] Album-Button geklickt');
  try {
    const albums = await graph.listAlbums();
    if (albums.length === 0) {
      console.warn('[albums] Keine Alben gefunden');
      setMessage('Keine Alben gefunden');
      return;
    }
    console.log(`[albums] Zeige Albumliste mit ${albums.length} Einträgen`);
    for (const album of albums) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = album.childCount == null ? album.name : `${album.name} (${album.childCount})`;
      button.addEventListener('click', () => chooseAlbum(album.id));
      albumList.append(button);
    }
  } catch (err) {
    console.error('[albums] Abruf fehlgeschlagen', err.status ?? '', err);
    await handleError(err);
    return;
  }
  albumList.classList.add('open');
}

async function chooseAlbum(id) {
  localStorage.setItem(ALBUM_KEY, id);
  albumList.classList.remove('open');
  await play();
}

async function start() {
  auth = await initAuth(config);
  graph = createGraph({ getToken: auth.getToken });
  albumButton.hidden = config.source !== 'album';
  albumButton.addEventListener('click', showAlbumList);

  if (config.source === 'album' && !localStorage.getItem(ALBUM_KEY)) {
    await showAlbumList();
    return;
  }
  await play();
}

start().catch(handleError);
