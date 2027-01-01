/** Wächter: stößt den Datenlauf wieder an, wenn die Kette aus Datenlauf und Takt abgerissen ist. Läuft in wecker.yml und wache.yml. */
import { api, report, runs, start } from './lib/github.mjs';
import { chain, failing } from './lib/health.mjs';

// Ein eben gestarteter Lauf steht erst nach einigen Sekunden in der Liste.
await new Promise((r) => setTimeout(r, 20000));
const [data, takt] = [await runs('data.yml'), await runs('takt.yml')];
const action = chain(data, takt, Date.now());
console.log(`Kette: ${action}`);
if (action === 'data' || action === 'takt') await start(`${action}.yml`);
const link = `https://github.com/${process.env.GITHUB_REPOSITORY}/actions`;
await report('Datenlauf steht', [
  action === 'gate' && 'In der Umgebung `takt` fehlt die Wartezeit (Settings, Environments, takt, Wait timer 15 Minuten). Ohne sie startet kein neuer Datenlauf.',
  failing(data) && `Die letzten drei Datenläufe sind gescheitert: ${link}/workflows/data.yml`,
].filter(Boolean).join('\n\n'));
// GitHub schaltet Abläufe mit Zeitplan nach 60 Tagen ohne Änderung im Repository ab. Erneutes Einschalten setzt die Frist zurück.
for (const f of ['wecker.yml', 'wache.yml', 'data.yml', 'takt.yml', 'lookup.yml']) await api(`actions/workflows/${f}/enable`, { method: 'PUT' }).catch((e) => console.warn(e.message));
