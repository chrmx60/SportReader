const clock = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });

/**
 * Fußballspieltage werden erst einige Wochen vorher zeitgenau angesetzt. Bis dahin tragen die Quellen
 * einen Platzhalter ein: in den Regionalligen die Uhrzeit aus `placeholder`, sonst für den ganzen Spieltag dieselbe Zeit.
 * Solche Termine werden als vorläufig markiert, damit niemand mit der falschen Uhrzeit plant.
 */
export function markTentative(league, matches, now = Date.now()) {
  // Der letzte Spieltag der NFL steht bis kurz vorher ohne Uhrzeiten da.
  if (league.sport === 'american') return matches.map(({ tentative: _, ...m }) => {
    const round = matches.filter((x) => x.round === m.round);
    return m.status === 'scheduled' && round.length > 9 && round.every((x) => x.utc === m.utc) ? { ...m, tentative: true } : m;
  });
  // Die letzten Runden der EuroLeague stehen bei der Quelle Monate vorher als abgesagt da, die Termine stimmen.
  if (league.key === 'euroleague') return matches.map((m) => (m.status === 'postponed' && Date.parse(m.utc) > now + 14 * 864e5 ? { ...m, status: 'scheduled', tentative: true } : m));
  if (league.sport !== 'football') return matches;
  // Nur die letzten beiden Spieltage der Saison beginnen wirklich gleichzeitig. Österreich plant erst nur bis zur Teilung.
  const last = Math.max(league.rounds ?? 0, ...matches.map((m) => m.round ?? 0));
  return matches.map(({ tentative: _, ...m }) => {
    if (m.status !== 'scheduled') return m;
    const far = Date.parse(m.utc) > now + 14 * 864e5;
    const round = matches.filter((x) => x.round === m.round);
    // In den Regionalligen beginnt außer am Saisonende nie ein ganzer Spieltag gleichzeitig, auch nicht kurz vorher.
    const same = (far || league.placeholder) && m.round < last - 1 && round.length > 1 && round.every((x) => x.utc === m.utc);
    // Mehr als zwei Monate vorher steht dort noch keine Uhrzeit fest.
    const open = same || (far && league.placeholder && (league.placeholder === clock.format(new Date(m.utc)) || Date.parse(m.utc) > now + 60 * 864e5));
    return open ? { ...m, tentative: true } : m;
  });
}
