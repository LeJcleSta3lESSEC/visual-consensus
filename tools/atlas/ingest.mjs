#!/usr/bin/env node
// Living Atlas ingest. Run from the site folder:
//   node tools/atlas/ingest.mjs [--offline] [--only <sourceId>] [--fail <sourceId>]...
// Exit codes: 0 published, 2 nothing published (no source succeeded), 1 failed before publication, 64 bad arguments.
import { runIngest } from './lib/pipeline.mjs';

const args = process.argv.slice(2);
const opts = { fail: [] };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--offline') opts.offline = true;
  else if (a === '--only') opts.only = args[++i] || '';
  else if (a === '--fail') opts.fail.push(args[++i] || '');
  else if (a === '--help' || a === '-h') { console.log('usage: node tools/atlas/ingest.mjs [--offline] [--only <sourceId>] [--fail <sourceId>]...'); process.exit(0); }
  else { console.error(`unknown argument: ${a}`); process.exit(64); }
}
if (opts.only === '' || opts.fail.includes('')) { console.error('--only and --fail need a source id'); process.exit(64); }

try {
  const s = await runIngest({ ...opts, log: console.log });
  for (const r of s.sources) {
    const detail = r.status === 'ok'
      ? `fetched ${r.fetched}, new ${r.new}, updated ${r.updated}, off-topic ${r.off_topic}, quarantined ${r.quarantined}, requests ${r.requests}, records ${r.records}`
      : r.status === 'error' ? `ERROR: ${r.error} (last ok: ${r.last_ok || 'never'}; records kept: ${r.records})` : (r.note || 'skipped');
    console.log(`  ${r.status.padEnd(7)} ${r.id.padEnd(9)} ${detail}`);
  }
  console.log(`atlas: ${s.published ? 'published' : 'NOT published'} | records ${s.records} | added ${s.added} | updated ${s.updated} | reviewed ${s.reviewed} | rules ${s.rules ?? '-'} | quarantined ${s.quarantined} | warnings ${s.warnings.length} | ${(s.runtime_ms / 1000).toFixed(1)} s`);
  for (const w of s.warnings.slice(0, 25)) console.log(`  warning: ${w}`);
  process.exitCode = s.published ? 0 : 2;
} catch (e) {
  console.error(`atlas: failed before publication: ${e.message}`);
  process.exitCode = 1;
}
