import { readFile } from 'node:fs/promises';

const iconModule = await readFile(new URL('../utils/site-icons.js', import.meta.url), 'utf8');
const iconSources = await Promise.all([...iconModule.matchAll(/^import (\w+) from "(\.\.\/assets\/[^?]+)\?inline";/gm)].map(async ([, name, path]) =>
  [name, `data:image/${path.endsWith(".svg") ? "svg+xml" : "png"};base64,${(await readFile(new URL(path, new URL('../utils/site-icons.js', import.meta.url)))).toString('base64')}`]));
export const fixtureSiteIcons = Object.fromEntries(iconSources);
