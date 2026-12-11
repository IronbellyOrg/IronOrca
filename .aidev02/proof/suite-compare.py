#!/usr/bin/env python3
# usage: suite-compare.py <evidence-dir> [<port-tree> [<pristine-tree>]]
# class: candidate
"""Compare the full upstream unit suite between pristine and port.

Reads suite-pristine/shard*.json and suite-port/shard*.json (vitest JSON reporter) in <evidence-dir>.
Writes suite-compare.md: totals per tree, failures on both, and port-only failures by file.
A port-only failure is only a candidate; it must be re-run alone on both trees.
The optional tree paths are stripped from the test file names so both trees list the same relative names;
without them the names are used as the reporter wrote them.
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

ev = Path(sys.argv[1])
roots = {'port': sys.argv[2] if len(sys.argv) > 2 else None,
         'pristine': sys.argv[3] if len(sys.argv) > 3 else None}


def relative(name, label):
    root = roots[label]
    if root:
        prefix = root.rstrip('/') + '/'
        if name.startswith(prefix):
            return name[len(prefix):]
    return name


def load(label):
    failed, files, totals = defaultdict(set), set(), defaultdict(int)
    for shard in sorted((ev / f'suite-{label}').glob('shard*.json')):
        data = json.loads(shard.read_text())
        for key in ('numTotalTests', 'numPassedTests', 'numFailedTests', 'numPendingTests'):
            totals[key] += data.get(key, 0)
        for result in data.get('testResults', []):
            name = relative(result['name'], label)
            files.add(name)
            for assertion in result.get('assertionResults', []):
                if assertion['status'] == 'failed':
                    failed[name].add(assertion['fullName'])
            if result.get('status') == 'failed' and not result.get('assertionResults'):
                failed[name].add('<file failed to load>')
    return failed, files, totals


pf, pfiles, pt = load('pristine')
qf, qfiles, qt = load('port')
out = ['# Full unit suite: pristine vs port', '']
out.append('| Tree | Files | Tests | Passed | Failed | Skipped |')
out.append('|---|---|---|---|---|---|')
for label, files, t in (('pristine', pfiles, pt), ('port', qfiles, qt)):
    out.append(f"| {label} | {len(files)} | {t['numTotalTests']} | {t['numPassedTests']} | {t['numFailedTests']} | {t['numPendingTests']} |")
both = {f: pf[f] & qf[f] for f in pf if f in qf and pf[f] & qf[f]}
port_only = {f: qf[f] - pf.get(f, set()) for f in qf if qf[f] - pf.get(f, set())}
pristine_only = {f: pf[f] - qf.get(f, set()) for f in pf if pf[f] - qf.get(f, set())}
out += ['', f'Failing on both: {sum(map(len, both.values()))} tests in {len(both)} files.',
        f'Failing on pristine only: {sum(map(len, pristine_only.values()))} tests in {len(pristine_only)} files.',
        f'Failing on port only (candidates): {sum(map(len, port_only.values()))} tests in {len(port_only)} files.', '',
        '## Port-only failures (re-run alone on both trees)', '']
for f in sorted(port_only):
    out.append(f'- `{f}`')
    out += [f'  - {t}' for t in sorted(port_only[f])[:20]]
out += ['', '## Files only in one tree', '',
        f'- only in port: {sorted(qfiles - pfiles)}', f'- only in pristine: {sorted(pfiles - qfiles)}']
(ev / 'suite-compare.md').write_text('\n'.join(out) + '\n')
(ev / 'suite-port-only-files.txt').write_text('\n'.join(sorted(port_only)) + '\n')
print('\n'.join(out[:12]))
