// E2E HK-RIS lewat UI sungguhan (Chrome DevTools Protocol, tanpa dependensi).
//
//   node scripts/flows.mjs [baseUrl]        bawaan http://localhost:3440
//
// Butuh server dengan SEED_DEMO=on (akun hr/owner + DEMO_PASSWORD). Kredensial uji dibaca dari
// env HK_HR_PASSWORD (bawaan: DEMO_PASSWORD di file env lokal yang diberikan lewat HK_ENV_FILE).
// Kamera = perangkat palsu Chrome; GPS = Emulation.setGeolocationOverride.
// Alur: HR membuat shift uji + karyawan baru → karyawan login pertama (ganti PIN, setuju privasi)
// → absen di luar area (ditolak) → akurasi buruk (ditolak) → di area (diterima) → pulang
// → HR membuka foto (tercatat audit) → Owner & karyawan lain ditolak → CSV & laporan cocok.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '.tmp', 'flows');
const BASE = process.argv[2] ?? 'http://localhost:3440';
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const PORT = 9351;
const envFile = process.env.HK_ENV_FILE;
const env = envFile ? JSON.parse(readFileSync(envFile, 'utf8')) : {};
const DEMO_PW = process.env.HK_HR_PASSWORD ?? env.DEMO_PASSWORD;
const DEMO_PIN = env.DEMO_PIN;
if (!DEMO_PW) throw new Error('Set HK_ENV_FILE (file env lokal) atau HK_HR_PASSWORD');

// Pin Hutan Kertas + offset utara dalam meter.
const HK = { lat: -6.3633882, lng: 107.3316122 };
const north = (m) => ({ lat: HK.lat + m / 111_195, lng: HK.lng });

mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${detail}` : ''}`);
};

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method) for (const fn of listeners.get(msg.method) ?? []) fn(msg.params);
  };
  const ready = new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  return {
    ready,
    send: (method, params = {}) =>
      new Promise((resolve, reject) => {
        const n = ++id;
        pending.set(n, { resolve, reject });
        ws.send(JSON.stringify({ id: n, method, params }));
      }),
    on: (m, fn) => listeners.set(m, [...(listeners.get(m) ?? []), fn]),
    once: (m, timeout = 30000) =>
      new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error(`timeout ${m}`)), timeout);
        const fn = (p) => {
          clearTimeout(t);
          listeners.set(m, (listeners.get(m) ?? []).filter((x) => x !== fn));
          resolve(p);
        };
        listeners.set(m, [...(listeners.get(m) ?? []), fn]);
      }),
    close: () => ws.close(),
  };
}

let chrome;
let browser;
async function startBrowser() {
  if (!CHROME) throw new Error('Chrome/Edge tidak ditemukan');
  const profile = join(OUT, 'chrome-profile');
  rmSync(profile, { recursive: true, force: true });
  chrome = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--no-proxy-server',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--lang=id-ID',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  let v;
  for (let i = 0; i < 60 && !v; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) v = await r.json();
    } catch {
      /* belum */
    }
    if (!v) await sleep(200);
  }
  if (!v) throw new Error('Chrome headless tidak merespons');
  browser = connect(v.webSocketDebuggerUrl);
  await browser.ready;
}

/** Tab di browser context sendiri (cookie terpisah per peran). */
async function openTab(name, view = { width: 1366, height: 900, mobile: false }) {
  const { browserContextId } = await browser.send('Target.createBrowserContext', {});
  await browser.send('Browser.grantPermissions', { origin: new URL(BASE).origin, browserContextId, permissions: ['geolocation', 'videoCapture'] });
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const page = connect(`ws://127.0.0.1:${PORT}/devtools/page/${targetId}`);
  await page.ready;
  const errors = [];
  page.on('Runtime.exceptionThrown', (p) => errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text));
  page.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') errors.push(p.args.map((a) => a.value ?? a.description ?? '').join(' '));
  });
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  await page.send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile });
  const tab = {
    name,
    errors,
    async eval(expr) {
      const r = await page.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(`[${name}] eval: ${r.exceptionDetails.exception?.description?.split('\n')[0] ?? r.exceptionDetails.text}`);
      return r.result.value;
    },
    async goto(path) {
      const loaded = page.once('Page.loadEventFired', 45000);
      await page.send('Page.navigate', { url: BASE + path });
      await loaded;
      await sleep(250);
    },
    async url() {
      return tab.eval('location.pathname');
    },
    async waitFor(expr, timeout = 20000, label = expr) {
      const t0 = Date.now();
      while (Date.now() - t0 < timeout) {
        if (await tab.eval(`(() => { try { return Boolean(${expr}); } catch { return false; } })()`)) return true;
        await sleep(200);
      }
      throw new Error(`[${name}] timeout menunggu: ${label}`);
    },
    async waitText(text, timeout = 20000) {
      return tab.waitFor(`document.body.innerText.includes(${JSON.stringify(text)})`, timeout, `teks "${text}"`);
    },
    /** Isi input/select lewat setter asli + event, sesuai cara React membaca perubahan. */
    async fill(selector, value) {
      await tab.eval(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) throw new Error('tidak ada ' + ${JSON.stringify(selector)});
        const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
    },
    async click(selector) {
      await tab.eval(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) throw new Error('tidak ada ' + ${JSON.stringify(selector)}); el.click(); })()`);
    },
    async clickText(text, tag = 'button') {
      await tab.eval(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(tag)})].find((b) => b.innerText.includes(${JSON.stringify(text)})); if (!el) throw new Error('tidak ada tombol ' + ${JSON.stringify(text)}); el.click(); })()`);
    },
    async geo(p, accuracy) {
      await page.send('Emulation.setGeolocationOverride', { latitude: p.lat, longitude: p.lng, accuracy });
    },
    async shot(file, fullPage = false) {
      let clip;
      if (fullPage) {
        const h = await tab.eval('document.documentElement.scrollHeight');
        await page.send('Emulation.setDeviceMetricsOverride', { width: view.width, height: Math.min(h, 4000), deviceScaleFactor: 1, mobile: view.mobile });
        clip = { x: 0, y: 0, width: view.width, height: Math.min(h, 4000), scale: 1 };
      }
      const r = await page.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
      writeFileSync(join(OUT, file), Buffer.from(r.data, 'base64'));
      if (fullPage) await page.send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: 1, mobile: view.mobile });
    },
    async fetchStatus(path) {
      return tab.eval(`fetch(${JSON.stringify(path)}, { redirect: 'manual' }).then((r) => r.status)`);
    },
  };
  return tab;
}

async function login(tab, user, secret) {
  await tab.goto('/login');
  await tab.fill('#username', user);
  await tab.fill('#password', secret);
  await tab.eval("document.querySelector('form').requestSubmit()");
  await tab.waitFor("location.pathname !== '/login'", 20000, 'redirect setelah login');
}

const wib = (d = new Date()) => new Date(d.getTime() + 7 * 3600_000);
const hhmm = (d) => d.toISOString().slice(11, 16);

async function main() {
  await startBrowser();
  const stamp = wib().toISOString().slice(5, 19).replace(/[-T:]/g, '');
  const nik = `E2E${stamp.slice(-8)}`;
  const today = wib().toISOString().slice(0, 10);

  // ── HR: shift uji yang sedang berjalan (mulai 30 menit lalu) + karyawan baru ──────────────
  const hr = await openTab('hr');
  await login(hr, 'hr', DEMO_PW);
  check('HR login → /hr', (await hr.url()) === '/hr');
  check('HR biasa tidak melihat menu "Akun HR & Owner"', await hr.eval("!document.querySelector('a[href=\"/hr/pengguna\"]')"));
  check('HR biasa ditolak di /hr/pengguna (404)', (await hr.fetchStatus('/hr/pengguna')) === 404);

  const mulai = new Date(Date.now() - 30 * 60_000);
  const selesai = new Date(Date.now() + 5 * 3600_000);
  await hr.goto('/hr/shift');
  const ujiId = await hr.eval(`(() => { const i = [...document.querySelectorAll('input[name=nama]')].find((x) => x.value === 'Uji E2E'); return i ? i.id.replace('sn-', '') : 'baru'; })()`);
  await hr.fill(`#sn-${ujiId}`, 'Uji E2E');
  await hr.fill(`#sm-${ujiId}`, hhmm(wib(mulai)));
  await hr.fill(`#ss-${ujiId}`, hhmm(wib(selesai)));
  await hr.fill(`#st-${ujiId}`, '10');
  await hr.fill(`#sa-${ujiId}`, '1');
  await hr.eval(`document.querySelector('#sn-${ujiId}').form.requestSubmit()`);
  await hr.waitText('Shift Uji E2E disimpan');
  check('HR menyimpan shift uji', true, `${hhmm(wib(mulai))}–${hhmm(wib(selesai))}`);

  await hr.goto('/hr/karyawan');
  await hr.eval("document.querySelector('details').open = true");
  await hr.fill('#nik-baru', nik);
  await hr.fill('#nama-baru', `Uji Otomatis ${stamp.slice(-6)}`);
  await hr.fill('#jab-baru', 'Kru Uji');
  await hr.fill('#tgl-baru', today);
  const shiftOpt = await hr.eval(`[...document.querySelectorAll('#sh-baru option')].find((o) => o.textContent.startsWith('Uji E2E'))?.value`);
  await hr.fill('#sh-baru', shiftOpt);
  await hr.fill('#lb-baru', '');
  await hr.eval("document.querySelector('#nik-baru').form.requestSubmit()");
  await hr.waitText('ditambahkan');
  const pinSementara = await hr.eval("[...document.querySelectorAll('.alert.good strong.mono')].pop()?.textContent");
  check('HR menambah karyawan + PIN sementara tampil sekali', /^\d{6}$/.test(pinSementara ?? ''), nik);

  // ── Karyawan: login pertama, ganti PIN, persetujuan ─────────────────────────────────────
  const phone = { width: 390, height: 844, mobile: true };
  const emp = await openTab('karyawan', phone);
  await login(emp, nik, pinSementara);
  check('Login pertama diarahkan ke ganti PIN', (await emp.url()) === '/akun/password');
  const pinBaru = '482915';
  await emp.fill('#current', pinSementara);
  await emp.fill('#next', '123456');
  await emp.fill('#confirm', '123456');
  await emp.eval("document.querySelector('form').requestSubmit()");
  await emp.waitText('terlalu mudah');
  check('PIN berurutan ditolak', true);
  await emp.fill('#next', pinBaru);
  await emp.fill('#confirm', pinBaru);
  await emp.eval("document.querySelector('form').requestSubmit()");
  await emp.waitFor("location.pathname === '/persetujuan'");
  check('Setelah ganti PIN → persetujuan privasi', true);
  check('Pemberitahuan menyebut lokasi hanya saat absen & masa simpan foto', await emp.eval("document.body.innerText.includes('hanya pada saat Anda menekan tombol absen') && /dihapus otomatis setelah \\d+ hari/.test(document.body.innerText)"));
  check('Buka /absen sebelum setuju → dialihkan ke persetujuan', await emp.eval("fetch('/absen').then((r) => new URL(r.url).pathname === '/persetujuan')"));
  await emp.click('input[name=setuju]');
  await emp.eval("document.querySelector('input[name=setuju]').form.requestSubmit()");
  await emp.waitFor("location.pathname === '/absen'");
  check('Setuju → halaman absen', true);

  // ── Absen: di luar area, akurasi buruk, lalu di area ────────────────────────────────────
  await emp.geo(north(500), 15);
  await emp.goto('/absen');
  await emp.waitText('Di luar area');
  check('GPS 500 m: status "Di luar area", tombol nonaktif', await emp.eval("document.querySelector('.btn.block').disabled"));
  await emp.clickText('Buka kamera');
  await emp.waitFor("document.querySelector('.cam video')?.videoWidth > 0", 15000, 'video kamera');
  await sleep(600);
  await emp.clickText('Ambil foto');
  await emp.waitFor("document.querySelector('.cam img')", 10000, 'pratinjau selfie');
  check('Kamera palsu → selfie diambil', true);
  // Klien "nakal": GPS HP terbaca di area (tombol aktif), tapi isi request diubah sebelum
  // dikirim. Server harus tetap menolak berdasarkan koordinat/akurasi yang diterimanya.
  const tamper = (lat, akurasi) =>
    emp.eval(`(() => {
      window.__fetch ??= window.fetch;
      window.fetch = (input, init) => {
        // Server action mengirim FormData dengan awalan id argumen (mis. "1_lat").
        if (init && init.body instanceof FormData) {
          for (const k of [...init.body.keys()]) {
            if (/(^|_)lat$/.test(k)) init.body.set(k, '${lat}');
            if (/(^|_)akurasi$/.test(k)) init.body.set(k, '${akurasi}');
          }
        }
        return window.__fetch(input, init);
      };
    })()`);
  await emp.geo(north(100), 12);
  await emp.waitText('Di area');
  await tamper(north(500).lat, 15);
  await emp.clickText('Absen masuk');
  await emp.waitFor("document.querySelector('.alert.bad')?.innerText.includes('luar area')", 20000, 'tolak luar area');
  check('Server menolak koordinat 500 m walau klien bilang di area', true, await emp.eval("document.querySelector('.alert.bad').innerText"));

  await tamper(north(20).lat, 300);
  await emp.clickText('Absen masuk');
  await emp.waitFor("document.querySelector('.alert.bad')?.innerText.includes('kurang akurat')", 20000, 'tolak akurasi');
  check('Server menolak akurasi ±300 m', true);
  await emp.eval('window.fetch = window.__fetch');

  await emp.geo(north(20), 300);
  await emp.waitText('Kurang akurat');
  check('GPS ±300 m: status "Kurang akurat", tombol nonaktif', await emp.eval("document.querySelector('.btn.block').disabled"));

  await emp.geo(north(120), 12);
  await emp.waitText('Di area');
  check('GPS 120 m akurasi 12 m: "Di area", tombol aktif', await emp.eval("!document.querySelector('.btn.block').disabled"));
  await emp.clickText('Absen masuk');
  await emp.waitFor("document.querySelector('.alert.good')?.innerText.includes('Absen masuk tercatat')", 20000, 'absen masuk sukses');
  const pesanMasuk = await emp.eval("document.querySelector('.alert.good').innerText");
  check('Absen masuk diterima, telat ±30 menit', /telat (2\d|3\d) menit/.test(pesanMasuk), pesanMasuk);
  await emp.waitText('Absen pulang');
  await emp.shot('absen-hp-setelah-masuk.png', true);

  // Pulang: butuh selfie baru.
  await emp.clickText('Buka kamera');
  await emp.waitFor("document.querySelector('.cam video')?.videoWidth > 0", 15000, 'video kamera 2');
  await sleep(400);
  await emp.clickText('Ambil foto');
  await emp.waitFor("document.querySelector('.cam img')", 10000, 'pratinjau 2');
  // Klien nakal mengirim absen MASUK kedua kali: harus ditolak.
  await emp.eval(`(() => {
    window.__fetch ??= window.fetch;
    window.fetch = (input, init) => {
      if (init && init.body instanceof FormData) for (const k of [...init.body.keys()]) if (/(^|_)jenis$/.test(k)) init.body.set(k, 'masuk');
      return window.__fetch(input, init);
    };
  })()`);
  await emp.clickText('Absen pulang');
  await emp.waitFor("document.querySelector('.alert.bad')?.innerText.includes('sudah absen masuk')", 20000, 'tolak masuk ganda');
  check('Absen masuk kedua kali ditolak server', true, await emp.eval("document.querySelector('.alert.bad').innerText"));
  await emp.eval('window.fetch = window.__fetch');
  await emp.clickText('Absen pulang');
  await emp.waitText('Absen hari ini lengkap', 20000);
  check('Absen pulang diterima (pulang cepat)', true);

  await emp.goto('/riwayat');
  check('Riwayat menampilkan hari ini sebagai telat', await emp.eval("document.body.innerText.includes('Telat')"));
  check('Karyawan ditolak di /hr (404)', (await emp.fetchStatus('/hr')) === 404);
  check('Karyawan ditolak di /owner (404)', (await emp.fetchStatus('/owner')) === 404);

  // ── HR: detail + foto + audit ───────────────────────────────────────────────────────────
  await hr.goto(`/hr/absensi?tanggal=${today}`);
  const detail = await hr.eval(`(() => { const tr = [...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('Uji Otomatis ${stamp.slice(-6)}')); return tr?.querySelector('a[href^="/hr/absensi/"]')?.getAttribute('href'); })()`);
  check('Absen muncul di Data absensi HR', Boolean(detail), detail ?? '');
  await hr.goto(detail);
  await hr.waitFor("[...document.querySelectorAll('img.selfie-thumb')].length === 2 && [...document.querySelectorAll('img.selfie-thumb')].every((i) => i.complete && i.naturalWidth > 0)", 20000, 'dua foto termuat');
  const fotoUrl = await hr.eval("document.querySelector('img.selfie-thumb').getAttribute('src')");
  check('HR melihat selfie masuk & pulang', true, fotoUrl);
  check('Diagram radius tampil', await hr.eval("document.querySelectorAll('figure.rd').length === 2"));
  await hr.shot('hr-detail-absen.png', true);
  await hr.goto('/hr/audit');
  check('Akses foto tercatat di log audit', await hr.eval(`document.body.innerText.includes('foto.lihat') && document.body.innerText.includes('${nik}')`));

  // ── Owner & karyawan lain tidak bisa membuka foto ──────────────────────────────────────
  const owner = await openTab('owner');
  await login(owner, 'owner', DEMO_PW);
  check('Owner login → /owner', (await owner.url()) === '/owner');
  check('Owner ditolak membuka foto (404)', (await owner.fetchStatus(fotoUrl)) === 404);
  check('Owner ditolak di /hr/absensi (404)', (await owner.fetchStatus('/hr/absensi')) === 404);
  check('Owner melihat karyawan uji di dashboard', await owner.eval(`document.body.innerText.includes('Uji Otomatis ${stamp.slice(-6)}')`));
  check('Dashboard owner tanpa foto/koordinat', await owner.eval("!document.querySelector('img.selfie-thumb') && !/-6\\.36\\d{4}/.test(document.body.innerText)"));
  await owner.shot('owner-dashboard.png', true);
  check('Karyawan sendiri bisa membuka fotonya (200)', (await emp.fetchStatus(fotoUrl)) === 200);
  if (DEMO_PIN) {
    const lain = await openTab('karyawan-lain', phone);
    await login(lain, 'HK001', DEMO_PIN);
    check('Karyawan lain ditolak membuka foto (404)', (await lain.fetchStatus(fotoUrl)) === 404);
  }
  check('Tamu ditolak membuka foto (404)', (await fetch(BASE + fotoUrl, { redirect: 'manual' })).status === 404);

  // ── Laporan: CSV cocok dengan tabel ─────────────────────────────────────────────────────
  const bulan = today.slice(0, 7);
  await hr.goto(`/hr/laporan?bulan=${bulan}`);
  const totalHadir = await hr.eval("Number(document.querySelectorAll('tfoot th')[2].innerText)");
  const csv = await hr.eval(`fetch('/hr/laporan/csv?bulan=${bulan}').then(async (r) => ({ type: r.headers.get('content-type'), disp: r.headers.get('content-disposition'), body: await r.text() }))`);
  const lines = csv.body.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const head = lines[0].split(',');
  const iHadir = head.indexOf('Hadir');
  const sum = lines.slice(1).reduce((s, l) => s + Number(l.split(',')[iHadir]), 0);
  check('CSV rekap terunduh (text/csv, attachment)', csv.type.startsWith('text/csv') && csv.disp.includes('attachment'), csv.disp);
  check('Jumlah "Hadir" di CSV = total di laporan', sum === totalHadir, `${sum} vs ${totalHadir}`);
  check('CSV memuat karyawan uji', csv.body.includes(nik));
  await hr.shot('hr-laporan.png', true);

  const allErrors = [hr, emp, owner].flatMap((t) => t.errors.map((e) => `[${t.name}] ${e}`)).filter((e) => !/404|Failed to load resource/.test(e));
  check('Tanpa error JS di console', allErrors.length === 0, allErrors.slice(0, 3).join(' | '));
}

try {
  await main();
} catch (err) {
  check('Alur selesai tanpa error', false, err instanceof Error ? err.message : String(err));
} finally {
  browser?.close();
  chrome?.kill();
  writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  const fail = results.filter((r) => !r.ok);
  console.log(`\n${results.length - fail.length}/${results.length} lulus${fail.length ? ` · GAGAL: ${fail.map((f) => f.name).join('; ')}` : ''}`);
  console.log(`Screenshot: ${OUT}`);
  process.exitCode = fail.length ? 1 : 0;
}
