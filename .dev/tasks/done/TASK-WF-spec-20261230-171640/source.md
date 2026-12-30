# IronOrca issue 65: a quit conversation must stay ended after sleep and wake

Background, cause and facts: https://github.com/IronbellyOrg/IronOrca/issues/65 (read it with `gh issue view 65 --repo IronbellyOrg/IronOrca`). The owner picked option D1-a on 2026-12-30.

The repository is public: no private repository name, path or log in any committed file.

## Requirements

- R1. In `src/main/runtime/session-lifecycle/projection/restored-pane-materialize.ts`, a restored pane with no resume record launches its tab's agent afresh only if that pane never had a terminal: add `&& !session?.terminalPtyIncarnationsByPaneKey?.[paneKey]` to the condition. Nothing else about sleep or the tab's agent mark changes.
- R2. New test file `restored-pane-quit-wake.test.ts` beside it, four tests, each on a restored pane whose tab has `launchAgent: 'claude'`, asserting the command the new terminal gets. Set the pane's terminal stamp in the saved session, not through a fixture's spawn.
  1. Had a terminal, no resume record: no command (plain shell). Fails without R1.
  2. Never had a terminal: launches Claude.
  3. Had a terminal, has a resume record: resumes that conversation.
  4. Restart pane command on a pane with no record and no user quit: launches Claude.
- R3. Follow `AGENTS.md` and `.aidev02/README.md`. If the repository's rules or CI require an `.aidev02/ownership.json` entry (with its break patch) so this fork change survives upstream syncs, that is part of the change.
- R4. Run the new test, show it fails without R1 and passes with it, run the existing tests near the changed code, and the targeted type check and lint that `AGENTS.md` asks for.
- R5. Write `.dev/issues/65/pr-text.md`: title, plain-English body with `Fixes #65`, what was tested, the drawback (a pane that had a terminal and has no resume record now wakes as a plain shell, including an agent that cannot resume, one that crashed, one stopped before its conversation was recorded and one whose launch command was never delivered), and what changes if pull request 63 merges first (check its current head with read-only git).

## Not part of the work

No commit, push, pull request or any GitHub write. No release, re-pin or image change. No other source file than R1, R2 and R3 name.

## Revision 1

- Replaces package: TASK-WF-spec-20261230-170636 (archived under .dev/tasks/archive/TASK-WF-spec-20261230-170636/)
- Review report: .dev/issues/65/workflow/nested/reflect-1/REPORT.md
- Fix map: ./artifacts/revision-log.md (diff: ./artifacts/plan.diff)
