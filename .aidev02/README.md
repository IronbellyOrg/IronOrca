# .aidev02/

This folder belongs to the IronOrca fork branch `aidev02`. It holds the port manifest and its proof inputs (written by the Coder repository's catch-up port tooling, Coder issue 546):

- `ownership.json`: which fork behavior owns which files and commits.
- `mutations/`: one patch per behavior that breaks it on purpose, so the proof can show its tests fail.
- `proof/`: the scripts the hosted proof workflow `.github/workflows/orca-port-proof.yml` runs.

Upstream Orca has no such folder. It is a root folder on purpose (the proof workflow and the manifest checker read it by this exact path), and upstream's "Reject new root-level files and folders" pull request check does not know it, so this file is added first on its own.
