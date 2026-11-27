import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

// Paths are anchored to this module so invocation from another directory is safe.
function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (value === undefined || value.startsWith('--')) throw new Error(`Missing value for --${name}`);
  return value;
}

function copyFiles(source: string, destination: string): void {
  mkdirSync(destination, { recursive: true });
  cpSync(source, destination, { recursive: true });
}

const repoDir = dirname(fileURLToPath(import.meta.url));
const requestedInput = arg('input') ?? '/input';
const inputPath = resolve(requestedInput);
const inputFile = existsSync(inputPath) && statSync(inputPath).isDirectory()
  ? join(inputPath, 'snapshot.json')
  : inputPath;
const outputDir = resolve(arg('output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  console.error(`Invalid board: ${issue}`);
  process.exitCode = 1;
} else {
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, 'board.json'), `${JSON.stringify({ rows: board }, null, 2)}\n`);
  copyFiles(join(repoDir, 'dashboard'), join(outputDir, 'dashboard'));
  copyFiles(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'));

  const screenshotsDir = join(outputDir, 'screenshots');
  const screenshots = readdirSync(screenshotsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name);
  if (screenshots.length < 3) throw new Error('At least 3 screenshots are required');
  const validName = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
  for (const name of screenshots) {
    if (!validName.test(name)) throw new Error(`Invalid screenshot name: ${name}`);
  }
  writeFileSync(join(outputDir, 'dashboard', 'data.js'), dataScript(radar));

  const dossier = buildDossier(outputDir, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 524288 },
    dashboard: { max_files: 400, max_bytes: 4194304 },
  });
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
}