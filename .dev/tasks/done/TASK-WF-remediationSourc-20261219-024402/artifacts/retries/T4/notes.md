2344d82115a664cca58bfc913c9e7e5db6e3d083
A1 r1-1 F1.1 note .aidev02/proof/manifest-check.test.sh:15 ac=T4.AC3 n,n,n,n mktemp -d has no failure guard, so an empty $tmp would make base /base (theoretical)
A1 r1-1 F1.2 note .aidev02/proof/manifest-check.test.sh:22 ac=T4.AC1 n,n,n,n manifest() builds fresh jq -n manifests for cases 3-5 instead of a jq filter over the committed one; same result
