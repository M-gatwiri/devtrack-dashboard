# DevTrack Dashboard

A responsive developer productivity workspace built with React, JavaScript, Vite, Tailwind CSS, React Router, Lucide React, and browser LocalStorage.

## Getting started

```sh
npm install
npm run dev
```

Create and preview a production build with `npm run build` and `npm run preview`. Run the automated utility suite with `npm test`.

## Features

- Overview dashboard with productivity statistics, streaks, daily goal progress, and interactive 7-day or 30-day activity reports.
- Task creation, editing, deletion, completion, priority, categories, tags, due dates, recurrence, search, filtering, and sorting.
- Drag-and-drop Kanban board with project filtering, keyboard movement, and touch-friendly status selection.
- Project management and a monthly calendar with date selection, selected-day agenda, and date-prefilled deadline creation.
- Pomodoro timer with configurable focus lengths, session history, and per-session activity tracking.
- Customizable task and focus goals, notification preferences, and light or dark appearance.
- JSON workspace export and validated import from Settings.
- Responsive mobile navigation and reduced-motion support.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+K` or `⌘+K` | Focus task search |
| `N` | Create a task |
| `?` | Open the shortcut guide |
| `Esc` | Close a dialog or mobile menu |
| `←` / `→` while a Kanban task card is focused | Move the task between columns |

Shortcuts are ignored while typing in an input, select, or text area.

## Data and backups

Workspace data is stored in LocalStorage under `devtrack.workspace.v1`. The first visit loads sample tasks and projects. Clearing that browser storage resets the workspace to the sample data.

Use **Settings → Workspace Data** to download a JSON backup or restore one. Import replaces the workspace in the current browser. The importer validates required task and project records, normalizes supported preferences, and ignores malformed focus-session entries.

## Checks

The project uses Node's built-in test runner; no separate test framework is required.

```sh
npm test
npm run build
```

The tests cover date handling, task filtering and sorting, recurrence, Kanban status changes, report aggregation, backup validation, and daily-goal calculations.
