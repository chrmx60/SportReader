/** Die `size` Einträge, deren Datei am längsten nicht geladen wurde. Ein gescheiterter Versuch zählt mit, sonst stünde er immer vorn. */
export async function oldest(list, size, read) {
  const at = new Map();
  for (const x of list) { const f = await read(x); at.set(x, Math.max(Date.parse(f?.updatedAt) || 0, Date.parse(f?.triedAt) || 0)); }
  return [...list].sort((a, b) => at.get(a) - at.get(b)).slice(0, size);
}
