export const config = {
  clientId: '94a21ead-27d8-479b-9483-5e3133349f71',
  authority: 'https://login.microsoftonline.com/consumers',
  redirectUri: window.location.origin + window.location.pathname,
  // album: Albumliste · folder: folderPath · photos: alle Bilder
  source: 'album',
  folderPath: '/Bilder/Diashow',
  recursive: true,
  intervalSeconds: 10,
  shuffle: true,
};
