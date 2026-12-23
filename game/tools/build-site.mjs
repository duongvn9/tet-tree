// Builds the card game (game/client) into public/game of the Tết site, served at /game.
// Needs GAME_SERVER_URL, the game server's address (Render), e.g. https://tet-game.onrender.com.
// Without it the game is skipped so the site still builds, and the chibi on the home page stays hidden.
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const server = process.env.GAME_SERVER_URL?.trim().replace(/\/+$/, '');
if (!server) {
  console.log('GAME_SERVER_URL is not set: skipping the card game build.');
  process.exit(0);
}

const client = fileURLToPath(new URL('../client', import.meta.url));
// --include=dev: Vercel builds with NODE_ENV=production, which would leave out Vite.
execSync('npm ci --include=dev', { cwd: client, stdio: 'inherit' });
execSync('npm run build:site', { cwd: client, stdio: 'inherit', env: { ...process.env, VITE_SERVER_URL: server } });
