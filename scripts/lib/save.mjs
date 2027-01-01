import { rename, writeFile } from 'node:fs/promises';

/** Erst daneben schreiben, dann umbenennen: Bricht ein Lauf ab, bleibt keine halbe Datei zurück. */
export async function save(path, text) {
  await writeFile(`${path}.tmp`, text);
  await rename(`${path}.tmp`, path);
}
