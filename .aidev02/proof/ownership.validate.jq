# Validator for .aidev02/ownership.json (schema aidev02.ownership.v1, design section 4.5).
# Input: the manifest. Output: a sorted array of error strings; an empty array means the shape is valid.
# It checks the shape only: the five behavior ids, and not_carried, the list of {commit, reason} for fork commits
# the port deliberately does not carry (a commit may be in exactly one of a behavior's commits, supporting.commits
# or not_carried). Checks that need the checkout (commit range, package.json scripts, patch files)
# are made by manifest-check.sh, which runs this file first.
# Used as: jq -c -f ownership.validate.jq .aidev02/ownership.json

def ids: ["agent-sleep", "defaults-and-floating-workspace", "loopback-bind", "mobile-pairing", "session-search"];
def sha40: type == "string" and test("^[0-9a-f]{40}$");
def testid: type == "string" and test("^[^:]+::.+");
def nonempty: type == "string" and length > 0;
# A repository-relative path: not empty, no leading /, no .. segment, no control character (a newline would split one
# path into two owned paths when the proof workflow reads the manifest line by line).
def relpath: nonempty and (startswith("/") | not) and (test("(^|/)\\.\\.(/|$)") | not) and (explode | any(. < 32 or . == 127) | not);
def arr(f): type == "array" and all(.[]; f);
def dups: group_by(.) | map(select(length > 1) | .[0]);

. as $m
| if type != "object" then ["the manifest is not a JSON object"] else
  ((.behaviors | arrays | map(objects)) // []) as $b
  | [
      (if .schema != "aidev02.ownership.v1" then "schema must be aidev02.ownership.v1" else empty end),
      (if .schema_version != 1 then "schema_version must be the integer 1" else empty end),
      (if (.min_recipe_tests | type == "number" and . == floor and . >= 0) | not then "min_recipe_tests must be a non-negative integer" else empty end),

      (if (.commands | type) != "object" then "commands must be an object"
       else
         (["install", "compile", "typecheck", "test_json"][] as $k
          | if (.commands[$k] | nonempty) | not then "commands.\($k) must name a package.json script" else empty end),
         (["lint", "e2e"][] as $k
          | if (.commands | has($k)) and ((.commands[$k] | nonempty) | not) then "commands.\($k) must name a package.json script" else empty end),
         (.commands | to_entries[]
          | select(.key | IN("install", "compile", "typecheck", "test_json", "lint", "e2e") | not)
          | select((.value | nonempty) | not)
          | "commands.\(.key) must name a package.json script")
       end),

      (if (.behaviors | type) != "array" then "behaviors must be an array"
       else
         (.behaviors | to_entries[] | select(.value | type != "object") | "behaviors[\(.key)] must be an object"),
         (if ($b | map(.id) | sort) != ids then "behaviors must be exactly these ids: \(ids | join(", ")) (found: \($b | map(.id | tostring) | sort | join(", ")))" else empty end)
       end),

      ($b[] as $x
       | ($x.id // "?" | tostring) as $id
       | (
           (if ($x.title | nonempty) | not then "\($id): title must be a non-empty string" else empty end),
           (if ($x.commits | arr(sha40)) | not then "\($id): commits must be a list of 40-hex commit ids" else empty end),
           (if ($x.files | arr(relpath)) | not then "\($id): files must be a list of repository-relative paths (no leading /, no .. segment, no control character)" else empty end),
           (if ($x.live | arr(nonempty)) | not then "\($id): live must be a list of named checks" else empty end),
           (if ($x.sensitive | type == "boolean" or arr(relpath)) | not then "\($id): sensitive must be a boolean or a list of repository-relative paths" else empty end),
           (if ($x.known_conflicts | arr(type == "object" and (.path | relpath) and (.policy | nonempty) and (.ref | type == "string"))) | not
            then "\($id): known_conflicts must be a list of {path, policy, ref} with a repository-relative path" else empty end),
           (if ($x.tests | type) != "object" then "\($id): tests must be an object with recipe, survival and e2e"
            else
              (if ($x.tests.recipe | arr(testid) and length >= 1) | not then "\($id): tests.recipe must have at least one test id (<test file path>::<full test name>)" else empty end),
              (if ($x.tests.survival | arr(testid)) | not then "\($id): tests.survival must be a list of test ids (<test file path>::<full test name>)" else empty end),
              (if ($x.tests.e2e | arr(testid)) | not then "\($id): tests.e2e must be a list of test ids (<test file path>::<full test name>)" else empty end)
            end),
           (if ($x.break | type) != "object" then "\($id): break must be an object with patch and expect_fail"
            else
              (if ($x.break.patch | type == "string" and test("^[A-Za-z0-9][A-Za-z0-9._-]*$")) | not then "\($id): break.patch must be a file name under mutations/" else empty end),
              (if ($x.break.expect_fail | arr(testid) and length >= 1) | not then "\($id): break.expect_fail must be a non-empty list of test ids"
               elif ($x.tests | type) == "object" and (($x.break.expect_fail - (($x.tests.recipe // []) + ($x.tests.survival // []))) | length) > 0
               then "\($id): break.expect_fail must be a subset of the tests.recipe and tests.survival ids of the same behavior" else empty end)
            end)
         )),

      (["recipe", "survival", "e2e"][] as $k
       | ([$b[] | .tests | objects | .[$k] | arrays | .[] | strings] | dups[]) as $d
       | "test id \($d) appears more than once in tests.\($k)"),

      (([$b[] | .commits | arrays | .[] | strings] + [$m.supporting | objects | .commits | arrays | .[] | strings]
        + [$m.not_carried | arrays | .[] | objects | .commit | strings]) | dups[]
       | "commit \(.) is assigned more than once"),

      (if (.rows | arr(type == "object" and (.behavior | IN(ids[])) and (.path | relpath))) | not then "rows must be a list of {behavior, path} with a behavior id of the manifest and a repository-relative path" else empty end),

      (if (.supporting | type) != "object" then "supporting must be an object {commits, reason}"
       else
         (if (.supporting.commits | arr(sha40)) | not then "supporting.commits must be a list of 40-hex commit ids" else empty end),
         (if (.supporting.reason | nonempty) | not then "supporting.reason must be a non-empty string" else empty end)
       end),

      (if (.not_carried | type) != "array" then "not_carried must be a list of {commit, reason}"
       else
         (.not_carried | to_entries[]
          | .key as $i | .value as $n
          | if ($n | type) != "object" then "not_carried[\($i)] must be an object"
            else
              (if ($n.commit | sha40) | not then "not_carried[\($i)] needs a 40-hex commit id" else empty end),
              (if ($n.reason | nonempty) | not then "not_carried[\($i)] needs a reason" else empty end)
            end)
       end),

      (if (.retired | type) != "array" then "retired must be a list"
       else
         (.retired | to_entries[]
          | .key as $i | .value as $r
          | if ($r | type) != "object" then "retired[\($i)] must be an object"
            else
              (if ($r.old_path | relpath) | not then "retired[\($i)] needs a repository-relative old_path" else empty end),
              (if ($r.reason | nonempty) | not then "retired[\($i)] needs a reason" else empty end),
              (if ($r | has("replacement") and (.replacement == null or (.replacement | relpath))) | not then "retired[\($i)] needs a repository-relative replacement path or null" else empty end)
            end)
       end),

      (if (.gap_table | type) != "array" then "gap_table must be a list"
       else
         (.gap_table | to_entries[]
          | .key as $i | .value as $g
          | if ($g | type) != "object" or (($g.behavior | IN(ids[])) | not) or (($g.gap | nonempty) | not)
               or (($g | has("signed_off_by") and (.signed_off_by == null or (.signed_off_by | nonempty))) | not)
            then "gap_table[\($i)] must be {behavior, gap, signed_off_by (a name or null)}" else empty end)
       end)
    ]
  | unique
  end
