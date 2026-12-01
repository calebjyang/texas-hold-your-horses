import { readFile, writeFile, readdir } from 'node:fs/promises';

const root = new URL('../build/', import.meta.url);
const html = await readFile(new URL('index.html', root), 'utf8');
const script = html.match(/<script type="module"[^>]+src="\/([^"]+)"><\/script>/);
const style = html.match(/<link rel="stylesheet"[^>]+href="\/([^"]+)">/);
const assets = await readdir(new URL('assets/', root));
if (!script || !style || assets.length !== 2) throw new Error('Offline build expects a single JS and CSS asset');
const js = await readFile(new URL(script[1], root), 'utf8');
const css = await readFile(new URL(style[1], root), 'utf8');
const offline = html.replace(script[0], '').replace(style[0], () => `<style>${css}</style>`)
  .replace('</body>', () => `<script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script>\n</body>`);
await writeFile(new URL('Play Texas Hold Your Horses.html', root), offline);
