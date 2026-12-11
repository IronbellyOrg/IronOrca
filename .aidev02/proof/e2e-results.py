#!/usr/bin/env python3
# usage: python3 e2e-results.py <label-dir> [<label-dir> ...]   (prints file :: title -> status)
# class: candidate
"""Per-test outcomes from Playwright JSON reports, keyed by spec file and full test title.
usage: python3 e2e-results.py <label-dir> [<label-dir> ...]   (prints file :: title -> status)
As a module: load(dirs) -> {(file, title): status} with status passed|failed|skipped|flaky."""
import glob
import json
import sys


def load(dirs):
    out = {}
    for d in dirs:
        for path in sorted(glob.glob(f'{d}/shard-*/results.json')):
            report = json.load(open(path))

            def walk(suite, parents):
                for spec in suite.get('specs', []):
                    for test in spec['tests']:
                        results = [r['status'] for r in test['results']]
                        status = test.get('status')
                        key = (spec['file'], ' > '.join(parents + [spec['title']]), test.get('projectName'))
                        if status == 'skipped' or not results:
                            value = 'skipped'
                        elif status == 'expected':
                            value = 'passed'
                        elif status == 'flaky':
                            value = 'flaky'
                        else:
                            value = 'failed'
                        # Repeats of one test: any failure counts.
                        prior = out.get(key)
                        out[key] = 'failed' if 'failed' in (prior, value) else value
                for child in suite.get('suites', []):
                    title = child.get('title', '')
                    walk(child, parents + ([title] if title and not title.endswith('.ts') else []))

            for suite in report['suites']:
                walk(suite, [])
    return out


if __name__ == '__main__':
    for (file, title, project), status in sorted(load(sys.argv[1:]).items()):
        print(f'{status:8} {file} :: {title} [{project}]')
