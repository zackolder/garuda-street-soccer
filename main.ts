// Garuda Street Soccer — make.fun competition entrypoint.
// Copies game/ and screenshots/ into $MAKEFUN_OUTPUT_DIR (or /output inside the grader)
// and writes dossier.json using the vendored makefun-game.ts library.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  readGameTree,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyDirectoryFresh(src: string, dest: string): void {
  if (existsSync(dest)) {
    rmSync(dest, { recursive: true, force: true });
  }
  mkdirSync(dest, { recursive: true });
  if (existsSync(src)) {
    cpSync(src, dest, { recursive: true });
  }
}

function summarizeGameTree(gameDir: string): string {
  const tree = readGameTree(gameDir, CAPS);
  let sources = 0;
  let vendored = 0;
  let assets = 0;
  for (const f of tree.files) {
    if (f.cls === 'source') sources++;
    else if (f.cls === 'vendored') vendored++;
    else assets++;
  }
  const kb = (tree.totalBytes / 1024).toFixed(1);
  return `${tree.count} entries (${sources} source, ${vendored} vendored, ${assets} asset, ${kb} KiB)`;
}

function summarizeScreenshots(shotsDir: string): string {
  if (!existsSync(shotsDir)) return '0 screenshots';
  const files = readdirSync(shotsDir)
    .filter((name) => !name.startsWith('.'))
    .sort();
  let total = 0;
  for (const name of files) {
    const st = statSync(join(shotsDir, name));
    if (st.isFile()) total += st.size;
  }
  return `${files.length} screenshots (${(total / 1024).toFixed(1)} KiB total)`;
}

function main(): void {
  mkdirSync(outDir, { recursive: true });
  const destGame = join(outDir, 'game');
  const destShots = join(outDir, 'screenshots');

  copyDirectoryFresh(join(repoRoot, 'game'), destGame);
  copyDirectoryFresh(join(repoRoot, 'screenshots'), destShots);

  try {
    const gameSummary = summarizeGameTree(destGame);
    const shotSummary = summarizeScreenshots(destShots);
    const dossierBytes = buildDossier(outDir, CAPS);
    const dossierPath = join(outDir, 'dossier.json');
    writeFileSync(dossierPath, dossierBytes);
    console.log(
      `Garuda Street Soccer: ${gameSummary}, ${shotSummary} -> wrote ${dossierBytes.length} bytes to ${dossierPath}`,
    );
  } catch (err) {
    if (err instanceof DossierError) {
      const capTag = err.limit ? `cap=${err.limit}` : 'validation';
      console.error(`Garuda Street Soccer: dossier refused (${capTag}): ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

main();
