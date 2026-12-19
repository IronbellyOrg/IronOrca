e6bb5891050ea75c05ae04fa5d6ec245db89f6c1

## probe for r1-1 family weekly-merge-evidence

defect form: an evidence file for a task states a result but not the commands that created the state it was run on
command: grep -n -E -e "^command:" .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt .dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-baseline-v1.4.295.txt
before:
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:3:command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof/manifest-check.sh --candida
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:8:command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof/manifest-check.sh --candida
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:13:command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof/manifest-check.sh --candid
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:18:command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof/manifest-check.sh --candid
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-baseline-v1.4.295.txt:3:command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof/manifest-check.sh --can
coupled sites: t2-baseline-v1.4.295.txt (same gap, header only), t2-weekly-merges.txt header
after:
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:3:command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:8:command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proof
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:13:command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proo
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:18:command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/proo
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:24:# 1. scratch git data: a copy of the read-only source, never written to
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:27:# 2. one scratch merge per tag, each from a clean checkout of fork head 30279d
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-weekly-merges.txt:43:# 3. the proof run above: /tmp/io36/t2proof.sh (a throwaway worktree /tmp/io36
.dev/tasks/to-do/TASK-WF-remediationSourc-20261219-024402/artifacts/t2-baseline-v1.4.295.txt:3:command: bash /home/coder/workspaces/worktrees/IronOrca/issue-36/.aidev02/p
