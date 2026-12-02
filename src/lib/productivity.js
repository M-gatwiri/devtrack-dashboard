export function dateOffset(days, base = new Date()) {
  const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(year, month - 1, day)
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function taskDeadlineInputError(value) {
  return value === '' || isCalendarDate(value) ? '' : 'Choose a valid calendar date or clear the deadline.'
}

export function taskDeadlineState(value, today = dateOffset(0)) {
  if (!isCalendarDate(value) || !isCalendarDate(today)) return 'none'
  if (value < today) return 'overdue'
  if (value === today) return 'today'
  const horizon = dateOffset(3, new Date(`${today}T12:00:00`))
  return value <= horizon ? 'upcoming' : 'scheduled'
}

export function buildDeadlineNotifications(tasks, preferences = {}, today = dateOffset(0)) {
  const horizonDays = Math.max(1, Math.min(14, Number(preferences.upcomingDays) || 3))
  return tasks.filter(task => {
    if (task.done || task.archivedAt || !isCalendarDate(task.dueDate)) return false
    return (task.dueDate < today && preferences.overdue !== false)
      || (task.dueDate === today && preferences.deadlines !== false)
      || (task.dueDate > today && task.dueDate <= dateOffset(horizonDays, new Date(`${today}T12:00:00`)) && preferences.upcoming === true)
  }).map(task => ({
    id: `deadline:${task.id}:${task.dueDate}`,
    taskId: task.id,
    title: task.dueDate < today ? 'Overdue' : task.dueDate === today ? 'Due today' : 'Upcoming',
    taskTitle: task.title,
    project: task.project || 'Personal',
    dueDate: task.dueDate,
    read: false,
  })).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
}

export function normalizeNotificationPreferences(value = {}) {
  const days = Number(value.upcomingDays)
  return {
    taskChanges: value.taskChanges !== false,
    focusSessions: value.focusSessions !== false,
    deadlines: value.deadlines !== false,
    overdue: value.overdue !== false,
    upcoming: value.upcoming === true,
    upcomingDays: Number.isFinite(days) ? Math.max(1, Math.min(14, Math.floor(days))) : 3,
  }
}

export function mergeNotificationHistory(history = [], incoming = []) {
  const byId = new Map()
  for (const item of [...history, ...incoming]) {
    if (!item || typeof item.id !== 'string' || typeof item.taskTitle !== 'string' || !isCalendarDate(item.dueDate)) continue
    const previous = byId.get(item.id)
    byId.set(item.id, { ...item, read: previous?.read === true || item.read === true })
  }
  return [...byId.values()].slice(-100)
}

export function markNotificationsRead(history, ids) {
  const selected = new Set(ids.map(String))
  return history.map(item => selected.has(String(item.id)) ? { ...item, read: true } : item)
}

export function daysOverdue(value, today = dateOffset(0)) {
  if (!isCalendarDate(value) || !isCalendarDate(today) || value >= today) return 0
  return Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${value}T00:00:00Z`)) / 86400000)
}

export function projectTargetDateInputError(value) {
  return value === '' || isCalendarDate(value) ? '' : 'Choose a valid project target date or clear it.'
}

export function dueDateLabel(value, base = new Date()) {
  if (!isCalendarDate(value)) return 'No deadline'
  if (value === dateOffset(0, base)) return 'Today'
  if (value === dateOffset(1, base)) return 'Tomorrow'
  return new Date(`${value}T12:00:00`).toLocaleDateString('en', { month: 'short', day: '2-digit' })
}

export function shiftCalendarDate(value, view, amount) {
  const date = new Date(`${value}T12:00:00`)
  if (!Number.isFinite(date.getTime())) throw new Error('A valid calendar date is required')
  if (view === 'Month') { date.setDate(1); date.setMonth(date.getMonth() + amount) }
  else date.setDate(date.getDate() + amount * (view === 'Week' ? 7 : 1))
  return dateOffset(0, date)
}

export function normalizeTasks(tasks, base = new Date()) {
  const normalized = tasks.map(task => {
    const dueDate = isCalendarDate(task.dueDate) ? task.dueDate : task.dueDate ? '' : (task.due === 'Today' ? dateOffset(0, base) : task.due === 'Tomorrow' ? dateOffset(1, base) : task.due === 'No deadline' ? '' : dateOffset(4, base))
    const status = task.status || (task.done ? 'Done' : 'Todo')
    return {
      ...task, dueDate, due: dueDateLabel(dueDate, base), category: normalizeTaskCategory(task.category), tags: normalizeTaskTags(task.tags), assignee: typeof task.assignee === 'string' ? task.assignee.trim().slice(0, 60) : '', recurrence: ['Daily', 'Weekly', 'Monthly', 'Custom'].includes(task.recurrence) ? task.recurrence : 'Never', recurrenceRule: normalizeRecurrenceRule(task.recurrenceRule), recurrenceIndex: clampGoal(task.recurrenceIndex, 1, 1, 1000), status, done: status === 'Done',
      subtasks: normalizeSubtasks(task.subtasks), estimatedMinutes: clampGoal(task.estimatedMinutes, 0, 0, 100000), actualMinutes: clampGoal(task.actualMinutes, 0, 0, 100000), notes: typeof task.notes === 'string' ? task.notes.slice(0, 5000) : '',
      links: normalizeTaskLinks(task.links), dependencies: Array.isArray(task.dependencies) ? [...new Set(task.dependencies.filter(id => String(id) !== String(task.id) && (typeof id === 'string' || Number.isFinite(id))))] : [],
      parentTaskId: task.parentTaskId === task.id ? '' : (typeof task.parentTaskId === 'string' || Number.isFinite(task.parentTaskId) ? task.parentTaskId : ''),
      completedAt: isCalendarDate(task.completedAt) ? task.completedAt : undefined,
      archivedAt: isCalendarDate(task.archivedAt) ? task.archivedAt : '',
      comments: Array.isArray(task.comments) ? task.comments.filter(item => item && typeof item.text === 'string').slice(-50).map(item => ({ id: item.id ?? Date.now(), text: item.text.slice(0, 1000), date: typeof item.date === 'string' ? item.date : '' })) : [],
      attachments: Array.isArray(task.attachments) ? task.attachments.filter(file => file && typeof file.name === 'string' && typeof file.data === 'string' && /^data:[^;,]+;base64,[a-z\d+/]+=*$/i.test(file.data) && file.data.length <= 430000).slice(0, 10).map(file => ({ name: file.name.slice(0, 120), type: typeof file.type === 'string' ? file.type.slice(0, 120) : '', size: Number.isFinite(file.size) ? file.size : 0, data: file.data })) : [],
    }
  })
  return normalizeTaskParents(normalized)
}

export function normalizeProjectStatuses(value) {
  if (value == null || (Array.isArray(value) && !value.length) || value === '') return ['Todo', 'In progress', 'Done']
  const labels = Array.isArray(value) ? value : String(value || '').split('\n')
  const middle = [...new Set(labels.map(label => String(label).trim().slice(0, 24)).filter(label => label && !['Todo', 'Done'].includes(label)))]
  return ['Todo', ...middle.slice(0, 4), 'Done']
}

export function reconcileProjectTaskStatuses(tasks, currentProjectName, nextProjectName, statuses) {
  const allowed = normalizeProjectStatuses(statuses)
  const fallback = allowed[1] || allowed[0]
  return tasks.map(task => {
    if (task.project !== currentProjectName) return task
    const status = allowed.includes(task.status) ? task.status : fallback
    return { ...task, project: nextProjectName, status, done: status === 'Done' }
  })
}

export function taskTimeReport(tasks) {
  const tracked = tasks.filter(task => task.estimatedMinutes > 0 || task.actualMinutes > 0)
  const estimatedMinutes = tracked.reduce((sum, task) => sum + (Number(task.estimatedMinutes) || 0), 0)
  const actualMinutes = tracked.reduce((sum, task) => sum + (Number(task.actualMinutes) || 0), 0)
  const accuracyPercent = estimatedMinutes && actualMinutes ? Math.round(Math.min(estimatedMinutes, actualMinutes) / Math.max(estimatedMinutes, actualMinutes) * 100) : null
  return { trackedTasks: tracked.length, estimatedMinutes, actualMinutes, varianceMinutes: actualMinutes - estimatedMinutes, accuracyPercent }
}

export function taskTimeInputError(value, label) {
  const minutes = value === '' ? 0 : Number(value)
  return Number.isInteger(minutes) && minutes >= 0 && minutes <= 100000 ? '' : `${label} must be a whole number between 0 and 100,000.`
}

export function recordWorkspaceActivity(workspace, kind, title, date = dateOffset(0), id = Date.now(), details = {}) {
  const history = Array.isArray(workspace.activity) ? workspace.activity : []
  const uniqueId = id === Date.now() ? Math.max(Date.now(), ...history.map(item => Number(item.id) + 1).filter(Number.isFinite)) : id
  const entry = {
    id: uniqueId, kind: String(kind).slice(0, 32), title: String(title).trim().slice(0, 160), date, timestamp: new Date().toISOString(),
    ...(details.entityType === 'task' || details.entityType === 'project' ? { entityType: details.entityType } : {}),
    ...(typeof details.entityId === 'string' || Number.isFinite(details.entityId) ? { entityId: details.entityId } : {}),
    ...(typeof details.project === 'string' ? { project: details.project.slice(0, 50) } : {}),
  }
  return { ...workspace, activity: [...history, entry].slice(-100) }
}

export function normalizeMilestones(value) {
  if (!Array.isArray(value)) return []
  return value.slice(0, 8).flatMap((item, index) => {
    const title = typeof item === 'string' ? item : item?.title
    if (typeof title !== 'string' || !title.trim()) return []
    const dueDate = isCalendarDate(item?.dueDate) ? item.dueDate : ''
    return [{ id: String(item?.id || `milestone-${index}`), title: title.trim().slice(0, 100), description: typeof item?.description === 'string' ? item.description.trim().slice(0, 500) : '', dueDate, done: item?.done === true }]
  })
}

export function milestoneProgress(milestones, base = new Date()) {
  const items = normalizeMilestones(milestones)
  const completed = items.filter(item => item.done).length
  return { total: items.length, completed, percent: items.length ? Math.round(completed / items.length * 100) : 0, overdue: items.filter(item => !item.done && item.dueDate && item.dueDate < dateOffset(0, base)).length }
}

export function projectHealth(project, tasks = [], base = new Date()) {
  const scoped = tasks.filter(task => task.project === project.name && !task.archivedAt)
  const completed = scoped.filter(task => task.done).length
  const progress = scoped.length ? Math.round(completed / scoped.length * 100) : Math.min(100, Math.max(0, Number(project.progress) || 0))
  const today = dateOffset(0, base)
  const overdueTasks = scoped.filter(task => !task.done && isCalendarDate(task.dueDate) && task.dueDate < today).length
  const milestones = milestoneProgress(project.milestones, base)
  const targetOverdue = isCalendarDate(project.targetDate) && project.targetDate < today && progress < 100
  const health = scoped.length > 0 && completed === scoped.length ? 'Complete'
    : overdueTasks > 0 || milestones.overdue > 0 || targetOverdue ? 'At risk'
      : project.targetDate && project.targetDate >= today && project.targetDate <= dateOffset(7, base) && progress < 80 ? 'Watch' : 'On track'
  return { health, progress, completed, total: scoped.length, overdueTasks, overdueMilestones: milestones.overdue, targetOverdue }
}

export function projectTaskReport(project, tasks, base = new Date()) {
  const scoped = tasks.filter(task => task.project === project.name && !task.archivedAt)
  const tracked = scoped.filter(task => Number(task.estimatedMinutes) > 0 || Number(task.actualMinutes) > 0)
  const estimatedMinutes = tracked.reduce((sum, task) => sum + (Number(task.estimatedMinutes) || 0), 0)
  const actualMinutes = tracked.reduce((sum, task) => sum + (Number(task.actualMinutes) || 0), 0)
  const overdue = scoped.filter(task => !task.done && isCalendarDate(task.dueDate) && task.dueDate < dateOffset(0, base)).length
  return { totalTasks: scoped.length, completedTasks: scoped.filter(task => task.done).length, overdueTasks: overdue, trackedTasks: tracked.length, estimatedMinutes, actualMinutes, varianceMinutes: actualMinutes - estimatedMinutes }
}

export function memberWorkloadReport(tasks, today = dateOffset(0)) {
  const members = new Map()
  for (const task of tasks) {
    if (task.archivedAt) continue
    const name = task.assignee?.trim() || 'Unassigned'
    const report = members.get(name) || { name, assigned: 0, completed: 0, overdue: 0 }
    report.assigned += 1
    if (task.done) report.completed += 1
    else if (isCalendarDate(task.dueDate) && task.dueDate < today) report.overdue += 1
    members.set(name, report)
  }
  return [...members.values()].sort((a, b) => b.assigned - a.assigned || a.name.localeCompare(b.name))
}

export function memberTaskHistory(tasks, members = []) {
  const names = normalizeWorkspaceMembers(members, tasks)
  return names.map(name => {
    const assigned = tasks.filter(task => task.assignee?.toLowerCase() === name.toLowerCase())
    const completed = assigned.filter(task => task.done || isCalendarDate(task.completedAt))
    const recentCompleted = completed.filter(task => isCalendarDate(task.completedAt)).sort((a, b) => b.completedAt.localeCompare(a.completedAt)).slice(0, 5).map(task => ({ id: task.id, title: task.title, project: task.project || 'Personal', completedAt: task.completedAt }))
    return { name, assigned: assigned.length, active: assigned.filter(task => !task.done && !task.archivedAt).length, completed: completed.length, recentCompleted }
  })
}

export function projectWorkloadReport(projects, tasks, today = dateOffset(0)) {
  return projects.filter(project => !project.archivedAt).map(project => {
    const scoped = tasks.filter(task => task.project === project.name && !task.archivedAt)
    return {
      project: project.name,
      assigned: scoped.length,
      completed: scoped.filter(task => task.done).length,
      overdue: scoped.filter(task => !task.done && isCalendarDate(task.dueDate) && task.dueDate < today).length,
      members: [...new Set(scoped.map(task => task.assignee?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    }
  }).sort((a, b) => b.assigned - a.assigned || a.project.localeCompare(b.project))
}

export function projectWorkflowReport(projects, tasks) {
  return projects.filter(project => !project.archivedAt).map(project => {
    const scoped = tasks.filter(task => task.project === project.name && !task.archivedAt)
    const stages = normalizeProjectStatuses(project.statuses).map(status => {
      const count = scoped.filter(task => task.status === status).length
      return { status, count, percent: scoped.length ? Math.round(count / scoped.length * 100) : 0 }
    })
    return { project: project.name, total: scoped.length, completed: scoped.filter(task => task.done).length, stages }
  })
}

export function taskDateRangeReport(tasks, start, end) {
  if (!isCalendarDate(start) || !isCalendarDate(end) || start > end) throw new Error('Choose a valid date range with the start on or before the end')
  const active = tasks.filter(task => !task.archivedAt)
  const dueTasks = active.filter(task => isCalendarDate(task.dueDate) && task.dueDate >= start && task.dueDate <= end)
  const completedDuringRange = active.filter(task => isCalendarDate(task.completedAt) && task.completedAt >= start && task.completedAt <= end).length
  const overdueAtEnd = active.filter(task => !task.done && isCalendarDate(task.dueDate) && task.dueDate <= end).length
  const byProject = [...new Set(dueTasks.map(task => task.project || 'Personal'))].sort((a, b) => a.localeCompare(b)).map(project => {
    const scoped = dueTasks.filter(task => (task.project || 'Personal') === project)
    return { project, due: scoped.length, completed: scoped.filter(task => task.done).length, estimatedMinutes: scoped.reduce((sum, task) => sum + (Number(task.estimatedMinutes) || 0), 0), actualMinutes: scoped.reduce((sum, task) => sum + (Number(task.actualMinutes) || 0), 0) }
  })
  return { start, end, tasksDue: dueTasks.length, completed: dueTasks.filter(task => task.done).length, completedDuringRange, overdueAtEnd, estimatedMinutes: dueTasks.reduce((sum, task) => sum + (Number(task.estimatedMinutes) || 0), 0), actualMinutes: dueTasks.reduce((sum, task) => sum + (Number(task.actualMinutes) || 0), 0), byProject }
}

export function taskDateRangeReportToCsv(report) {
  const quote = value => {
    const text = String(value ?? '')
    const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
    return `"${safeText.replaceAll('"', '""')}"`
  }
  const rows = [['From', 'Through', 'Project', 'Tasks due', 'Completed due tasks', 'Estimated minutes', 'Actual minutes']]
  const projects = report.byProject.length ? report.byProject : [{ project: '', due: 0, completed: 0, estimatedMinutes: 0, actualMinutes: 0 }]
  for (const project of projects) rows.push([report.start, report.end, project.project, project.due, project.completed, project.estimatedMinutes, project.actualMinutes])
  rows.push(['', '', 'Period totals', report.tasksDue, report.completed, report.estimatedMinutes, report.actualMinutes])
  return rows.map(row => row.map(quote).join(',')).join('\r\n')
}

export function sortProjects(projects, sort = 'name', tasks = [], base = new Date()) {
  const list = [...projects]
  const nameOrder = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  if (sort === 'progress') return list.sort((a, b) => projectHealth(b, tasks, base).progress - projectHealth(a, tasks, base).progress || nameOrder(a, b))
  if (sort === 'targetDate') return list.sort((a, b) => (a.targetDate || '9999-12-31').localeCompare(b.targetDate || '9999-12-31') || nameOrder(a, b))
  if (sort === 'tasks') return list.sort((a, b) => projectHealth(b, tasks, base).total - projectHealth(a, tasks, base).total || nameOrder(a, b))
  if (sort === 'health') { const rank = { 'At risk': 0, Watch: 1, 'On track': 2, Complete: 3 }; return list.sort((a, b) => rank[projectHealth(a, tasks, base).health] - rank[projectHealth(b, tasks, base).health] || nameOrder(a, b)) }
  return list.sort(nameOrder)
}

export function projectActivitySummary(project, tasks, activity = []) {
  const taskTitles = tasks.filter(task => task.project === project.name).map(task => task.title)
  const projectTaskIds = new Set(tasks.filter(task => task.project === project.name).map(task => String(task.id)))
  const entries = activity.filter(item => item && !item.entityType && (item.title === project.name || taskTitles.some(title => item.title === title || item.title.startsWith(title + ' ') || item.title.startsWith(title + ' moved to '))))
  const scoped = activity.filter(item => item && (item.project === project.name || item.entityType === 'project' && String(item.entityId) === project.name || item.entityType === 'task' && projectTaskIds.has(String(item.entityId))))
  const allEntries = [...new Map([...entries, ...scoped].map(item => [item.id != null ? `id:${item.id}` : `${item.timestamp || item.date}:${item.kind}:${item.title}`, item])).values()]
  const recent = allEntries.slice(-5).reverse()
  const kinds = allEntries.reduce((counts, item) => ({ ...counts, [item.kind]: (counts[item.kind] || 0) + 1 }), {})
  return { total: allEntries.length, recent, kinds }
}

const TASK_VIEW_STATUSES = ['All tasks', 'Today', 'Upcoming', 'Overdue', 'Completed', 'Recently completed']
const TASK_VIEW_PRIORITIES = ['All priorities', 'High', 'Medium', 'Low']
const TASK_VIEW_SORTS = ['manual', 'priority', 'dueDate']
const TASK_VIEW_DEADLINES = ['All deadlines', 'Has deadline', 'No deadline']
export function normalizeSavedTaskViews(value) {
  if (!Array.isArray(value)) return []
  return value.slice(-20).flatMap((item, index) => {
    const name = typeof item?.name === 'string' ? item.name.trim().slice(0, 32) : ''
    if (!name) return []
    const filters = item.filters || {}
    return [{ id: String(item.id || `task-view-${index}`), name, filters: {
      status: TASK_VIEW_STATUSES.includes(filters.status) ? filters.status : 'All tasks',
      priority: TASK_VIEW_PRIORITIES.includes(filters.priority) ? filters.priority : 'All priorities',
      category: typeof filters.category === 'string' ? filters.category.slice(0, 32) : 'All categories',
      tag: typeof filters.tag === 'string' ? filters.tag.slice(0, 24) : 'All tags',
      project: typeof filters.project === 'string' ? filters.project.slice(0, 50) : 'All projects',
      assignee: typeof filters.assignee === 'string' ? filters.assignee.slice(0, 60) : 'All assignees',
      deadline: TASK_VIEW_DEADLINES.includes(filters.deadline) ? filters.deadline : 'All deadlines',
      hierarchy: ['All relationships', 'Parent tasks', 'Subtasks', 'Standalone'].includes(filters.hierarchy) ? filters.hierarchy : 'All relationships',
      dependency: ['All dependencies', 'Blocked', 'Unblocked'].includes(filters.dependency) ? filters.dependency : 'All dependencies',
      sort: TASK_VIEW_SORTS.includes(filters.sort) ? filters.sort : 'manual', archived: filters.archived === true,
    } }]
  })
}

export function saveTaskView(views, name, filters, id = `task-view-${Date.now()}`) {
  const clean = String(name || '').trim().slice(0, 32)
  if (!clean) throw new Error('Saved view name is required')
  const current = normalizeSavedTaskViews(views)
  if (current.some(view => view.name.toLowerCase() === clean.toLowerCase())) throw new Error('A saved view with that name already exists')
  if (current.length >= 20) throw new Error('You can save up to 20 task views')
  return [...current, ...normalizeSavedTaskViews([{ id, name: clean, filters }])]
}

export function deleteTaskView(views, id) {
  return normalizeSavedTaskViews(views).filter(view => view.id !== String(id))
}

export function startTaskTimer(timer, taskId, now = Date.now()) {
  if (!taskId) throw new Error('Choose a task before starting a timer')
  if (timer?.status === 'running' && String(timer.taskId) !== String(taskId)) throw new Error('Stop the current task timer before starting another')
  return { taskId, elapsedSeconds: timer?.taskId === taskId ? timer.elapsedSeconds || 0 : 0, startedAt: now, status: 'running' }
}

export function pauseTaskTimer(timer, now = Date.now()) {
  if (!timer || timer.status !== 'running') return timer
  return { ...timer, elapsedSeconds: (timer.elapsedSeconds || 0) + Math.max(0, Math.floor((now - timer.startedAt) / 1000)), startedAt: null, status: 'paused' }
}

export function recoverTaskTimer(timer, now = Date.now()) {
  if (!timer || !['running', 'paused'].includes(timer.status) || !timer.taskId) return null
  const elapsedSeconds = (Number(timer.elapsedSeconds) || 0) + (timer.status === 'running' && Number.isFinite(timer.startedAt) ? Math.max(0, Math.floor((now - timer.startedAt) / 1000)) : 0)
  return { taskId: timer.taskId, elapsedSeconds, startedAt: null, status: 'paused', interrupted: timer.status === 'running' }
}

export function stopTaskTimer(timer, tasks, now = Date.now()) {
  const recovered = recoverTaskTimer(timer, now)
  if (!recovered) return { timer: null, tasks, loggedMinutes: 0 }
  const loggedMinutes = Math.floor(recovered.elapsedSeconds / 60)
  return { timer: null, loggedMinutes, tasks: tasks.map(task => String(task.id) === String(recovered.taskId) ? { ...task, actualMinutes: (Number(task.actualMinutes) || 0) + loggedMinutes } : task) }
}

export function renameWorkspace(store, id, name) {
  const clean = String(name || '').trim().slice(0, 50)
  if (!clean) throw new Error('Workspace name is required')
  return { ...store, workspaces: store.workspaces.map(item => item.id === id ? { ...item, name: clean } : item) }
}

export function deleteWorkspace(store, id) {
  if (store.workspaces.length <= 1) throw new Error('Keep at least one workspace')
  const workspaces = store.workspaces.filter(item => item.id !== id)
  const activeWorkspaceId = store.activeWorkspaceId === id ? workspaces[0].id : store.activeWorkspaceId
  return { ...store, activeWorkspaceId, workspaces }
}

export function normalizeSubtasks(value) {
  if (!Array.isArray(value)) return []
  return value.slice(0, 50).flatMap((item, index) => {
    const text = typeof item === 'string' ? item : item?.text
    if (typeof text !== 'string' || !text.trim()) return []
    return [{ id: item?.id ?? `subtask-${index}`, text: text.trim().slice(0, 160), done: item?.done === true }]
  })
}

export function normalizeTaskLinks(value) {
  if (!Array.isArray(value)) return []
  return value.slice(0, 20).flatMap(item => {
    if (typeof item !== 'string') return []
    const url = item.trim().slice(0, 2048)
    try {
      const parsed = new URL(url)
      return ['http:', 'https:'].includes(parsed.protocol) ? [parsed.href] : []
    } catch { return [] }
  })
}

export function canCompleteTask(task, tasks) {
  const byId = new Map(tasks.map(item => [String(item.id), item]))
  const dependenciesDone = (task.dependencies || []).every(id => byId.get(String(id))?.done === true)
  const checklistDone = (task.subtasks || []).every(item => item.done)
  const childTasksDone = tasks.filter(item => !item.archivedAt && String(item.parentTaskId) === String(task.id)).every(item => item.done)
  return dependenciesDone && checklistDone && childTasksDone
}

export function taskDependencyStatus(task, tasks) {
  const blockedBy = (task.dependencies || []).flatMap(id => {
    const blocker = tasks.find(item => String(item.id) === String(id))
    return blocker && !blocker.done && !blocker.archivedAt ? [blocker] : []
  })
  const blocking = tasks.filter(item => !item.done && !item.archivedAt && (item.dependencies || []).some(id => String(id) === String(task.id)))
  return { blocked: blockedBy.length > 0, blockedBy, blocking }
}

export function wouldCreateParentCycle(tasks, taskId, parentTaskId) {
  if (parentTaskId == null || parentTaskId === '') return false
  const byId = new Map(tasks.map(task => [String(task.id), task]))
  let current = String(parentTaskId)
  const visited = new Set()
  while (current && !visited.has(current)) {
    if (current === String(taskId)) return true
    visited.add(current)
    current = String(byId.get(current)?.parentTaskId || '')
  }
  return false
}

export function normalizeTaskParents(tasks) {
  const normalized = tasks.map(task => ({ ...task, parentTaskId: task.parentTaskId ?? '' }))
  const ids = new Set(normalized.map(task => String(task.id)))
  return normalized.map(task => {
    const parentTaskId = task.parentTaskId
    if (parentTaskId === '' || !ids.has(String(parentTaskId)) || String(parentTaskId) === String(task.id) || wouldCreateParentCycle(normalized, task.id, parentTaskId)) return { ...task, parentTaskId: '' }
    return task
  })
}

export function setTaskParent(tasks, taskId, parentTaskId) {
  const child = tasks.find(task => String(task.id) === String(taskId))
  if (!child) throw new Error('Task no longer exists')
  if (parentTaskId == null || parentTaskId === '') return tasks.map(task => String(task.id) === String(taskId) ? { ...task, parentTaskId: '' } : task)
  if (!tasks.some(task => String(task.id) === String(parentTaskId))) throw new Error('Choose a parent task that exists in this workspace')
  if (wouldCreateParentCycle(tasks, taskId, parentTaskId)) throw new Error('A task cannot become its own parent or ancestor')
  return tasks.map(task => String(task.id) === String(taskId) ? { ...task, parentTaskId } : task)
}

export function subtaskProgress(tasks, parentTaskId) {
  const children = tasks.filter(task => String(task.parentTaskId) === String(parentTaskId))
  const completed = children.filter(task => task.done).length
  return { completed, total: children.length, percent: children.length ? Math.round(completed / children.length * 100) : 0 }
}

export function wouldCreateDependencyCycle(tasks, taskId, dependencyId) {
  const byId = new Map(tasks.map(task => [String(task.id), task]))
  const pending = [String(dependencyId)]
  const visited = new Set()
  while (pending.length) {
    const id = pending.pop()
    if (id === String(taskId)) return true
    if (visited.has(id)) continue
    visited.add(id)
    pending.push(...(byId.get(id)?.dependencies || []).map(String))
  }
  return false
}

export function archiveTask(tasks, taskId, date = dateOffset(0)) {
  return tasks.map(task => {
    if (String(task.id) === String(taskId)) return { ...task, archivedAt: date }
    if (String(task.parentTaskId) === String(taskId)) return { ...task, parentTaskId: '' }
    return task
  })
}

export function restoreTask(tasks, taskId) {
  return tasks.map(task => task.id === taskId ? { ...task, archivedAt: '' } : task)
}

export function deleteTasks(tasks, taskIds) {
  const removed = new Set(taskIds.map(String))
  return tasks.filter(task => !removed.has(String(task.id))).map(task => ({ ...task, parentTaskId: removed.has(String(task.parentTaskId)) ? '' : (task.parentTaskId ?? ''), dependencies: (task.dependencies || []).filter(id => !removed.has(String(id))) }))
}

export function saveTaskRecord(tasks, task, editingId = null, idFactory = Date.now) {
  const title = typeof task?.title === 'string' ? task.title.trim() : ''
  if (!title) throw new Error('Task title is required')
  if (taskDeadlineInputError(task?.dueDate ?? '')) throw new Error('Task due date must be a valid calendar date')
  if (editingId !== null && editingId !== undefined) {
    const index = tasks.findIndex(item => String(item.id) === String(editingId))
    if (index < 0) throw new Error('Task no longer exists')
    return tasks.map((item, row) => row === index ? { ...item, ...task, title, category: normalizeTaskCategory(task.category), id: item.id } : item)
  }
  const id = idFactory()
  if (tasks.some(item => String(item.id) === String(id))) throw new Error('Task identifier already exists')
  return [{ ...task, id, title, category: normalizeTaskCategory(task.category), done: false, status: task.status || 'Todo' }, ...tasks]
}

export function duplicateTask(tasks, taskId, idFactory = Date.now) {
  const task = tasks.find(item => String(item.id) === String(taskId))
  if (!task) return tasks
  const baseId = idFactory()
  let id = baseId
  let suffix = 1
  while (tasks.some(item => String(item.id) === String(id))) id = `${baseId}-copy-${suffix++}`
  return [{ ...task, id, title: `${task.title} (copy)`, done: false, status: 'Todo', completedAt: undefined, archivedAt: '', repeatGroupId: undefined, dependencies: [], subtasks: normalizeSubtasks(task.subtasks).map(item => ({ ...item, id: `${item.id}-copy`, done: false })), comments: [], attachments: [] }, ...tasks]
}

export function duplicateProject(projects, projectName, name) {
  const source = projects.find(project => project.name === projectName)
  const cleanName = String(name || '').trim()
  if (!source || !cleanName || projects.some(project => project.name.toLowerCase() === cleanName.toLowerCase())) return projects
  return [...projects, { ...source, name: cleanName, initials: cleanName.slice(0, 2).toUpperCase(), progress: 0, tasks: '0 / 0', archivedAt: '' }]
}

export function saveProjectRecord(projects, fields, editingName = null, color = 'violet') {
  const name = typeof fields?.name === 'string' ? fields.name.trim().slice(0, 50) : ''
  if (!name) throw new Error('Project name is required')
  if (projectTargetDateInputError(fields.targetDate ?? '')) throw new Error('Project target date must be a valid calendar date')
  if (projects.some(item => item.name.toLowerCase() === name.toLowerCase() && item.name !== editingName)) throw new Error('A project with that name already exists')
  const existing = editingName ? projects.find(item => item.name === editingName) : null
  if (editingName && !existing) throw new Error('Project no longer exists')
  const project = {
    ...existing,
    name,
    tag: String(fields.tag || '').trim().slice(0, 32) || 'PROJECT',
    initials: name.slice(0, 2).toUpperCase(),
    targetDate: typeof fields.targetDate === 'string' ? fields.targetDate : '',
    milestones: normalizeMilestones(fields.milestones),
    statuses: normalizeProjectStatuses(fields.statuses),
    ...(existing ? {} : { color, progress: 0, tasks: '0 / 0', archivedAt: '' }),
  }
  return existing ? projects.map(item => item.name === editingName ? project : item) : [...projects, project]
}

export function monthlyComparison(tasks, focusSessions, base = new Date()) {
  const monthStart = new Date(base.getFullYear(), base.getMonth(), 1)
  const previousStart = new Date(base.getFullYear(), base.getMonth() - 1, 1)
  const sumFor = (items, dateKey, valueKey = null) => items.reduce((sum, item) => {
    const date = new Date(`${item[dateKey]}T12:00:00`)
    return date >= previousStart && date < new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1)
      ? sum + ((date >= monthStart) ? (valueKey ? Number(item[valueKey]) || 0 : 1) : 0) : sum
  }, 0)
  const previousTasks = tasks.filter(task => task.completedAt && new Date(`${task.completedAt}T12:00:00`) >= previousStart && new Date(`${task.completedAt}T12:00:00`) < monthStart).length
  const nextMonthStart = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1)
  const currentTasks = tasks.filter(task => task.completedAt && new Date(`${task.completedAt}T12:00:00`) >= monthStart && new Date(`${task.completedAt}T12:00:00`) < nextMonthStart).length
  const previousFocus = focusSessions.filter(session => { const date = new Date(`${session.date}T12:00:00`); return date >= previousStart && date < monthStart }).reduce((sum, session) => sum + (Number(session.minutes) || 0), 0)
  const currentFocus = sumFor(focusSessions, 'date', 'minutes')
  return { current: { tasks: currentTasks, focusMinutes: currentFocus }, previous: { tasks: previousTasks, focusMinutes: previousFocus } }
}

export function tasksToCsv(tasks) {
  const quote = value => {
    const text = String(value ?? '')
    const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
    return `"${safeText.replaceAll('"', '""')}"`
  }
  const byId = new Map(tasks.map(task => [String(task.id), task]))
  const rows = [['Title', 'Project', 'Assignee', 'Status', 'Priority', 'Category', 'Tags', 'Estimated minutes', 'Actual minutes', 'Checklist', 'Parent task', 'Dependencies', 'Recurrence', 'Repeat index', 'Notes', 'Links', 'Comments', 'Due date', 'Completed date', 'Archived'], ...tasks.map(task => {
    const rule = normalizeRecurrenceRule(task.recurrenceRule)
    const recurrence = task.recurrence === 'Custom' ? `Custom: every ${rule.interval} ${rule.frequency.toLowerCase()}${rule.frequency === 'Weekly' && rule.weekdays.length ? ` on ${rule.weekdays.map(day => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day]).join('/')}` : ''}` : (task.recurrence || 'Never')
    const parent = byId.get(String(task.parentTaskId))
    const dependencies = (task.dependencies || []).map(id => byId.get(String(id))?.title || String(id)).join('; ')
    return [task.title, task.project, task.assignee, task.status, task.priority, task.category, (task.tags || []).join(', '), task.estimatedMinutes, task.actualMinutes, (task.subtasks || []).map(item => `${item.done ? '[x]' : '[ ]'} ${item.text}`).join('; '), parent?.title || '', dependencies, recurrence, task.recurrenceIndex || 1, task.notes, (task.links || []).join('; '), (task.comments || []).map(item => item.text).join('; '), task.dueDate, task.completedAt, task.archivedAt ? 'Yes' : 'No']
  })]
  return rows.map(row => row.map(quote).join(',')).join('\r\n')
}

export function projectsToCsv(projects, tasks) {
  const quote = value => {
    const text = String(value ?? '')
    const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
    return `"${safeText.replaceAll('"', '""')}"`
  }
  const rows = [['Project', 'Tag', 'Target date', 'Health', 'Progress percent', 'Tasks', 'Completed tasks', 'Overdue tasks', 'Milestones', 'Completed milestones'], ...projects.map(project => {
    const report = projectTaskReport(project, tasks)
    const health = projectHealth(project, tasks)
    const milestones = milestoneProgress(project.milestones)
    return [project.name, project.tag, project.targetDate, health.health, health.progress, report.totalTasks, report.completedTasks, report.overdueTasks, milestones.total, milestones.completed]
  })]
  return rows.map(row => row.map(quote).join(',')).join('\r\n')
}

function activityMetadata(item) {
  return {
    ...(item.entityType === 'task' || item.entityType === 'project' ? { entityType: item.entityType } : {}),
    ...(typeof item.entityId === 'string' || Number.isFinite(item.entityId) ? { entityId: item.entityId } : {}),
    ...(typeof item.project === 'string' ? { project: item.project.slice(0, 50) } : {}),
  }
}

export function restoreWorkspaceData(data) {
  if (!data || !Array.isArray(data.tasks) || !Array.isArray(data.projects)) throw new Error('Backup must include tasks and projects')
  if (data.tasks.some(task => !task || typeof task.title !== 'string' || !task.title.trim())) throw new Error('Backup contains an invalid task')
  if (data.projects.some(project => !project || typeof project.name !== 'string' || !project.name.trim())) throw new Error('Backup contains an invalid project')
  const tasks = normalizeTasks(data.tasks)
  const taskIds = new Set(tasks.map(task => String(task.id)))
  for (const task of tasks) task.dependencies = task.dependencies.filter(id => taskIds.has(String(id)))
  return {
    tasks,
    members: normalizeWorkspaceMembers(data.members, tasks),
    projects: data.projects.map(project => ({ ...project, name: project.name.trim().slice(0, 50), tag: typeof project.tag === 'string' ? project.tag.trim().slice(0, 32) : 'PROJECT', targetDate: isCalendarDate(project.targetDate) ? project.targetDate : '', milestones: normalizeMilestones(project.milestones), archivedAt: isCalendarDate(project.archivedAt) ? project.archivedAt : '' })),
    activity: Array.isArray(data.activity) ? data.activity.filter(item => item && typeof item.title === 'string' && typeof item.kind === 'string' && isCalendarDate(item.date)).slice(-100).map(item => ({ id: item.id ?? Date.now(), kind: item.kind.slice(0, 32), title: item.title.slice(0, 160), date: item.date, ...activityMetadata(item), timestamp: typeof item.timestamp === 'string' && Number.isFinite(Date.parse(item.timestamp)) ? item.timestamp : `${item.date}T12:00:00.000Z` })) : [],
    focusSessions: Array.isArray(data.focusSessions) ? data.focusSessions.filter(session => session && Number.isFinite(session.minutes) && session.minutes > 0 && isCalendarDate(session.date)) : [],
    focusMinutes: clampGoal(data.focusMinutes, 25, 5, 120),
    theme: data.theme === 'dark' ? 'dark' : 'light',
    goals: { tasks: clampGoal(data.goals?.tasks, 3, 1, 20), focusMinutes: clampGoal(data.goals?.focusMinutes, 60, 15, 480) },
    notifications: normalizeNotificationPreferences(data.notifications),
    notificationHistory: mergeNotificationHistory([], Array.isArray(data.notificationHistory) ? data.notificationHistory : []),
    dashboard: {
      compact: data.dashboard?.compact === true,
      order: normalizeDashboardOrder(data.dashboard?.order),
      widgets: {
        stats: data.dashboard?.widgets?.stats !== false,
        goals: data.dashboard?.widgets?.goals !== false,
        activity: data.dashboard?.widgets?.activity !== false,
        focus: data.dashboard?.widgets?.focus !== false,
        projects: data.dashboard?.widgets?.projects !== false,
      },
    },
    savedTaskViews: normalizeSavedTaskViews(data.savedTaskViews),
    taskTemplates: normalizeTaskTemplates(data.taskTemplates),
    activeTaskTimer: recoverTaskTimer(data.activeTaskTimer),
  }
}

const DEFAULT_DASHBOARD_ORDER = ['stats', 'goals', 'activity', 'focus', 'projects']
export function normalizeDashboardOrder(value) {
  return [...new Set([...(Array.isArray(value) ? value : []), ...DEFAULT_DASHBOARD_ORDER])].filter(key => DEFAULT_DASHBOARD_ORDER.includes(key))
}

export function moveDashboardWidget(order, from, to) {
  const next = normalizeDashboardOrder(order)
  const source = next.indexOf(from)
  const target = next.indexOf(to)
  if (source < 0 || target < 0 || source === target) return next
  next.splice(target, 0, next.splice(source, 1)[0])
  return next
}

export function mergeWorkspaceData(current, incoming) {
  const imported = restoreWorkspaceData(incoming)
  const existing = restoreWorkspaceData({ ...current, tasks: current.tasks || [], projects: current.projects || [] })
  const taskIds = new Set(existing.tasks.map(task => String(task.id)))
  let remapped = 0
  let nextId = Date.now()
  const projects = [...existing.projects]
  const projectNames = new Set(projects.map(project => project.name.toLowerCase()))
  const projectMap = new Map()
  for (const project of imported.projects) {
    let name = project.name
    if (projectNames.has(name.toLowerCase())) {
      let suffix = 2
      while (projectNames.has(`${name} (imported ${suffix})`.toLowerCase())) suffix += 1
      const renamed = `${name} (imported ${suffix})`
      projectMap.set(name, renamed)
      name = renamed
    }
    projectNames.add(name.toLowerCase())
    projects.push({ ...project, name })
  }
  const tasks = [...existing.tasks]
  const importedTaskIds = new Set(imported.tasks.map(task => String(task.id)))
  const importedTaskIdMap = new Map()
  const pendingImportedTasks = []
  for (const task of imported.tasks) {
    let id = task.id
    while (taskIds.has(String(id))) { id = `import-${nextId++}`; remapped += 1 }
    taskIds.add(String(id))
    if (!importedTaskIdMap.has(String(task.id))) importedTaskIdMap.set(String(task.id), id)
    pendingImportedTasks.push({ ...task, id, project: projectMap.get(task.project) || task.project })
  }
  for (const task of pendingImportedTasks) {
    const parentId = importedTaskIdMap.get(String(task.parentTaskId))
    tasks.push({
      ...task,
      parentTaskId: task.parentTaskId && importedTaskIds.has(String(task.parentTaskId)) ? (parentId ?? '') : task.parentTaskId,
      dependencies: (task.dependencies || []).map(id => importedTaskIds.has(String(id)) ? importedTaskIdMap.get(String(id)) : id).filter(id => id !== undefined),
    })
  }
  const activityKey = item => `${item.id ?? ''}:${item.timestamp || item.date}:${item.kind}:${item.title}`
  const activityIds = new Set(existing.activity.map(activityKey))
  const newActivity = imported.activity.filter(item => { const key = activityKey(item); if (activityIds.has(key)) return false; activityIds.add(key); return true })
  const activity = [...existing.activity, ...newActivity].slice(-100)
  const sessionKey = session => session.id != null ? `id:${session.id}` : `${session.date}:${session.minutes}`
  const sessionIds = new Set(existing.focusSessions.map(sessionKey))
  const newSessions = imported.focusSessions.filter(session => { const key = sessionKey(session); if (sessionIds.has(key)) return false; sessionIds.add(key); return true })
  const focusSessions = [...existing.focusSessions, ...newSessions].slice(-1000)
  const existingNotificationIds = new Set((existing.notificationHistory || []).map(item => item.id))
  let notificationHistoryAdded = 0
  for (const item of imported.notificationHistory || []) {
    if (!item || typeof item.id !== 'string' || typeof item.taskTitle !== 'string' || !isCalendarDate(item.dueDate) || existingNotificationIds.has(item.id)) continue
    existingNotificationIds.add(item.id)
    notificationHistoryAdded += 1
  }
  const notificationHistory = mergeNotificationHistory(existing.notificationHistory || [], imported.notificationHistory || [])
  return { data: { ...existing, tasks, projects, activity, focusSessions, notificationHistory }, summary: { tasksAdded: imported.tasks.length, projectsAdded: imported.projects.length, taskIdsRemapped: remapped, duplicateProjectsRenamed: projectMap.size, activityAdded: newActivity.length, activitySkipped: imported.activity.length - newActivity.length, focusSessionsAdded: newSessions.length, focusSessionsSkipped: imported.focusSessions.length - newSessions.length, notificationHistoryAdded } }
}

function clampGoal(value, fallback, min, max) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.round(number))) : fallback
}

export function dailyGoalProgress(tasks, focusSessions, goals = { tasks: 3, focusMinutes: 60 }, base = new Date()) {
  const today = dateOffset(0, base)
  return {
    completedTasks: tasks.filter(task => task.completedAt === today).length,
    focusMinutes: focusSessions.filter(session => session.date === today).reduce((total, session) => total + session.minutes, 0),
    taskGoal: clampGoal(goals.tasks, 3, 1, 20),
    focusGoal: clampGoal(goals.focusMinutes, 60, 15, 480),
  }
}

export function normalizeTaskTags(value) {
  const tags = Array.isArray(value) ? value : String(value || '').split(',')
  return [...new Set(tags.map(tag => String(tag).trim().replace(/^#/, '').slice(0, 24)).filter(Boolean))].slice(0, 6)
}

export function normalizeTaskCategory(value) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 32) : 'General'
}

export function normalizeWorkspaceMembers(value, tasks = []) {
  const names = [...(Array.isArray(value) ? value : []), ...tasks.map(task => task?.assignee)]
  const unique = new Map()
  for (const name of names) {
    if (typeof name !== 'string') continue
    const clean = name.trim().slice(0, 60)
    if (clean && !unique.has(clean.toLowerCase()) && unique.size < 50) unique.set(clean.toLowerCase(), clean)
  }
  return [...unique.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

export function addWorkspaceMember(members, name) {
  const clean = String(name || '').trim().slice(0, 60)
  const current = normalizeWorkspaceMembers(members)
  if (!clean) throw new Error('Member name is required')
  if (current.some(member => member.toLowerCase() === clean.toLowerCase())) throw new Error('This workspace member already exists')
  if (current.length >= 50) throw new Error('A workspace can have up to 50 members')
  return normalizeWorkspaceMembers([...current, clean])
}

export function validateTaskAssignee(value, members) {
  const clean = typeof value === 'string' ? value.trim() : ''
  if (!clean) return ''
  const assigned = normalizeWorkspaceMembers(members).find(member => member.toLowerCase() === clean.toLowerCase())
  if (!assigned) throw new Error('Choose an assignee from this workspace')
  return assigned
}

export function removeWorkspaceMember(workspace, name) {
  const key = String(name || '').toLowerCase()
  return {
    ...workspace,
    members: normalizeWorkspaceMembers(workspace.members).filter(member => member.toLowerCase() !== key),
    tasks: workspace.tasks.map(task => task.assignee?.toLowerCase() === key ? { ...task, assignee: '' } : task),
  }
}

export function normalizeTaskTemplates(value) {
  if (!Array.isArray(value)) return []
  return value.filter(item => item && typeof item.name === 'string' && item.name.trim()).slice(0, 20).map(item => ({
    id: typeof item.id === 'string' || Number.isFinite(item.id) ? item.id : `task-template-${Date.now()}`,
    name: item.name.trim().slice(0, 48),
    priority: ['Low', 'Medium', 'High'].includes(item.priority) ? item.priority : 'Medium',
    category: normalizeTaskCategory(item.category),
    tags: normalizeTaskTags(item.tags),
    recurrence: ['Daily', 'Weekly', 'Monthly', 'Custom'].includes(item.recurrence) ? item.recurrence : 'Never',
    recurrenceRule: normalizeRecurrenceRule(item.recurrenceRule),
    estimatedMinutes: clampGoal(item.estimatedMinutes, 0, 0, 100000),
    subtasks: normalizeSubtasks(item.subtasks).map(step => ({ ...step, done: false })),
    notes: typeof item.notes === 'string' ? item.notes.slice(0, 5000) : '',
  }))
}

export function saveTaskTemplate(templates, name, fields, idFactory = Date.now) {
  const cleanName = String(name || '').trim().slice(0, 48)
  const current = normalizeTaskTemplates(templates)
  if (!cleanName) throw new Error('Template name is required')
  if (current.some(item => item.name.toLowerCase() === cleanName.toLowerCase())) throw new Error('A task template with that name already exists')
  if (current.length >= 20) throw new Error('You can save up to 20 task templates')
  const template = normalizeTaskTemplates([{ ...fields, id: `task-template-${idFactory()}`, name: cleanName }])[0]
  return [...current, template]
}

export function deleteTaskTemplate(templates, id) {
  return normalizeTaskTemplates(templates).filter(item => String(item.id) !== String(id))
}

export function taskMatchesSearch(task, query) {
  const search = String(query || '').trim().toLocaleLowerCase()
  if (!search) return true
  const searchable = [task.title, task.project, task.assignee, task.priority, task.category, task.dueDate, ...(task.tags || []), task.notes, ...(task.links || []), ...(task.subtasks || []).map(item => item.text), ...(task.comments || []).map(item => item.text)].filter(value => typeof value === 'string').join(' ').toLocaleLowerCase()
  return searchable.includes(search)
}

export function normalizeRecurrenceRule(value) {
  const rule = value && typeof value === 'object' ? value : {}
  const frequency = ['Daily', 'Weekly', 'Monthly'].includes(rule.frequency) ? rule.frequency : 'Weekly'
  const interval = clampGoal(rule.interval, 1, 1, 365)
  const weekdays = [...new Set((Array.isArray(rule.weekdays) ? rule.weekdays : []).filter(day => Number.isInteger(day) && day >= 0 && day <= 6))].sort((a, b) => a - b)
  return { frequency, interval, weekdays, endDate: isCalendarDate(rule.endDate) ? rule.endDate : '', maxOccurrences: clampGoal(rule.maxOccurrences, 0, 0, 1000) }
}

export function nextRecurringDate(value, recurrence, base = new Date(), recurrenceRule = {}) {
  if (!['Daily', 'Weekly', 'Monthly', 'Custom'].includes(recurrence)) return value || ''
  const rule = normalizeRecurrenceRule(recurrenceRule)
  const frequency = recurrence === 'Custom' ? rule.frequency : recurrence
  const interval = recurrence === 'Custom' ? rule.interval : 1
  const sourceDate = isCalendarDate(value) ? value : dateOffset(0, base)
  const date = new Date(`${sourceDate}T12:00:00`)
  const day = date.getDate()
  if (frequency === 'Daily') date.setDate(day + interval)
  if (frequency === 'Weekly' && recurrence === 'Custom' && rule.weekdays.length) {
    const start = new Date(date)
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
    let offset = 1
    for (; offset <= interval * 7 + 7; offset += 1) {
      const candidate = new Date(date)
      candidate.setDate(day + offset)
      const candidateWeek = new Date(candidate)
      candidateWeek.setDate(candidateWeek.getDate() - ((candidateWeek.getDay() + 6) % 7))
      const weekDistance = Math.round((Date.UTC(candidateWeek.getFullYear(), candidateWeek.getMonth(), candidateWeek.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 604800000)
      if (rule.weekdays.includes(candidate.getDay()) && weekDistance % interval === 0) { date.setTime(candidate.getTime()); break }
    }
  } else if (frequency === 'Weekly') date.setDate(day + interval * 7)
  if (frequency === 'Monthly') {
    date.setDate(1)
    date.setMonth(date.getMonth() + interval)
    date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()))
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function nextRecurringOccurrence(task, base = new Date()) {
  if (!task || !['Daily', 'Weekly', 'Monthly', 'Custom'].includes(task.recurrence)) return null
  const rule = normalizeRecurrenceRule(task.recurrenceRule)
  const today = dateOffset(0, base)
  let dueDate = nextRecurringDate(task.dueDate, task.recurrence, base, rule)
  let recurrenceIndex = clampGoal(task.recurrenceIndex, 1, 1, 1000) + 1
  let skipped = 0
  while (dueDate && dueDate <= today && skipped < 1000) {
    if (rule.maxOccurrences && recurrenceIndex >= rule.maxOccurrences) return null
    if (rule.endDate && dueDate >= rule.endDate) return null
    dueDate = nextRecurringDate(dueDate, task.recurrence, base, rule)
    recurrenceIndex += 1
    skipped += 1
  }
  if (!dueDate || skipped === 1000 || (rule.maxOccurrences && recurrenceIndex > rule.maxOccurrences) || (rule.endDate && dueDate > rule.endDate)) return null
  return { dueDate, recurrenceIndex, skipped }
}

export function toggleTaskCompletion(tasks, taskId, { base = new Date(), idFactory = Date.now } = {}) {
  const selected = tasks.find(task => task.id === taskId)
  if (!selected) return tasks
  if (selected.done) {
    const group = selected.repeatGroupId
    return tasks.filter(task => !(group && task.id !== taskId && task.repeatGroupId === group && !task.done))
      .map(task => task.id === taskId ? { ...task, status: 'Todo', done: false, completedAt: undefined } : task)
  }
  const group = selected.repeatGroupId || selected.id
  const completed = { ...selected, repeatGroupId: selected.recurrence !== 'Never' ? group : selected.repeatGroupId, status: 'Done', done: true, completedAt: dateOffset(0, base) }
  if (selected.recurrence === 'Never') return tasks.map(task => task.id === taskId ? completed : task)
  const occurrence = nextRecurringOccurrence(selected, base)
  if (!occurrence) return tasks.map(task => task.id === taskId ? completed : task)
  const existingOccurrence = tasks.some(task => String(task.id) !== String(selected.id) && String(task.repeatGroupId) === String(group) && !task.done && task.dueDate === occurrence.dueDate)
  if (existingOccurrence) return tasks.map(task => task.id === taskId ? completed : task)
  const idBase = `${group}-${idFactory()}`
  let id = idBase
  let suffix = 1
  while (tasks.some(task => String(task.id) === String(id))) id = `${idBase}-repeat-${suffix++}`
  const next = { ...selected, id, repeatGroupId: group, dueDate: occurrence.dueDate, due: dueDateLabel(occurrence.dueDate, base), status: 'Todo', done: false, completedAt: undefined, subtasks: normalizeSubtasks(selected.subtasks).map(item => ({ ...item, done: false })), comments: [], recurrenceIndex: occurrence.recurrenceIndex }
  return [...tasks.map(task => task.id === taskId ? completed : task), next]
}

export function moveTaskStatus(tasks, taskId, status, options = {}) {
  const statuses = options.statuses || ['Todo', 'In progress', 'Done']
  if (!statuses.includes(status)) return tasks
  const selected = tasks.find(task => task.id === taskId)
  if (!selected || selected.status === status) return tasks
  if (status === 'Done' && !selected.done) return toggleTaskCompletion(tasks, taskId, options)
  if (status !== 'Done' && selected.done) {
    return toggleTaskCompletion(tasks, taskId, options).map(task => task.id === taskId ? { ...task, status, done: false } : task)
  }
  return tasks.map(task => task.id === taskId ? { ...task, status, done: status === 'Done' } : task)
}

export function calculateStreak(tasks, base = new Date()) {
  const completedDays = new Set(tasks.filter(task => task.completedAt).map(task => task.completedAt))
  let offset = completedDays.has(dateOffset(0, base)) ? 0 : 1
  let streak = 0
  while (completedDays.has(dateOffset(-offset, base))) { streak += 1; offset += 1 }
  return streak
}

export function calculateFocusStreak(sessions, base = new Date()) {
  const activeDays = new Set(sessions.filter(session => Number(session.minutes) > 0 && isCalendarDate(session.date)).map(session => session.date))
  let offset = activeDays.has(dateOffset(0, base)) ? 0 : 1
  let streak = 0
  while (activeDays.has(dateOffset(-offset, base))) { streak += 1; offset += 1 }
  return streak
}

export function activityReport(tasks, focusSessions, days = 7, base = new Date()) {
  const length = days === 30 ? 30 : 7
  const firstDate = dateOffset(-(length - 1), base)
  const lastDate = dateOffset(0, base)
  const taskCounts = new Map()
  const focusTotals = new Map()
  for (const task of tasks) {
    if (task.completedAt >= firstDate && task.completedAt <= lastDate) taskCounts.set(task.completedAt, (taskCounts.get(task.completedAt) || 0) + 1)
  }
  for (const session of focusSessions) {
    if (session.date >= firstDate && session.date <= lastDate) focusTotals.set(session.date, (focusTotals.get(session.date) || 0) + session.minutes)
  }
  const series = Array.from({ length }, (_, index) => {
    const date = dateOffset(index - (length - 1), base)
    return {
      date,
      day: new Date(`${date}T12:00:00`).toLocaleDateString('en', { weekday: 'short' }).toUpperCase(),
      completeCount: taskCounts.get(date) || 0,
      focusMinutes: focusTotals.get(date) || 0,
    }
  })
  return { series, totalCompleted: series.reduce((total, day) => total + day.completeCount, 0), totalFocus: series.reduce((total, day) => total + day.focusMinutes, 0) }
}

export function weeklyCompletionReport(tasks, base = new Date()) {
  const end = dateOffset(0, base)
  const start = dateOffset(-6, base)
  const completed = tasks.filter(task => isCalendarDate(task.completedAt) && task.completedAt >= start && task.completedAt <= end)
  const counts = Array.from({ length: 7 }, (_, index) => {
    const date = dateOffset(index - 6, base)
    return { date, count: completed.filter(task => task.completedAt === date).length }
  })
  const previousStart = dateOffset(-13, base)
  const previousEnd = dateOffset(-7, base)
  const previous = tasks.filter(task => isCalendarDate(task.completedAt) && task.completedAt >= previousStart && task.completedAt <= previousEnd).length
  const total = completed.length
  return { start, end, total, previous, change: total - previous, averagePerDay: Number((total / 7).toFixed(1)), days: counts }
}

export function focusTimeReport(sessions, days = 7, base = new Date()) {
  const length = days === 30 ? 30 : 7
  const currentEnd = dateOffset(0, base)
  const currentStart = dateOffset(-(length - 1), base)
  const previousEnd = dateOffset(-length, base)
  const previousStart = dateOffset(-(length * 2 - 1), base)
  const valid = sessions.filter(session => isCalendarDate(session.date) && Number.isFinite(Number(session.minutes)) && Number(session.minutes) > 0)
  const sumRange = (start, end) => valid.filter(session => session.date >= start && session.date <= end).reduce((sum, session) => sum + Number(session.minutes), 0)
  const series = Array.from({ length }, (_, index) => {
    const date = dateOffset(index - (length - 1), base)
    return { date, minutes: valid.filter(session => session.date === date).reduce((sum, session) => sum + Number(session.minutes), 0) }
  })
  const total = sumRange(currentStart, currentEnd)
  const previous = sumRange(previousStart, previousEnd)
  return { start: currentStart, end: currentEnd, total, previous, change: total - previous, activeDays: series.filter(day => day.minutes > 0).length, averagePerDay: Number((total / length).toFixed(1)), series }
}

export function filterTasks(tasks, { query = '', status = 'All tasks', priority = 'All priorities', category = 'All categories', tag = 'All tags', project = 'All projects', assignee = 'All assignees', deadline = 'All deadlines', hierarchy = 'All relationships', dependency = 'All dependencies', archived = false, sort = 'manual' } = {}, base = new Date()) {
  const search = query.trim().toLowerCase()
  const today = dateOffset(0, base)
  const priorityRank = { High: 0, Medium: 1, Low: 2 }
  const filtered = tasks.filter(task => {
    if (Boolean(task.archivedAt) !== archived) return false
    const matchesSearch = taskMatchesSearch(task, search)
    const matchesPriority = priority === 'All priorities' || task.priority === priority
    const matchesCategory = category === 'All categories' || task.category === category
    const matchesTag = tag === 'All tags' || (task.tags || []).includes(tag)
    const matchesProject = project === 'All projects' || task.project === project
    const matchesAssignee = assignee === 'All assignees' || task.assignee === assignee
    const matchesDeadline = deadline === 'All deadlines' || (deadline === 'Has deadline' ? isCalendarDate(task.dueDate) : deadline === 'No deadline' && !isCalendarDate(task.dueDate))
    const hasParent = Boolean(task.parentTaskId)
    const hasChildren = tasks.some(item => !item.archivedAt && String(item.parentTaskId) === String(task.id))
    const matchesHierarchy = hierarchy === 'All relationships'
      || (hierarchy === 'Parent tasks' && hasChildren)
      || (hierarchy === 'Subtasks' && hasParent)
      || (hierarchy === 'Standalone' && !hasParent && !hasChildren)
    const isBlocked = taskDependencyStatus(task, tasks).blocked
    const matchesDependency = dependency === 'All dependencies'
      || (dependency === 'Blocked' && isBlocked)
      || (dependency === 'Unblocked' && !isBlocked)
    const matchesStatus = status === 'All tasks'
      || (status === 'Today' && task.dueDate === today && !task.done)
      || (status === 'Upcoming' && Boolean(task.dueDate) && task.dueDate > today && !task.done)
      || (status === 'Overdue' && Boolean(task.dueDate) && task.dueDate < today && !task.done)
      || (status === 'Completed' && task.done)
      || (status === 'Recently completed' && task.done && task.completedAt >= dateOffset(-6, base) && task.completedAt <= today)
    return matchesSearch && matchesPriority && matchesCategory && matchesTag && matchesProject && matchesAssignee && matchesDeadline && matchesHierarchy && matchesDependency && matchesStatus
  })

  if (sort === 'priority') return filtered.sort((a, b) => (priorityRank[a.priority] ?? 3) - (priorityRank[b.priority] ?? 3))
  if (sort === 'dueDate') return filtered.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
  return filtered
}

export function createWorkspaceStore(data, name = 'Studio workspace', id = 'studio') {
  return { version: 2, activeWorkspaceId: id, workspaces: [{ id, name: String(name).trim().slice(0, 50) || 'Workspace', data }] }
}

export function normalizeWorkspaceStore(saved, legacyData) {
  if (!saved || saved.version !== 2 || !Array.isArray(saved.workspaces)) return createWorkspaceStore(legacyData)
  const workspaces = saved.workspaces.filter(item => item && typeof item.id === 'string' && item.id && typeof item.name === 'string' && item.data && Array.isArray(item.data.tasks) && Array.isArray(item.data.projects))
    .slice(0, 20).map(item => ({ id: item.id.slice(0, 64), name: item.name.trim().slice(0, 50) || 'Workspace', data: item.data }))
  if (!workspaces.length) return createWorkspaceStore(legacyData)
  const activeWorkspaceId = workspaces.some(item => item.id === saved.activeWorkspaceId) ? saved.activeWorkspaceId : workspaces[0].id
  return { version: 2, activeWorkspaceId, workspaces }
}

export function switchWorkspace(store, id) {
  const target = store.workspaces.find(item => item.id === id)
  return target ? { ...store, activeWorkspaceId: target.id } : store
}

export function addWorkspace(store, name, data, id = `workspace-${Date.now()}`) {
  const cleanName = String(name || '').trim().slice(0, 50)
  if (!cleanName || store.workspaces.length >= 20 || store.workspaces.some(item => item.name.toLowerCase() === cleanName.toLowerCase())) return store
  return { ...store, activeWorkspaceId: id, workspaces: [...store.workspaces, { id, name: cleanName, data }] }
}

export function updateWorkspaceData(store, id, data) {
  return { ...store, workspaces: store.workspaces.map(item => item.id === id ? { ...item, data } : item) }
}
