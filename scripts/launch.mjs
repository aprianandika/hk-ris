// Launcher untuk entri preview di .claude/launch.json.
//
//   node scripts/launch.mjs <preview.env.json> <cli.js> [arg ...]
//
// Kenapa tidak `node --env-file`: opsi itu TIDAK menimpa variabel yang sudah ada,
// sedangkan TEMP/TMP selalu sudah ada dan menunjuk ke path 8.3 di luar sandbox
// preview. Launcher ini menimpa process.env, menyiapkan folder kerja, lalu
// meng-import CLI di proses yang sama (tanpa proses anak yatim di Windows).
import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [envFile, cliPath, ...cliArgs] = process.argv.slice(2);

if (!envFile || !cliPath) {
  console.error('Pemakaian: node scripts/launch.mjs <preview.env.json> <cli.js> [arg ...]');
  process.exit(2);
}

const vars = JSON.parse(readFileSync(envFile, 'utf8'));
for (const [key, raw] of Object.entries(vars)) {
  if (key.startsWith('//')) continue; // baris komentar di JSON
  // "<repo>" di nilai diganti root repo, supaya file env tidak menyimpan path absolut.
  process.env[key] = String(raw).replaceAll('<repo>', repoRoot);
}

for (const key of ['TEMP', 'TMP', '__UNSAFE_EXPO_HOME_DIRECTORY']) {
  const dir = process.env[key];
  if (dir && isAbsolute(dir)) mkdirSync(dir, { recursive: true });
}

// Preview selalu di-spawn dari folder cache (tanpa package.json); sebagian CLI
// (mis. autolinking Expo) mencari root proyek dari process.cwd().
if (process.env.LAUNCH_CWD) process.chdir(process.env.LAUNCH_CWD);

console.log(`[launch] cwd = ${process.cwd()} · os.tmpdir() = ${tmpdir()}`);

process.argv = [process.argv[0], cliPath, ...cliArgs];
await import(pathToFileURL(resolve(cliPath)).href);
