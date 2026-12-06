// Entry produksi untuk hosting Node.js (Hostinger: Application type "Other", Entry file
// "server.cjs"). Mendengarkan port dari variabel PORT yang diberikan host.
//
// Saat start, satu baris [HK-RIS] dicetak ke Runtime Logs; bila ada yang kurang (versi Node,
// build .next, paket next), proses berhenti dengan pesan yang menyebut penyebabnya.

const { createServer } = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const buildIdFile = path.join(__dirname, '.next', 'BUILD_ID');
const raw = process.env.PORT || '3000';
// Sebagian host memberi socket path, bukan angka.
const port = /^\d+$/.test(raw) ? Number(raw) : raw;
process.env.NEXT_TELEMETRY_DISABLED ??= '1';

function fail(message, err) {
  console.error(`[HK-RIS] GAGAL START: ${message}`);
  if (err) console.error(err);
  process.exit(1);
}

process.on('uncaughtException', (err) => console.error('[HK-RIS] uncaughtException', err));
process.on('unhandledRejection', (err) => console.error('[HK-RIS] unhandledRejection', err));

console.log(`[HK-RIS] Node ${process.version} · app ${__dirname} · PORT=${process.env.PORT ?? '(kosong)'} · NODE_ENV=${process.env.NODE_ENV ?? '(kosong)'}`);

const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
if (major < 20 || (major === 20 && minor < 9)) {
  fail(`Next.js 16 butuh Node >= 20.9, server memakai ${process.version}. Pilih Node.js 22 di build settings lalu deploy ulang.`);
}
if (!fs.existsSync(buildIdFile)) {
  fail(`Build Next tidak ditemukan (${buildIdFile}). Pastikan Build command = "build" dan folder .next ikut ter-deploy.`);
}

let next;
try {
  next = require('next');
} catch (err) {
  fail('Paket "next" tidak bisa dimuat: node_modules tidak ikut ter-deploy atau install dependensi gagal.', err);
}

const buildId = fs.readFileSync(buildIdFile, 'utf8').trim();
// Origin internal Next harus "localhost": dengan 127.0.0.1 di belakang proxy TLS, rewrite internal gagal.
const app = next({ dev: false, dir: __dirname, hostname: 'localhost', port: typeof port === 'number' ? port : 3000 });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    // HOST (opsional): di VPS isi 127.0.0.1 supaya hanya Nginx yang bisa menjangkau aplikasi.
    createServer((req, res) => {
      // Cek cepat dari browser: https://<domain>/healthz
      if (req.url === '/healthz') {
        res.setHeader('content-type', 'application/json');
        const configured = Boolean(process.env.DATABASE_URL || process.env.DB_HOST);
        // Status diisi src/lib/db/setup.ts di proses yang sama.
        const db = configured ? (globalThis.__hkDbStatus ?? 'menyiapkan') : 'belum diatur (isi DB_HOST dkk.)';
        res.end(JSON.stringify({ ok: true, node: process.version, buildId, db }));
        return;
      }
      handle(req, res);
    }).listen(port, typeof port === 'number' ? process.env.HOST || undefined : undefined, () => {
      console.log(`[HK-RIS] HK-RIS siap di ${typeof port === 'number' ? `port ${port}` : port} (build ${buildId})`);
    });
  })
  .catch((err) => fail('Next gagal disiapkan.', err));
