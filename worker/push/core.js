/* Was wann gemeldet wird. Ohne Cloudflare, damit es sich testen lässt. Format von push.json: scripts/lib/push.mjs */
const MINUTE = 60e3;
const HOUR = 60 * MINUTE;

/** Nur echte Push-Dienste, sonst könnte jemand beliebige Adressen anfragen lassen. */
const SERVICES = /^(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

/** Anmeldung prüfen. Ungültiges ergibt null. */
export function readDevice(text) {
  try {
    const d = JSON.parse(text);
    const url = new URL(d.endpoint);
    if (url.protocol !== 'https:' || url.port || !SERVICES.test(url.hostname) || d.endpoint.length > 1000) return null;
    if (d.off) return { endpoint: d.endpoint, off: true };
    if (!/^[\w-]{87}$/.test(d.keys.p256dh) || !/^[\w-]{22}$/.test(d.keys.auth)) return null;
    const slugs = [...new Set(d.slugs)].filter((s) => /^[a-z0-9-]{1,60}$/.test(s)).slice(0, 40);
    return { endpoint: d.endpoint, p256dh: d.keys.p256dh, auth: d.keys.auth, slugs, goals: !!d.goals, results: !!d.results, news: !!d.news };
  } catch {
    return null;
  }
}

/** Spiele, deren Stand jetzt abzufragen ist. Bei TheSportsDB antwortet ein Abruf für den ganzen Spieltag, alle zwei Minuten. */
export function due(matches, states, slugs, now) {
  const open = matches.filter((m) => (slugs.has(m.h) || slugs.has(m.a)) && states[m.id]?.[0] !== 2);
  const age = (m) => now - Date.parse(m.utc);
  const minute = Math.floor(now / MINUTE);
  const turn = (list, max) => (list.length <= max ? list : Array.from({ length: max }, (_, i) => list[(minute * max + i) % list.length]));
  return [
    ...turn(open.filter((m) => m.id.startsWith('o') && age(m) >= 0 && age(m) < 5 * HOUR), 25),
    ...(minute % 2 ? [] : turn([...new Map(open.filter((m) => m.src && age(m) >= 0 && age(m) < 6 * HOUR).map((m) => [m.src, m])).values()], 10)),
  ];
}

const OVER = { FT: null, AOT: 'OT', AET: 'OT', AP: 'SO', PEN: 'SO', 'Match Finished': null };
const LONGEST = { Soccer: 3, 'Ice Hockey': 4 };
/** Spieltag bei TheSportsDB. Das Spielende trägt die Quelle oft lange nicht ein, dann zählt der letzte Stand nach der längsten üblichen Dauer. */
export const fromRound = (events, now) => events.flatMap((e) => {
  const utc = `${(e.strTimestamp ?? '').slice(0, 19)}Z`;
  const [hs, as] = [e.intHomeScore, e.intAwayScore].map((n) => (n == null || n === '' ? NaN : Number(n)));
  const age = now - Date.parse(utc);
  if (!(hs >= 0 && as >= 0 && age >= 0) || e.strPostponed === 'yes' || /^(NS|PST|CANC|ABD|SUSP|Postponed)$/.test(e.strStatus)) return [];
  const over = e.strStatus in OVER;
  return { id: `s${e.idEvent}`, utc, hs, as, decided: OVER[e.strStatus] ?? null, status: over || age > (LONGEST[e.strSport] ?? 5) * HOUR ? 'final' : 'live' };
});

const PHASE = { live: 1, final: 2 };
/** Neuer Stand eines Spiels: [Phase, Heim, Gast]. Gemeldet wird nur, was sich gegenüber dem letzten Stand geändert hat. */
export function step(before, m, now) {
  const phase = PHASE[m.status] ?? 0;
  const state = [phase, m.hs ?? before?.[1] ?? null, m.as ?? before?.[2] ?? null];
  if (!before) return { state };
  if (before[0] === 2 || phase < before[0]) return { state: before };
  const [home, away] = [(state[1] ?? 0) - (before[1] ?? 0), (state[2] ?? 0) - (before[2] ?? 0)];
  const scored = home + away > 0;
  if (phase === 2) return { state, event: now - Date.parse(m.utc) < 14 * HOUR ? { final: true, scored: scored && before[1] != null } : undefined };
  if (!scored) return { state };
  const last = m.goals?.at(-1);
  const known = last && last.hs === state[1] && last.as === state[2] ? last : null;
  return { state, event: { scored, side: home > 0 && away > 0 ? null : home > 0 ? 'home' : 'away', goal: known } };
}

const ENDING = { OT: 'Endstand nach Verlängerung', SO: 'Endstand nach Penaltyschießen' };
/** Mitteilung zu einem Ereignis, oder null, wenn das Gerät sie nicht will. `m` kommt aus push.json, `now` ist der neue Stand. */
export function gameNote(device, m, now, event) {
  const slug = device.slugs.find((s) => s === m.h || s === m.a);
  if (!slug) return null;
  const end = event.final && device.results;
  if (!end && !(event.scored && device.goals && m.goals)) return null;
  let body = 'Tor';
  if (end) body = now.decided === 'SO' && m.sport === 'football' ? 'Endstand nach Elfmeterschießen' : ENDING[now.decided] ?? 'Endstand';
  else {
    if (event.side) body += ` für ${event.side === 'home' ? m.hn : m.an}`;
    const { name, minute, note } = event.goal ?? {};
    const detail = [name && (note ? `${name} (${note})` : name), minute && `${minute}. Minute`].filter(Boolean).join(', ');
    if (detail) body += `: ${detail}`;
  }
  return { title: `${m.hn} ${now.hs}:${now.as} ${m.an}`, body, url: `#/${slug}/spiel/${m.id}`, tag: m.id, ttl: end ? 6 * 3600 : 900 };
}

/** Nachts keine News. Was sich ansammelt, kommt um sieben. */
export const awake = (now) => { const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' }).format(now)); return h >= 7 && h < 22; };

/** Noch nicht gemeldete Artikel je Verein. Beim ersten Mal wird nur gemerkt, was es schon gibt. `seen`: Verein → Kennung → zuletzt gesehen */
export function freshNews(seen, news, now) {
  const next = {};
  const fresh = new Map();
  for (const [slug, items] of Object.entries(news)) {
    const known = seen[slug];
    next[slug] = Object.fromEntries(Object.entries(known ?? {}).filter(([, at]) => now - at < 48 * HOUR));
    // Kennungen einer Meldung: eine je Medium. Kommt ein weiteres Medium dazu, ist sie nicht neu.
    const list = items.filter((i) => known && !i.k.some((k) => k in known));
    if (list.length) fresh.set(slug, list);
    for (const i of items) for (const k of i.k) next[slug][k] = now;
  }
  for (const slug in seen) next[slug] ??= seen[slug];
  return { seen: next, fresh };
}
export function newsNote(slug, name, items) {
  const [first, ...rest] = items;
  return { title: name, body: rest.length ? `${first.t}\nund ${rest.length} weitere` : `${first.t}\n${first.s}`, url: `#/${slug}/news`, ttl: 12 * 3600 };
}
