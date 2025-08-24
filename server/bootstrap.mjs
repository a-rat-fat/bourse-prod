import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { existsSync, mkdirSync, cpSync } from 'fs';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = resolve(__dirname, '..');
const clientDir = resolve(rootDir, 'client');
const publicDir = resolve(__dirname, 'public');

function buildClientIfNeeded(){
  if (existsSync(resolve(publicDir, 'index.html'))) {
    console.log('[BIA] public/ déjà présent, skip build client.');
    return;
  }
  console.log('[BIA] Build client (bootstrap)...');
  execSync('npm install', { cwd: clientDir, stdio:'inherit' });
  execSync('npm run build', { cwd: clientDir, stdio:'inherit' });
  mkdirSync(publicDir, { recursive: true });
  cpSync(resolve(clientDir, 'dist'), publicDir, { recursive: true });
  console.log('[BIA] Client build copié -> server/public');
}

buildClientIfNeeded();

await import('./index.js');
