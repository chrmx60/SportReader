const REPO = process.env.GITHUB_REPOSITORY;
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'SportReader/1.0' },
  });
  if (!res.ok) throw new Error(`${res.status} ${method} ${path}`);
  return res.status === 204 ? null : res.json().catch(() => null);
}
export const start = (file) => api(`actions/workflows/${file}/dispatches`, { method: 'POST', body: { ref: 'main' } });
export const runs = async (file, n = 10) => (await api(`actions/workflows/${file}/runs?per_page=${n}`)).workflow_runs;

/**
 * Meldung als Issue, GitHub schickt dem Besitzer dann eine Mail. Je Titel gibt es höchstens ein offenes,
 * es wird nur bei Änderungen angefasst und schließt sich, sobald `text` leer ist.
 */
export async function report(title, text) {
  const open = (await api('issues?state=open&per_page=100')).find((i) => i.title === title && i.user.type === 'Bot');
  if (!text) { if (open) await api(`issues/${open.number}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'completed' } }); return; }
  if (!open) await api('issues', { method: 'POST', body: { title, body: text, assignees: [REPO.split('/')[0]] } });
  else if (open.body !== text) await api(`issues/${open.number}`, { method: 'PATCH', body: { body: text } });
}
