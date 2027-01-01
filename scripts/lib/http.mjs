export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch mit Zeitlimit und Wiederholung. Bei 429 warten, bis das Limit wieder frei ist. */
export async function get(url, { as = 'json', tries = 3, timeout = 30000 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'SportReader/1.0', 'Accept-Language': 'de' },
        signal: AbortSignal.timeout(timeout),
      });
      if (res.status === 429) {
        last = new Error(`429 ${url}`);
        if (i < tries - 1) await sleep(61000);
        continue;
      }
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return as === 'json' ? await res.json() : as === 'bytes' ? await res.arrayBuffer() : await res.text();
    } catch (e) {
      last = e;
      if (i < tries - 1) await sleep(1500 * (i + 1));
    }
  }
  throw last;
}
