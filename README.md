# DevTrack Dashboard

A responsive developer productivity workspace built with React, JavaScript, Vite, Tailwind CSS, React Router, Lucide React, and browser LocalStorage.

## Getting started

```sh
npm install
npm run dev
```

Create a production build with `npm run build` and preview it with `npm run preview`.

## Screenshots

Desktop overview:

![DevTrack Dashboard desktop overview](screenshots/dashboard-overview.png)

Mobile overview:

![DevTrack Dashboard mobile overview](screenshots/dashboard-mobile.png)

## Workspace features

- Overview dashboard with productivity statistics, streaks, daily goals, weekly and monthly activity charts, and month-over-month comparisons.
- Custom dashboard widget visibility, drag-reordering, default reset, and compact spacing, saved with the workspace.
- Task creation, editing, deletion, duplication, archiving and restore, recent completion view, priority, categories, tags, deadlines, and recurring schedules.
- Task checklists, notes, dated comments, HTTP(S) links, and small file attachments. Attachments are saved locally as data URLs, up to 300 KB each and ten per task.
- Task dependencies prevent completion while prerequisites or checklist items remain incomplete. Cycles are rejected.
- Search across task details and projects. Filter tasks by status, priority, category, tag, project, and sort order; bulk archive, restore, and delete tasks.
- Project management, project duplication with a fresh copy of its tasks, archive and restore, and starter project templates.
- Project-filtered Kanban board with drag and drop, keyboard movement, and touch-friendly status controls.
- Navigable month, week, and day calendar views with deadline agendas and date-prefilled task creation.
- Task effort estimates and manually logged actual minutes, with an estimate-versus-actual summary and CSV columns. The dashboard task timer allows one active timer per workspace, persists across reloads, recovers interrupted sessions paused, and adds stopped time to the task.
- Project target dates and individual milestones with descriptions, due dates, completion state, progress, and overdue indicators.
- Per-project Kanban workflows with configurable middle stages, keyboard movement, drag-and-drop, and touch-friendly status controls.
- Multiple isolated local workspaces with independent tasks, projects, timer history, preferences, and dashboard settings. Rename workspaces from the sidebar; deleted workspace data is saved as a recoverable snapshot. Restore snapshots in Settings.
- Global command palette for navigation, task/project creation, and theme changes (`Ctrl+K` or `Cmd+K`).
- Workspace activity history for task create/edit/complete/delete/restore, project create/edit/archive/restore, and tracked time. Entries include timestamps and can be filtered by event type; the latest 100 are retained.
- A guided, step-by-step product tour available from Settings.
- Pomodoro timer with preset or custom focus lengths and saved session history.
- Daily productivity goals, streaks, light and dark themes, configurable dashboard widgets, and in-app notification preferences for task changes, overdue work, today's deadlines, upcoming deadlines, and focus sessions.
- JSON workspace backup and restore, recovery snapshot for unreadable local workspace data, and spreadsheet-safe CSV task export.
- Responsive mobile navigation, keyboard shortcuts, accessible labels and dialog semantics, and reduced-motion support.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+K` or `Cmd+K` | Open the global command palette |
| `N` | Create a task |
| `?` | Open the shortcut guide |
| `Esc` | Close a dialog or mobile menu |
| `Left` / `Right` while a Kanban card is focused | Move the task between columns |

Shortcuts are ignored while typing in a field.

## Data and privacy

Workspace data is stored in LocalStorage under `devtrack.workspace.v1`. Existing single-workspace data migrates into the first workspace when the app starts. No server account is required. The first visit loads sample tasks and projects. Task file attachments are stored in the same browser storage, so keep them small and export backups regularly. Local workspaces are limited to 20 to avoid unbounded growth in browser storage.

Use **Settings → Workspace Data** to export or restore a JSON backup. Import validates and normalizes records, then offers replacement or merge. Merge remaps duplicate task IDs and renames colliding projects while preserving task-project links. When startup encounters unreadable workspace data, it saves the original value as `devtrack.workspace.v1.recovery`; Settings provides recovery actions for compatible snapshots and recently deleted workspaces.

Use **My tasks → Export CSV** to download task details, including archive state, in a spreadsheet-compatible format.

## Verification

The project uses Node's built-in test runner. The suite exercises task and project create/edit validation, calendar date navigation, filtering, recurrence, status transitions, dependency graphs, checklist completion, backup normalization, reporting, CSV escaping, and task/project archive and duplication behavior. These tests cover application logic and do not automate interactions in a real browser. See [TESTING.md](TESTING.md) for the current coverage and browser test setup guidance.

```sh
npm test
npm run build
```
