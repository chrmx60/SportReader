/* Prüft, ob etwas stehen geblieben ist. Reine Funktionen, das Drumherum steht in scripts/health.mjs. */
const HOUR = 36e5, DAY = 24 * HOUR;
const at = (s) => Date.parse(s ?? '') || 0;

/**
 * Was veraltet ist: [{ key, text, after }]. Gemeldet wird erst, wenn es `after` Stunden am Stück so bleibt,
 * denn einzelne Aussetzer einer Quelle sind normal.
 */
export function inspect({ leagues, series, news, stats, players, calendar }, now) {
  const out = [];
  const old = (key, what, time, hours, after = 0) => { if (now - time > hours * HOUR) out.push({ key, after, text: time ? `${what}: letzter Stand ${new Date(time).toISOString().slice(0, 16).replace('T', ' ')} UTC` : `${what}: fehlt` }); };
  for (const { cfg, data } of leagues) {
    old(`liga-${cfg.key}`, cfg.name, at(data?.updatedAt), 6);
    if (!data) continue;
    const rounds = Object.values(data.roundsAt ?? {}).map(at);
    if (rounds.length) old(`spielplan-${cfg.key}`, `${cfg.name}, Spielplan`, Math.min(...rounds), 72);
    // Trägt niemand Ergebnisse ein, gelten Spiele nach einigen Stunden als verlegt. Einzelne sind es wirklich, die Mehrheit nie.
    const due = data.matches.filter((m) => now - at(m.utc) > DAY && now - at(m.utc) < 5 * DAY);
    const open = due.filter((m) => m.status !== 'final');
    if (due.length >= 4 && open.length > due.length / 2) out.push({ key: `ergebnisse-${cfg.key}`, after: 12, text: `${cfg.name}: ${open.length} von ${due.length} Spielen der letzten Tage ohne Ergebnis` });
  }
  // `updatedAt` steigt bei jedem Lauf ohne Fehler, auch wenn nichts abgerufen wurde. Der echte Abruf steht in `_state.json`.
  for (const { cfg, data, state } of series) old(`sport-${cfg.key}`, cfg.name, Math.min(at(data?.updatedAt), state?.at ?? state?.calendarAt ?? Infinity), 18);
  const late = news.filter((n) => now - at(n.updatedAt) > 36 * HOUR);
  if (late.length) out.push({ key: 'news', after: 6, text: `News von ${late.length} Vereinen oder Sportarten älter als 36 Stunden: ${late.slice(0, 8).map((n) => n.slug).join(', ')}` });
  const del = leagues.find((l) => l.cfg.key === 'del')?.data;
  if (del && stats) {
    const done = del.matches.filter((m) => m.status === 'final' && /Spieltag/.test(m.roundName ?? '') && now - at(m.utc) > DAY).length;
    if (stats.season === del.season && stats.games < done) out.push({ key: 'statistik', after: 12, text: `DEL-Statistik: ${stats.games} von ${done} Spielen` });
    if (stats.season < del.season && done > 14) out.push({ key: 'statistik', after: 12, text: 'DEL-Statistik: neue Saison fehlt' });
  }
  old('kader', 'Kader und Karrieren', at(players?.updatedAt), 9 * 24);
  if (calendar === false) out.push({ key: 'kalender', after: 4, text: 'Kalender-Abos: online steht noch ein alter Stand' });
  return out;
}

/** Seit wann besteht jedes Problem? Das merkt sich health.json. */
export const since = (problems, before, now) => problems.map((p) => ({ ...p, since: before?.find((b) => b.key === p.key)?.since ?? new Date(now).toISOString() }));
export const urgent = (problems, now) => problems.filter((p) => now - at(p.since) >= p.after * HOUR);

/** Was jemand nachtragen sollte, ohne dass schon etwas kaputt ist. */
export function chores({ leagues, series, clubs, catalog, logos }, now) {
  const out = [];
  const d = new Date(now), season = d.getUTCFullYear() - (d.getUTCMonth() >= 6 ? 0 : 1);
  const started = d.getUTCMonth() >= 9 || d.getUTCMonth() < 6; // ab Oktober läuft jede Liga
  for (const { cfg, data } of leagues) {
    if (!data) continue;
    if (data.season < season && started) out.push(`${cfg.name}: Saison ${season} fehlt noch, Kürzel der Quelle prüfen`);
    if (cfg.size && data.teams.length !== cfg.size) out.push(`${cfg.name}: ${data.teams.length} statt ${cfg.size} Vereine, \`size\`, \`zones\` und \`goals\` in config/leagues.json prüfen`);
    if (cfg.size && cfg.rounds && !cfg.split && data.provider === 'thesportsdb' && 2 * (data.teams.length - 1) > cfg.rounds) out.push(`${cfg.name}: \`rounds\` reicht nicht für ${data.teams.length} Vereine`);
  }
  for (const { cfg, data } of series) {
    const last = data?.cup?.matches.at(-1)?.utc ?? (cfg.end && `${cfg.end}T12:00:00Z`);
    if (cfg.cup && cfg.season && last && now - at(last) > 30 * DAY) out.push(`${cfg.name}: vorbei, nächste Ausgabe in config/series.json eintragen`);
  }
  const fresh = clubs.filter((c) => c.askedAt && c.last && !catalog.has(c.slug));
  const bare = fresh.filter((c) => !c.links && !logos[c.slug]);
  if (bare.length) out.push(`Neue Vereine ohne Treffer in der Suche, in config/teams.mjs eintragen: ${bare.map((c) => c.name).join(', ')}`);
  return out;
}

/**
 * Was der Wächter tut. `data` und `takt` sind die letzten Läufe, neueste zuerst.
 * 'ok': die Kette läuft. 'data' oder 'takt': neu anstoßen. 'gate': Die Wartezeit der Umgebung fehlt, ein Neustart liefe im Kreis.
 */
export function chain(data, takt, now) {
  const started = (r) => at(r.run_started_at ?? r.created_at);
  const alive = (r) => r.status !== 'completed' && now - started(r) < 1.5 * HOUR;
  if (data.some(alive) || takt.some(alive)) return 'ok';
  const short = takt.filter((r) => r.status === 'completed' && r.conclusion !== 'cancelled').slice(0, 2);
  if (short.length === 2 && short.every((r) => at(r.updated_at) - started(r) < 5 * 6e4)) return 'gate';
  return !data[0] || now - started(data[0]) > 12 * 6e4 ? 'data' : 'takt';
}
export const failing = (runs, n = 3) => { const last = runs.filter((r) => r.status === 'completed' && r.conclusion !== 'cancelled').slice(0, n); return last.length === n && last.every((r) => r.conclusion === 'failure'); };
