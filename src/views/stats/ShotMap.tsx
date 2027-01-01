import type { Cells } from './data';

/** Angriffsdrittel von oben, Tor oben. Kreisfläche = Versuche auf 2 × 2 Metern, gefüllt = Tore. */
export function ShotMap({ cells, label }: { cells: Cells; label: string }) {
  const list = Object.entries(cells).map(([c, [n, g]]) => ({ x: 30 - (Math.floor(+c / 15) * 2 + 1), y: (+c % 15) * 2 + 1, n, g })).filter((c) => c.x < 24);
  const most = Math.max(1, ...list.map((c) => c.n));
  const r = (n: number) => Math.sqrt(n / most) * 1.15;
  const shots = list.reduce((a, c) => a + c.n, 0), goals = list.reduce((a, c) => a + c.g, 0);
  return (
    <figure class="shotmap">
      <svg viewBox="-0.2 -0.2 30.4 24.4" role="img" aria-label={`${label}: ${goals} Tore aus ${shots} nicht geblockten Versuchen`}>
        <g class="rink">
          <path d="M0 24V8.5A8.5 8.5 0 0 1 8.5 0H21.5A8.5 8.5 0 0 1 30 8.5V24" />
          <path d="M1 4H29M0 22.9H30" />
          <path d="M13.2 4A1.8 1.8 0 0 0 16.8 4" />
          <circle cx="8" cy="10" r="4.5" /><circle cx="22" cy="10" r="4.5" />
        </g>
        {list.map((c) => <circle key={`${c.x}/${c.y}`} class="tries" cx={c.y} cy={c.x} r={r(c.n)} />)}
        {list.filter((c) => c.g).map((c) => <circle key={`${c.x}/${c.y}`} class="scored" cx={c.y} cy={c.x} r={r(c.g)} />)}
      </svg>
      <figcaption><span class="key tries" />Schüsse <span class="key scored" />Tore</figcaption>
    </figure>
  );
}
