7071ca80328fbea483fc016b4e164b5d83418988
family ac9-literal-command
defect form: the AC names `pnpm test ...` but the recorded passing run used the repo's vitest runner directly.
search: grep -n -E 'pnpm test|run-vitest' .dev/tasks/to-do/TASK-WF-remediationSourc-20261217-221805/artifacts/t1-tests.log
before-output: the log holds the literal command at line 2 (rc=1 at line 54), the direct-runner command in the second attempt section, and the third and fourth attempt sections.
coupled sites: plan Task 1 acceptance bullet for `pnpm test` (plan file, Task 1 AC9) and Task 2's `pnpm check:changed` bullet (same native-build step may stop there).
