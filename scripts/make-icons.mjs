// Ikon PWA dari logo resmi Hutan Kertas (public/brand/hk-logo-white.svg) di atas hijau #00674F.
// Dirender Chrome headless (tanpa dependensi):  node scripts/make-icons.mjs
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TMP = join(ROOT, '.tmp', 'icons');
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
mkdirSync(TMP, { recursive: true });
const svg = readFileSync(join(ROOT, 'public/brand/hk-logo-white.svg'), 'utf8');
const logo = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

// Logo 2:1 selebar 70% → sudut-sudutnya tetap di dalam zona aman ikon maskable (lingkaran 80%).
const html = (size) => `<!doctype html><html><body style="margin:0;width:${size}px;height:${size}px;background:#00674f;display:grid;place-items:center;overflow:hidden">
<img src="${logo}" style="width:${Math.round(size * 0.7)}px;height:auto;display:block;transform:translateY(-3%)"></body></html>`;

function render(size, out) {
  const page = join(TMP, `icon-${size}.html`);
  writeFileSync(page, html(size));
  const png = join(TMP, `icon-${size}.png`);
  rmSync(png, { force: true });
  execFileSync(CHROME, ['--headless=new', '--no-proxy-server', '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${size},${size}`, `--screenshot=${png}`, pathToFileURL(page).href], { stdio: 'ignore', timeout: 60_000 });
  copyFileSync(png, join(ROOT, out));
  console.log(out);
}

render(512, 'public/icons/icon-512.png');
render(512, 'public/icons/icon-maskable-512.png');
render(192, 'public/icons/icon-192.png');
render(180, 'src/app/apple-icon.png');
render(64, 'src/app/icon.png');
