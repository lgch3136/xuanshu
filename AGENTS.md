# Agent Collaboration Guide

This is **玄枢 / Xuanshu**. The maintained repository is
`https://github.com/lgch3136/xuanshu` (GitHub repository ID `1240736092`),
branch `main`. Its original upstream and the old sync branch are not release
targets. The local directory can retain its historical name `ziwei-doushu`.
Before publishing, run `npm run repo:check -- --remote`, verify the staged paths and use
`--repo lgch3136/xuanshu` with GitHub CLI. Keep private deployment notes,
screenshots, credentials, real birth details and local service state out of Git.

This repository uses the collaboration templates in `lib/agents/collaboration.ts`.

When acting as an agent in this project:

- Use the matching session template before starting work: `chart-reading`, `heming-reading`, `knowledge-curation`, or `engineering-maintenance`.
- Keep ownership narrow. Do not revert or overwrite changes made by other agents or the user.
- Report handoffs with changed files, verification results, risks, and next steps.
- For user-facing Zi Wei readings, preserve the project's gentle tone and avoid deterministic medical, legal, investment, or major life-decision advice.
- For code work, prefer focused tests and run `npm test` or `npm run typecheck` when the change touches TypeScript behavior.
