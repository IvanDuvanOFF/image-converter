# <task-id>: <assignment>

- Agent: <stable name>
- Role: <.claude/agents/<agent-name>.md>
- Executor: <claude | codex | grok | dsh, per Model routing in CLAUDE.md>
- Model / effort: <model> / <effort or "n/a" for dsh>
- Tier: <light | medium | heavy — developer/test-writer only, with a one-line reason>
- Routing basis: <5-hour % used, weekly % used at launch, or "fixed">
- Specification: <docs/specs/<id>.md>, version <n>, approval <link>
- Criteria: <AC-* or investigation question>
- Human-document language: <language of the user's conversation with the coordinator>
- Status: pending
- Dependencies: <launch prerequisites>
- Permanent report: <docs/changelog/<agent-name>/dated-filename.md>

## Assignment and completion

<Specific result, completion criteria, and who verifies it and how.
Implementation requires an approved specification.>

## Boundaries

- Read: <paths/sources>
- Modify: <exact paths; empty = no writes>
- Create: <files/limited directories, including the report>
- Delete: <nothing by default>
- Commands: <commands, working directory, side effects; for codex/grok list the read-only viewing commands, never "none">
- Prohibited: <additional constraints>
- Nested delegation: subagents do not launch other subagents.

If additional permissions or decisions are needed, notify the coordinator before
dependent work. Do not write to the same files concurrently with another agent.

## Handoff

Save a separate self-contained report using docs/sdd/report-template.md and send
its path to the coordinator. Do not keep the only evidence in this assignment:
completed assignments may be deleted after the commit message is prepared.
