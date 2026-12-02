# Testing guide

## Current automated checks

The repository uses Node's built-in test runner, so the current unit suite does not need a DOM or browser dependency:

```sh
npm test
npm run build
git diff --check
```

`npm test` covers pure application logic in `tests/`: task create/edit validation, project create/edit and duplicate-name validation, calendar date shifts, filtering and sorting, recurrence, task status and dependency rules, checklist completion, archive/restore and duplication, workspace normalization, backup import/merge, reporting, and CSV escaping. It does not mount React components or drive browser interactions. Consequently, passing Node tests do not verify the visible task forms, workspace dialogs, timers across a real reload, calendar controls, drag-and-drop, keyboard focus, theme persistence, or responsive navigation.

## Browser test setup

Playwright is the preferred end-to-end option for this Vite application. When the npm registry is reachable, add the project-local test dependency and Chromium browser:

```sh
npm install --save-dev @playwright/test
npx playwright install chromium
```

Then add a Playwright config with `webServer` set to `npm run dev -- --host 127.0.0.1`, and keep browser specs in `e2e/`. Each spec should use a fresh browser context and a seeded LocalStorage workspace so test results are isolated. Use Playwright's accessible role and label locators, and verify results through the rendered UI. Add projects/tasks, workspace switching and deletion, timer reload recovery, calendar deadlines, Kanban drop and keyboard status movement, widget reorder, backup merge/restore, command shortcuts, theme persistence, and narrow viewport navigation as separate scenarios.

## Registry access issue

During the current development pass, `npm ping --fetch-timeout=5000 --fetch-retries=0` was run once. npm was configured for `https://registry.npmjs.org/`, but the registry request failed with OS-level `EACCES`. No Playwright installation was attempted and no dependency files were changed to claim browser coverage. Recheck the local network or registry permissions before following the setup commands above; avoid retry loops while the same access error persists.

## Reporting coverage

Report Node unit tests and browser end-to-end tests separately. A successful `npm run build` checks production bundling; it does not substitute for browser interaction tests. Until Playwright is installed and the scenarios above exist and pass, browser coverage remains outstanding.
