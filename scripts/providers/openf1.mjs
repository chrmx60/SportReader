/**
 * Formel 1 von OpenF1 (CC BY-NC-SA 4.0, ohne Anmeldung). Höchstens 30 Anfragen pro Minute.
 * Von 30 Minuten vor bis 30 Minuten nach einer Session ist die freie Schnittstelle gesperrt, dann bleibt der letzte Stand.
 */
import { get, sleep } from '../lib/http.mjs';

const HOUR = 36e5;
const GP = { Bahrain: 'Bahrain', 'Saudi Arabian': 'Saudi-Arabien', Australian: 'Australien', Japanese: 'Japan', Chinese: 'China', Canadian: 'Kanada', Portuguese: 'Portugal', British: 'Großbritannien', Austrian: 'Österreich', Belgian: 'Belgien', Hungarian: 'Ungarn', Dutch: 'Niederlande', Italian: 'Italien', Spanish: 'Spanien', Azerbaijan: 'Aserbaidschan', Turkish: 'Türkei', Singapore: 'Singapur', 'United States': 'USA', Mexican: 'Mexiko', 'Mexico City': 'Mexiko', 'São Paulo': 'Brasilien', Qatar: 'Katar' };
const SESSION = { Qualifying: 'Qualifying', 'Sprint Qualifying': 'Sprint-Qualifying', Sprint: 'Sprint', Race: 'Rennen' };
export const eventName = (s) => (/testing/i.test(s) ? 'Testfahrten' : GP[s.replace(/ Grand Prix$/, '')] ?? s.replace(/ Grand Prix$/, ''));
export const sessionName = (s) => SESSION[s] ?? s.replace(/^Practice (\d)$/, '$1. Training').replace(/^Day (\d)$/, 'Tag $1');

const pad = (n, d = 2) => String(n).padStart(d, '0');
/** 5256.635 wird 1:27:36,635 */
export function clock(seconds) {
  const ms = Math.round(seconds * 1000);
  const h = Math.floor(ms / 36e5), m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1000) % 60;
  return `${h ? `${h}:${pad(m)}` : m}:${pad(s)},${pad(ms % 1000, 3)}`;
}

/** Ergebnis einer Session als Zeilen für die App. */
export function rows(result, drivers, kind) {
  const by = new Map(drivers.map((d) => [d.driver_number, d]));
  const last = (x) => (Array.isArray(x) ? x.filter((v) => v != null).at(-1) : x);
  return [...result].sort((a, b) => (a.position ?? 99) - (b.position ?? 99)).map((r) => {
    const d = by.get(r.driver_number);
    const out = r.dsq ? 'Disqualifiziert' : r.dns ? 'Nicht gestartet' : r.dnf ? 'Ausgefallen' : null;
    const time = last(r.duration), gap = last(r.gap_to_leader);
    let value = out;
    if (!out && /^(Race|Sprint)$/.test(kind) && r.position !== 1) {
      const laps = /(\d+) LAP/i.exec(gap ?? '')?.[1];
      value = laps ? `+${laps} ${laps === '1' ? 'Runde' : 'Runden'}` : typeof gap === 'number' ? `+${gap >= 60 ? clock(gap) : gap.toFixed(3).replace('.', ',')}` : null;
    } else if (!out && typeof time === 'number') value = clock(time);
    return { pos: out ? null : r.position ?? null, name: driverName(d, r.driver_number), sub: d?.team_name ?? undefined, value: value ?? undefined };
  });
}
/** Die Quelle schreibt Namen ohne Umlaute und Akzente. */
const SPELLING = { 'Nico Hulkenberg': 'Nico Hülkenberg', 'Sergio Perez': 'Sergio Pérez' };
const driverName = (d, no) => { const name = d?.first_name && d?.last_name ? `${d.first_name} ${d.last_name}` : d?.full_name ?? `Nr. ${no}`; return SPELLING[name] ?? name; };

/** Aus Terminen und Sessions der Quelle wird eine Veranstaltung mit Programm. */
export function toEvents(meetings, sessions) {
  return meetings.map((m) => {
    const list = sessions.filter((s) => s.meeting_key === m.meeting_key).sort((a, b) => a.date_start.localeCompare(b.date_start));
    const test = /testing/i.test(m.meeting_name);
    return {
      id: String(m.meeting_key), season: m.year, name: eventName(m.meeting_name), place: m.circuit_short_name,
      start: iso(m.date_start), end: iso(m.date_end), cancelled: m.is_cancelled || undefined, minor: test || undefined,
      sessions: list.map((s) => ({ key: s.session_key, kind: s.session_name, name: sessionName(s.session_name), start: iso(s.date_start), end: iso(s.date_end), main: s.session_name === 'Race' || undefined, minor: s.session_type === 'Practice' || undefined })),
    };
  }).sort((a, b) => a.start.localeCompare(b.start));
}
const iso = (s) => new Date(s).toISOString().replace('.000Z', 'Z');

/** Welche Ergebnisse jetzt fehlen oder, in den ersten drei Tagen, nach Strafen neu zu prüfen sind. Neueste zuerst. */
export function due(events, checked, now) {
  return events.filter((e) => !e.cancelled && !e.minor).flatMap((e) => e.sessions.map((s) => ({ e, s }))).filter(({ s }) => {
    const end = Date.parse(s.end), seen = checked[s.key];
    if (s.minor || now < end + 0.6 * HOUR) return false;
    return !seen || (seen < end + 72 * HOUR && now - seen > 6 * HOUR);
  }).sort((a, b) => b.s.end.localeCompare(a.s.end));
}

export async function load(cfg, { previous, state, detail, now, max }) {
  const api = async (q) => {
    await sleep(2100);
    try { return await get(`https://api.openf1.org/v1/${q}`, { tries: 2 }); } catch (e) { if (/^404/.test(e.message)) return []; throw e; }
  };
  const checked = { ...state.checked };
  let events = previous?.events ?? [];
  let raw = state.events ?? [];
  let calendarAt = state.calendarAt ?? 0;
  if (now - calendarAt > 3 * HOUR) {
    const year = new Date(now).getUTCFullYear();
    const load = async (y) => { const m = await api(`meetings?year=${y}`); return m.length ? toEvents(m, await api(`sessions?year=${y}`)) : []; };
    raw = [...await load(year), ...await load(year + 1)];
    // Bis zum ersten Rennen des Jahres steht die vergangene Saison noch da.
    if (!raw.some((e) => !e.minor && !e.cancelled && Date.parse(e.end) < now)) raw = [...await load(year - 1), ...raw];
    if (!raw.length) throw new Error('kein Kalender');
    calendarAt = now;
  }
  const top = new Map(events.filter((e) => e.top).map((e) => [e.id, e.top]));

  const details = new Map();
  let rankings = previous?.rankings ?? [];
  let scored = state.scored;
  for (const { e, s } of due(raw, checked, now).slice(0, max)) {
    const result = await api(`session_result?session_key=${s.key}`);
    if (!result.length) continue;
    const drivers = await api(`drivers?session_key=${s.key}`);
    const file = details.get(e.id) ?? (await detail(e.id)) ?? { parts: [] };
    const list = rows(result, drivers, s.kind);
    const order = raw.find((x) => x.id === e.id).sessions.map((x) => x.name);
    file.parts = [...file.parts.filter((p) => p.name !== s.name), { name: s.name, rows: list }].sort((a, b) => order.indexOf(b.name) - order.indexOf(a.name));
    details.set(e.id, file);
    if (s.main) top.set(e.id, list.filter((r) => r.pos).slice(0, 3).map((r) => r.name));
    checked[s.key] = now;
  }
  // Der WM-Stand gehört immer zum letzten gewerteten Lauf.
  const last = raw.flatMap((e) => (e.cancelled || e.minor ? [] : e.sessions)).filter((s) => /^(Race|Sprint)$/.test(s.kind) && checked[s.key]).sort((a, b) => a.start.localeCompare(b.start)).at(-1);
  if (last && scored !== `${last.key}/${checked[last.key]}`) {
    const [d, t, people] = [await api(`championship_drivers?session_key=${last.key}`), await api(`championship_teams?session_key=${last.key}`), await api(`drivers?session_key=${last.key}`)];
    if (d.length && t.length) {
      const by = new Map(people.map((p) => [p.driver_number, p]));
      const season = raw.find((e) => e.sessions.includes(last)).season;
      const table = (list, name) => list.filter((r) => r.position_current).sort((a, b) => a.position_current - b.position_current).map((r) => ({ rank: r.position_current, ...name(r), points: r.points_current }));
      rankings = [
        { name: 'Fahrer', season, rows: table(d, (r) => ({ name: driverName(by.get(r.driver_number), r.driver_number), sub: by.get(r.driver_number)?.team_name })) },
        { name: 'Teams', season, rows: table(t, (r) => ({ name: r.team_name })) },
      ];
      scored = `${last.key}/${checked[last.key]}`;
    }
  }
  events = raw.map((e) => ({ ...e, top: top.get(e.id), sessions: e.sessions.map(({ key, kind, ...s }) => s) }));
  const known = new Set(raw.flatMap((e) => e.sessions.map((s) => String(s.key))));
  return { events, rankings, details, state: { calendarAt, events: raw, scored, checked: Object.fromEntries(Object.entries(checked).filter(([k]) => known.has(k))) } };
}
