/**
 * Ergebnisse mit Vierteln aus einem Artikel der englischen Wikipedia, Vorlage „basketballbox“.
 * TheSportsDB fehlen in der EuroLeague viele Viertel, einzelne Spiele und der Hinweis auf die Verlängerung.
 */
const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: 'numeric', hourCycle: 'h23' });
/** Ortszeit in Mitteleuropa → UTC */
const utcOf = (date, time) => {
  const t = Date.parse(`${date} ${time} UTC`);
  const off = (Number(clock.format(t - 36e5).replace(/\D/g, '')) - new Date(t - 36e5).getUTCHours() + 24) % 24;
  return new Date(t - off * 36e5).toISOString();
};

/** teamOf: Artikelname → Kürzel */
export function readBoxes(text, teamOf) {
  const out = [];
  let round = null;
  for (const part of text.split(/(?=^=+ *Round \d+ *=+$)|(?=\{\{basketballbox)/m)) {
    round = Number(/^=+ *Round (\d+)/.exec(part)?.[1]) || round;
    if (!part.startsWith('{{basketballbox')) continue;
    const body = part.replace(/'{2,}/g, '').replace(/<!--[\s\S]*?-->/g, '');
    const field = (k) => new RegExp(`\\|\\s*${k}\\s*=\\s*([^\\n]*?)\\s*(?=\\n|\\|\\s*\\w+\\s*=|$)`).exec(body)?.[1] ?? '';
    const team = (k) => { const name = /\[\[([^\]|]+)/.exec(new RegExp(`\\|\\s*${k}\\s*=([^\\n]*)`).exec(body)?.[1] ?? '')?.[1]; return name && teamOf(name); };
    const [hs, as] = [field('scoreA'), field('scoreB')];
    const [home, away] = [team('teamA'), team('teamB')];
    const time = /^\d+:\d+/.exec(field('time'))?.[0];
    if (!/^\d+$/.test(hs) || !/^\d+$/.test(as) || !home || !away || !time || !Date.parse(field('date'))) continue;
    const periods = ['Q1', 'Q2', 'Q3', 'Q4', 'OT', '2OT', 'OT2', '3OT', 'OT3'].map((q) => /^(\d+)\s*[–-]\s*(\d+)/.exec(field(q))).filter(Boolean).map((m) => [Number(m[1]), Number(m[2])]);
    const sum = (k) => periods.reduce((s, p) => s + p[k], 0);
    const fits = periods.length > 3 && sum(0) === Number(hs) && sum(1) === Number(as);
    out.push({ round, utc: utcOf(field('date'), time), home, away, hs: Number(hs), as: Number(as), ...(fits && { periods, overtime: periods.length > 4 }) });
  }
  return out;
}

const near = (m, x) => Math.abs(Date.parse(m.utc) - Date.parse(x.utc)) < 2 * 864e5;
const pair = (m, x) => m.home === x.home && m.away === x.away;
/** Ergänzt Viertel, Verlängerung und fehlende Spiele. Steht für ein fehlendes Spiel das Rückspiel mit demselben Heimrecht da, wird es gedreht. */
export function withBoxes(matches, boxes) {
  const list = matches.map((m) => {
    const x = boxes.find((b) => pair(m, b) && near(m, b));
    // Viertel, die zusammen den Endstand ergeben, gehen bei einem Tippfehler der anderen Quelle vor.
    if (x?.periods && m.status === 'final' && m.hs > m.as === x.hs > x.as) return { ...m, hs: x.hs, as: x.as, periods: x.periods, decided: x.overtime ? 'OT' : null };
    return !x && m.status === 'scheduled' && boxes.some((b) => pair(m, b)) ? { ...m, home: m.away, away: m.home } : m;
  });
  const add = boxes.filter((x) => !matches.some((m) => pair(m, x) && near(m, x)));
  return [...list, ...add.map(({ overtime, ...x }) => ({ id: `x${x.utc.slice(0, 10)}-${x.home}`, roundName: `${x.round}. Spieltag`, status: 'final', decided: overtime ? 'OT' : null, goals: [], venue: null, ...x }))];
}
