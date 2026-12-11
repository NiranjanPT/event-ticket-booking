# AI notes

A running log, by phase, of where AI output was corrected, rejected or challenged. It is the source for the README's "My AI Usage" section.

## P0

- Nothing Claude produced was corrected or rejected in this session. Claude raised three gaps before writing the spec, and
  Niranjan chose the recommended option each time:
  - The P0 prompt said "12 endpoints in the brief". The brief has 11, and health makes 12. GET /api/events/:id was not added.
  - All 400s other than ticket and seat counts use VALIDATION_ERROR with field details.
  - An admin may edit an event that has already started.
- Mistake caught in Claude's own verification: the first four P0 commits (f21c4ad, f9980b5, 3455575, 4d05855) have only
  **one** blank line before the co-author trailer, not two. `git commit -F -` uses `--cleanup=strip` by default, which
  collapses consecutive blank lines. They were already pushed, so they were left as they are (no amend or force-push).
  From the P0 handoff commit on, commits use `git commit --cleanup=verbatim -F -`. The trailer is still recognised in all of them.
