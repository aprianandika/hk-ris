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
const DEMO_PIN = env.DEMO_PIN; // PIN karyawan demo
const ADMIN_PW = env.ADMIN_PASSWORD_BARU ?? env.ADMIN_PASSWORD;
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

  // Tes sebelumnya bisa berhenti di tengah: pastikan mode uji lokasi mati dulu.
  const admin = await openTab('superadmin');
  await login(admin, 'adminhr', ADMIN_PW);
  await admin.goto('/hr/pengaturan');
  if (await admin.eval("document.body.innerText.includes('Matikan mode uji')")) {
    await admin.eval('window.confirm = () => true');
    await admin.clickText('Matikan mode uji');
    await admin.waitText('Nyalakan mode uji');
  }

  // ── HR: shift uji yang sedang berjalan (mulai 30 menit lalu) + karyawan baru ──────────────
  const hr = await openTab('hr');
  await login(hr, 'hr', DEMO_PW);
  check('HR login → /hr', (await hr.url()) === '/hr');
  // Potret semua halaman panel untuk dilihat manusia.
  for (const h of ['', '/absensi', '/karyawan', '/karyawan/impor', '/jadwal', '/izin', '/shift', '/pengaturan', '/audit']) {
    await hr.goto(`/hr${h}`);
    await hr.shot(`panel${h.replaceAll('/', '-') || '-hari-ini'}.png`);
  }
  check('HR biasa tidak melihat menu "Akun HR"', await hr.eval("!document.querySelector('a[href=\"/hr/pengguna\"]')"));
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
  // Tunggu React siap: atribut yang diubah sebelum hidrasi memicu peringatan di console.
  await hr.waitFor("Object.keys(document.querySelector('details')).some((k) => k.startsWith('__reactProps'))", 15000, 'halaman karyawan siap');
  await hr.eval("document.querySelector('details').open = true");
  await hr.fill('#nik-baru', nik);
  await hr.fill('#em-baru', nik);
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
  await emp.goto('/login');
  await emp.shot('login-hp.png');
  await login(emp, nik, pinSementara);
  await emp.shot('pin-hp.png');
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
  await emp.shot('persetujuan-hp.png');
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
  await emp.shot('absen-luar-area.png');
  await emp.geo(north(100), 12);
  await emp.waitFor("!document.querySelector('.btn.block').disabled", 15000, 'tombol aktif di area');
  await emp.click('.btn.block');
  await emp.waitFor("document.querySelector('.cam video')?.videoWidth > 0", 15000, 'video kamera');
  await sleep(600);
  await emp.click('.rana');
  await emp.waitFor("document.querySelector('.cam img')", 10000, 'pratinjau selfie');
  check('Kamera palsu → selfie diambil', true);
  await emp.shot('absen-cek-foto.png');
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

  // Mode uji: hanya Superadmin, dan server menolak lagi begitu dimatikan.
  await hr.goto('/hr/pengaturan');
  check('HR tidak bisa menyalakan mode uji lokasi', await hr.eval("!document.body.innerText.includes('Nyalakan mode uji')"));
  const uji = async (label, hasil) => {
    await admin.goto('/hr/pengaturan');
    await admin.eval('window.confirm = () => true');
    await admin.clickText(label);
    await admin.waitText(hasil);
  };
  await uji('Nyalakan mode uji', 'Menyala s.d.');
  await emp.geo(north(5000), 900);
  await emp.goto('/absen');
  await emp.waitText('Mode uji menyala');
  await emp.click('.btn.block');
  await emp.waitFor("document.querySelector('.cam video')?.videoWidth > 0", 15000, 'video kamera uji');
  await sleep(600);
  await emp.click('.rana');
  await emp.waitFor("document.querySelector('.cam img')", 10000, 'pratinjau uji');
  check('Mode uji: 5 km dari lokasi, tombol absen aktif', await emp.eval("!document.querySelector('.btn.block').disabled"));
  await uji('Matikan mode uji', 'Nyalakan mode uji');
  await emp.clickText('Absen masuk');
  await emp.waitFor("Boolean(document.querySelector('.alert.bad'))", 20000, 'tolak setelah mode uji mati');
  check('Mode uji dimatikan: server langsung menolak lagi', true, await emp.eval("document.querySelector('.alert.bad').innerText"));
  await emp.geo(north(120), 12);
  await emp.goto('/absen');
  await emp.shot('beranda-hp.png', true);
  await emp.waitText('Di area');
  await emp.click('.btn.block');
  await emp.waitFor("document.querySelector('.cam video')?.videoWidth > 0", 15000, 'video kamera ulang');
  await sleep(600);
  await emp.click('.rana');
  await emp.waitFor("document.querySelector('.cam img')", 10000, 'pratinjau ulang');

  await emp.geo(north(120), 12);
  await emp.waitText('Di area');
  check('GPS 120 m akurasi 12 m: "Di area", tombol aktif', await emp.eval("!document.querySelector('.btn.block').disabled"));
  await emp.clickText('Absen masuk');
  await emp.waitFor("document.querySelector('.alert.good')?.innerText.includes('Absen masuk tercatat')", 20000, 'absen masuk sukses');
  const pesanMasuk = await emp.eval("document.querySelector('.alert.good').innerText");
  check('Absen masuk diterima, telat ±30 menit', /telat (2\d|3\d) mnt/.test(pesanMasuk), pesanMasuk);
  await emp.waitText('Absen pulang');
  await emp.shot('absen-hp-setelah-masuk.png');

  // Pulang: butuh selfie baru.
  await emp.click('.btn.block');
  await emp.waitFor("document.querySelector('.cam video')?.videoWidth > 0", 15000, 'video kamera 2');
  await sleep(400);
  await emp.click('.rana');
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
  await emp.shot('riwayat-hp.png');
  // Foto profil: gambar uji 1200×800, kiri merah, tengah hijau, kanan biru.
  const pilihFoto = () => emp.eval(`(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 1200, height: 800 });
    const x = c.getContext('2d');
    for (const [w, i] of [['#d22', 0], ['#2a2', 1], ['#22d', 2]]) { x.fillStyle = w; x.fillRect(i * 400, 0, 400, 800); }
    const b = await new Promise((r) => c.toBlob(r, 'image/png'));
    const d = new DataTransfer(); d.items.add(new File([b], 'uji.png', { type: 'image/png' }));
    const el = document.querySelector('#pilih-foto'); el.files = d.files; el.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  const warnaTengah = (sel) => emp.eval(`(async () => { const i = document.querySelector('${sel}'); await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 1; const w = i.naturalWidth; c.getContext('2d').drawImage(i, w / 2, w / 2, 1, 1, 0, 0, 1, 1); return { w, h: i.naturalHeight, rgb: [...c.getContext('2d').getImageData(0, 0, 1, 1).data].slice(0, 3) }; })()`);
  await emp.goto('/saya/foto');
  await emp.shot('foto-kosong.png');
  await pilihFoto();
  await emp.waitFor("document.querySelector('.bingkai.geser img')", 10000, 'pratinjau foto profil');
  await emp.shot('foto-atur.png');
  // Geser jauh ke kiri: dibatasi di tepi kanan foto (biru).
  await emp.eval(`(() => { const b = document.querySelector('.bingkai'); for (let i = 0; i < 40; i++) b.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); })()`);
  await sleep(200);
  await emp.clickText('Simpan foto');
  await emp.waitFor("location.pathname === '/saya' && document.querySelector('.avatar img')", 20000, 'foto profil tersimpan');
  const hasil = await warnaTengah('.avatar img');
  check('Foto profil tersimpan 512×512 sesuai posisi geser', hasil.w === 512 && hasil.h === 512 && hasil.rgb[2] > 150 && hasil.rgb[0] < 90, JSON.stringify(hasil));
  const profilUrl = await emp.eval("document.querySelector('.avatar img').getAttribute('src')");
  await emp.shot('saya-hp.png');
  await emp.goto('/absen');
  check('Foto profil tampil di beranda', await emp.eval(`document.querySelector('.avatar img')?.getAttribute('src') === '${profilUrl}'`));
  await hr.goto('/hr/karyawan');
  await hr.clickText('Ubah');
  await hr.waitFor("document.querySelector('dialog[open] form')", 5000, 'jendela ubah karyawan');
  await sleep(400);
  await hr.shot('panel-ubah.png');
  await hr.clickText('Tutup');
  await hr.waitFor("!document.querySelector('dialog')", 5000, 'jendela ubah tertutup');
  check('Jendela ubah karyawan bisa ditutup', true);
  check('Foto profil tampil di daftar karyawan HR', await hr.eval(`Boolean(document.querySelector('tbody .avatar img[src="${profilUrl}"]'))`) && (await hr.fetchStatus(profilUrl)) === 200);
  check('Tamu ditolak membuka foto profil (404)', (await fetch(BASE + profilUrl, { redirect: 'manual' })).status === 404);
  await emp.goto('/riwayat');
  check('Riwayat tidak melebar di HP', await emp.eval('document.documentElement.scrollWidth <= 390'));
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
  check('Akses foto tercatat di log audit', await hr.eval(`document.body.innerText.includes('Membuka foto selfie') && document.body.innerText.includes('${nik}')`));

  // ── Karyawan lain & tamu tidak bisa membuka foto ───────────────────────────────────────
  check('Karyawan sendiri bisa membuka fotonya (200)', (await emp.fetchStatus(fotoUrl)) === 200);
  if (DEMO_PIN) {
    const lain = await openTab('karyawan-lain', phone);
    await login(lain, 'HK001', DEMO_PIN);
    check('Karyawan lain ditolak membuka foto (404)', (await lain.fetchStatus(fotoUrl)) === 404);
    check('Karyawan lain ditolak membuka foto profil (404)', (await lain.fetchStatus(profilUrl)) === 404);
  }
  check('Tamu ditolak membuka foto (404)', (await fetch(BASE + fotoUrl, { redirect: 'manual' })).status === 404);

  await emp.goto('/saya/foto');
  await emp.eval('window.confirm = () => true');
  await emp.clickText('Hapus foto');
  await emp.waitFor("location.pathname === '/saya' && !document.querySelector('.avatar img')", 20000, 'foto profil terhapus');
  check('Foto profil bisa dihapus pemiliknya', (await hr.fetchStatus(profilUrl + '?x')) === 404);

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

  // ── Superadmin: jadikan karyawan uji HR → absen + panel dengan satu akun → cabut lagi ──────
  // Karyawan kedua absen sungguhan saat mode uji menyala, dari HP tanpa GPS.
  await uji('Nyalakan mode uji', 'Menyala s.d.');
  const nik2 = `GPS${stamp.slice(-8)}`;
  await hr.goto('/hr/karyawan');
  // Tunggu React siap: atribut yang diubah sebelum hidrasi memicu peringatan di console.
  await hr.waitFor("Object.keys(document.querySelector('details')).some((k) => k.startsWith('__reactProps'))", 15000, 'halaman karyawan siap');
  await hr.eval("document.querySelector('details').open = true");
  for (const [sel, v] of [['#nik-baru', nik2], ['#em-baru', nik2], ['#nama-baru', `Tanpa GPS ${stamp.slice(-6)}`], ['#jab-baru', 'Kru'], ['#tgl-baru', today], ['#sh-baru', ''], ['#lb-baru', String(wib().getUTCDay())]]) await hr.fill(sel, v);
  await hr.eval("document.querySelector('#nik-baru').form.requestSubmit()");
  await hr.waitText('ditambahkan');
  const pin2 = await hr.eval("[...document.querySelectorAll('.alert.good strong.mono')].pop()?.textContent");
  // Koreksi HR kemarin: (a) karyawan pertama 09:00–21:00 = long shift, (b) karyawan kedua lupa absen pulang.
  const kemarin = new Date(wib().getTime() - 86_400_000).toISOString().slice(0, 10);
  const koreksi = async (nama, masuk, pulang) => {
    await hr.goto(`/hr/absensi?tanggal=${kemarin}`);
    const id = await hr.eval(`[...document.querySelectorAll('#k-emp option')].find((o) => o.textContent.includes('${nama} ${stamp.slice(-6)}')).value`);
    for (const [sel, v] of [['#k-emp', id], ['#k-tgl', kemarin], ['#k-in', masuk], ['#k-out', pulang], ['#k-alasan', 'Uji otomatis E2E']]) await hr.fill(sel, v);
    await hr.eval("document.querySelector('#k-emp').form.requestSubmit()");
    await hr.waitText('dikoreksi.');
    await hr.goto(`/hr/absensi?tanggal=${kemarin}`);
    return hr.eval(`[...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('${nama} ${stamp.slice(-6)}')).innerText`);
  };
  const barisLong = await koreksi('Uji Otomatis', '09:00', '21:00');
  check('Pagi diteruskan sampai malam = Long shift', barisLong.includes('Long shift'), barisLong.replace(/\s+/g, ' ').slice(0, 90));
  const barisSore = await koreksi('Tanpa GPS', '14:00', '');
  check('Tanpa rencana shift: jam 14:00 terbaca shift Sore', barisSore.includes('Sore'));
  // Dini hari shift Sore kemarin masih berjalan (tombolnya "Absen pulang"), jadi lupa pulang hanya bisa diuji siang hari.
  const siang = wib().getUTCHours() >= 9 && wib().getUTCHours() < 23;
  await koreksi('Tanpa GPS', '21:00', siang ? '' : '23:00'); // masih dalam 26 jam
  const tanpaGps = await openTab('tanpa-gps', phone);
  await login(tanpaGps, nik2, pin2);
  for (const [sel, v] of [['#current', pin2], ['#next', '730518'], ['#confirm', '730518']]) await tanpaGps.fill(sel, v);
  await tanpaGps.eval("document.querySelector('form').requestSubmit()");
  await tanpaGps.waitFor("location.pathname === '/persetujuan'");
  await tanpaGps.click('input[name=setuju]');
  await tanpaGps.eval("document.querySelector('input[name=setuju]').form.requestSubmit()");
  await tanpaGps.waitFor("location.pathname === '/absen'");
  // Browser tanpa posisi sama sekali: panel tidak pernah menerima koordinat.
  await tanpaGps.waitText('Mode uji menyala');
  // Setelah absen shift pertama dibuka (lihat batasPulang), catatan kemarin tidak menghalangi.
  if (siang)
    check('Lupa pulang kemarin → langsung bisa absen masuk + diberi tahu', await tanpaGps.eval("document.body.innerText.includes('belum tercatat') && document.querySelector('.btn.block').innerText.includes('Absen masuk')"));
  await tanpaGps.eval(`(() => {
    const asli = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__sisi = [];
    navigator.mediaDevices.getUserMedia = (c) => { window.__sisi.push(c.video.facingMode); return asli(c); };
  })()`);
  await tanpaGps.click('.btn.block');
  await tanpaGps.waitFor("document.querySelector('.cam video')?.videoWidth > 0", 15000, 'video kamera tanpa GPS');
  await sleep(600);
  await tanpaGps.clickText('Kamera belakang');
  await tanpaGps.waitFor("document.querySelector('.cam video')?.videoWidth > 0 && document.querySelector('.cam video').ariaLabel === 'Kamera belakang'", 15000, 'video kamera belakang');
  check('Kamera bisa ditukar depan → belakang, tidak dicerminkan', await tanpaGps.eval("window.__sisi.join() === 'user,environment' && getComputedStyle(document.querySelector('.cam video')).transform === 'none'"));
  await sleep(600);
  await tanpaGps.shot('absen-kamera-belakang.png');
  await tanpaGps.click('.rana');
  await tanpaGps.waitFor("document.querySelector('.cam img')", 10000, 'pratinjau tanpa GPS');
  const adaPosisi = await tanpaGps.eval("document.body.innerText.includes('dari titik')");
  await tanpaGps.clickText('Absen masuk');
  await tanpaGps.waitText('Mode uji: lokasi tidak dicek');
  check('Mode uji: absen masuk tanpa GPS diterima', !adaPosisi);
  check('Masuk di hari libur dicatat lembur', await tanpaGps.eval("document.body.innerText.includes('sebagai lembur') && document.body.innerText.includes('Lembur (hari libur)')"));
  await uji('Matikan mode uji', 'Nyalakan mode uji');
  await hr.goto(`/hr/absensi?tanggal=${today}`);
  const label = (nama) => hr.eval(`[...[...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('${nama} ${stamp.slice(-6)}')).querySelectorAll('.badge')].map((b) => b.textContent)`);
  check('Absen mode uji berlabel "Uji" di panel HR', (await label('Tanpa GPS')).includes('Uji'));
  check('Absen normal tidak berlabel "Uji"', !(await label('Uji Otomatis')).includes('Uji'));
  check('Superadmin tidak punya menu absen', await admin.eval("!document.querySelector('a[href=\"/absen\"]')"));
  check('Superadmin ditolak di /absen (404)', (await admin.fetchStatus('/absen')) === 404);
  await admin.goto('/hr/pengguna');
  const userHr = `${nik.toLowerCase()}@hutankertas.id`;
  const opt = await admin.eval(`[...document.querySelectorAll('#u-kar option')].find((o) => o.textContent.includes('${userHr}'))?.value`);
  await admin.fill('#u-kar', opt);
  await admin.eval("document.querySelector('#u-kar').form.requestSubmit()");
  await admin.waitText('sekarang HR');
  const pwHr = await admin.eval("[...document.querySelectorAll('.alert.good strong.mono')].pop()?.textContent");
  check('Superadmin menjadikan karyawan sebagai HR', Boolean(pwHr), userHr);
  await emp.goto('/absen');
  check('Sesi lama karyawan itu berakhir', (await emp.url()) === '/login');

  const duo = await openTab('hr-karyawan', phone);
  await login(duo, userHr, pwHr);
  const pwBaru = 'UjiPeran2468';
  await duo.fill('#current', pwHr);
  await duo.fill('#next', pwBaru);
  await duo.fill('#confirm', pwBaru);
  await duo.eval("document.querySelector('form').requestSubmit()");
  await duo.waitFor("location.pathname === '/hr'", 20000, 'HR baru masuk panel');
  check('HR baru masuk panel monitoring', true);
  await duo.shot('panel-di-hp.png', true);
  for (const [n, p] of [['karyawan', '/hr/karyawan'], ['absensi', '/hr/absensi'], ['laporan', '/hr/laporan'], ['jadwal', '/hr/jadwal'], ['izin', '/hr/izin'], ['audit', '/hr/audit'], ['shift', '/hr/shift']]) {
    await duo.goto(p);
    await sleep(500);
    await duo.shot(`hp-${n}.png`);
    check(`Panel ${n} di HP tidak melebar`, await duo.eval('document.documentElement.scrollWidth <= 390'));
  }
  await duo.goto('/absen');
  check('HR yang sama bisa absen & melihat absennya', await duo.eval("document.body.innerText.includes('Absen hari ini lengkap')"));
  check('Layar absen HR punya tautan Panel HR', await duo.eval("Boolean(document.querySelector('.m-nav a[href=\"/hr\"]'))"));
  check('HR ditolak mengelola akun HR (404)', (await duo.fetchStatus('/hr/pengguna')) === 404);
  check('Dashboard owner tertutup (404)', (await duo.fetchStatus('/owner')) === 404 && (await admin.fetchStatus('/owner')) === 404);
  await duo.shot('hr-absen.png');

  // Akun aplikasi owner: dibuat Superadmin, hanya membaca lewat /api/owner
  await admin.goto('/hr/pengguna');
  const emailOwner = `pemilik${stamp.slice(-6)}@hutankertas.id`;
  await admin.fill('#o-nama', 'Pemilik Uji');
  await admin.fill('#o-email', emailOwner);
  await admin.eval("document.querySelector('#o-email').form.requestSubmit()");
  await admin.waitText('Akun owner Pemilik Uji dibuat');
  const pwOwner = await admin.eval("document.querySelector('#o-email').form.querySelector('.alert.good strong.mono:last-of-type') ? [...document.querySelector('#o-email').form.querySelectorAll('.alert.good strong.mono')].pop().textContent : null");
  const api = async (path, { method = 'GET', token, body } = {}) => {
    const r = await fetch(`${BASE}/api/owner/${path}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
    return { status: r.status, teks: await r.clone().text(), data: await r.json() };
  };
  const masukOwner = (email, password) => api('sesi', { method: 'POST', body: { email, password } });
  check('API owner: tanpa token ditolak', (await api(`kehadiran?tanggal=${today}`)).status === 401);
  check('API owner: password salah ditolak', (await masukOwner(emailOwner, 'salah12345')).status === 401);
  check('API owner: akun Superadmin ditolak seperti password salah', (await masukOwner('adminhr', ADMIN_PW)).status === 401);
  const o1 = await masukOwner(emailOwner, pwOwner);
  check('API owner: masuk dengan password sementara', o1.status === 200 && o1.data.gantiPassword === true);
  check('API owner: data tertutup sebelum ganti password', (await api(`kehadiran?tanggal=${today}`, { token: o1.data.token })).status === 401);
  check('API owner: password lemah ditolak', (await api('password', { method: 'POST', token: o1.data.token, body: { lama: pwOwner, baru: 'pendek' } })).status === 400);
  check('API owner: ganti password', (await api('password', { method: 'POST', token: o1.data.token, body: { lama: pwOwner, baru: 'UjiOwner2468' } })).status === 200);
  const isi = await api(`kehadiran?tanggal=${today}&bulan=${today.slice(0, 7)}`, { token: o1.data.token });
  check('API owner: papan hari ini & rekap bulan terbaca', isi.status === 200 && isi.data.hari.orang.length > 0 && isi.data.bulan.orang.length > 0);
  check('API owner: tanpa foto, koordinat, NIK, dan nomor HP', [...new Set(isi.data.hari.orang.flatMap(Object.keys))].sort().join() === 'id,jabatan,masuk,nama,pulang,shift,shiftSelesai,status,telatMenit' && !isi.teks.includes(nik));
  check('API owner: tanggal besok ditolak', (await api('kehadiran?tanggal=2999-01-01', { token: o1.data.token })).status === 400);
  const pintu = await openTab('owner', phone);
  await pintu.goto('/login');
  await pintu.fill('#username', emailOwner);
  await pintu.fill('#password', 'UjiOwner2468');
  await pintu.eval("document.querySelector('form').requestSubmit()");
  await pintu.waitText('Akun owner dipakai di aplikasi owner');
  check('Akun owner tidak bisa masuk HK-RIS', (await pintu.url()) === '/login');
  await admin.goto('/hr/pengguna');
  await admin.eval('window.confirm = () => true');
  await admin.eval(`[...[...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('${emailOwner}')).querySelectorAll('button')].find((b) => b.textContent === 'Nonaktifkan').click()`);
  await admin.waitText('Akun dinonaktifkan');
  check('API owner: dinonaktifkan langsung berakhir', (await api('sesi', { token: o1.data.token })).status === 401);

  // HR lain mengubah data karyawan ini: peran HR harus tetap
  await hr.goto('/hr/karyawan');
  const baris = `[...document.querySelectorAll('tbody tr')].find((r) => r.innerText.includes('${nik}'))`;
  check('HR tidak bisa reset/nonaktifkan akun HR lain', await hr.eval(`${baris}.innerText.includes('Dikelola Superadmin') && !${baris}.innerText.includes('Reset PIN')`));

  await admin.goto('/hr/pengguna');
  await admin.eval('window.confirm = () => true');
  await admin.eval(`[...${baris}.querySelectorAll('button')].find((b) => b.textContent === 'Cabut akses HR').click()`);
  await admin.waitFor(`!${baris}`, 20000, 'akun hilang dari daftar HR');
  await duo.goto('/hr');
  check('Akses HR dicabut langsung berlaku', (await duo.url()) === '/login');

  const allErrors = [hr, emp, admin, duo].flatMap((t) => t.errors.map((e) => `[${t.name}] ${e}`)).filter((e) => !/404|Failed to load resource/.test(e));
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
