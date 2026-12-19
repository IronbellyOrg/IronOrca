c6e8f24f00abd60f437a7a4619a016020eb1bf51

## probe for r1-1 family header-claim-workflow-drops-tags

defect form: a comment or message states that the proof workflow already removes fork-only tags (a claim about the workflow, true only after Task 3)
command: grep -n -E -i -e "workflow" .aidev02/proof/manifest-check.sh
before:
14:# .aidev02/ or in .github/workflows/orca-port-proof.yml is a manifest-infrastructure commit that needs no
19:# tag that only the candidate repository holds would shrink the range, and the proof workflow drops such tags.
122: .aidev02/* | .github/workflows/orca-port-proof.yml) ;;
coupled sites: manifest-check.sh header lines 11-20 (the three comment lines that name the workflow)
after:
14:# .aidev02/ or in .github/workflows/orca-port-proof.yml is a manifest-infrastructure commit that needs no
122: .aidev02/* | .github/workflows/orca-port-proof.yml) ;;
