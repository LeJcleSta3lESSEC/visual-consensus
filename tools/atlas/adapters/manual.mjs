// Manual source: hand-entered metadata from a JSON file in this folder. No network.
import path from 'node:path';
import { readJson } from '../lib/util.mjs';

export async function collect({ source, toolsDir }) {
  const file = path.join(toolsDir, source.file || 'curated.json');
  const data = readJson(file);
  if (!data || !Array.isArray(data.records)) throw new Error(`${path.basename(file)} is missing or has no "records" array`);
  return data.records.map((r) => ({ ...r, tags: r.categories || [] }));
}
