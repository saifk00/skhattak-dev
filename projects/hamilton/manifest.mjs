// Run only after reviewing the exact public snapshot.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const root = new URL('./site/', import.meta.url);
const files = {};
for (const key of readdirSync(root, { recursive: true }).sort()) {
  if (['assets', 'data', 'explore'].includes(key)) continue;
  const path = new URL(key, root);
  files[key] = createHash('sha256').update(readFileSync(path)).digest('hex');
}
writeFileSync(new URL('manifest.json', import.meta.url), JSON.stringify(files, null, 2) + '\n');
