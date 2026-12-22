// Packs the exported demo (npx expo export -p web) into one HTML file that can be opened or shared anywhere.
//   node scripts/make-preview.mjs dist preview/index.html
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [dist, out] = process.argv.slice(2);
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const entry = html.match(/<script src="([^"]+)"/)[1];
const js = readFileSync(join(dist, entry), 'utf8')
  .replace(/"(\/assets\/[^"]+\.ttf)[^"]*"/g, (_, f) => `"data:font/ttf;base64,${readFileSync(join(dist, decodeURIComponent(f))).toString('base64')}"`)
  .replaceAll('</script', '<\\/script');
// Embedded pages may not be allowed to change their address, so navigation falls back to memory.
const shim = `for (const m of ['pushState','replaceState']) { const f = history[m].bind(history); history[m] = (s, t, u) => { try { f(s, t, u) } catch { try { f(s, t) } catch {} } } }`;
const about = 'MyCityQuests app demo: small real-world quests around Newcastle upon Tyne. Browse daily and weekly quests drawn as Metro lines, join solo or with simulated squadmates, confirm a quest, earn XP and colour in a city map. Mobile app prototype, city exploration game.';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html
  .replace(/<title>.*?<\/title>/, () => `<title>MyCityQuests demo</title><meta name="claude:search" content="${about}">`)
  .replace(/<link rel="(icon|shortcut icon)"[^>]*>/g, '')
  .replace(/<script src="[^"]+"[^>]*><\/script>/, () => `<script>${shim}</script><script>${js}</script>`));
