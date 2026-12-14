#!/usr/bin/env python3
# usage: hunk-coverage.py <old-patched-repo> <old-base-sha> <port-tree> <out.md>
# class: candidate
"""List lines our old patches added that are absent from the port tree.

Usage: hunk-coverage.py <old-patched-repo> <old-base-sha> <port-tree> <out.md>
Each added line (stripped, non-trivial) is looked up in the same file of the port
tree; files the port deleted or renamed are reported whole so each can be explained.
"""
import subprocess
import sys
from pathlib import Path

old_repo, base, port, out = sys.argv[1:5]
diff = subprocess.run(
    ['git', '-C', old_repo, 'diff', '--no-color', '-U0', f'{base}', 'HEAD'],
    capture_output=True, text=True, check=True
).stdout

TRIVIAL = {'', '}', '{', ')', '(', '})', '],', ']', '},', '),', '*/', '/**', '*', 'else {', '} else {', 'return', ');', '};'}
added: dict[str, list[str]] = {}
current = None
for line in diff.splitlines():
    if line.startswith('+++ '):
        current = line[6:] if line.startswith('+++ b/') else None
        if current:
            added.setdefault(current, [])
    elif line.startswith('+') and not line.startswith('+++') and current:
        text = line[1:].strip()
        if text not in TRIVIAL and len(text) > 3:
            added[current].append(text)

report = ['# Old-patch added lines missing from the port tree', '']
total_missing = 0
for path, lines in sorted(added.items()):
    target = Path(port, path)
    if not target.exists():
        report.append(f'## {path} (FILE ABSENT in port, {len(lines)} added lines)')
        report.append('')
        total_missing += len(lines)
        continue
    body = {l.strip() for l in target.read_text(errors='replace').splitlines()}
    missing = [l for l in lines if l not in body]
    if missing:
        total_missing += len(missing)
        report.append(f'## {path} ({len(missing)}/{len(lines)} missing)')
        report.extend(f'    {l}' for l in missing)
        report.append('')
report.insert(2, f'Files checked: {len(added)}. Missing lines: {total_missing}.')
report.insert(3, '')
Path(out).write_text('\n'.join(report) + '\n')
print(f'files={len(added)} missing={total_missing} -> {out}')
