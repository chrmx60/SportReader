/** Nach jedem Datenlauf: Alter aller Daten prüfen, Ergebnis nach health.json schreiben, bei Dauerproblemen ein Issue öffnen. */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { catalog } from '../config/teams.mjs';
import { chores, inspect, since, urgent } from './lib/health.mjs';
import { report } from './lib/github.mjs';
import { save } from './lib/save.mjs';

const OUT = process.env.DATA_DIR ?? 'public/data';
const now = Date.now();
const read = async (f) => JSON.parse(await readFile(`${OUT}/${f}`, 'utf8').catch(() => 'null'));
const config = async (f) => JSON.parse(await readFile(`config/${f}`, 'utf8'));

const index = await read('index.json');
const all = await config('series.json');
const slugs = [...new Set([...index.leagues.flatMap((l) => l.teams), ...(index.former ?? [])].map((t) => t.slug)), ...all.map((c) => c.key), ...(await config('league-pages.json')).map((c) => c.key)];
/** Steht online derselbe Kalender? Ohne Antwort bleibt die Frage offen. */
async function online() {
  if (!process.env.GITHUB_REPOSITORY) return undefined;
  const [owner, name] = process.env.GITHUB_REPOSITORY.split('/');
  const res = await fetch(`https://${owner}.github.io/${name}/kalender/stand.txt?${now}`).catch(() => null);
  if (!res?.ok) return undefined;
  const hash = createHash('sha1');
  for (const f of (await readdir(`${OUT}/kalender`)).filter((f) => f.endsWith('.ics')).sort()) hash.update(await readFile(`${OUT}/kalender/${f}`));
  return (await res.text()).trim() === hash.digest('hex');
}
const input = {
  leagues: await Promise.all((await config('leagues.json')).map(async (cfg) => ({ cfg, data: await read(`league-${cfg.key}.json`) }))),
  series: await Promise.all(all.map(async (cfg) => ({ cfg, data: await read(`sport/${cfg.key}.json`), state: await read(`sport/${cfg.key}/_state.json`) }))),
  news: await Promise.all(slugs.map(async (slug) => ({ slug, updatedAt: (await read(`news/${slug}.json`))?.updatedAt }))),
  stats: await read('stats/del.json'), players: await read('lookup/players.json'), calendar: await online(),
  clubs: (await read('clubs.json')) ?? [], catalog, logos: await config('logos.json'),
};
const problems = since(inspect(input, now), (await read('health.json'))?.problems, now);
const todo = chores(input, now);
await save(`${OUT}/health.json`, JSON.stringify({ updatedAt: new Date(now).toISOString(), problems, chores: todo }, null, 1));
const now_ = urgent(problems, now);
console.log(problems.length ? problems.map((p) => `${now_.includes(p) ? '!' : '-'} ${p.text} (seit ${p.since})`).join('\n') : 'Alles aktuell');
if (todo.length) console.log(`Nachzutragen:\n${todo.join('\n')}`);
// Ohne wechselnde Uhrzeiten im Text wird das Issue nur bei echten Änderungen angefasst.
if (process.env.GH_TOKEN) await report('Daten veraltet', now_.length ? `${now_.map((p) => `- ${p.text}`).join('\n')}\n\nDie App zeigt so lange den letzten guten Stand. Das Issue schließt sich von selbst.` : '');
