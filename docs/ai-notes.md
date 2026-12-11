# AI notes

A running log, by phase, of where AI output was corrected, rejected or challenged. It is the source for the README's "My AI Usage" section.

## P0

- Nothing Claude produced was corrected or rejected in this session. Claude raised three gaps before writing the spec, and
  Niranjan chose the recommended option each time:
  - The P0 prompt said "12 endpoints in the brief". The brief has 11, and health makes 12. GET /api/events/:id was not added.
  - All 400s other than ticket and seat counts use VALIDATION_ERROR with field details.
  - An admin may edit an event that has already started.
