const IMAGE_EXT = /\.(jpe?g|png|gif|webp)$/i;

export function isImageName(name) {
  return IMAGE_EXT.test(name);
}

export function shuffle(items, random = Math.random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function nextIndex(current, length) {
  if (length === 0) return 0;
  return (current + 1) % length;
}

export function folderChildrenPath(path) {
  const segments = path.split('/').filter((s) => s.length > 0).map(encodeURIComponent);
  return `/me/drive/root:/${segments.join('/')}:/children`;
}

export async function collectPages(firstUrl, fetchJson) {
  const items = [];
  let url = firstUrl;
  while (url) {
    const page = await fetchJson(url);
    items.push(...page.value);
    url = page['@odata.nextLink'];
  }
  return items;
}
