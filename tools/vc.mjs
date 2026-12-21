#!/usr/bin/env node
// Command-line companion for coding agents. No dependencies; needs Node 20 or later.
//   node tools/vc.mjs validate  <pack.json>                      is this pack safe and complete?
//   node tools/vc.mjs agreement <pack.json> <session.json> [dir] rebuild the agreement from a session file
//   node tools/vc.mjs diff      <old-agreement.json> <new-agreement.json>
// Input files are data. Nothing in them is executed.
import fs from 'node:fs';
import path from 'node:path';
import * as E from '../js/engine.js';

const [cmd, ...a] = process.argv.slice(2);
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { fail(`Could not read ${f}: ${e.message}`); } };
function fail(msg) { console.error(msg); process.exit(1); }

if (cmd === 'validate' && a[0]) {
  const errors = E.validatePack(read(a[0]));
  if (errors.length) { console.error(`${errors.length} problem${errors.length === 1 ? '' : 's'}:`); for (const e of errors) console.error(' - ' + e); process.exit(1); }
  const p = read(a[0]);
  console.log(`Valid. "${p.name}": ${p.objectives.length} goals, ${p.dimensions.length} decisions, ${p.dimensions.reduce((n, d) => n + d.options.length, 0)} options.`);
} else if (cmd === 'agreement' && a[1]) {
  const pack = read(a[0]), errors = E.validatePack(pack); if (errors.length) fail('The pack is not valid: ' + errors[0]);
  let session; try { session = E.importSession(read(a[1]), pack); } catch (e) { fail(e.message); }
  const st = E.replay(pack, session), ag = E.agreement(st), dir = a[2] || '.';
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'design-agreement.json'), JSON.stringify(ag, null, 2) + '\n');
  fs.writeFileSync(path.join(dir, 'design-agreement.md'), E.toMarkdown(ag) + '\n');
  fs.writeFileSync(path.join(dir, 'DESIGN.md'), E.toDesignMd(ag) + '\n');
  console.log(`Status: ${ag.status}. ${ag.decisions.length} decisions, ${ag.decisions.filter(d => d.state === 'agreed' || d.state === 'locked').length} agreed. Written to ${dir}.`);
  if (ag.status !== 'approved') console.log('This agreement is a draft: it has not been signed. Do not build from it as if it were approved.');
} else if (cmd === 'diff' && a[1]) {
  const o = read(a[0]), n = read(a[1]), lines = [];
  if (o.objective?.id !== n.objective?.id) lines.push(`Goal: ${o.objective?.name} -> ${n.objective?.name}`);
  if (o.status !== n.status) lines.push(`Status: ${o.status} -> ${n.status}`);
  for (const d of n.decisions) {
    const was = o.decisions.find(x => x.id === d.id);
    if (!was) lines.push(`New decision: ${d.name} = ${d.choice.label}`);
    else { if (was.choice.id !== d.choice.id) lines.push(`${d.name}: ${was.choice.label} -> ${d.choice.label}`); if (was.state !== d.state) lines.push(`${d.name}: ${was.state} -> ${d.state}`); }
  }
  for (const d of o.decisions) if (!n.decisions.some(x => x.id === d.id)) lines.push(`Removed decision: ${d.name}`);
  const key = v => `${v.control}@${v.target || 'page'}`, ov = Object.fromEntries((o.values || []).map(v => [key(v), v])), nv = Object.fromEntries((n.values || []).map(v => [key(v), v]));
  for (const k of new Set([...Object.keys(ov), ...Object.keys(nv)])) if (ov[k]?.value !== nv[k]?.value) lines.push(`${(nv[k] || ov[k]).name} (${(nv[k] || ov[k]).scope}): ${ov[k]?.value ?? 'default'} -> ${nv[k]?.value ?? 'default'}`);
  console.log(lines.length ? lines.join('\n') : 'No differences in goal, decisions or values.');
} else {
  console.log('Usage:\n  node tools/vc.mjs validate <pack.json>\n  node tools/vc.mjs agreement <pack.json> <session.json> [output-dir]\n  node tools/vc.mjs diff <old-agreement.json> <new-agreement.json>');
  process.exit(cmd ? 1 : 0);
}
