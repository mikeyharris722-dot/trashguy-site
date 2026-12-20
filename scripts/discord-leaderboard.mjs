const leaderboardUrl = 'https://trashguy.me/api/leaderboard';
import { discordLeaderboardPayload } from '../lib/discord-leaderboard-payload.mjs';

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Request returned HTTP ' + response.status);
  return response.json();
}

async function main() {
  if (process.argv.includes('--preview-weeks')) {
    const result = await request(leaderboardUrl + '?format=discord-weeks');
    if (!Array.isArray(result.boards) || result.boards.length === 0) {
      throw new Error('The weekly Discord leaderboard feed is unavailable.');
    }
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  if (!process.argv.includes('--preview')) {
    throw new Error('The production Discord board is managed by the scheduled database updater. Use --preview-weeks for a dry run.');
  }
  const result = await request(leaderboardUrl);
  console.log(JSON.stringify(discordLeaderboardPayload(result), null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
