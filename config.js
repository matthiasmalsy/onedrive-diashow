export const config = {
  clientId: 'HIER_CLIENT_ID_EINTRAGEN',
  authority: 'https://login.microsoftonline.com/consumers',
  redirectUri: window.location.origin + window.location.pathname,
  // album: Albumliste · folder: folderPath · photos: alle Bilder
  source: 'album',
  folderPath: '/Bilder/Diashow',
  recursive: true,
  intervalSeconds: 10,
  shuffle: true,
};
