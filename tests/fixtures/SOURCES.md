# Committed fixture sources

Every committed binary fixture under `tests/fixtures/` must be listed here with
its origin, author, licence, date, tool and command used
(docs/tests/mvp-batch-converter/fixtures.md, principle 2).

All other fixtures are generated at test time into per-test temporary folders
by `tests/helpers/fixtures.ts` (deterministic, fixed seeds). Bulk folders for
manual runs: `npx tsx tests/tools/generate-fixtures.ts <dnd-25|dnd-100|perf-60|all> <destination>`.

| File | Origin | Author | Licence | Date | Tool / command |
| --- | --- | --- | --- | --- | --- |
