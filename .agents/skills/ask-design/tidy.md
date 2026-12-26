# `/ask-design tidy` — retire what is settled

`questions/` is a working folder, not a record: the record is the design documents and the code.
Which app, its design-project document and `<screen cutter>` are as in [SKILL.md](SKILL.md), whose
steps are meant below.

Start from the canvas's `questions/_index.json`. A pair without an entry predates the index: read
that one answer, write its entry as step 6 would, and carry on with the entry. `tidy #<n>` keeps only
the entries whose `for` or `names` holds `<n>`. Never retire the pair this loop is waiting on.

A pair is retirable only when all three hold:

- **its answer is back** — `-answer.md`, or `-odpoved.md` for a pair older than the codes;
- **nothing live depends on it**, in both directions:

  ```sh
  # bash, not zsh: zsh does not split an unquoted variable, and every lookup then comes back as
  # a convincing empty.
  bash -c '
  open=" $(gh issue list --state open --limit 100 --json number -q ".[].number" | tr "\n" " ") "
  for n in $open; do                         # inwards: who names the file
    gh issue view $n --json body,comments -q "[.body, (.comments[].body)] | .[]" \
      | grep -o "questions/[0-9a-z-]*\.md" | sed "s/^/#$n /"
  done | sort -u
  jq -r "to_entries[] | .key + \" \" + (.value.names // [] | map(tostring) | join(\" \"))" \
    <index> | while read pair names; do      # outwards: which open issues the answer names
    for r in $names; do [[ "$open" == *" $r "* ]] && echo "$pair names open #$r"; done
  done'
  ```

  `<index>` is the saved `questions/_index.json`. A pair named by either list stays, however old it
  looks.

- **every citation of it has somewhere else to point**:
  `grep -rn -e 'questions/[0-9a-z-]*\.md' -e '<code>' apps packages docs AGENTS.md .agents --exclude-dir=node_modules`,
  and a grep of every `.dc.html` (read just now, all in one call with `paths`) for the code or the
  slug. Before the file goes, rewrite a hit in the repository so it says the decision itself, or
  points to the document that now carries it. A pair no issue ever cited needs this proved by hand:
  name the code that implements it. No path, no retirement.

  **The design system cites no question.** A code found in its comments, cards or `README.md` goes
  back to the designer as a brief through steps 3–5, and the pair stays until the system no longer
  names it. A code left in a screen's decision note beside the decision written out in full, which the
  witness shows, does not hold the pair back; the designer drops it when it next changes that screen.

**Check the witness before deleting**: `<screen cutter> "<saved file>" <screen> | grep -F
'<witness>'`. A witness that is gone is not a reason to delete: the decision was superseded, which a
later entry shows, or lost, and then the answer is all that is left of it. Say which.

Then delete the pair and its index entry in one publish, copying the decision nowhere.

Report what was retired and what stayed, with the reason for each.
