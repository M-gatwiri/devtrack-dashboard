import test from 'node:test'
import assert from 'node:assert/strict'
import { activityReport, addWorkspace, addWorkspaceMember, archiveTask, buildDeadlineNotifications, calculateFocusStreak, calculateStreak, canCompleteTask, createWorkspaceStore, dailyGoalProgress, dateOffset, deleteTaskTemplate, deleteTaskView, deleteTasks, deleteWorkspace, duplicateProject, duplicateTask, dueDateLabel, filterTasks, focusTimeReport, markNotificationsRead, memberTaskHistory, memberWorkloadReport, mergeNotificationHistory, mergeWorkspaceData, milestoneProgress, monthlyComparison, moveDashboardWidget, moveTaskStatus, nextRecurringDate, nextRecurringOccurrence, normalizeMilestones, normalizeNotificationPreferences, normalizeProjectStatuses, normalizeRecurrenceRule, normalizeSavedTaskViews, normalizeTaskCategory, normalizeTaskLinks, normalizeSubtasks, normalizeTaskParents, normalizeTaskTags, normalizeTaskTemplates, normalizeTasks, normalizeWorkspaceMembers, normalizeWorkspaceStore, pauseTaskTimer, projectActivitySummary, projectHealth, projectTaskReport, projectWorkflowReport, reconcileProjectTaskStatuses, projectWorkloadReport, removeWorkspaceMember, projectsToCsv, recordWorkspaceActivity, renameWorkspace, restoreTask, recoverTaskTimer, restoreWorkspaceData, saveProjectRecord, saveTaskRecord, saveTaskTemplate, saveTaskView, setTaskParent, shiftCalendarDate, sortProjects, startTaskTimer, stopTaskTimer, subtaskProgress, switchWorkspace, taskDateRangeReport, taskDateRangeReportToCsv, taskDependencyStatus, taskMatchesSearch, taskTimeInputError, taskTimeReport, tasksToCsv, toggleTaskCompletion, updateWorkspaceData, validateTaskAssignee, weeklyCompletionReport, wouldCreateDependencyCycle, wouldCreateParentCycle } from '../src/lib/productivity.js'
import { daysOverdue, isCalendarDate, projectTargetDateInputError, taskDeadlineInputError, taskDeadlineState } from '../src/lib/productivity.js'

const referenceDate = new Date(2026, 11, 1, 12)

test('parent task relationships reject cycles, normalize dangling links, and derive child progress', () => {
  const tasks = [{ id: 1, title: 'Release' }, { id: 2, title: 'Build', done: true }, { id: 3, title: 'Review' }]
  const linked = setTaskParent(tasks, 2, 1)
  const nested = setTaskParent(linked, 3, 1)
  assert.equal(wouldCreateParentCycle(nested, 1, 2), true)
  assert.throws(() => setTaskParent(nested, 1, 2), /own parent or ancestor/)
  assert.deepEqual(subtaskProgress(nested, 1), { completed: 1, total: 2, percent: 50 })
  assert.equal(normalizeTaskParents([{ id: 1, parentTaskId: 99 }])[0].parentTaskId, '')
  assert.deepEqual(normalizeTasks([{ id: 1, parentTaskId: 2 }, { id: 2, parentTaskId: 1 }]).map(task => task.parentTaskId), ['', ''])
})

test('deadline notifications honor preferences and exclude completed or archived tasks', () => {
  const tasks = [
    { id: 1, title: 'Late', project: 'Alpha', dueDate: '2026-11-30' },
    { id: 2, title: 'Today', dueDate: '2026-12-01' },
    { id: 3, title: 'Soon', dueDate: '2026-12-03' },
    { id: 4, title: 'Done', dueDate: '2026-12-01', done: true },
    { id: 5, title: 'Archived', dueDate: '2026-12-01', archivedAt: '2026-11-30' },
  ]
  assert.deepEqual(buildDeadlineNotifications(tasks, { overdue: true, deadlines: true, upcoming: false }, '2026-12-01').map(item => item.taskTitle), ['Late', 'Today'])
  assert.deepEqual(buildDeadlineNotifications(tasks, { overdue: false, deadlines: false, upcoming: true }, '2026-12-01').map(item => item.taskTitle), ['Soon'])
})

test('notification preferences normalize upcoming reminder horizon and apply it to candidates', () => {
  const preferences = normalizeNotificationPreferences({ upcoming: true, upcomingDays: 6.8 })
  assert.equal(preferences.upcomingDays, 6)
  assert.deepEqual(buildDeadlineNotifications([{ id: 1, title: 'Later', dueDate: '2026-12-06' }], preferences, '2026-12-01').map(item => item.taskTitle), ['Later'])
  assert.equal(normalizeNotificationPreferences({ upcomingDays: 99 }).upcomingDays, 14)
})

test('notification history deduplicates by ID, preserves read state and can mark selected items', () => {
  const history = mergeNotificationHistory([], [{ id: 'deadline:1:2026-12-01', taskTitle: 'Ship', dueDate: '2026-12-01' }])
  const refreshed = mergeNotificationHistory(history, [{ id: 'deadline:1:2026-12-01', taskTitle: 'Ship updates', dueDate: '2026-12-01' }])
  assert.equal(refreshed.length, 1)
  assert.equal(markNotificationsRead(refreshed, ['deadline:1:2026-12-01'])[0].read, true)
  assert.equal(mergeNotificationHistory([], [{ id: 'bad', taskTitle: 'Bad', dueDate: '2026-02-30' }]).length, 0)
})

test('workspace restore preserves valid notification history and discards malformed records', () => {
  const restored = restoreWorkspaceData({
    tasks: [], projects: [],
    notificationHistory: [
      { id: 'deadline:1:2026-12-01', taskTitle: 'Ship', dueDate: '2026-12-01', read: true },
      { id: 'invalid', taskTitle: 'Bad date', dueDate: '2026-02-30' },
    ],
  })
  assert.deepEqual(restored.notificationHistory.map(item => [item.taskTitle, item.read]), [['Ship', true]])
})

test('member workload summarizes actual assigned, completed, overdue, and unassigned tasks', () => {
  const report = memberWorkloadReport([
    { id: 1, assignee: 'Mina', dueDate: '2026-11-30', done: false },
    { id: 2, assignee: 'Mina', dueDate: '2026-11-29', done: true },
    { id: 3, assignee: '', dueDate: '', done: false },
    { id: 4, assignee: 'Mina', dueDate: '2026-11-28', done: false, archivedAt: '2026-11-30' },
  ], '2026-12-01')
  assert.deepEqual(report, [
    { name: 'Mina', assigned: 2, completed: 1, overdue: 1 },
    { name: 'Unassigned', assigned: 1, completed: 0, overdue: 0 },
  ])
})

test('member task history returns completed items by their stored completion dates', () => {
  const history = memberTaskHistory([
    { id: 1, title: 'Ship API', project: 'Atlas', assignee: 'Mina', done: true, completedAt: '2026-11-30' },
    { id: 2, title: 'Write docs', project: 'Atlas', assignee: 'Mina', done: false },
    { id: 3, title: 'Old task', assignee: 'Mina', done: true, completedAt: '2026-11-01', archivedAt: '2026-11-02' },
  ], ['Mina', 'Sam'])
  assert.deepEqual(history, [
    { name: 'Mina', assigned: 3, active: 1, completed: 2, recentCompleted: [{ id: 1, title: 'Ship API', project: 'Atlas', completedAt: '2026-11-30' }, { id: 3, title: 'Old task', project: 'Personal', completedAt: '2026-11-01' }] },
    { name: 'Sam', assigned: 0, active: 0, completed: 0, recentCompleted: [] },
  ])
})

test('workspace member registry normalizes legacy assignments and releases tasks on removal', () => {
  const restored = restoreWorkspaceData({ members: ['Mina', 'mina', 'Sam'], tasks: [{ id: 1, title: 'Ship', assignee: 'Tariq' }], projects: [] })
  assert.deepEqual(restored.members, ['Mina', 'Sam', 'Tariq'])
  assert.deepEqual(addWorkspaceMember(restored.members, ' Asha '), ['Asha', 'Mina', 'Sam', 'Tariq'])
  assert.throws(() => addWorkspaceMember(restored.members, 'MINA'), /already exists/)
  const removed = removeWorkspaceMember({ ...restored, tasks: [...restored.tasks, { id: 2, title: 'Review', assignee: 'Mina' }] }, 'Mina')
  assert.deepEqual(removed.members, ['Sam', 'Tariq'])
  assert.equal(removed.tasks[1].assignee, '')
})

test('task assignment accepts only members registered in the active workspace', () => {
  assert.equal(validateTaskAssignee(' mina ', ['Mina', 'Sam']), 'Mina')
  assert.equal(validateTaskAssignee('', ['Mina']), '')
  assert.throws(() => validateTaskAssignee('Tariq', ['Mina']), /this workspace/)
})

test('project workload aggregates real tasks and excludes archived records', () => {
  assert.deepEqual(projectWorkloadReport(
    [{ name: 'Alpha' }, { name: 'Archived', archivedAt: '2026-11-30' }],
    [{ project: 'Alpha', assignee: 'Mina', dueDate: '2026-11-30' }, { project: 'Alpha', assignee: 'Mina', done: true, dueDate: '2026-11-29' }, { project: 'Archived', assignee: 'Jules' }],
    '2026-12-01',
  ), [{ project: 'Alpha', assigned: 2, completed: 1, overdue: 1, members: ['Mina'] }])
})

test('project workflow reports show stage counts and completion from active workspace tasks', () => {
  const report = projectWorkflowReport([{ name: 'Atlas', statuses: ['Todo', 'Review', 'Done'] }, { name: 'Old', archivedAt: '2026-12-01' }], [
    { project: 'Atlas', status: 'Todo', done: false }, { project: 'Atlas', status: 'Review', done: false }, { project: 'Atlas', status: 'Done', done: true }, { project: 'Atlas', status: 'Todo', archivedAt: '2026-12-01' },
  ])
  assert.deepEqual(report, [{ project: 'Atlas', total: 3, completed: 1, stages: [{ status: 'Todo', count: 1, percent: 33 }, { status: 'Review', count: 1, percent: 33 }, { status: 'Done', count: 1, percent: 33 }] }])
})

test('task templates save reusable workflow fields, reject duplicate names, and normalize on restore', () => {
  const templates = saveTaskTemplate([], 'Code review', { priority: 'High', category: 'Review', tags: ['quality'], subtasks: [{ id: 'check', text: 'Run checks', done: true }] }, () => 9)
  assert.equal(templates[0].id, 'task-template-9')
  assert.equal(templates[0].subtasks[0].done, false)
  assert.throws(() => saveTaskTemplate(templates, 'code REVIEW', {}), /already exists/)
  const restored = restoreWorkspaceData({ tasks: [], projects: [], taskTemplates: templates })
  assert.equal(restored.taskTemplates[0].name, 'Code review')
  assert.deepEqual(deleteTaskTemplate(templates, 'task-template-9'), [])
})

test('date offsets cross month boundaries using local calendar days', () => {
  assert.equal(dateOffset(0, referenceDate), '2026-12-01')
  assert.equal(dateOffset(1, referenceDate), '2026-12-02')
  assert.equal(dateOffset(-1, referenceDate), '2026-11-30')
})

test('deadline labels describe today, tomorrow, and dated deadlines', () => {
  assert.equal(dueDateLabel('2026-12-01', referenceDate), 'Today')
  assert.equal(dueDateLabel('2026-12-02', referenceDate), 'Tomorrow')
  assert.equal(dueDateLabel('2026-12-05', referenceDate), 'Dec 05')
  assert.equal(dueDateLabel('', referenceDate), 'No deadline')
})

test('task deadline validation accepts empty and real calendar dates only', () => {
  assert.equal(isCalendarDate('2028-02-29'), true)
  assert.equal(isCalendarDate('2026-02-29'), false)
  assert.equal(isCalendarDate('2026-13-01'), false)
  assert.equal(taskDeadlineInputError(''), '')
  assert.equal(taskDeadlineInputError('2026-12-02'), '')
  assert.equal(taskDeadlineInputError('12/02/2026'), 'Choose a valid calendar date or clear the deadline.')
  assert.equal(taskDeadlineInputError('2026-02-30'), 'Choose a valid calendar date or clear the deadline.')
})

test('task deadline states distinguish overdue, today, upcoming, and later dates', () => {
  assert.equal(taskDeadlineState('2026-11-30', '2026-12-01'), 'overdue')
  assert.equal(taskDeadlineState('2026-12-01', '2026-12-01'), 'today')
  assert.equal(taskDeadlineState('2026-12-02', '2026-12-01'), 'upcoming')
  assert.equal(taskDeadlineState('2026-12-04', '2026-12-01'), 'upcoming')
  assert.equal(taskDeadlineState('2026-12-05', '2026-12-01'), 'scheduled')
  assert.equal(taskDeadlineState('', '2026-12-01'), 'none')
  assert.equal(taskDeadlineState('2026-02-30', '2026-12-01'), 'none')
})

test('overdue day counts handle month boundaries and ignore invalid or future dates', () => {
  assert.equal(daysOverdue('2026-11-28', '2026-12-01'), 3)
  assert.equal(daysOverdue('2026-12-01', '2026-12-01'), 0)
  assert.equal(daysOverdue('2026-12-02', '2026-12-01'), 0)
  assert.equal(daysOverdue('2026-02-30', '2026-12-01'), 0)
})

test('legacy task deadlines migrate to date values without losing task fields', () => {
  const tasks = normalizeTasks([
    { id: 1, title: 'Today task', due: 'Today', done: true },
    { id: 2, title: 'Tomorrow task', due: 'Tomorrow', done: false },
    { id: 3, title: 'Unscheduled task', due: 'No deadline', done: false },
  ], referenceDate)
  assert.deepEqual(tasks.map(task => task.dueDate), ['2026-12-01', '2026-12-02', ''])
  assert.equal(tasks[0].done, true)
  assert.equal(tasks[2].due, 'No deadline')
})

test('task normalization drops malformed and impossible deadline dates', () => {
  const tasks = normalizeTasks([
    { id: 1, title: 'Bad format', dueDate: '12/02/2026' },
    { id: 2, title: 'Impossible day', dueDate: '2026-02-30' },
    { id: 3, title: 'Valid leap day', dueDate: '2028-02-29' },
  ], referenceDate)
  assert.deepEqual(tasks.map(task => task.dueDate), ['', '', '2028-02-29'])
  assert.deepEqual(tasks.map(task => task.due), ['No deadline', 'No deadline', 'Feb 29'])
  assert.equal(dueDateLabel('2026-02-30', referenceDate), 'No deadline')
})

test('task normalization clears malformed completion dates but keeps valid history', () => {
  const tasks = normalizeTasks([{ id: 1, title: 'Malformed', completedAt: '2026-02-30' }, { id: 2, title: 'Valid', completedAt: '2026-12-01' }], referenceDate)
  assert.equal(tasks[0].completedAt, undefined)
  assert.equal(tasks[1].completedAt, '2026-12-01')
})

test('streak counts consecutive completed days and allows activity through yesterday', () => {
  assert.equal(calculateStreak([
    { completedAt: '2026-12-01' },
    { completedAt: '2026-11-30' },
    { completedAt: '2026-11-29' },
    { completedAt: '2026-11-27' },
  ], referenceDate), 3)
  assert.equal(calculateStreak([{ completedAt: '2026-11-30' }, { completedAt: '2026-11-29' }], referenceDate), 2)
  assert.equal(calculateStreak([], referenceDate), 0)
})

test('focus streak counts distinct active days and permits yesterday as the current run', () => {
  const sessions = [{ date: '2026-12-01', minutes: 25 }, { date: '2026-12-01', minutes: 15 }, { date: '2026-11-30', minutes: 30 }, { date: '2026-11-28', minutes: 20 }, { date: '2026-12-01', minutes: 0 }]
  assert.equal(calculateFocusStreak(sessions, referenceDate), 2)
  assert.equal(calculateFocusStreak(sessions.filter(session => session.date === '2026-11-28'), referenceDate), 0)
})

test('focus time report compares equal periods and excludes invalid or future sessions', () => {
  const sessions = [{ date: '2026-12-01', minutes: 30 }, { date: '2026-12-01', minutes: 15 }, { date: '2026-11-30', minutes: 25 }, { date: '2026-11-24', minutes: 60 }, { date: '2026-12-02', minutes: 90 }, { date: '2026-11-29', minutes: 0 }]
  const report = focusTimeReport(sessions, 7, referenceDate)
  assert.equal(report.total, 70)
  assert.equal(report.previous, 60)
  assert.equal(report.change, 10)
  assert.equal(report.activeDays, 2)
  assert.equal(report.averagePerDay, 10)
  assert.equal(report.series.length, 7)
})

test('weekly completion report compares the last seven days with the prior week', () => {
  const tasks = [
    { completedAt: '2026-12-01' }, { completedAt: '2026-12-01' },
    { completedAt: '2026-11-28' }, { completedAt: '2026-11-25' },
    { completedAt: '2026-11-24' }, { completedAt: '2026-11-23' }, { completedAt: '2026-12-02' },
  ]
  const report = weeklyCompletionReport(tasks, referenceDate)
  assert.equal(report.start, '2026-11-25')
  assert.equal(report.end, '2026-12-01')
  assert.equal(report.total, 4)
  assert.equal(report.previous, 2)
  assert.equal(report.change, 2)
  assert.equal(report.averagePerDay, 0.6)
  assert.equal(report.days.length, 7)
})

test('task filters combine status and priority without changing the source list', () => {
  const tasks = [
    { id: 1, title: 'Ship release', dueDate: '2026-12-01', priority: 'High', done: false },
    { id: 2, title: 'Review tests', dueDate: '2026-12-04', priority: 'Medium', done: false },
    { id: 3, title: 'Fix overdue issue', dueDate: '2026-11-30', priority: 'High', done: false },
    { id: 4, title: 'Write notes', dueDate: '', priority: 'Low', done: true },
  ]
  const filtered = filterTasks(tasks, { status: 'Overdue', priority: 'High' }, referenceDate)
  assert.deepEqual(filtered.map(task => task.id), [3])
  assert.equal(tasks.length, 4)
})

test('task filters can narrow by assignee alongside project and priority', () => {
  const tasks = [{ id: 1, project: 'Atlas', assignee: 'Alex', priority: 'High' }, { id: 2, project: 'Atlas', assignee: 'Sam', priority: 'High' }, { id: 3, project: 'Nova', assignee: 'Alex', priority: 'Low' }]
  assert.deepEqual(filterTasks(tasks, { assignee: 'Alex', project: 'Atlas', priority: 'High' }, referenceDate).map(task => task.id), [1])
})

test('task hierarchy filters distinguish parents, subtasks, and standalone work', () => {
  const tasks = [{ id: 1 }, { id: 2, parentTaskId: 1 }, { id: 3 }]
  assert.deepEqual(filterTasks(tasks, { hierarchy: 'Parent tasks' }, referenceDate).map(task => task.id), [1])
  assert.deepEqual(filterTasks(tasks, { hierarchy: 'Subtasks' }, referenceDate).map(task => task.id), [2])
  assert.deepEqual(filterTasks(tasks, { hierarchy: 'Standalone' }, referenceDate).map(task => task.id), [3])
})

test('dependency filters show blocked tasks separately from available work', () => {
  const tasks = [{ id: 1, title: 'Prerequisite', done: false }, { id: 2, title: 'Blocked task', dependencies: [1] }, { id: 3, title: 'Ready task' }]
  assert.deepEqual(filterTasks(tasks, { dependency: 'Blocked' }, referenceDate).map(task => task.id), [2])
  assert.deepEqual(filterTasks(tasks, { dependency: 'Unblocked' }, referenceDate).map(task => task.id), [1, 3])
})

test('task deadline presence filters can combine with other criteria', () => {
  const tasks = [{ id: 1, project: 'Atlas', dueDate: '2026-12-03' }, { id: 2, project: 'Atlas', dueDate: '' }, { id: 3, project: 'Nova', dueDate: '' }]
  assert.deepEqual(filterTasks(tasks, { deadline: 'No deadline', project: 'Atlas' }, referenceDate).map(task => task.id), [2])
  assert.deepEqual(filterTasks(tasks, { deadline: 'Has deadline' }, referenceDate).map(task => task.id), [1])
})

test('global task search finds comment, checklist, due date, and link content', () => {
  const task = { title: 'Release flow', dueDate: '2026-12-01', comments: [{ text: 'Waiting on security review' }], subtasks: [{ text: 'Verify keyboard support' }], links: ['https://example.com/runbook'] }
  assert.equal(taskMatchesSearch(task, 'security review'), true)
  assert.equal(taskMatchesSearch(task, 'keyboard support'), true)
  assert.equal(taskMatchesSearch(task, '2026-12-01'), true)
  assert.equal(taskMatchesSearch(task, 'example.com'), true)
  assert.equal(taskMatchesSearch(task, 'no match'), false)
})

test('task sorting supports priority and due date with unscheduled work last', () => {
  const tasks = [
    { id: 1, dueDate: '', priority: 'Low' },
    { id: 2, dueDate: '2026-12-04', priority: 'Medium' },
    { id: 3, dueDate: '2026-12-02', priority: 'High' },
  ]
  assert.deepEqual(filterTasks(tasks, { sort: 'priority' }, referenceDate).map(task => task.id), [3, 2, 1])
  assert.deepEqual(filterTasks(tasks, { sort: 'dueDate' }, referenceDate).map(task => task.id), [3, 2, 1])
})

test('task tags are trimmed, de-duplicated, and limited to six safe labels', () => {
  assert.deepEqual(normalizeTaskTags(' #frontend, urgent, frontend, , quality '), ['frontend', 'urgent', 'quality'])
  assert.equal(normalizeTaskTags(['x'.repeat(30)])[0].length, 24)
  assert.equal(normalizeTaskTags(['one', 'two', 'three', 'four', 'five', 'six', 'seven']).length, 6)
  assert.deepEqual(normalizeTasks([{ id: 4 }], referenceDate)[0].tags, [])
})

test('task categories support custom labels and normalize blank or oversized values', () => {
  assert.equal(normalizeTaskCategory('  Incident response  '), 'Incident response')
  assert.equal(normalizeTaskCategory(''), 'General')
  assert.equal(normalizeTaskCategory('c'.repeat(40)).length, 32)
  assert.equal(normalizeTasks([{ id: 1, category: '  Operations ' }], referenceDate)[0].category, 'Operations')
})

test('task ownership is normalized, searchable, and included in exports', () => {
  const tasks = normalizeTasks([{ id: 1, title: 'Review API', project: 'Atlas', assignee: '  Alex Morgan  ' }, { id: 2, title: 'Write docs', assignee: 'x'.repeat(70) }], referenceDate)
  assert.equal(tasks[0].assignee, 'Alex Morgan')
  assert.equal(tasks[1].assignee.length, 60)
  assert.deepEqual(filterTasks(tasks, { query: 'alex morgan' }, referenceDate).map(task => task.id), [1])
  assert.match(tasksToCsv(tasks), /"Review API","Atlas","Alex Morgan"/)
})

test('saved task views validate names, normalize filters, and can be removed', () => {
  const views = saveTaskView([], 'Overdue bugs', { status: 'Overdue', category: 'Bug', priority: 'High', sort: 'dueDate' }, 'v1')
  assert.equal(views[0].filters.status, 'Overdue')
  assert.equal(views[0].filters.category, 'Bug')
  assert.equal(views[0].filters.sort, 'dueDate')
  assert.throws(() => saveTaskView(views, ' OVERDUE BUGS ', {}), /already exists/)
  assert.deepEqual(normalizeSavedTaskViews([{ name: 'Safe', filters: { status: 'Injected', sort: 'random', deadline: 'invalid', hierarchy: 'invalid', dependency: 'invalid', archived: true } }])[0].filters, { status: 'All tasks', priority: 'All priorities', category: 'All categories', tag: 'All tags', project: 'All projects', assignee: 'All assignees', deadline: 'All deadlines', hierarchy: 'All relationships', dependency: 'All dependencies', sort: 'manual', archived: true })
  assert.deepEqual(deleteTaskView(views, 'v1'), [])
})

test('recurring deadlines roll forward and clamp monthly dates to month end', () => {
  assert.equal(nextRecurringDate('2026-12-01', 'Daily', referenceDate), '2026-12-02')
  assert.equal(nextRecurringDate('2026-12-01', 'Weekly', referenceDate), '2026-12-08')
  assert.equal(nextRecurringDate('2026-01-31', 'Monthly', referenceDate), '2026-02-28')
  assert.equal(nextRecurringDate('2024-01-31', 'Monthly', referenceDate), '2024-02-29')
  assert.equal(nextRecurringDate('', 'Never', referenceDate), '')
})

test('custom recurrence intervals and selected weekdays produce valid next dates', () => {
  assert.deepEqual(normalizeRecurrenceRule({ frequency: 'Monthly', interval: 2, weekdays: [5, 1, 1, 9] }), { frequency: 'Monthly', interval: 2, weekdays: [1, 5], endDate: '', maxOccurrences: 0 })
  assert.equal(nextRecurringDate('2026-01-31', 'Custom', referenceDate, { frequency: 'Monthly', interval: 2 }), '2026-03-31')
  assert.equal(nextRecurringDate('2026-02-27', 'Custom', referenceDate, { frequency: 'Weekly', interval: 1, weekdays: [1] }), '2026-03-02')
  assert.equal(nextRecurringDate('2026-02-28', 'Custom', referenceDate, { frequency: 'Daily', interval: 2 }), '2026-03-02')
  const restored = normalizeTasks([{ id: 1, recurrence: 'Custom', recurrenceRule: { frequency: 'Daily', interval: 3 } }], referenceDate)[0]
  assert.deepEqual(restored.recurrenceRule, { frequency: 'Daily', interval: 3, weekdays: [], endDate: '', maxOccurrences: 0 })
})

test('recurrence end dates and occurrence limits stop future instances safely', () => {
  const task = { id: 1, title: 'Check release', dueDate: '2026-12-01', recurrence: 'Daily', recurrenceIndex: 2, recurrenceRule: { maxOccurrences: 2 }, done: false }
  const limited = toggleTaskCompletion([task], 1, { base: referenceDate, idFactory: () => 'next' })
  assert.equal(limited.length, 1)
  assert.equal(limited[0].done, true)
  const ending = toggleTaskCompletion([{ ...task, recurrenceIndex: 1, recurrenceRule: { endDate: '2026-12-01' } }], 1, { base: referenceDate, idFactory: () => 'next' })
  assert.equal(ending.length, 1)
  assert.equal(ending[0].done, true)
})

test('recurring completion skips missed dates and advances the occurrence index', () => {
  const next = nextRecurringOccurrence({ id: 1, dueDate: '2026-11-27', recurrence: 'Daily', recurrenceIndex: 3 }, referenceDate)
  assert.deepEqual(next, { dueDate: '2026-12-02', recurrenceIndex: 8, skipped: 4 })
  const task = { id: 1, title: 'Daily check', dueDate: '2026-11-27', recurrence: 'Daily', recurrenceIndex: 3 }
  const completed = toggleTaskCompletion([task], 1, { base: referenceDate, idFactory: () => 'next' })
  assert.equal(completed[1].dueDate, '2026-12-02')
  assert.equal(completed[1].recurrenceIndex, 8)
})

test('recurring generation avoids ID collisions and duplicate scheduled dates', () => {
  const task = { id: 'series', title: 'Daily check', dueDate: '2026-12-01', recurrence: 'Daily', done: false }
  const collision = toggleTaskCompletion([task, { id: 'series-fixed', title: 'Existing' }], 'series', { base: referenceDate, idFactory: () => 'fixed' })
  assert.equal(collision[2].id, 'series-fixed-repeat-1')
  const pending = { id: 'already-next', repeatGroupId: 'series', dueDate: '2026-12-02', done: false }
  const deduplicated = toggleTaskCompletion([{ ...task, repeatGroupId: 'series' }, pending], 'series', { base: referenceDate })
  assert.equal(deduplicated.length, 2)
  assert.equal(deduplicated[0].done, true)
})

test('recurring deadlines recover from invalid source dates', () => {
  assert.equal(nextRecurringDate('2026-02-30', 'Daily', referenceDate), '2026-12-02')
  assert.equal(nextRecurringDate('', 'Weekly', referenceDate), '2026-12-08')
})

test('completing a recurring task schedules one next occurrence and undo removes it', () => {
  const source = [{ id: 7, title: 'Review inbox', dueDate: '2026-12-01', due: 'Today', recurrence: 'Daily', done: false, tags: ['work'], subtasks: [{ id: 's1', text: 'Check notes', done: false }] }]
  const completed = toggleTaskCompletion(source, 7, { base: referenceDate, idFactory: () => 42 })
  assert.equal(completed.length, 2)
  assert.equal(completed[0].done, true)
  assert.equal(completed[0].completedAt, '2026-12-01')
  assert.equal(completed[1].dueDate, '2026-12-02')
  assert.equal(completed[1].repeatGroupId, 7)
  assert.equal(completed[1].tags[0], 'work')
  assert.equal(completed[1].subtasks[0].done, false)

  const undone = toggleTaskCompletion(completed, 7, { base: referenceDate })
  assert.equal(undone.length, 1)
  assert.equal(undone[0].done, false)
  assert.equal(undone[0].completedAt, undefined)
})

test('completing a one-off task does not create a follow-up', () => {
  const tasks = [{ id: 8, title: 'Send update', recurrence: 'Never', done: false }]
  const completed = toggleTaskCompletion(tasks, 8, { base: referenceDate })
  assert.equal(completed.length, 1)
  assert.equal(completed[0].done, true)
})

test('board status changes keep completion state synchronized', () => {
  const tasks = normalizeTasks([{ id: 11, title: 'Board task', done: false, dueDate: '2026-12-03' }], referenceDate)
  const working = moveTaskStatus(tasks, 11, 'In progress', { base: referenceDate })
  assert.equal(working[0].status, 'In progress')
  assert.equal(working[0].done, false)
  const done = moveTaskStatus(working, 11, 'Done', { base: referenceDate })
  assert.equal(done[0].status, 'Done')
  assert.equal(done[0].done, true)
  assert.equal(done[0].completedAt, '2026-12-01')
  const reopened = moveTaskStatus(done, 11, 'Todo', { base: referenceDate })
  assert.equal(reopened[0].status, 'Todo')
  assert.equal(reopened[0].done, false)
})

test('board ignores invalid statuses and unknown task ids', () => {
  const tasks = normalizeTasks([{ id: 12, title: 'Keep me' }], referenceDate)
  assert.equal(moveTaskStatus(tasks, 12, 'Blocked'), tasks)
  assert.equal(moveTaskStatus(tasks, 99, 'Done'), tasks)
})

test('project workflow stages stay unique and can drive task board transitions', () => {
  const statuses = normalizeProjectStatuses(['Todo', 'In review', ' In review ', 'Done', 'Blocked', 'Later', 'Extra', 'More'])
  assert.deepEqual(statuses, ['Todo', 'In review', 'Blocked', 'Later', 'Extra', 'Done'])
  assert.deepEqual(normalizeProjectStatuses([]), ['Todo', 'In progress', 'Done'])
  const tasks = [{ id: 1, status: 'Todo', done: false }]
  assert.equal(moveTaskStatus(tasks, 1, 'In review', { statuses })[0].status, 'In review')
  assert.equal(moveTaskStatus(tasks, 1, 'Unknown', { statuses })[0].status, 'Todo')
})

test('removing workflow stages moves affected tasks into the first active stage', () => {
  const tasks = [{ id: 1, project: 'Atlas', status: 'Review', done: false }, { id: 2, project: 'Atlas', status: 'Done', done: true }, { id: 3, project: 'Nova', status: 'Review', done: false }]
  const reconciled = reconcileProjectTaskStatuses(tasks, 'Atlas', 'Atlas renamed', ['Todo', 'Ready', 'Done'])
  assert.deepEqual(reconciled.map(task => [task.project, task.status, task.done]), [['Atlas renamed', 'Ready', false], ['Atlas renamed', 'Done', true], ['Nova', 'Review', false]])
})

test('workspace activity is bounded, scoped in backups, and ignores malformed history', () => {
  const entries = Array.from({ length: 105 }, (_, index) => ({ id: index, kind: 'Task updated', title: `Task ${index}`, date: '2026-12-01' }))
  const tracked = recordWorkspaceActivity({ activity: entries.slice(0, 99) }, 'Task created', '  New task  ', '2026-12-01', 100)
  assert.equal(tracked.activity.length, 100)
  assert.equal(tracked.activity.at(-1).id, 100)
  assert.equal(tracked.activity.at(-1).title, 'New task')
  assert.match(tracked.activity.at(-1).timestamp, /^\d{4}-\d\d-\d\dT/)
  const restored = restoreWorkspaceData({ tasks: [], projects: [], activity: [...entries, { kind: 'bad', title: 'bad', date: 'yesterday' }] })
  assert.equal(restored.activity.length, 100)
  assert.equal(restored.activity.at(-1).title, 'Task 104')
})

test('rapid workspace activity entries keep unique event identifiers', () => {
  const first = recordWorkspaceActivity({}, 'Task created', 'First')
  const second = recordWorkspaceActivity(first, 'Task created', 'Second')
  assert.notEqual(first.activity[0].id, second.activity[1].id)
})

test('workspace activity records preserve task and project identity metadata', () => {
  const activity = recordWorkspaceActivity({}, 'Task updated', 'Same title', '2026-12-01', 10, { entityType: 'task', entityId: 7, project: 'Atlas' }).activity[0]
  assert.equal(activity.entityType, 'task')
  assert.equal(activity.entityId, 7)
  assert.equal(activity.project, 'Atlas')
  const restored = restoreWorkspaceData({ tasks: [], projects: [], activity: [activity] }).activity[0]
  assert.equal(restored.project, 'Atlas')
  assert.equal(restored.entityId, 7)
})

test('activity reports aggregate the selected weekly and monthly windows', () => {
  const tasks = [{ completedAt: '2026-12-01' }, { completedAt: '2026-11-02' }, { completedAt: '2026-10-31' }]
  const sessions = [{ date: '2026-12-01', minutes: 25 }, { date: '2026-11-02', minutes: 50 }]
  const week = activityReport(tasks, sessions, 7, referenceDate)
  assert.equal(week.series.length, 7)
  assert.equal(week.totalCompleted, 1)
  assert.equal(week.totalFocus, 25)
  const month = activityReport(tasks, sessions, 30, referenceDate)
  assert.equal(month.series.length, 30)
  assert.equal(month.totalCompleted, 2)
  assert.equal(month.totalFocus, 75)
})

test('workspace backup restore validates core data and normalizes preferences', () => {
  const restored = restoreWorkspaceData({ tasks: [{ id: 20, title: 'Saved task' }], projects: [{ name: 'Saved project' }], focusSessions: [{ minutes: 25, date: '2026-12-01' }, { minutes: -1, date: '2026-12-01' }], focusMinutes: 45, goals: { tasks: 5, focusMinutes: 90 }, notifications: { deadlines: false }, theme: 'dark' })
  assert.equal(restored.tasks[0].category, 'General')
  assert.equal(restored.focusSessions.length, 1)
  assert.equal(restored.focusMinutes, 45)
  assert.equal(restored.theme, 'dark')
  assert.equal(restored.goals.tasks, 5)
  assert.equal(restored.notifications.deadlines, false)
  assert.equal(restored.notifications.focusSessions, true)
  assert.throws(() => restoreWorkspaceData({ tasks: [] }))
  assert.throws(() => restoreWorkspaceData({ tasks: [{ title: '  ' }], projects: [] }))
})

test('daily goals count only completions and focus sessions from today', () => {
  const goals = dailyGoalProgress([{ completedAt: '2026-12-01' }, { completedAt: '2026-11-30' }], [{ date: '2026-12-01', minutes: 30 }, { date: '2026-11-30', minutes: 20 }], { tasks: 4, focusMinutes: 90 }, referenceDate)
  assert.equal(goals.completedTasks, 1)
  assert.equal(goals.focusMinutes, 30)
  assert.equal(goals.taskGoal, 4)
  assert.equal(goals.focusGoal, 90)
})

test('daily and weekly recurrence crosses year boundaries', () => {
  assert.equal(nextRecurringDate('2026-12-31', 'Daily', referenceDate), '2027-01-01')
  assert.equal(nextRecurringDate('2026-12-31', 'Weekly', referenceDate), '2027-01-07')
  assert.equal(nextRecurringDate('2026-12-31', 'Never', referenceDate), '2026-12-31')
})

test('activity reports omit dates outside the selected range', () => {
  const report = activityReport(
    [{ completedAt: '2026-11-24' }, { completedAt: '2026-11-25' }, { completedAt: '2026-12-02' }],
    [{ date: '2026-11-24', minutes: 90 }, { date: '2026-12-01', minutes: 20 }, { date: '2026-12-02', minutes: 40 }],
    7,
    referenceDate,
  )
  assert.equal(report.totalCompleted, 1)
  assert.equal(report.totalFocus, 20)
})

test('empty activity reports provide zeroed weekly data for the chart empty state', () => {
  const report = activityReport([], [], 7, referenceDate)
  assert.equal(report.totalCompleted, 0)
  assert.equal(report.totalFocus, 0)
  assert.equal(report.series.length, 7)
  assert.equal(report.series.every(day => day.completeCount === 0 && day.focusMinutes === 0), true)
})

test('daily goal limits protect dashboard progress from invalid settings', () => {
  const goals = dailyGoalProgress([], [], { tasks: 0, focusMinutes: 900 }, referenceDate)
  assert.equal(goals.taskGoal, 1)
  assert.equal(goals.focusGoal, 480)
})

test('workspace restore keeps empty workspaces valid and rejects malformed projects', () => {
  const empty = restoreWorkspaceData({ tasks: [], projects: [] })
  assert.equal(empty.tasks.length, 0)
  assert.equal(empty.projects.length, 0)
  assert.throws(() => restoreWorkspaceData({ tasks: [], projects: [{ name: ' ' }] }))
})

test('task details normalize checklists, links, notes, and dependencies safely', () => {
  const [task] = normalizeTasks([{ id: 1, title: 'Details', subtasks: [' Review ', '', { text: 'Ship', done: true }], notes: 'A'.repeat(6000), links: ['https://example.com/a', 'javascript:alert(1)', 'not a url'], dependencies: [2, 1, 2, null], comments: [{ text: 'Useful context' }, { text: 12 }], attachments: [{ name: 'notes.txt', size: 10, data: 'data:text/plain;base64,WA==' }, { name: 'unsafe.txt', data: 'javascript:alert(1)' }, { name: 'huge', data: 'x'.repeat(500000) }] }], referenceDate)
  assert.deepEqual(task.subtasks.map(item => [item.text, item.done]), [['Review', false], ['Ship', true]])
  assert.equal(task.notes.length, 5000)
  assert.deepEqual(task.links, ['https://example.com/a'])
  assert.deepEqual(task.dependencies, [2])
  assert.deepEqual(task.comments.map(item => item.text), ['Useful context'])
  assert.equal(task.attachments.length, 1)
  assert.deepEqual(normalizeSubtasks(null), [])
  assert.deepEqual(normalizeTaskLinks(['mailto:hello@example.com']), [])
})

test('task completion is gated by dependencies', () => {
  const task = { id: 2, dependencies: [1] }
  assert.equal(canCompleteTask(task, [task, { id: 1, done: false }]), false)
  assert.equal(canCompleteTask(task, [task, { id: 1, done: true }]), true)
  assert.equal(canCompleteTask({ id: 3 }, [task]), true)
})

test('monthly comparisons separate current and previous calendar months', () => {
  const result = monthlyComparison(
    [{ completedAt: '2026-12-01' }, { completedAt: '2026-11-30' }, { completedAt: '2026-10-31' }],
    [{ date: '2026-12-01', minutes: 25 }, { date: '2026-11-02', minutes: 50 }],
    referenceDate,
  )
  assert.deepEqual(result, { current: { tasks: 1, focusMinutes: 25 }, previous: { tasks: 1, focusMinutes: 50 } })
})

test('CSV export escapes fields and includes task archive metadata', () => {
  const csv = tasksToCsv([{ title: 'Fix, "urgent" issue', project: 'Studio', status: 'Todo', priority: 'High', category: 'Bug', tags: ['one', 'two'], dueDate: '2026-12-01', completedAt: '', archivedAt: '2026-12-01' }])
  assert.match(csv, /"Fix, ""urgent"" issue"/)
  assert.match(csv, /"one, two"/)
  assert.match(csv, /"Yes"$/)
})

test('task CSV export includes parent, dependency, and recurrence context', () => {
  const csv = tasksToCsv([
    { id: 1, title: 'Plan', recurrence: 'Never' },
    { id: 2, title: 'Build', parentTaskId: 1, dependencies: [1], recurrence: 'Custom', recurrenceRule: { frequency: 'Weekly', interval: 2, weekdays: [1, 5] }, recurrenceIndex: 4 },
  ])
  assert.match(csv, /"Parent task","Dependencies","Recurrence","Repeat index"/)
  assert.match(csv, /"Build"[^\r\n]*"Plan","Plan","Custom: every 2 weekly on Mon\/Fri","4"/)
})

test('task archive and restore preserve task data and archive filters isolate results', () => {
  const source = [{ id: 1, title: 'Open', done: false }, { id: 2, title: 'Old', done: true, completedAt: '2026-11-30' }]
  const archived = archiveTask(source, 1, '2026-12-01')
  assert.equal(filterTasks(archived, {}, referenceDate).length, 1)
  assert.equal(filterTasks(archived, { archived: true }, referenceDate)[0].id, 1)
  assert.equal(restoreTask(archived, 1)[0].archivedAt, '')
  assert.equal(filterTasks(source, { status: 'Recently completed' }, referenceDate)[0].id, 2)
})

test('task and project duplication creates independent clean copies', () => {
  const source = [{ id: 1, title: 'Build', done: true, status: 'Done', completedAt: '2026-12-01', subtasks: [{ id: 's1', text: 'Test', done: true }], comments: [{ text: 'Keep original' }] }]
  const copy = duplicateTask(source, 1, () => 2)[0]
  assert.equal(copy.id, 2)
  assert.equal(copy.title, 'Build (copy)')
  assert.equal(copy.done, false)
  assert.equal(copy.subtasks[0].done, false)
  assert.deepEqual(copy.comments, [])
  const projects = [{ name: 'Studio', tag: 'DESIGN', tasks: '4 / 5' }]
  assert.equal(duplicateProject(projects, 'Studio', 'Studio Copy')[1].tasks, '0 / 0')
  assert.equal(duplicateProject(projects, 'Studio', 'studio').length, 1)
})

test('task duplication avoids generated ID collisions and accepts string-equivalent source IDs', () => {
  const source = [{ id: 7, title: 'Ship' }, { id: 'copy-id', title: 'Existing' }]
  const tasks = duplicateTask(source, '7', () => 'copy-id')
  assert.equal(tasks[0].id, 'copy-id-copy-1')
  assert.equal(new Set(tasks.map(task => String(task.id))).size, tasks.length)
})

test('dependency cycle detection prevents deadlocked task graphs', () => {
  const tasks = [{ id: 1, dependencies: [2] }, { id: 2, dependencies: [3] }, { id: 3, dependencies: [] }]
  assert.equal(wouldCreateDependencyCycle(tasks, 3, 1), true)
  assert.equal(wouldCreateDependencyCycle(tasks, 3, 4), false)
  assert.equal(wouldCreateDependencyCycle(tasks, 3, 3), true)
})

test('dependency status names incomplete blockers and downstream work', () => {
  const tasks = [{ id: 1, title: 'Design API', done: false }, { id: 2, title: 'Implement API', dependencies: [1], done: false }, { id: 3, title: 'Write docs', dependencies: [1], done: true }]
  assert.deepEqual(taskDependencyStatus(tasks[1], tasks), { blocked: true, blockedBy: [tasks[0]], blocking: [] })
  assert.deepEqual(taskDependencyStatus(tasks[0], tasks), { blocked: false, blockedBy: [], blocking: [tasks[1]] })
  assert.equal(taskDependencyStatus({ ...tasks[1], dependencies: [1] }, [{ ...tasks[0], done: true }, tasks[1], tasks[2]]).blocked, false)
})

test('workspace store migrates legacy data and switches without mixing tasks or projects', () => {
  const studio = { tasks: [{ id: 1, title: 'Studio task' }], projects: [{ name: 'Studio project' }] }
  const migrated = normalizeWorkspaceStore({ tasks: [] }, studio)
  assert.equal(migrated.version, 2)
  assert.equal(migrated.workspaces[0].data.tasks[0].title, 'Studio task')
  const empty = { tasks: [], projects: [] }
  const expanded = addWorkspace(migrated, 'Personal', empty, 'personal')
  const switched = switchWorkspace(updateWorkspaceData(expanded, 'studio', studio), 'personal')
  assert.equal(switched.activeWorkspaceId, 'personal')
  assert.deepEqual(switched.workspaces.map(item => item.data.tasks.length), [1, 0])
  assert.equal(addWorkspace(expanded, 'personal', empty), expanded)
  assert.equal(switchWorkspace(expanded, 'missing'), expanded)
  assert.deepEqual(createWorkspaceStore(studio).workspaces[0].data.projects, studio.projects)
})

test('task time tracking normalizes invalid values and reports estimate variance', () => {
  const tasks = normalizeTasks([{ id: 1, estimatedMinutes: 60, actualMinutes: 90 }, { id: 2, estimatedMinutes: -1, actualMinutes: 'invalid' }], referenceDate)
  assert.deepEqual([tasks[0].estimatedMinutes, tasks[0].actualMinutes], [60, 90])
  assert.deepEqual([tasks[1].estimatedMinutes, tasks[1].actualMinutes], [0, 0])
  assert.deepEqual(taskTimeReport(tasks), { trackedTasks: 1, estimatedMinutes: 60, actualMinutes: 90, varianceMinutes: 30, accuracyPercent: 67 })
  assert.equal(taskTimeReport([{ estimatedMinutes: 60, actualMinutes: 45 }]).accuracyPercent, 75)
  assert.match(tasksToCsv([{ title: 'Timed', estimatedMinutes: 60, actualMinutes: 45 }]), /"60","45"/)
})

test('incomplete checklist items block completion and are removed cleanly with their dependencies', () => {
  const task = { id: 2, dependencies: [1], subtasks: [{ id: 's', text: 'Verify', done: false }] }
  assert.equal(canCompleteTask(task, [{ id: 1, done: true }, task]), false)
  assert.equal(canCompleteTask({ ...task, subtasks: [{ id: 's', text: 'Verify', done: true }] }, [{ id: 1, done: true }, task]), true)
  const updated = deleteTasks([{ id: 1 }, task, { id: 3, dependencies: [1, 2] }], [1])
  assert.deepEqual(updated.map(item => item.id), [2, 3])
  assert.deepEqual(updated.map(item => item.dependencies || []), [[], [2]])
})

test('archiving or deleting a parent safely releases surviving child tasks', () => {
  const tasks = [{ id: 'parent', done: false }, { id: 'child', parentTaskId: 'parent', done: false }]
  assert.equal(canCompleteTask(tasks[0], tasks), false)
  const archived = archiveTask(tasks, 'parent', '2026-12-01')
  assert.equal(archived[1].parentTaskId, '')
  assert.equal(canCompleteTask(archived[0], archived), true)
  const deleted = deleteTasks(tasks, ['parent'])
  assert.equal(deleted[0].parentTaskId, '')
})

test('workspace settings clamp custom timer lengths and persist widget preferences', () => {
  const restored = restoreWorkspaceData({ tasks: [], projects: [], focusMinutes: 7, dashboard: { compact: true, widgets: { activity: false, focus: true } } })
  assert.equal(restored.focusMinutes, 7)
  assert.equal(restored.dashboard.compact, true)
  assert.equal(restored.dashboard.widgets.activity, false)
  assert.equal(restored.dashboard.widgets.projects, true)
  assert.equal(restoreWorkspaceData({ tasks: [], projects: [], focusMinutes: 300 }).focusMinutes, 120)
})

test('workspace restore removes dangling dependency ids and normalizes project archives', () => {
  const restored = restoreWorkspaceData({ tasks: [{ id: 1, title: 'Blocked', dependencies: [2] }], projects: [{ name: 'Project', archivedAt: 'not-a-date' }] })
  assert.deepEqual(restored.tasks[0].dependencies, [])
  assert.equal(restored.projects[0].archivedAt, '')
})

test('CSV export neutralizes spreadsheet formula cells', () => {
  const csv = tasksToCsv([{ title: '=HYPERLINK("https://bad.example")' }])
  assert.match(csv, /"'=HYPERLINK/)
})

test('project CSV reports progress and neutralizes formula-like project names', () => {
  const csv = projectsToCsv([{ name: '=Bad Project', tag: 'DEV', targetDate: '2026-12-05', milestones: [{ title: 'Build', done: true }] }], [{ project: '=Bad Project', done: true, dueDate: '', archivedAt: '' }])
  assert.match(csv, /"'=Bad Project"/)
  assert.match(csv, /"Complete","100","1","1","0","1","1"/)
})

test('workspace management renames, switches safely, and protects the last workspace', () => {
  const one = createWorkspaceStore({ tasks: [], projects: [] }, 'Alpha', 'a')
  const two = addWorkspace(one, 'Beta', { tasks: [{ id: 1 }], projects: [] }, 'b')
  assert.equal(renameWorkspace(two, 'a', 'Renamed').workspaces[0].name, 'Renamed')
  const deleted = deleteWorkspace(two, 'a')
  assert.equal(deleted.activeWorkspaceId, 'b')
  assert.throws(() => deleteWorkspace(deleted, 'b'), /at least one/)
})

test('milestones preserve details and report overdue progress', () => {
  const items = normalizeMilestones([{ title: 'Launch', description: 'Ship v1', dueDate: '2026-11-30', done: false }, { title: 'Done', done: true }])
  assert.equal(items[0].description, 'Ship v1')
  assert.deepEqual(milestoneProgress(items, new Date(2026, 11, 2, 12)), { total: 2, completed: 1, percent: 50, overdue: 1 })
})

test('project health reflects overdue work, near targets, and completed projects', () => {
  const project = { name: 'Atlas', targetDate: '2026-12-05', milestones: [{ id: 'm1', title: 'Launch', dueDate: '2026-11-30' }] }
  const tasks = [
    { id: 1, project: 'Atlas', dueDate: '2026-11-30', done: false },
    { id: 2, project: 'Atlas', dueDate: '', done: true },
    { id: 3, project: 'Elsewhere', dueDate: '2026-11-30', done: false },
  ]
  assert.deepEqual(projectHealth(project, tasks, referenceDate), { health: 'At risk', progress: 50, completed: 1, total: 2, overdueTasks: 1, overdueMilestones: 1, targetOverdue: false })
  assert.equal(projectHealth({ name: 'Next', targetDate: '2026-12-05' }, [{ project: 'Next', done: false }], referenceDate).health, 'Watch')
  assert.equal(projectHealth({ name: 'Done' }, [{ project: 'Done', done: true }], referenceDate).health, 'Complete')
})

test('project sorting supports alphabetical, progress, target date, and task volume', () => {
  const projects = [{ name: 'Zulu', progress: 25, targetDate: '2026-12-10' }, { name: 'Alpha', progress: 80, targetDate: '2026-12-03' }, { name: 'Beta', progress: 40 }]
  const tasks = [{ project: 'Zulu', done: true }, { project: 'Alpha', done: false }, { project: 'Alpha', done: false }, { project: 'Beta', done: true }]
  assert.deepEqual(sortProjects(projects).map(item => item.name), ['Alpha', 'Beta', 'Zulu'])
  assert.deepEqual(sortProjects(projects, 'progress', tasks).map(item => item.name), ['Beta', 'Zulu', 'Alpha'])
  assert.deepEqual(sortProjects(projects, 'targetDate').map(item => item.name), ['Alpha', 'Zulu', 'Beta'])
  assert.deepEqual(sortProjects(projects, 'tasks', tasks).map(item => item.name), ['Alpha', 'Beta', 'Zulu'])
  const healthProjects = [{ name: 'Risk', targetDate: '2026-11-30' }, { name: 'Done' }, { name: 'Watch', targetDate: '2026-12-05' }, { name: 'On track' }]
  const healthTasks = [{ project: 'Risk', done: false }, { project: 'Done', done: true }, { project: 'Watch', done: false }, { project: 'On track', done: false }]
  assert.deepEqual(sortProjects(healthProjects, 'health', healthTasks, referenceDate).map(item => item.name), ['Risk', 'Watch', 'On track', 'Done'])
})

test('project activity summary scopes matching task records and returns the latest five', () => {
  const tasks = [{ project: 'Atlas', title: 'Ship launch' }, { project: 'Nova', title: 'Write docs' }]
  const activity = Array.from({ length: 7 }, (_, index) => ({ kind: 'Task updated', title: `Ship launch · edit ${index}`, date: '2026-12-01' }))
  activity.push({ kind: 'Task updated', title: 'Write docs', date: '2026-12-01' })
  const summary = projectActivitySummary({ name: 'Atlas' }, tasks, activity)
  assert.equal(summary.total, 7)
  assert.equal(summary.recent.length, 5)
  assert.match(summary.recent[0].title, /edit 6$/)
})

test('project activity metadata separates tasks that share a title', () => {
  const tasks = [{ id: 1, project: 'Atlas', title: 'Same title' }, { id: 2, project: 'Nova', title: 'Same title' }]
  const activity = [{ id: 'a', entityType: 'task', entityId: 2, project: 'Nova', kind: 'Task updated', title: 'Same title', date: '2026-12-01' }]
  assert.equal(projectActivitySummary({ name: 'Atlas' }, tasks, activity).total, 0)
  assert.equal(projectActivitySummary({ name: 'Nova' }, tasks, activity).total, 1)
})

test('project task report compares estimated and actual effort and excludes archived work', () => {
  const tasks = [{ project: 'Atlas', dueDate: '2026-11-30', done: false, estimatedMinutes: 60, actualMinutes: 90 }, { project: 'Atlas', dueDate: '', done: true, estimatedMinutes: 30, actualMinutes: 20 }, { project: 'Atlas', archivedAt: '2026-11-30', estimatedMinutes: 100, actualMinutes: 100 }]
  assert.deepEqual(projectTaskReport({ name: 'Atlas' }, tasks, referenceDate), { totalTasks: 2, completedTasks: 1, overdueTasks: 1, trackedTasks: 2, estimatedMinutes: 90, actualMinutes: 110, varianceMinutes: 20 })
})

test('date-range task reports summarize due work, completions, effort, and empty periods', () => {
  const tasks = [
    { project: 'Atlas', dueDate: '2026-12-01', completedAt: '2026-12-01', done: true, estimatedMinutes: 60, actualMinutes: 45 },
    { project: 'Atlas', dueDate: '2026-12-05', done: false, estimatedMinutes: 30, actualMinutes: 10 },
    { project: 'Nova', dueDate: '2026-11-30', done: false },
    { project: 'Atlas', dueDate: '2026-12-03', done: false, archivedAt: '2026-12-01' },
  ]
  assert.deepEqual(taskDateRangeReport(tasks, '2026-12-01', '2026-12-05'), { start: '2026-12-01', end: '2026-12-05', tasksDue: 2, completed: 1, completedDuringRange: 1, overdueAtEnd: 2, estimatedMinutes: 90, actualMinutes: 55, byProject: [{ project: 'Atlas', due: 2, completed: 1, estimatedMinutes: 90, actualMinutes: 55 }] })
  assert.deepEqual(taskDateRangeReport([], '2026-12-01', '2026-12-05').byProject, [])
  assert.throws(() => taskDateRangeReport(tasks, '2026-12-05', '2026-12-01'), /valid date range/)
})

test('date-range CSV exports project rows, totals, empty ranges, and safe cell values', () => {
  const report = taskDateRangeReport([{ project: '=Unsafe', dueDate: '2026-12-01', done: true, estimatedMinutes: 40 }], '2026-12-01', '2026-12-02')
  const csv = taskDateRangeReportToCsv(report)
  assert.match(csv, /'\=Unsafe/)
  assert.match(csv, /"Period totals","1","1","40","0"$/)
  const empty = taskDateRangeReportToCsv(taskDateRangeReport([], '2026-12-01', '2026-12-02'))
  assert.match(empty, /"","0","0","0","0"/)
})

test('milestone normalization clears impossible calendar dates', () => {
  const items = normalizeMilestones([{ title: 'Invalid', dueDate: '2026-02-30' }, { title: 'Valid leap day', dueDate: '2028-02-29' }])
  assert.deepEqual(items.map(item => item.dueDate), ['', '2028-02-29'])
  assert.equal(milestoneProgress(items, new Date(2026, 2, 1, 12)).overdue, 0)
})

test('task timers recover interrupted sessions paused and log time once', () => {
  const timer = startTaskTimer(null, 'task-a', 1000)
  const recovered = recoverTaskTimer(timer, 121000)
  assert.equal(recovered.status, 'paused')
  assert.equal(recovered.elapsedSeconds, 120)
  assert.equal(startTaskTimer(recovered, 'task-a', 130000).status, 'running')
  assert.throws(() => startTaskTimer(startTaskTimer(recovered, 'task-a', 130000), 'task-b', 131000), /current task timer/)
  const stopped = stopTaskTimer(recovered, [{ id: 'task-a', actualMinutes: 4 }], 121000)
  assert.equal(stopped.loggedMinutes, 2)
  assert.equal(stopped.tasks[0].actualMinutes, 6)
})

test('backup merge remaps duplicate task ids and keeps imported project links distinct', () => {
  const merged = mergeWorkspaceData({ tasks: [{ id: 1, title: 'Existing', project: 'App' }], projects: [{ name: 'App' }] }, { tasks: [{ id: 1, title: 'Imported', project: 'App' }], projects: [{ name: 'App' }] })
  assert.equal(merged.data.tasks.length, 2)
  assert.notEqual(merged.data.tasks[0].id, merged.data.tasks[1].id)
  assert.equal(merged.data.tasks[1].project, 'App (imported 2)')
  assert.deepEqual(merged.summary, { tasksAdded: 1, projectsAdded: 1, taskIdsRemapped: 1, duplicateProjectsRenamed: 1, activityAdded: 0, activitySkipped: 0, focusSessionsAdded: 0, focusSessionsSkipped: 0, notificationHistoryAdded: 0 })
})

test('backup merge rewires imported parents and dependencies after ID remapping', () => {
  const merged = mergeWorkspaceData(
    { tasks: [{ id: 'root', title: 'Existing root' }], projects: [] },
    { tasks: [{ id: 'root', title: 'Imported root' }, { id: 'child', title: 'Imported child', parentTaskId: 'root', dependencies: ['root'] }], projects: [] },
  )
  const [existing, importedParent, importedChild] = merged.data.tasks
  assert.equal(existing.title, 'Existing root')
  assert.notEqual(importedParent.id, existing.id)
  assert.equal(String(importedChild.parentTaskId), String(importedParent.id))
  assert.deepEqual(importedChild.dependencies, [importedParent.id])
  assert.equal(merged.summary.taskIdsRemapped, 1)
})

test('backup merge skips focus sessions already present by id or date and duration', () => {
  const current = { tasks: [], projects: [], focusSessions: [{ id: 1, date: '2026-12-01', minutes: 25 }, { date: '2026-11-30', minutes: 30 }] }
  const incoming = { tasks: [], projects: [], focusSessions: [{ id: 1, date: '2026-12-01', minutes: 25 }, { id: 2, date: '2026-12-01', minutes: 25 }, { date: '2026-11-30', minutes: 30 }] }
  const merged = mergeWorkspaceData(current, incoming)
  assert.equal(merged.data.focusSessions.length, 3)
  assert.equal(merged.summary.focusSessionsAdded, 1)
  assert.equal(merged.summary.focusSessionsSkipped, 2)
})

test('backup merge skips repeated activity records while keeping newly imported events', () => {
  const event = { id: 'event-1', kind: 'Task updated', title: 'Ship task', date: '2026-12-01', timestamp: '2026-12-01T09:00:00.000Z' }
  const merged = mergeWorkspaceData({ tasks: [], projects: [], activity: [event] }, { tasks: [], projects: [], activity: [event, { ...event, id: 'event-2', title: 'Write docs' }] })
  assert.deepEqual(merged.data.activity.map(item => item.id), ['event-1', 'event-2'])
  assert.equal(merged.summary.activityAdded, 1)
  assert.equal(merged.summary.activitySkipped, 1)
})

test('backup merge adds unseen notification history and preserves existing read state', () => {
  const current = { tasks: [], projects: [], notificationHistory: [{ id: 'deadline:1:2026-12-01', taskTitle: 'Ship', dueDate: '2026-12-01', read: true }] }
  const incoming = { tasks: [], projects: [], notificationHistory: [{ id: 'deadline:1:2026-12-01', taskTitle: 'Ship updated', dueDate: '2026-12-01' }, { id: 'deadline:2:2026-12-02', taskTitle: 'Review', dueDate: '2026-12-02' }] }
  const merged = mergeWorkspaceData(current, incoming)
  assert.equal(merged.data.notificationHistory.length, 2)
  assert.equal(merged.data.notificationHistory[0].read, true)
  assert.equal(merged.summary.notificationHistoryAdded, 1)
})

test('dashboard widget ordering can be changed without losing widgets', () => {
  assert.deepEqual(moveDashboardWidget(['stats', 'goals', 'activity', 'focus', 'projects'], 'projects', 'stats'), ['projects', 'stats', 'goals', 'activity', 'focus'])
})

test('task creation, editing, validation, and deletion preserve identity and dependencies', () => {
  const created = saveTaskRecord([], { title: '  Ship release  ', dueDate: '2026-12-03' }, null, () => 'task-1')
  assert.equal(created[0].title, 'Ship release')
  assert.equal(created[0].dueDate, '2026-12-03')
  const edited = saveTaskRecord(created, { ...created[0], title: 'Ship v2' }, 'task-1', () => 'unused')
  assert.equal(edited[0].id, 'task-1')
  assert.equal(edited[0].title, 'Ship v2')
  assert.throws(() => saveTaskRecord(edited, { title: '  ' }), /title is required/)
  assert.deepEqual(deleteTasks(edited, ['task-1']), [])
})

test('task save rejects stale edits and colliding generated identifiers without mutating the source', () => {
  const tasks = [{ id: 1, title: 'Existing task' }]
  assert.throws(() => saveTaskRecord(tasks, { title: 'New task' }, null, () => 1), /identifier already exists/)
  assert.throws(() => saveTaskRecord(tasks, { title: 'Renamed task' }, 99), /no longer exists/)
  assert.deepEqual(tasks, [{ id: 1, title: 'Existing task' }])
})

test('project creation and editing reject duplicate names and preserve project data', () => {
  const created = saveProjectRecord([], { name: 'Atlas', tag: 'Development', milestones: [{ title: 'Beta' }] }, null, 'mint')
  const edited = saveProjectRecord(created, { name: 'Atlas Web', tag: 'Docs', milestones: [{ title: 'Ship', done: true }] }, 'Atlas')
  assert.equal(edited[0].color, 'mint')
  assert.equal(edited[0].initials, 'AT')
  assert.equal(edited[0].milestones[0].done, true)
  assert.throws(() => saveProjectRecord([...edited, { name: 'Atlas' }], { name: 'atlas' }), /already exists/)
})

test('project target dates reject impossible dates while allowing empty targets', () => {
  assert.equal(projectTargetDateInputError(''), '')
  assert.equal(projectTargetDateInputError('2028-02-29'), '')
  assert.match(projectTargetDateInputError('2026-02-30'), /valid project target date/)
  assert.throws(() => saveProjectRecord([], { name: 'Invalid target', targetDate: '2026-02-30' }), /valid calendar date/)
})

test('workspace restore clears invalid project target dates', () => {
  const workspace = restoreWorkspaceData({ tasks: [], projects: [{ name: 'Invalid', targetDate: '2026-02-30' }, { name: 'Valid', targetDate: '2028-02-29' }] })
  assert.deepEqual(workspace.projects.map(project => project.targetDate), ['', '2028-02-29'])
})

test('workspace restore rejects focus sessions with impossible dates', () => {
  const workspace = restoreWorkspaceData({ tasks: [], projects: [], focusSessions: [{ id: 1, date: '2026-12-01', minutes: 25 }, { id: 2, date: '2026-02-30', minutes: 45 }, { id: 3, date: 'yesterday', minutes: 30 }] })
  assert.deepEqual(workspace.focusSessions.map(session => session.id), [1])
})

test('workspace restore omits activity with impossible calendar dates', () => {
  const workspace = restoreWorkspaceData({ tasks: [], projects: [], activity: [{ kind: 'Task created', title: 'Valid', date: '2026-12-01' }, { kind: 'Task created', title: 'Invalid', date: '2026-02-30' }] })
  assert.deepEqual(workspace.activity.map(item => item.title), ['Valid'])
})

test('workspace restore replaces invalid activity timestamps with a date fallback', () => {
  const workspace = restoreWorkspaceData({ tasks: [], projects: [], activity: [{ id: 1, kind: 'Task created', title: 'Saved', date: '2026-12-01', timestamp: 'not a timestamp' }] })
  assert.equal(workspace.activity[0].timestamp, '2026-12-01T12:00:00.000Z')
})

test('task and project restore clear impossible archive dates', () => {
  const tasks = normalizeTasks([{ id: 1, title: 'Task', archivedAt: '2026-02-30' }])
  const workspace = restoreWorkspaceData({ tasks: [], projects: [{ name: 'Project', archivedAt: '2026-02-30' }] })
  assert.equal(tasks[0].archivedAt, '')
  assert.equal(workspace.projects[0].archivedAt, '')
})

test('project save rejects blank names and stale edits without changing existing records', () => {
  const projects = [{ name: 'Atlas', color: 'violet' }]
  assert.throws(() => saveProjectRecord(projects, { name: '  ' }), /name is required/)
  assert.throws(() => saveProjectRecord(projects, { name: 'Atlas Web' }, 'Missing'), /no longer exists/)
  assert.deepEqual(projects, [{ name: 'Atlas', color: 'violet' }])
})

test('task record save rejects impossible deadlines without mutating existing tasks', () => {
  const tasks = [{ id: 1, title: 'Keep date', dueDate: '2026-12-02' }]
  assert.throws(() => saveTaskRecord(tasks, { title: 'Bad deadline', dueDate: '2026-02-30' }), /valid calendar date/)
  assert.throws(() => saveTaskRecord(tasks, { title: 'Edit invalid', dueDate: '2026-02-30' }, 1), /valid calendar date/)
  assert.deepEqual(tasks, [{ id: 1, title: 'Keep date', dueDate: '2026-12-02' }])
})

test('task time form validation accepts empty and bounded whole minutes only', () => {
  assert.equal(taskTimeInputError('', 'Estimate'), '')
  assert.equal(taskTimeInputError('0', 'Estimate'), '')
  assert.equal(taskTimeInputError('100000', 'Estimate'), '')
  for (const value of ['-1', '1.5', '100001', 'not-a-number']) {
    assert.match(taskTimeInputError(value, 'Estimate'), /whole number between 0 and 100,000/)
  }
})

test('calendar navigation shifts by day, week, and month and handles month boundaries', () => {
  assert.equal(shiftCalendarDate('2026-12-31', 'Day', 1), '2027-01-01')
  assert.equal(shiftCalendarDate('2026-12-31', 'Week', 1), '2027-01-07')
  assert.equal(shiftCalendarDate('2026-12-31', 'Month', 1), '2027-01-01')
  assert.throws(() => shiftCalendarDate('invalid', 'Day', 1), /valid calendar date/)
})
