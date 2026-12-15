import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const frontendDir = path.join(rootDir, 'frontend');
const frontendDist = path.join(frontendDir, 'dist');
const targetWebDir = path.resolve(__dirname, '..', 'web');

console.log('Building frontend for desktop (VITE_API_BASE_URL=/api)...');
execSync('npm run build', {
  cwd: frontendDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_API_BASE_URL: '/api',
  },
});

fs.rmSync(targetWebDir, { recursive: true, force: true });
fs.cpSync(frontendDist, targetWebDir, { recursive: true });
console.log('Copied frontend/dist -> desktop/web');
