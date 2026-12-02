import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { activityReport, addWorkspace, addWorkspaceMember, archiveTask, buildDeadlineNotifications, calculateFocusStreak, calculateStreak, canCompleteTask, createWorkspaceStore, dailyGoalProgress, dateOffset, daysOverdue, deleteTaskTemplate, deleteTaskView, deleteTasks, deleteWorkspace, duplicateProject, duplicateTask, dueDateLabel, filterTasks, focusTimeReport, markNotificationsRead, memberTaskHistory, memberWorkloadReport, mergeNotificationHistory, mergeWorkspaceData, milestoneProgress, moveDashboardWidget, moveTaskStatus, monthlyComparison, normalizeDashboardOrder, normalizeMilestones, normalizeProjectStatuses, normalizeRecurrenceRule, normalizeTaskCategory, normalizeTaskLinks, normalizeSubtasks, normalizeTaskTags, normalizeTasks, normalizeWorkspaceStore, pauseTaskTimer, projectActivitySummary, projectHealth, projectTaskReport, projectWorkflowReport, projectWorkloadReport, projectsToCsv, reconcileProjectTaskStatuses, recordWorkspaceActivity, recoverTaskTimer, renameWorkspace, removeWorkspaceMember, restoreTask, restoreWorkspaceData, saveProjectRecord, saveTaskRecord, saveTaskTemplate, saveTaskView, shiftCalendarDate, sortProjects, startTaskTimer, stopTaskTimer, subtaskProgress, switchWorkspace, taskDateRangeReport, taskDateRangeReportToCsv, taskDependencyStatus, taskMatchesSearch, taskTimeInputError, taskTimeReport, tasksToCsv, toggleTaskCompletion, updateWorkspaceData, weeklyCompletionReport, validateTaskAssignee, wouldCreateDependencyCycle, wouldCreateParentCycle } from './lib/productivity.js'
import {
  Activity, Archive, ArrowDown, ArrowRight, ArrowUpRight, Bell, CalendarDays, Check, Copy,
  CheckCircle2, ChevronDown, Circle, Clock3, Code2, Command, Flame, FolderKanban,
  Columns3, LayoutDashboard, ListTodo, Menu, Moon, MoreHorizontal, Pause, Play, Plus,
  Pencil, Repeat, Search, Settings, SlidersHorizontal, Sparkles, Sun, Target, Timer, TrendingUp, Trash2,
  X, Zap, Link2, ListChecks, MessageSquare, Paperclip,
} from 'lucide-react'
import { projectTargetDateInputError, taskDeadlineState } from './lib/productivity.js'
import { taskDeadlineInputError } from './lib/productivity.js'

const initialTasks = [
  { id: 1, title: 'Ship the new onboarding flow', project: 'Orbit Design System', color: 'violet', dueDate: dateOffset(0), priority: 'High', done: false },
  { id: 2, title: 'Review pull requests from the team', project: 'Mobile App v2', color: 'mint', dueDate: dateOffset(0), priority: 'Medium', done: false },
  { id: 3, title: 'Update API integration docs', project: 'API Documentation', color: 'amber', dueDate: dateOffset(1), priority: 'Low', done: true },
  { id: 4, title: 'Fix responsive navigation states', project: 'Orbit Design System', color: 'violet', dueDate: dateOffset(4), priority: 'Medium', done: false },
]
const initialProjects = [
  { name: 'Orbit Design System', tag: 'DESIGN', color: 'violet', progress: 72, tasks: '18 / 25', initials: 'OD' },
  { name: 'Mobile App v2', tag: 'DEVELOPMENT', color: 'mint', progress: 48, tasks: '12 / 25', initials: 'MA' },
  { name: 'API Documentation', tag: 'DOCS', color: 'amber', progress: 86, tasks: '19 / 22', initials: 'API' },
]
const navItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/tasks', label: 'My tasks', icon: ListTodo, count: true },
  { to: '/board', label: 'Task board', icon: Columns3 },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
]
const key = 'devtrack.workspace.v1'

function readWorkspace() {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return { tasks: normalizeTasks(initialTasks), projects: initialProjects, focusSessions: [], focusMinutes: 25, goals: { tasks: 3, focusMinutes: 60 }, notifications: { taskChanges: true, focusSessions: true, deadlines: true, overdue: true, upcoming: false }, dashboard: { compact: false, widgets: { stats: true, goals: true, activity: true, focus: true, projects: true } }, theme: 'light' }
    let saved = JSON.parse(raw)
    if (saved?.version === 2) saved = saved.workspaces?.find(item => item.id === saved.activeWorkspaceId)?.data
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw new Error('Workspace data is not an object')
    const tasks = normalizeTasks(Array.isArray(saved.tasks) ? saved.tasks : initialTasks)
    const taskIds = new Set(tasks.map(task => String(task.id)))
    tasks.forEach(task => { task.dependencies = task.dependencies.filter(id => taskIds.has(String(id))) })
    const projects = Array.isArray(saved.projects) ? saved.projects.filter(project => project && typeof project.name === 'string').map(project => ({ ...project, archivedAt: typeof project.archivedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(project.archivedAt) ? project.archivedAt : '' })) : initialProjects
    return restoreWorkspaceData({ ...saved, tasks, projects })
  } catch {
    try { const raw = localStorage.getItem(key); if (raw) localStorage.setItem(`${key}.recovery`, raw) } catch { /* storage can be unavailable in private browsing */ }
    return { tasks: normalizeTasks(initialTasks), projects: initialProjects, focusSessions: [], focusMinutes: 25, goals: { tasks: 3, focusMinutes: 60 }, notifications: { taskChanges: true, focusSessions: true, deadlines: true, overdue: true, upcoming: false }, dashboard: { compact: false, widgets: { stats: true, goals: true, activity: true, focus: true, projects: true } }, theme: 'light' }
  }
}

function App() {
  const [workspace, setWorkspace] = useState(readWorkspace)
  const [workspaceStore, setWorkspaceStore] = useState(() => {
    try { return normalizeWorkspaceStore(JSON.parse(localStorage.getItem(key) || 'null'), readWorkspace()) }
    catch { return createWorkspaceStore(readWorkspace()) }
  })
  const [page, setPage] = useState('Overview')
  const [query, setQuery] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [draftDueDate, setDraftDueDate] = useState(null)
  const [editingTask, setEditingTask] = useState(null)
  const [projectDialog, setProjectDialog] = useState(undefined)
  const [menuOpen, setMenuOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState('')
  const [notificationCenterOpen, setNotificationCenterOpen] = useState(false)
  const [importPreview, setImportPreview] = useState(null)
  const [tourStep, setTourStep] = useState(null)
  const [seconds, setSeconds] = useState(workspace.focusMinutes * 60)
  const [timerOn, setTimerOn] = useState(false)
  const [taskTimer, setTaskTimer] = useState(() => recoverTaskTimer(readWorkspace().activeTaskTimer))
  const [, setTaskTimerTick] = useState(0)
  const [notice, setNotice] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  const searchInput = useRef(null)
  const paletteInput = useRef(null)
  const deadlineNoticeShown = useRef(false)

  const activeWorkspaceId = workspaceStore.activeWorkspaceId
  const activeWorkspaceName = workspaceStore.workspaces.find(item => item.id === activeWorkspaceId)?.name || 'Workspace'
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(updateWorkspaceData(workspaceStore, activeWorkspaceId, workspace))) }
    catch { setNotice('Storage is full or unavailable. Export a backup before adding more attachments.') }
  }, [workspace, workspaceStore, activeWorkspaceId])
  useEffect(() => { document.documentElement.dataset.theme = workspace.theme }, [workspace.theme])
  useEffect(() => { if (!timerOn) setSeconds(workspace.focusMinutes * 60) }, [workspace.focusMinutes, timerOn])
  useEffect(() => { const match = navItems.find(item => item.to === location.pathname); setPage(match?.label || 'Settings') }, [location.pathname])
  useEffect(() => {
    if (!timerOn) return undefined
    const interval = window.setInterval(() => setSeconds(value => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(interval)
  }, [timerOn])
  useEffect(() => {
    if (!taskTimer || taskTimer.status !== 'running') return undefined
    const interval = window.setInterval(() => setTaskTimerTick(value => value + 1), 1000)
    return () => window.clearInterval(interval)
  }, [taskTimer?.status, taskTimer?.taskId])
  useEffect(() => { setWorkspace(current => ({ ...current, activeTaskTimer: taskTimer })) }, [taskTimer])
  useEffect(() => {
    if (!timerOn || seconds !== 0) return
    setTimerOn(false)
    setSeconds(workspace.focusMinutes * 60)
    if (workspace.notifications.focusSessions) setNotice('Focus session complete')
    setWorkspace(current => ({ ...current, focusSessions: [...current.focusSessions, { id: Date.now(), date: dateOffset(0), minutes: current.focusMinutes }] }))
  }, [timerOn, seconds, workspace.focusMinutes])
  useEffect(() => { if (!notice) return undefined; const timeout = window.setTimeout(() => setNotice(''), 2600); return () => window.clearTimeout(timeout) }, [notice])
  useEffect(() => {
    if ((!workspace.notifications.deadlines && !workspace.notifications.overdue && !workspace.notifications.upcoming) || deadlineNoticeShown.current) return
    const today = dateOffset(0)
    const open = workspace.tasks.filter(task => !task.done && !task.archivedAt)
    const overdue = workspace.notifications.overdue ? open.filter(task => task.dueDate && task.dueDate < today).length : 0
    const dueToday = workspace.notifications.deadlines ? open.filter(task => task.dueDate === today).length : 0
    const upcoming = workspace.notifications.upcoming ? open.filter(task => task.dueDate > today && task.dueDate <= dateOffset(3)).length : 0
    const parts = []
    if (overdue) parts.push(`${overdue} overdue`)
    if (dueToday) parts.push(`${dueToday} due today`)
    if (upcoming) parts.push(`${upcoming} due in 3 days`)
    if (parts.length) { setNotice(parts.join(' · ')); deadlineNoticeShown.current = true }
  }, [workspace.notifications.deadlines, workspace.notifications.overdue, workspace.notifications.upcoming, workspace.tasks])
  useEffect(() => {
    const handleShortcut = event => {
      const target = event.target
      const editing = target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      if (event.key === 'Escape') { setShortcutsOpen(false); setPaletteOpen(false); setImportPreview(null); setTourStep(null); setNotificationCenterOpen(false); setMenuOpen(false); return }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setPaletteOpen(true); return }
      if (shortcutsOpen || paletteOpen || tourStep !== null || importPreview || showAdd || projectDialog !== undefined) return
      if (editing || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key.toLowerCase() === 'n') { event.preventDefault(); setShowAdd(true) }
      if (event.key === '?') { event.preventDefault(); setShortcutsOpen(true) }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [importPreview, paletteOpen, projectDialog, shortcutsOpen, showAdd, tourStep])
  useEffect(() => { if (paletteOpen) paletteInput.current?.focus() }, [paletteOpen])

  const visibleTasks = useMemo(() => workspace.tasks.filter(task => taskMatchesSearch(task, query)), [workspace.tasks, query])
  const visibleProjects = useMemo(() => workspace.projects.filter(project => `${project.name} ${project.tag || ''}`.toLowerCase().includes(query.toLowerCase())), [workspace.projects, query])
  const activeWorkspace = useMemo(() => ({ ...workspace, tasks: workspace.tasks.filter(task => !task.archivedAt), projects: workspace.projects.filter(project => !project.archivedAt) }), [workspace])
  const activeVisibleTasks = useMemo(() => visibleTasks.filter(task => !task.archivedAt), [visibleTasks])
  const activeTaskCount = workspace.tasks.filter(task => !task.done && !task.archivedAt).length
  const doneCount = workspace.tasks.filter(task => task.done && !task.archivedAt).length
  const focusMinutes = workspace.focusSessions.reduce((total, session) => total + session.minutes, 0)
  const toggleTask = id => {
    const task = workspace.tasks.find(item => item.id === id)
    if (task && !task.done && !canCompleteTask(task, workspace.tasks)) { setNotice('Finish this task’s checklist and dependencies first'); return }
    setWorkspace(value => recordWorkspaceActivity({ ...value, tasks: toggleTaskCompletion(value.tasks, id) }, task.done ? 'Task reopened' : 'Task completed', task.title, undefined, undefined, { entityType: 'task', entityId: task.id, project: task.project }))
  }
  const moveTask = (id, status) => {
    const task = workspace.tasks.find(item => item.id === id)
    const project = workspace.projects.find(item => item.name === task?.project)
    const statuses = normalizeProjectStatuses(project?.statuses)
    if (!statuses.includes(status)) { setNotice('That status is not available for this project'); return }
    if (status === 'Done' && task && !task.done && !canCompleteTask(task, workspace.tasks)) { setNotice('Finish this task’s checklist and dependencies first'); return }
    setWorkspace(value => recordWorkspaceActivity({ ...value, tasks: moveTaskStatus(value.tasks, id, status, { statuses }) }, 'Task status', `${task?.title || 'Task'} moved to ${status}`))
  }
  const saveTask = fields => {
    const clean = fields.title.trim()
    if (!clean) { setNotice('Add a task name first'); return }
    if (fields.parentTaskId && !workspace.tasks.some(item => String(item.id) === String(fields.parentTaskId))) { setNotice('Choose a parent task in this workspace'); return }
    if (editingTask && fields.parentTaskId && wouldCreateParentCycle(workspace.tasks, editingTask.id, fields.parentTaskId)) { setNotice('A task cannot become its own parent or ancestor'); return }
    let assignee
    try { assignee = validateTaskAssignee(fields.assignee, workspace.members) } catch (error) { setNotice(error.message); return }
    const project = workspace.projects.find(item => item.name === fields.project)
    const task = { ...fields, assignee, title: clean, category: normalizeTaskCategory(fields.category), tags: normalizeTaskTags(fields.tags), subtasks: normalizeSubtasks(fields.subtasks), links: normalizeTaskLinks(fields.links), notes: String(fields.notes || '').slice(0, 5000), comments: Array.isArray(fields.comments) ? fields.comments.slice(-50) : [], dependencies: fields.dependencies || [], due: dueDateLabel(fields.dueDate), color: project?.color || 'violet' }
    setWorkspace(value => { const tasks = saveTaskRecord(value.tasks, task, editingTask?.id ?? null); const saved = tasks.find(item => String(item.id) === String(editingTask?.id ?? tasks[0]?.id)); return recordWorkspaceActivity({ ...value, tasks }, editingTask ? 'Task updated' : 'Task created', clean, undefined, undefined, { entityType: 'task', entityId: saved?.id, project: saved?.project }) })
    setShowAdd(false); setEditingTask(null); if (workspace.notifications.taskChanges) setNotice(editingTask ? 'Task updated' : 'Task added to your workspace')
  }
  const openTaskEditor = task => { setEditingTask(task); setShowAdd(true) }
  const deleteTask = id => { const title = workspace.tasks.find(task => task.id === id)?.title || 'Task'; if (!window.confirm(`Permanently delete “${title}”?`)) return; setWorkspace(value => recordWorkspaceActivity({ ...value, tasks: deleteTasks(value.tasks, [id]), ...(String(taskTimer?.taskId) === String(id) ? { activeTaskTimer: null } : {}) }, 'Task deleted', title)); if (String(taskTimer?.taskId) === String(id)) setTaskTimer(null); if (workspace.notifications.taskChanges) setNotice('Task deleted; dependency links were updated') }
  const archiveOneTask = id => { const task = workspace.tasks.find(item => item.id === id); setWorkspace(value => recordWorkspaceActivity({ ...value, tasks: archiveTask(value.tasks, id) }, 'Task archived', task?.title || 'Task')); setNotice('Task archived') }
  const restoreOneTask = id => { const task = workspace.tasks.find(item => item.id === id); setWorkspace(value => recordWorkspaceActivity({ ...value, tasks: restoreTask(value.tasks, id) }, 'Task restored', task?.title || 'Task')); setNotice('Task restored') }
  const duplicateOneTask = id => { setWorkspace(value => ({ ...value, tasks: duplicateTask(value.tasks, id) })); setNotice('Task duplicated') }
  const bulkTasks = (action, ids) => {
    if (action === 'delete' && !window.confirm(`Permanently delete ${ids.length} selected ${ids.length === 1 ? 'task' : 'tasks'}?`)) return false
    setWorkspace(value => {
      const tasks = action === 'archive' ? ids.reduce((items, id) => archiveTask(items, id), value.tasks) : action === 'restore' ? ids.reduce((items, id) => restoreTask(items, id), value.tasks) : deleteTasks(value.tasks, ids)
      let updated = { ...value, tasks, ...(action === 'delete' && ids.some(id => String(id) === String(taskTimer?.taskId)) ? { activeTaskTimer: null } : {}) }
      const kind = action === 'archive' ? 'Task archived' : action === 'restore' ? 'Task restored' : 'Task deleted'
      for (const id of ids) updated = recordWorkspaceActivity(updated, kind, value.tasks.find(task => String(task.id) === String(id))?.title || 'Task')
      return updated
    })
    if (action === 'delete' && ids.some(id => String(id) === String(taskTimer?.taskId))) setTaskTimer(null)
    setNotice(action === 'delete' ? 'Selected tasks deleted' : `Selected tasks ${action}d`)
    return true
  }
  const addCalendarDeadline = date => { setDraftDueDate(date || dateOffset(0)); setShowAdd(true) }
  const saveProject = fields => {
    const name = fields.name.trim()
    if (!name) { setNotice('Add a project name first'); return }
    const targetDateError = projectTargetDateInputError(fields.targetDate ?? '')
    if (targetDateError) { setNotice(targetDateError); return }
    if (workspace.projects.some(item => item.name.toLowerCase() === name.toLowerCase() && item.name !== projectDialog?.name)) { setNotice('A project with that name already exists'); return }
    setWorkspace(value => {
      const color = ['violet', 'mint', 'amber'][value.projects.length % 3]
      const projects = saveProjectRecord(value.projects, fields, projectDialog?.name || null, color)
      const tasks = projectDialog?.name ? reconcileProjectTaskStatuses(value.tasks, projectDialog.name, name, fields.statuses) : value.tasks
      return recordWorkspaceActivity({ ...value, projects, tasks }, projectDialog?.name ? 'Project updated' : 'Project created', name, undefined, undefined, { entityType: 'project', entityId: name, project: name })
    })
    setProjectDialog(undefined); setNotice(projectDialog?.name ? 'Project updated' : 'Project created')
  }
  const deleteProject = name => {
    if (!window.confirm(`Permanently delete project “${name}”? Its tasks will stay in Personal.`)) return
    setWorkspace(value => recordWorkspaceActivity({ ...value, projects: value.projects.filter(project => project.name !== name), tasks: value.tasks.map(task => task.project === name ? { ...task, project: 'Personal', color: 'violet' } : task) }, 'Project deleted', name))
    setNotice('Project deleted; its tasks were kept in Personal')
  }
  const duplicateProjectByName = (project) => {
    const name = window.prompt('Name for the project copy', `${project.name} Copy`)
    if (!name) return
    const cleanName = name.trim()
    if (duplicateProject(workspace.projects, project.name, cleanName) === workspace.projects) { setNotice('Choose a unique project name'); return }
    setWorkspace(value => {
      const projects = duplicateProject(value.projects, project.name, cleanName)
      const copyProject = projects.find(item => item.name === cleanName)
      let nextId = Date.now()
      const copiedTasks = value.tasks.filter(task => task.project === project.name).map(task => ({ ...duplicateTask([task], task.id, () => `copy-${nextId++}`)[0], project: cleanName, color: copyProject.color }))
      const updatedProjects = projects.map(item => item.name === cleanName ? { ...item, tasks: `0 / ${copiedTasks.length}` } : item)
      return { ...value, projects: updatedProjects, tasks: [...copiedTasks, ...value.tasks] }
    })
    setNotice('Project and its tasks duplicated')
  }
  const createProjectTemplate = template => {
    const name = window.prompt('Name for your new project', template.name)
    if (!name?.trim()) return
    if (workspace.projects.some(project => project.name.toLowerCase() === name.trim().toLowerCase())) { setNotice('A project with that name already exists'); return }
    const color = ['violet', 'mint', 'amber'][workspace.projects.length % 3]
    const project = { name: name.trim().slice(0, 50), tag: template.tag, color, progress: 0, tasks: `0 / ${template.tasks.length}`, initials: name.trim().slice(0, 2).toUpperCase(), archivedAt: '', targetDate: '', milestones: template.tasks.slice(0, 5).map(title => ({ title, date: '' })) }
    const starterTasks = template.tasks.map((title, index) => ({ id: `${Date.now()}-${index}`, title, project: project.name, color, dueDate: '', due: 'No deadline', priority: 'Medium', recurrence: 'Never', category: template.tag === 'DEVELOPMENT' ? 'Feature' : 'General', tags: [], subtasks: [], notes: '', links: [], comments: [], dependencies: [], attachments: [], done: false, status: 'Todo' }))
    setWorkspace(value => ({ ...value, projects: [...value.projects, project], tasks: [...starterTasks, ...value.tasks] }))
    setNotice(`${template.name} project created from template`)
  }
  const exportData = () => {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url; link.download = 'devtrack-workspace.json'; link.click()
    URL.revokeObjectURL(url)
    setNotice('Workspace backup downloaded')
  }
  const exportCsv = () => {
    const blob = new Blob(['\uFEFF', tasksToCsv(workspace.tasks)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url; link.download = `devtrack-tasks-${dateOffset(0)}.csv`; link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice('Task CSV downloaded')
  }
  const exportProjectsCsv = () => {
    const blob = new Blob(['\uFEFF', projectsToCsv(workspace.projects, workspace.tasks)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url; link.download = `devtrack-projects-${dateOffset(0)}.csv`; link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice('Project CSV downloaded')
  }
  const importData = async file => {
    try {
      const imported = restoreWorkspaceData(JSON.parse(await file.text()))
      setImportPreview(imported)
    } catch (error) { setNotice(`Import failed: ${error.message}`) }
  }
  const recoverData = () => {
    try {
      const saved = localStorage.getItem(`${key}.recovery`)
      if (!saved) { setNotice('No recovery snapshot is available'); return }
      setWorkspace(restoreWorkspaceData(JSON.parse(saved)))
      localStorage.removeItem(`${key}.recovery`)
      setNotice('Recovery snapshot restored')
    } catch (error) { setNotice(`Recovery snapshot could not be restored: ${error.message}`) }
  }
  const switchToWorkspace = id => {
    const target = workspaceStore.workspaces.find(item => item.id === id)
    if (!target || id === activeWorkspaceId) return
    setWorkspaceStore(current => switchWorkspace(updateWorkspaceData(current, activeWorkspaceId, workspace), id))
    setWorkspace(target.data)
    setTaskTimer(recoverTaskTimer(target.data.activeTaskTimer))
    setTimerOn(false)
    setQuery('')
    setNotice(`Switched to ${target.name}`)
  }
  const createWorkspace = () => {
    const name = window.prompt('Name for your workspace')
    if (!name?.trim()) return
    const clean = name.trim().slice(0, 50)
    const fresh = restoreWorkspaceData({ tasks: [], projects: [] })
    if (workspaceStore.workspaces.length >= 20 || workspaceStore.workspaces.some(item => item.name.toLowerCase() === clean.toLowerCase())) { setNotice('Workspace name must be unique (up to 20 workspaces)'); return }
    const next = addWorkspace(updateWorkspaceData(workspaceStore, activeWorkspaceId, workspace), clean, fresh, `workspace-${Date.now()}`)
    setWorkspaceStore(next)
    setWorkspace(fresh)
    setTaskTimer(null)
    setTimerOn(false)
    setQuery('')
    setNotice(`${clean} workspace created`)
  }
  const renameActiveWorkspace = () => {
    const name = window.prompt('Rename this workspace', activeWorkspaceName)
    if (name === null) return
    try {
      const next = renameWorkspace(workspaceStore, activeWorkspaceId, name)
      if (next.workspaces.some(item => item.id !== activeWorkspaceId && item.name.toLowerCase() === name.trim().toLowerCase())) { setNotice('Workspace names must be unique'); return }
      setWorkspaceStore(next)
      setNotice('Workspace renamed')
    } catch (error) { setNotice(error.message) }
  }
  const removeActiveWorkspace = () => {
    if (workspaceStore.workspaces.length <= 1) { setNotice('Keep at least one workspace'); return }
    const confirmed = window.confirm(`Delete “${activeWorkspaceName}”? Its latest data will be saved as a recovery snapshot before switching to another workspace.`)
    if (!confirmed) return
    try {
      localStorage.setItem(`${key}.deleted.${activeWorkspaceId}`, JSON.stringify({ name: activeWorkspaceName, data: workspace, deletedAt: new Date().toISOString() }))
      const next = deleteWorkspace(updateWorkspaceData(workspaceStore, activeWorkspaceId, workspace), activeWorkspaceId)
      const target = next.workspaces.find(item => item.id === next.activeWorkspaceId)
      setWorkspaceStore(next); setWorkspace(target.data); setTaskTimer(null); setTimerOn(false); setQuery('')
      setNotice(`Workspace deleted. Recovery snapshot saved for ${activeWorkspaceName}.`)
    } catch (error) { setNotice(`Could not delete workspace: ${error.message}`) }
  }
  const timerTask = workspace.tasks.find(task => String(task.id) === String(taskTimer?.taskId))
  const startTimerForTask = task => {
    try { setTaskTimer(current => startTaskTimer(current, task.id)); setNotice(`Timer started for ${task.title}`) }
    catch (error) { setNotice(error.message) }
  }
  const stopTimer = () => {
    const result = stopTaskTimer(taskTimer, workspace.tasks)
    setWorkspace(current => recordWorkspaceActivity({ ...current, tasks: result.tasks, activeTaskTimer: null }, 'Time tracked', `${timerTask?.title || 'Task'} · ${result.loggedMinutes} min`))
    setTaskTimer(null); setNotice(`${result.loggedMinutes} minutes added to ${timerTask?.title || 'task'}`)
  }
  const recoverDeletedWorkspace = () => {
    const snapshots = []
    for (let index = 0; index < localStorage.length; index += 1) {
      const storageKey = localStorage.key(index)
      if (!storageKey?.startsWith(`${key}.deleted.`)) continue
      try { const snapshot = JSON.parse(localStorage.getItem(storageKey)); if (snapshot?.data && Array.isArray(snapshot.data.tasks) && Array.isArray(snapshot.data.projects)) snapshots.push({ storageKey, ...snapshot }) } catch { /* ignore damaged deleted-workspace snapshots */ }
    }
    if (!snapshots.length) { setNotice('No deleted workspace snapshots are available'); return }
    const listing = snapshots.map((item, index) => `${index + 1}. ${item.name} (${new Date(item.deletedAt).toLocaleDateString()})`).join('\n')
    const answer = window.prompt(`Choose a deleted workspace to restore:\n${listing}`, '1')
    const selected = snapshots[Number(answer) - 1]
    if (!selected) { if (answer !== null) setNotice('Choose a listed snapshot number'); return }
    const next = addWorkspace(updateWorkspaceData(workspaceStore, activeWorkspaceId, workspace), selected.name, restoreWorkspaceData(selected.data), `${selected.storageKey.split('.').at(-1)}-restored-${Date.now()}`)
    const target = next.workspaces.at(-1)
    setWorkspaceStore(switchWorkspace(next, target.id)); setWorkspace(target.data); setTaskTimer(recoverTaskTimer(target.data.activeTaskTimer))
    localStorage.removeItem(selected.storageKey)
    setNotice(`${selected.name} workspace restored`)
  }
  const commands = [
    { label: 'Go to overview', detail: 'Navigate', action: () => navigate('/') },
    { label: 'Go to tasks', detail: 'Navigate', action: () => navigate('/tasks') },
    { label: 'Open task board', detail: 'Navigate', action: () => navigate('/board') },
    { label: 'Go to projects', detail: 'Navigate', action: () => navigate('/projects') },
    { label: 'Open calendar', detail: 'Navigate', action: () => navigate('/calendar') },
    { label: 'Open settings', detail: 'Navigate', action: () => navigate('/settings') },
    { label: 'Create a task', detail: 'Action · N', action: () => setShowAdd(true) },
    { label: 'Create a project', detail: 'Action', action: () => setProjectDialog(null) },
    { label: `Switch to ${workspace.theme === 'light' ? 'dark' : 'light'} mode`, detail: 'Appearance', action: () => setWorkspace(value => ({ ...value, theme: value.theme === 'light' ? 'dark' : 'light' })) },
  ].filter(item => `${item.label} ${item.detail}`.toLowerCase().includes(paletteQuery.toLowerCase()))
  const today = dateOffset(0)
  const deadlineNotifications = useMemo(() => buildDeadlineNotifications(workspace.tasks, workspace.notifications, today), [workspace.tasks, workspace.notifications, today])
  const notificationItems = [...(workspace.notificationHistory || [])].reverse()
  const unreadNotificationCount = notificationItems.filter(item => !item.read).length
  useEffect(() => {
    const notificationHistory = mergeNotificationHistory(workspace.notificationHistory || [], deadlineNotifications)
    if (JSON.stringify(notificationHistory) !== JSON.stringify(workspace.notificationHistory || [])) setWorkspace(value => ({ ...value, notificationHistory }))
  }, [deadlineNotifications, workspace.notificationHistory])
  const tourSteps = [
    { title: 'Your overview', description: 'Start with daily goals, activity trends, focus time, and the tasks that need attention.', path: '/' },
    { title: 'Plan tasks', description: 'Create tasks with deadlines, priorities, checklists, notes, estimates, and dependencies.', path: '/tasks' },
    { title: 'Move work across stages', description: 'Use each project board to drag tasks between workflow stages or move them with the keyboard.', path: '/board' },
    { title: 'Plan projects and deadlines', description: 'Set project milestones, review the calendar by month, week, or day, and track upcoming deadlines.', path: '/projects' },
    { title: 'Make the workspace yours', description: 'Switch workspaces, choose dashboard widgets, set goals, and manage backups and notifications.', path: '/settings' },
  ]

  return <div className={`app-shell ${workspace.dashboard?.compact ? 'dashboard-compact' : ''}`}>
    <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
      <a className="brand" href="/" onClick={event => event.preventDefault()}><span className="brand-mark"><Code2 size={21} strokeWidth={2.5} /></span><span>devtrack<span className="brand-dot">.</span></span></a>
      <div className="workspace-switch"><span className="workspace-avatar" aria-hidden="true">{activeWorkspaceName.slice(0, 1).toUpperCase()}</span><label className="workspace-copy"><span className="sr-only">Active workspace</span><select className="workspace-select" aria-label="Switch workspace" value={activeWorkspaceId} onChange={event => switchToWorkspace(event.target.value)}>{workspaceStore.workspaces.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select><small>{workspaceStore.workspaces.length} workspace{workspaceStore.workspaces.length === 1 ? '' : 's'}</small></label><button className="workspace-add" aria-label="Create workspace" title="Create workspace" onClick={createWorkspace}><Plus size={15} /></button></div><div className="workspace-management"><button className="text-button" onClick={renameActiveWorkspace}>Rename</button><button className="text-button delete-action" onClick={removeActiveWorkspace} disabled={workspaceStore.workspaces.length <= 1}>Delete</button></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav id="main-navigation" className="main-nav" aria-label="Main navigation">{navItems.map(({ to, label, icon: Icon, count }) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span>{count && <span className="nav-count" aria-label={`${activeTaskCount} open tasks`}>{activeTaskCount}</span>}</NavLink>)}</nav>
      <div className="nav-caption projects-caption">YOUR PROJECTS <button aria-label="Add project" onClick={() => setProjectDialog(null)}><Plus size={15} /></button></div>
      <div className="project-nav">{visibleProjects.filter(project => !project.archivedAt).map(project => <button key={project.name} className="project-nav-item" onClick={() => { navigate('/projects'); setMenuOpen(false) }}><span className={`project-dot ${project.color}`} />{project.name}</button>)}</div>
      <div className="sidebar-spacer" />
      <div className="upgrade-card"><div className="upgrade-icon"><Sparkles size={17} /></div><strong>Make space for big ideas</strong><p>Unlock unlimited projects and build your best work.</p><button onClick={() => setNotice("You're on the Free plan")}>Explore Pro <ArrowRight size={14} /></button><span className="upgrade-orb orb-one" /><span className="upgrade-orb orb-two" /></div>
      <NavLink className={({ isActive }) => `nav-link settings-link ${isActive ? 'active' : ''}`} to="/settings" onClick={() => setMenuOpen(false)}><Settings size={18} /><span>Settings</span></NavLink>
      <div className="profile-row"><div className="profile-avatar">AM</div><div className="profile-copy"><strong>Alex Morgan</strong><small>Product designer</small></div><button className="icon-button" aria-label="Profile menu" onClick={() => setNotice('Profile settings are ready to customize')}><MoreHorizontal size={19} /></button></div>
    </aside>
    {menuOpen && <button className="mobile-overlay" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <main className="main-area">
      <header className="topbar"><div className="mobile-brand"><button className="icon-button menu-toggle" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="main-navigation" onClick={() => setMenuOpen(value => !value)}><Menu size={21} /></button><span className="brand-mark"><Code2 size={19} /></span><strong>devtrack<span className="brand-dot">.</span></strong></div><div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{page}</strong></div><div className="topbar-actions"><label className="search-box"><Search size={16} /><input ref={searchInput} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search tasks and projects..." aria-label="Search tasks and projects" /><kbd><Command size={11} /> K</kbd></label><button className="icon-button theme-toggle" aria-label={`Switch to ${workspace.theme === 'light' ? 'dark' : 'light'} mode`} onClick={() => setWorkspace(value => ({ ...value, theme: value.theme === 'light' ? 'dark' : 'light' }))}>{workspace.theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button><div className="notification-wrap"><button className="icon-button notification-button" aria-label={`Notifications${unreadNotificationCount ? `, ${unreadNotificationCount} unread` : ''}`} aria-expanded={notificationCenterOpen} onClick={() => setNotificationCenterOpen(value => !value)}><Bell size={18} />{unreadNotificationCount > 0 && <i aria-label={`${unreadNotificationCount} unread`} />}</button>{notificationCenterOpen && <section className="notification-center" aria-label="Notification center"><div className="notification-center-head"><strong>Notifications</strong>{unreadNotificationCount > 0 && <button className="text-button" onClick={() => setWorkspace(value => ({ ...value, notificationHistory: markNotificationsRead(value.notificationHistory || [], (value.notificationHistory || []).map(item => item.id)) }))}>Mark all read</button>}{notificationItems.length > 0 && <button className="text-button" onClick={() => { if (window.confirm('Clear notification history?')) setWorkspace(value => ({ ...value, notificationHistory: [] })) }}>Clear history</button>}<button className="text-button" onClick={() => setNotificationCenterOpen(false)}>Close</button></div>{notificationItems.length ? notificationItems.slice(0, 8).map(task => <button key={task.id} className={`notification-item ${task.read ? 'notification-read' : ''}`} onClick={() => { setWorkspace(value => ({ ...value, notificationHistory: markNotificationsRead(value.notificationHistory || [], [task.id]) })); setQuery(task.taskTitle); navigate('/tasks'); setNotificationCenterOpen(false) }}><span className={task.title === 'Overdue' ? 'notification-overdue' : ''}>{task.title}</span><strong>{task.taskTitle}</strong><small>{task.project} · {dueDateLabel(task.dueDate)}</small></button>) : <p className="notification-empty">You're all caught up.</p>}</section>}</div><div className="top-avatar">AM</div></div></header>
      <div className="page-content"><Routes>
        <Route path="/" element={<Overview workspace={activeWorkspace} visibleTasks={activeVisibleTasks} doneCount={doneCount} focusMinutes={focusMinutes} toggleTask={toggleTask} onEditTask={openTaskEditor} onDeleteTask={deleteTask} onViewAllTasks={() => navigate('/tasks')} onViewAllProjects={() => navigate('/projects')} setShowAdd={setShowAdd} timer={{ seconds, timerOn, setTimerOn, setSeconds }} taskTimer={taskTimer} timerTask={timerTask} startTimerForTask={startTimerForTask} pauseTaskTimer={() => setTaskTimer(value => pauseTaskTimer(value))} stopTaskTimer={stopTimer} />} />
        <Route path="/tasks" element={<TasksPage tasks={visibleTasks} allTasks={workspace.tasks} savedTaskViews={workspace.savedTaskViews || []} onSaveView={filters => { const name = window.prompt('Name this task view'); if (!name) return; try { setWorkspace(value => ({ ...value, savedTaskViews: saveTaskView(value.savedTaskViews, name, filters) })); setNotice('Task view saved') } catch (error) { setNotice(error.message) } }} onDeleteView={id => setWorkspace(value => ({ ...value, savedTaskViews: deleteTaskView(value.savedTaskViews, id) }))} toggleTask={toggleTask} onEditTask={openTaskEditor} onDeleteTask={deleteTask} onArchive={archiveOneTask} onRestore={restoreOneTask} onDuplicate={duplicateOneTask} onBulk={bulkTasks} onExportCsv={exportCsv} setShowAdd={setShowAdd} />} />
        <Route path="/board" element={<BoardPage tasks={visibleTasks.filter(task => !task.archivedAt)} projects={workspace.projects.filter(item => !item.archivedAt)} onMoveTask={moveTask} onEditTask={openTaskEditor} onDeleteTask={deleteTask} />} />
        <Route path="/projects" element={<ProjectsPage projects={visibleProjects} tasks={workspace.tasks} members={workspace.members || []} activity={workspace.activity || []} onExportCsv={exportProjectsCsv} onCreate={() => setProjectDialog(null)} onEdit={project => setProjectDialog(project)} onDelete={deleteProject} onDuplicate={duplicateProjectByName} onTemplate={createProjectTemplate} onArchive={name => { setWorkspace(value => recordWorkspaceActivity({ ...value, projects: value.projects.map(project => project.name === name ? { ...project, archivedAt: dateOffset(0) } : project) }, 'Project archived', name)); setNotice('Project archived') }} onRestore={name => { setWorkspace(value => recordWorkspaceActivity({ ...value, projects: value.projects.map(project => project.name === name ? { ...project, archivedAt: '' } : project) }, 'Project restored', name)); setNotice('Project restored') }} />} />
        <Route path="/calendar" element={<CalendarPage tasks={activeWorkspace.tasks} onAddDeadline={addCalendarDeadline} />} />
        <Route path="/settings" element={<SettingsPage workspace={workspace} setWorkspace={setWorkspace} onExport={exportData} onImport={importData} onRecover={recoverData} onRecoverDeleted={recoverDeletedWorkspace} onStartTour={() => { setTourStep(0); navigate('/') }} />} />
        <Route path="*" element={<Overview workspace={activeWorkspace} visibleTasks={activeVisibleTasks} doneCount={doneCount} focusMinutes={focusMinutes} toggleTask={toggleTask} onEditTask={openTaskEditor} onDeleteTask={deleteTask} onViewAllTasks={() => navigate('/tasks')} onViewAllProjects={() => navigate('/projects')} setShowAdd={setShowAdd} timer={{ seconds, timerOn, setTimerOn, setSeconds }} />} />
      </Routes></div>
    </main>
    {showAdd && <AddTaskDialog task={editingTask} initialDueDate={draftDueDate} projects={workspace.projects.filter(project => !project.archivedAt || project.name === editingTask?.project)} tasks={workspace.tasks} members={workspace.members || []} taskTemplates={workspace.taskTemplates || []} onSaveTemplate={fields => { const name = window.prompt('Name this task template'); if (!name) return; try { setWorkspace(value => ({ ...value, taskTemplates: saveTaskTemplate(value.taskTemplates, name, fields) })); setNotice('Task template saved') } catch (error) { setNotice(error.message) } }} onClose={() => { setShowAdd(false); setEditingTask(null); setDraftDueDate(null) }} onSave={fields => { saveTask(fields); setDraftDueDate(null) }} />}
    {tourStep !== null && <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && setTourStep(null)}><section className="add-task-modal tour-dialog" role="dialog" aria-modal="true" aria-labelledby="tour-title"><div className="section-overline">DEVTRACK QUICK TOUR · {tourStep + 1} OF {tourSteps.length}</div><div className="tour-progress"><span style={{ width: `${(tourStep + 1) / tourSteps.length * 100}%` }} /></div><h2 id="tour-title">{tourSteps[tourStep].title}</h2><p>{tourSteps[tourStep].description}</p><div className="modal-actions"><button className="cancel-button" onClick={() => setTourStep(null)}>Skip tour</button><span className="tour-spacer" />{tourStep > 0 && <button className="cancel-button" onClick={() => { const next = tourStep - 1; setTourStep(next); navigate(tourSteps[next].path) }}>Back</button>}<button className="primary-button" onClick={() => { if (tourStep === tourSteps.length - 1) setTourStep(null); else { const next = tourStep + 1; setTourStep(next); navigate(tourSteps[next].path) } }}>{tourStep === tourSteps.length - 1 ? 'Finish tour' : 'Continue'} <ArrowRight size={14} /></button></div></section></div>}
    {importPreview && <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && setImportPreview(null)}><section className="add-task-modal import-preview" role="dialog" aria-modal="true" aria-labelledby="import-preview-title"><div className="section-overline">BACKUP VALIDATED</div><h2 id="import-preview-title">Review workspace import</h2><p>Choose how to add this backup to <strong>{activeWorkspaceName}</strong>.</p><ul><li><strong>{importPreview.tasks.length}</strong> tasks, including {importPreview.tasks.filter(task => task.archivedAt).length} archived</li><li><strong>{importPreview.projects.length}</strong> projects, including {importPreview.projects.filter(project => project.archivedAt).length} archived</li><li><strong>{importPreview.focusSessions.length}</strong> focus sessions</li></ul><div className="modal-actions"><button className="cancel-button" onClick={() => setImportPreview(null)}>Cancel</button><button className="cancel-button" onClick={() => { setWorkspace(importPreview); setImportPreview(null); setNotice('Workspace backup restored') }}>Replace workspace</button><button className="primary-button" onClick={() => { const result = mergeWorkspaceData(workspace, importPreview); setWorkspace(result.data); setImportPreview(null); setNotice(`Merged ${result.summary.tasksAdded} tasks and ${result.summary.projectsAdded} projects; ${result.summary.taskIdsRemapped} duplicate IDs remapped`) }}>Merge backup</button></div></section></div>}
    {projectDialog !== undefined && <ProjectDialog project={projectDialog} onClose={() => setProjectDialog(undefined)} onSave={saveProject} />}
    {paletteOpen && <div className="modal-backdrop command-backdrop" onMouseDown={event => event.target === event.currentTarget && setPaletteOpen(false)}><section className="add-task-modal command-dialog" role="dialog" aria-modal="true" aria-labelledby="command-title"><div className="command-search"><Search size={17} /><input ref={paletteInput} id="command-title" value={paletteQuery} onChange={event => setPaletteQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && commands[0]) { commands[0].action(); setPaletteOpen(false); setPaletteQuery('') } }} placeholder="Search pages and actions..." aria-label="Search commands" /><kbd>ESC</kbd></div><div className="command-results" role="listbox" aria-label="Commands">{commands.map(item => <button role="option" aria-selected="false" key={item.label} onClick={() => { item.action(); setPaletteOpen(false); setPaletteQuery('') }}><span>{item.label}</span><small>{item.detail}</small></button>)}{commands.length === 0 && <p>No matching commands.</p>}</div></section></div>}
    {shortcutsOpen && <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && setShortcutsOpen(false)}><section className="add-task-modal shortcuts-dialog" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title"><div className="modal-top"><div><div className="section-overline">QUICK ACTIONS</div><h2 id="shortcuts-title">Keyboard shortcuts</h2></div><button className="icon-button subtle" aria-label="Close keyboard shortcuts" onClick={() => setShortcutsOpen(false)}><X size={19} /></button></div><ul className="shortcut-list"><li><span>Open command palette</span><kbd>Ctrl / ⌘ + K</kbd></li><li><span>Create a task</span><kbd>N</kbd></li><li><span>Show this guide</span><kbd>?</kbd></li><li><span>Close dialog or menu</span><kbd>Esc</kbd></li></ul></section></div>}
    {notice && <div className="toast" role="status"><CheckCircle2 size={17} />{notice}</div>}
  </div>
}

function Overview({ workspace, visibleTasks, doneCount, focusMinutes, toggleTask, onEditTask, onDeleteTask, onViewAllTasks, onViewAllProjects, setShowAdd, timer, taskTimer, timerTask, startTimerForTask, pauseTaskTimer, stopTaskTimer }) {
  const today = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date())
  const widgetOrder = normalizeDashboardOrder(workspace.dashboard?.order)
  const widgetPosition = key => widgetOrder.indexOf(key)
  const taskTimerElapsed = (taskTimer?.elapsedSeconds || 0) + (taskTimer?.status === 'running' ? Math.max(0, Math.floor((Date.now() - taskTimer.startedAt) / 1000)) : 0)
  return <div className="overview-layout">
    <div className="welcome-row"><div><div className="eyebrow"><span className="live-dot" /> YOUR PERSONAL WORKSPACE</div><h1>Good morning, Alex <span className="wave">✳</span></h1><p className="page-subtitle">{today}. Here's your focus for today.</p></div><button className="primary-button" onClick={() => setShowAdd(true)}><Plus size={17} /> New task</button></div>
    {workspace.dashboard?.widgets?.stats !== false && <section className="stats-grid" style={{ order: widgetPosition('stats') }} aria-label="Productivity statistics">
      <StatCard label="Tasks completed" value={doneCount} delta="Tracked" note="in this workspace" icon={CheckCircle2} color="lavender" trend="up" />
      <StatCard label="Focus time" value={`${(focusMinutes / 60).toFixed(1)}h`} delta={`${focusMinutes} min`} note="tracked by the timer" icon={Clock3} color="peach" trend="up" />
      <StatCard label="Active projects" value={workspace.projects.length} delta="On track" note="across your workspace" icon={FolderKanban} color="mint" trend="flat" />
      <StatCard label="Day streak" value={`${calculateStreak(workspace.tasks)} days`} delta="Daily activity" note="based on task completions" icon={Flame} color="lemon" trend="fire" />
    </section>}
    {workspace.dashboard?.widgets?.goals !== false && <div style={{ order: widgetPosition('goals') }}><GoalProgress tasks={workspace.tasks} focusSessions={workspace.focusSessions} goals={workspace.goals} /></div>}
    <section className="card task-timer-card" aria-label="Task timer"><div><div className="section-overline">TASK TIME TRACKING</div><strong>{taskTimer ? timerTask?.title || 'Timer task unavailable' : 'Track time on a task'}</strong><span>{taskTimer ? `${Math.floor(taskTimerElapsed / 60)}m ${String(taskTimerElapsed % 60).padStart(2, '0')}s · ${taskTimer.status}` : 'One timer per workspace; interrupted timers resume paused.'}</span></div>{taskTimer ? <div className="timer-actions">{taskTimer.status === 'running' ? <button className="cancel-button" onClick={pauseTaskTimer}><Pause size={15} /> Pause</button> : <button className="cancel-button" onClick={() => startTimerForTask(timerTask)}><Play size={15} /> Resume</button>}<button className="primary-button" onClick={stopTaskTimer}>Stop and log</button></div> : <label className="task-timer-start"><span className="sr-only">Select task to time</span><select aria-label="Select task to time" defaultValue="" onChange={event => { const selected = workspace.tasks.find(task => String(task.id) === event.target.value); if (selected) startTimerForTask(selected); event.target.value = '' }}><option value="" disabled>Choose a task…</option>{workspace.tasks.filter(task => !task.archivedAt).map(task => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>}</section>
    <TaskTimeSummary tasks={workspace.tasks.filter(task => !task.archivedAt)} />
    {(workspace.dashboard?.widgets?.activity !== false || workspace.dashboard?.widgets?.focus !== false) && <section className="dashboard-grid" style={{ order: Math.min(workspace.dashboard?.widgets?.activity !== false ? widgetPosition('activity') : 99, workspace.dashboard?.widgets?.focus !== false ? widgetPosition('focus') : 99) }}>
      {workspace.dashboard?.widgets?.activity !== false && <div className="card activity-card"><div className="card-heading"><div><div className="section-overline">YOUR MOMENTUM</div><h2>Activity overview</h2></div><span className="select-button">Last 7 days <ChevronDown size={14} /></span></div><div className="chart-legend"><span><i className="legend-dot tasks-legend" />Tasks completed</span><span><i className="legend-dot focus-legend" />Focus minutes</span></div><ActivityChart tasks={workspace.tasks} focusSessions={workspace.focusSessions} /></div>}
      {workspace.dashboard?.widgets?.focus !== false && <div className="card focus-card"><div className="focus-topline"><div><div className="section-overline">MAKE IT COUNT</div><h2>Focus session</h2></div><button className="icon-button subtle" aria-label="Focus timer settings"><MoreHorizontal size={19} /></button></div><div className="timer-ring-wrap"><div className="timer-ring"><svg viewBox="0 0 180 180" aria-hidden="true"><circle className="timer-track" cx="90" cy="90" r="78" /><circle className="timer-progress" cx="90" cy="90" r="78" style={{ strokeDashoffset: 490 - (490 * (workspace.focusMinutes * 60 - timer.seconds) / (workspace.focusMinutes * 60)) }} /></svg><div className="timer-value"><strong>{String(Math.floor(timer.seconds / 60)).padStart(2, '0')}:{String(timer.seconds % 60).padStart(2, '0')}</strong><span>FOCUS TIME</span></div></div></div><button className="focus-button" onClick={() => timer.setTimerOn(!timer.timerOn)}>{timer.timerOn ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}{timer.timerOn ? 'Pause session' : 'Start focusing'}</button><div className="focus-footer"><span><span className="tiny-dot" />{workspace.focusMinutes} min focus</span><button onClick={() => { timer.setSeconds(workspace.focusMinutes * 60); timer.setTimerOn(false) }}>Reset <ArrowRight size={13} /></button></div></div>}
    </section>}
    <section className="bottom-grid" style={{ order: widgetPosition('projects') }}><div className="card tasks-card"><div className="card-heading task-heading"><div><div className="section-overline">YOUR DAY, YOUR PACE</div><h2>Today's tasks <span className="task-total">{visibleTasks.filter(task => task.dueDate === dateOffset(0)).length}</span></h2></div><button className="text-button" onClick={onViewAllTasks}>View all <ArrowRight size={14} /></button></div><div className="task-list">{visibleTasks.filter(task => task.dueDate === dateOffset(0)).slice(0, 4).map(task => <TaskRow key={task.id} task={task} tasks={workspace.tasks} onToggle={toggleTask} onEdit={onEditTask} onDelete={onDeleteTask} />)}{visibleTasks.filter(task => task.dueDate === dateOffset(0)).length === 0 && <div className="empty-row">Nothing due today. Enjoy the breathing room ✨</div>}</div></div>
      {workspace.dashboard?.widgets?.projects !== false && <div className="card projects-card"><div className="card-heading project-heading"><div><div className="section-overline">THE BIG PICTURE</div><h2>Projects</h2></div><button className="icon-button subtle" aria-label="More project options"><MoreHorizontal size={19} /></button></div><div className="project-list">{workspace.projects.slice(0, 3).map(project => <ProjectRow key={project.name} project={project} />)}</div><button className="all-projects-button" onClick={onViewAllProjects}>See all projects <ArrowRight size={14} /></button></div>}</section>
    <div className="bottom-note"><span><Zap size={14} fill="currentColor" /> You're building something great.</span><span>Small steps, meaningful progress.</span></div>
  </div>
}

function StatCard({ label, value, delta, note, icon: Icon, color, trend }) { return <article className="stat-card"><div className="stat-top"><span className={`stat-icon ${color}`}><Icon size={18} strokeWidth={1.9} /></span><button className="icon-button stat-more" aria-label={`${label} details`}><MoreHorizontal size={18} /></button></div><div className="stat-value">{value}</div><div className="stat-label">{label}</div><div className="stat-change">{trend === 'up' ? <span className="change-positive"><ArrowUpRight size={13} />{delta}</span> : trend === 'fire' ? <span className="streak-change"><Flame size={13} fill="currentColor" />{delta}</span> : <span className="change-neutral"><span />{delta}</span>}<span>{note}</span></div></article> }

function GoalProgress({ tasks, focusSessions, goals }) {
  const progress = dailyGoalProgress(tasks, focusSessions, goals)
  const items = [{ label: 'Tasks completed', value: progress.completedTasks, goal: progress.taskGoal, unit: 'tasks' }, { label: 'Focus time', value: progress.focusMinutes, goal: progress.focusGoal, unit: 'min' }]
  return <section className="card daily-goals-card" aria-label="Daily productivity goals"><div><div className="section-overline">SMALL STEPS ADD UP</div><h2>Today's goals</h2></div><div className="goal-progress-list">{items.map(item => <div className="goal-progress-item" key={item.label}><div className="goal-progress-heading"><span>{item.label}</span><strong>{item.value} / {item.goal} {item.unit}</strong></div><div className="progress-track"><span style={{ width: `${Math.min(100, item.value / item.goal * 100)}%` }} /></div></div>)}</div></section>
}

function TaskTimeSummary({ tasks }) {
  const report = taskTimeReport(tasks)
  if (!report.trackedTasks) return null
  const hours = minutes => `${Math.floor(minutes / 60)}h ${minutes % 60}m`
  return <section className="card task-time-summary" aria-label="Task time tracking report"><div><div className="section-overline">EFFORT TRACKING</div><h2>Estimated vs actual</h2><p>{report.trackedTasks} task{report.trackedTasks === 1 ? '' : 's'} with time estimates or logged effort</p></div><div className="task-time-totals"><span><small>Estimated</small><strong>{hours(report.estimatedMinutes)}</strong></span><span><small>Actual</small><strong>{hours(report.actualMinutes)}</strong></span><span><small>Variance</small><strong className={report.varianceMinutes > 0 ? 'time-overrun' : 'time-on-track'}>{report.varianceMinutes > 0 ? '+' : ''}{hours(Math.abs(report.varianceMinutes))}</strong></span></div></section>
}

function ActivityChart({ tasks, focusSessions }) {
  const [period, setPeriod] = useState(7)
  const { series, totalCompleted, totalFocus } = activityReport(tasks, focusSessions, period)
  const focusReport = focusTimeReport(focusSessions, period)
  const weeklyReport = weeklyCompletionReport(tasks)
  const comparison = monthlyComparison(tasks, focusSessions)
  const maxTasks = Math.max(1, ...series.map(day => day.completeCount))
  const maxFocus = Math.max(25, ...series.map(day => day.focusMinutes))
  return <><div className="report-controls"><label className="select-button"><span>Range</span><select aria-label="Analytics report range" value={period} onChange={event => setPeriod(Number(event.target.value))}><option value={7}>Weekly</option><option value={30}>Monthly</option></select></label><div className="report-summary"><span><strong>{totalCompleted}</strong> tasks</span><span><strong>{(totalFocus / 60).toFixed(1)}h</strong> focus</span></div></div><p className="focus-period-summary">Focus logged {focusReport.total} min across {focusReport.activeDays} active day{focusReport.activeDays === 1 ? '' : 's'} · {focusReport.change >= 0 ? '+' : ''}{focusReport.change} min vs previous period</p>{totalCompleted === 0 && totalFocus === 0 && <p className="chart-empty-state" role="status">No activity in this period yet. Finish a task or focus session to see your progress.</p>}{period === 30 && <div className="month-comparison" aria-label="This month compared with last month"><span>This month <strong>{comparison.current.tasks} tasks · {comparison.current.focusMinutes} focus min</strong></span><span>Last month <strong>{comparison.previous.tasks} tasks · {comparison.previous.focusMinutes} focus min</strong></span></div>}<div className={`chart-wrap ${period === 30 ? 'monthly-chart' : ''}`} role="img" aria-label={`${period === 7 ? 'Weekly' : 'Monthly'} activity report: ${totalCompleted} tasks completed and ${totalFocus} focus minutes`}><div className="chart-y-labels"><span>{maxTasks}</span><span>{Math.ceil(maxTasks * .75)}</span><span>{Math.ceil(maxTasks * .5)}</span><span>{Math.ceil(maxTasks * .25)}</span><span>0</span></div><div className="chart-main"><div className="chart-gridlines"><span /><span /><span /><span /><span /></div><div className="bar-chart">{series.map(item => <div className={`chart-day ${item.date === dateOffset(0) ? 'current-day' : ''}`} key={item.date}><div className="bar-pair"><div className="bar tasks-bar" title={`${item.date}: ${item.completeCount} tasks completed`} style={{ height: `${Math.max(item.completeCount ? 5 : 0, item.completeCount / maxTasks * 100)}%` }} /><div className="bar focus-bar" title={`${item.date}: ${item.focusMinutes} focus minutes`} style={{ height: `${Math.max(item.focusMinutes ? 5 : 0, item.focusMinutes / maxFocus * 100)}%` }} /></div><span className="day-label">{period === 30 ? new Date(`${item.date}T12:00:00`).getDate() : item.day}</span></div>)}</div></div></div></>
}

function TaskRow({ task, tasks = [], onToggle, onEdit, onDelete }) { const children = subtaskProgress(tasks, task.id); const dependencies = taskDependencyStatus(task, tasks); const parent = tasks.find(item => String(item.id) === String(task.parentTaskId)); const checklistDone = (task.subtasks || []).filter(item => item.done).length; const deadlineState = task.done ? 'complete' : taskDeadlineState(task.dueDate); const deadlineLabel = deadlineState === "overdue" ? `Overdue ${daysOverdue(task.dueDate)}d` : dueDateLabel(task.dueDate); return <div className={`task-row ${task.done ? 'task-done' : ''}`}><button className="task-check" onClick={() => onToggle(task.id)} aria-label={task.done ? `Mark ${task.title} incomplete` : `Complete ${task.title}`}>{task.done ? <Check size={14} /> : <span />}</button><div className="task-info"><strong>{task.title}{task.recurrence !== 'Never' && <span className="repeat-indicator" aria-label={`Repeats ${task.recurrence.toLowerCase()}`} title={`Repeats ${task.recurrence.toLowerCase()}`}><Repeat size={11} /></span>}</strong><span className="task-project-line"><i className={`project-dot ${task.color}`} />{task.project}{task.assignee && <span className="task-assignee-mini" title={`Assigned to ${task.assignee}`}>{task.assignee}</span>}<span className="category-mini">{task.category}</span>{dependencies.blocked && <span className="task-tag-mini dependency-blocked" aria-label={`Blocked by ${dependencies.blockedBy.map(item => item.title).join(', ')}`}>Blocked by {dependencies.blockedBy.length}</span>}{dependencies.blocking.length > 0 && <span className="task-tag-mini" aria-label={`Blocks ${dependencies.blocking.map(item => item.title).join(', ')}`}>Blocks {dependencies.blocking.length}</span>}{task.subtasks?.length > 0 && <span className="task-tag-mini" aria-label={`${checklistDone} of ${task.subtasks.length} checklist items complete`}>{checklistDone}/{task.subtasks.length} steps</span>}{children.total > 0 && <span className="task-tag-mini" aria-label={`${children.completed} of ${children.total} child tasks complete`}>{children.completed}/{children.total} subtasks</span>}{parent && <span className="task-tag-mini" aria-label={`Subtask of ${parent.title}`}>Under {parent.title}</span>}{task.tags?.slice(0, 2).map(tag => <span className="task-tag-mini" key={tag}>{tag}</span>)}</span></div><span className={`priority-pill ${task.priority.toLowerCase()}`}>{task.priority}</span><span className={`task-due task-due-${deadlineState}`} title={deadlineState === 'overdue' ? `Past deadline: ${task.dueDate}` : undefined}><span aria-hidden="true" />{deadlineLabel}</span><button className="icon-button task-action" onClick={() => onEdit(task)} aria-label={`Edit ${task.title}`}><Pencil size={15} /></button><button className="icon-button task-action delete-action" onClick={() => onDelete(task.id)} aria-label={`Delete ${task.title}`}><Trash2 size={15} /></button></div> }
function ProjectRow({ project }) { return <div className="project-row"><div className={`project-avatar ${project.color}`}>{project.initials}</div><div className="project-info"><div className="project-name">{project.name}</div><div className="project-meta"><span>{project.tag}</span><span>{project.tasks} tasks</span></div><div className="progress-track"><span className={project.color} style={{ width: `${health.progress}%` }} /></div></div><span className="progress-percent">{project.progress}%</span></div> }

function TasksPage({ tasks, allTasks, savedTaskViews, onSaveView, onDeleteView, toggleTask, onEditTask, onDeleteTask, onArchive, onRestore, onDuplicate, onBulk, onExportCsv, setShowAdd }) {
  const [status, setStatus] = useState('All tasks')
  const [priority, setPriority] = useState('All priorities')
  const [category, setCategory] = useState('All categories')
  const [tag, setTag] = useState('All tags')
  const [project, setProject] = useState('All projects')
  const [sort, setSort] = useState('manual')
  const [archived, setArchived] = useState(false)
  const [selectedView, setSelectedView] = useState('')
  const [selected, setSelected] = useState([])
  const categories = [...new Set(allTasks.map(task => task.category).filter(Boolean))].sort()
  const tags = [...new Set(allTasks.flatMap(task => task.tags || []))].sort()
  const projects = [...new Set(allTasks.map(task => task.project).filter(Boolean))].sort()
  const assignees = [...new Set(allTasks.map(task => task.assignee).filter(Boolean))].sort()
  const [assignee, setAssignee] = useState('All assignees')
  const [deadline, setDeadline] = useState('All deadlines')
  const [hierarchy, setHierarchy] = useState('All relationships')
  const [dependency, setDependency] = useState('All dependencies')
  const filteredTasks = filterTasks(tasks, { status, priority, category, tag, project, assignee, deadline, hierarchy, dependency, sort, archived })
  const allSelected = filteredTasks.length > 0 && filteredTasks.every(task => selected.includes(task.id))
  const toggleSelected = id => setSelected(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])
  const applySavedView = id => { const view = savedTaskViews.find(item => item.id === id); if (!view) return; setSelectedView(id); setStatus(view.filters.status); setPriority(view.filters.priority); setCategory(view.filters.category); setTag(view.filters.tag); setProject(view.filters.project); setAssignee(view.filters.assignee); setDeadline(view.filters.deadline); setHierarchy(view.filters.hierarchy); setDependency(view.filters.dependency); setSort(view.filters.sort); setArchived(view.filters.archived); setSelected([]) }
  return <><div className="welcome-row page-title-row"><div><div className="eyebrow"><span className="live-dot" /> KEEP THE MOMENTUM</div><h1>{archived ? 'Archived tasks' : 'My tasks'}</h1><p className="page-subtitle">Keep priorities clear and give every task a useful next step.</p></div><div className="task-page-actions"><button className="cancel-button" onClick={onExportCsv}>Export CSV</button><button className="cancel-button" aria-pressed={archived} onClick={() => { setArchived(value => !value); setSelected([]) }}>{archived ? 'View active tasks' : 'View archive'}</button>{!archived && <button className="primary-button" onClick={() => setShowAdd(true)}><Plus size={17} /> New task</button>}</div></div><div className="card full-page-card"><div className="list-toolbar"><div className="filter-tabs" role="group" aria-label="Filter tasks by status">{['All tasks', 'Today', 'Upcoming', 'Overdue', 'Completed', 'Recently completed'].map(label => <button key={label} className={status === label ? 'selected' : ''} aria-pressed={status === label} onClick={() => setStatus(label)}>{label}</button>)}</div><div className="task-filter-controls"><label className="select-button"><SlidersHorizontal size={14} /><span>Priority</span><select aria-label="Filter by priority" value={priority} onChange={event => setPriority(event.target.value)}>{['All priorities', 'High', 'Medium', 'Low'].map(value => <option key={value}>{value}</option>)}</select></label><label className="select-button"><span>Category</span><select aria-label="Filter by category" value={category} onChange={event => setCategory(event.target.value)}><option>All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</select></label><label className="select-button"><span>Tag</span><select aria-label="Filter by tag" value={tag} onChange={event => setTag(event.target.value)}><option>All tags</option>{tags.map(value => <option key={value}>{value}</option>)}</select></label><label className="select-button"><span>Project</span><select aria-label="Filter by project" value={project} onChange={event => setProject(event.target.value)}><option>All projects</option>{projects.map(value => <option key={value}>{value}</option>)}</select></label><label className="select-button"><span>Assignee</span><select aria-label="Filter by assignee" value={assignee} onChange={event => setAssignee(event.target.value)}><option>All assignees</option>{assignees.map(value => <option key={value}>{value}</option>)}</select></label><label className="select-button"><span>Deadline</span><select aria-label="Filter by deadline presence" value={deadline} onChange={event => setDeadline(event.target.value)}><option>All deadlines</option><option>Has deadline</option><option>No deadline</option></select></label><label className="select-button"><span>Hierarchy</span><select aria-label="Filter by task hierarchy" value={hierarchy} onChange={event => setHierarchy(event.target.value)}>{['All relationships', 'Parent tasks', 'Subtasks', 'Standalone'].map(value => <option key={value}>{value}</option>)}</select></label><label className="select-button"><span>Dependency</span><select aria-label="Filter by dependency status" value={dependency} onChange={event => setDependency(event.target.value)}>{['All dependencies', 'Blocked', 'Unblocked'].map(value => <option key={value}>{value}</option>)}</select></label><label className="select-button"><span>Sort</span><select aria-label="Sort tasks" value={sort} onChange={event => setSort(event.target.value)}><option value="manual">Added order</option><option value="priority">Priority</option><option value="dueDate">Due date</option></select></label></div></div>
    <div className="saved-view-toolbar"><label className="select-button"><span>Saved view</span><select aria-label="Apply saved task view" value={selectedView} onChange={event => applySavedView(event.target.value)}><option value="">Choose a view</option>{savedTaskViews.map(view => <option key={view.id} value={view.id}>{view.name}</option>)}</select></label><button className="text-button" onClick={() => onSaveView({ status, priority, category, tag, project, assignee, deadline, hierarchy, dependency, sort, archived })}>Save current filters</button>{selectedView && <button className="text-button" onClick={() => onDeleteView(selectedView)}>Delete view</button>}</div>
    {filteredTasks.length > 0 && <div className="bulk-toolbar"><label><input type="checkbox" checked={allSelected} onChange={event => setSelected(event.target.checked ? [...new Set([...selected, ...filteredTasks.map(task => task.id)])] : selected.filter(id => !filteredTasks.some(task => task.id === id)))} /> Select visible</label><span>{selected.length} selected</span>{selected.length > 0 && <><button onClick={() => { if (onBulk(archived ? 'restore' : 'archive', selected)) setSelected([]) }}>{archived ? 'Restore' : 'Archive'}</button><button className="delete-action" onClick={() => { if (onBulk('delete', selected)) setSelected([]) }}>Delete</button></>}</div>}
    <div className="task-list">{filteredTasks.map(task => <div className="task-select-row" key={task.id}><input type="checkbox" aria-label={`Select ${task.title}`} checked={selected.includes(task.id)} onChange={() => toggleSelected(task.id)} />{archived ? <div className="archived-task-row"><TaskRow task={task} tasks={allTasks} onToggle={toggleTask} onEdit={onEditTask} onDelete={onDeleteTask} /><button className="text-button" onClick={() => onRestore(task.id)}>Restore</button></div> : <><TaskRow task={task} tasks={allTasks} onToggle={toggleTask} onEdit={onEditTask} onDelete={onDeleteTask} /><div className="task-row-extra-actions"><button className="text-button" onClick={() => onDuplicate(task.id)}>Duplicate</button><button className="text-button" onClick={() => onArchive(task.id)}>Archive</button></div></>}</div>)}{filteredTasks.length === 0 && <div className="empty-row">{archived ? 'No archived tasks. Archived work can be restored here.' : 'No tasks match these filters.'}</div>}</div></div></>
}
function BoardPage({ tasks, projects, onMoveTask, onEditTask, onDeleteTask }) {
  const [project, setProject] = useState('All projects')
  const selectedProject = projects.find(item => item.name === project)
  const statuses = project === 'All projects' ? [...new Set(projects.flatMap(item => normalizeProjectStatuses(item.statuses)))] : normalizeProjectStatuses(selectedProject?.statuses)
  const shown = tasks.filter(task => project === 'All projects' || task.project === project)
  return <>
    <div className="welcome-row page-title-row"><div><div className="eyebrow"><span className="live-dot" /> PLAN YOUR FLOW</div><h1>Task board</h1><p className="page-subtitle">Move work forward, one clear step at a time.</p></div><label className="select-button board-project-filter">Project <select aria-label="Filter board by project" value={project} onChange={event => setProject(event.target.value)}><option>All projects</option>{projects.map(item => <option key={item.name}>{item.name}</option>)}</select></label></div>
    <div className="kanban-grid" aria-label="Task board">{statuses.map((status, index) => {
      const columnTasks = shown.filter(task => task.status === status)
      return <section className="card kanban-column" key={status} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const dragged = event.dataTransfer.getData('text/plain'); const task = shown.find(item => String(item.id) === dragged); if (task) onMoveTask(task.id, status) }} aria-label={`${status}: ${columnTasks.length} tasks`}>
        <header className="kanban-column-head"><span className={`kanban-status-dot status-${index}`} /><h2>{status}</h2><span className="kanban-count">{columnTasks.length}</span></header>
        <div className="kanban-column-body">{columnTasks.map(task => <article className="kanban-task-card" key={task.id} draggable onDragStart={event => event.dataTransfer.setData('text/plain', String(task.id))} tabIndex={0} aria-roledescription="Draggable task" aria-keyshortcuts="ArrowLeft ArrowRight" aria-label={`${task.title}, ${task.status}. Use left and right arrow keys to move.`} onKeyDown={event => { if (event.target !== event.currentTarget) return; const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0; if (step) { event.preventDefault(); onMoveTask(task.id, statuses[Math.max(0, Math.min(statuses.length - 1, statuses.indexOf(task.status) + step))]) } }}>
          <div className="kanban-card-top"><span className={`priority-pill ${task.priority.toLowerCase()}`}>{task.priority}</span><div className="task-actions"><button className="icon-button task-action" aria-label={`Edit ${task.title}`} onClick={() => onEditTask(task)}><Pencil size={14} /></button><button className="icon-button task-action delete-action" aria-label={`Delete ${task.title}`} onClick={() => onDeleteTask(task.id)}><Trash2 size={14} /></button></div></div>
          <h3>{task.title}</h3><div className="kanban-card-project"><i className={`project-dot ${task.color}`} />{task.project}</div>
          <div className="kanban-card-footer"><span>{task.category}</span><span>{dueDateLabel(task.dueDate)}</span></div>
          <label className="kanban-move-label">Move task <select aria-label={`Move ${task.title}`} value={task.status} onChange={event => onMoveTask(task.id, event.target.value)}>{statuses.map(value => <option key={value}>{value}</option>)}</select></label>
        </article>)}{columnTasks.length === 0 && <div className="kanban-empty">Drop a task here</div>}</div>
      </section>
    })}</div>
  </>
}
function ProjectActivitySummaries({ projects, tasks, activity }) {
  const summaries = projects.filter(project => !project.archivedAt).map(project => ({ project, summary: projectActivitySummary(project, tasks, activity) })).filter(item => item.summary.total)
  return <section className="card project-activity-card" aria-label="Project activity summaries"><div className="section-overline">PROJECT ACTIVITY</div><h2>Recent project updates</h2>{summaries.length ? <div className="project-activity-grid">{summaries.map(({ project, summary }) => <div key={project.name}><strong>{project.name}</strong><small>{summary.total} recorded update{summary.total === 1 ? '' : 's'}</small>{summary.recent.slice(0, 3).map(item => <span key={`${item.id}-${item.kind}`}>{item.kind} · {item.title}</span>)}</div>)}</div> : <p className="history-empty">Project and task updates will appear here as you work.</p>}</section>
}
function TaskDateRangeReports({ tasks }) {
  const today = dateOffset(0)
  const [start, setStart] = useState(() => `${today.slice(0, 8)}01`)
  const [end, setEnd] = useState(today)
  const report = useMemo(() => { try { return taskDateRangeReport(tasks, start, end) } catch { return null } }, [tasks, start, end])
  const exportReport = () => { if (!report) return; const url = URL.createObjectURL(new Blob([taskDateRangeReportToCsv(report)], { type: 'text/csv;charset=utf-8' })); const link = document.createElement('a'); link.href = url; link.download = `devtrack-report-${start}-${end}.csv`; link.click(); URL.revokeObjectURL(url) }
  return <section className="card project-effort-card" aria-label="Date range task report"><div className="section-overline">DATE RANGE REPORT</div><h2>Task delivery summary</h2><div className="date-report-controls"><button className="cancel-button" disabled={!report} onClick={exportReport}>Export report CSV</button><label>From<input type="date" value={start} max={end} onChange={event => setStart(event.target.value)} /></label><label>Through<input type="date" value={end} min={start} onChange={event => setEnd(event.target.value)} /></label></div>{report ? <><div className="date-report-stats"><span><strong>{report.tasksDue}</strong>Tasks due</span><span><strong>{report.completed}</strong>Due tasks complete</span><span><strong>{report.completedDuringRange}</strong>Completed in period</span><span><strong>{report.overdueAtEnd}</strong>Open overdue</span><span><strong>{(report.estimatedMinutes / 60).toFixed(1)}h</strong>Planned</span><span><strong>{(report.actualMinutes / 60).toFixed(1)}h</strong>Actual</span></div>{report.byProject.length ? <div className="date-report-projects">{report.byProject.map(project => <span key={project.project}><strong>{project.project}</strong><small>{project.completed}/{project.due} complete ? {(project.estimatedMinutes / 60).toFixed(1)}h planned ? {(project.actualMinutes / 60).toFixed(1)}h actual</small></span>)}</div> : <p className="history-empty">No task deadlines fall within this date range.</p>}</> : <p className="form-error" role="alert">Choose a valid date range with the start on or before the end.</p>}</section>
}
function ProjectEffortReports({ projects, tasks }) {
  const reports = projects.filter(project => !project.archivedAt).map(project => ({ project, report: projectTaskReport(project, tasks) }))
  const hours = minutes => `${(minutes / 60).toFixed(1)}h`
  return <section className="card project-effort-card" aria-label="Project effort reports"><div className="section-overline">PLANNED VS ACTUAL</div><h2>Effort by project</h2>{reports.length ? <div className="project-effort-grid">{reports.map(({ project, report }) => <div key={project.name}><strong>{project.name}</strong><small>{report.trackedTasks} tracked task{report.trackedTasks === 1 ? '' : 's'} · {report.overdueTasks} overdue</small><span>Planned {hours(report.estimatedMinutes)} <b>Actual {hours(report.actualMinutes)}</b></span><small className={report.varianceMinutes > 0 ? 'time-overrun' : 'time-on-track'}>{report.varianceMinutes > 0 ? '+' : ''}{hours(report.varianceMinutes)} variance</small></div>)}</div> : <p className="history-empty">Create a project to start comparing planned and actual effort.</p>}</section>
}
function MemberWorkloadReports({ tasks }) {
  const members = memberWorkloadReport(tasks)
  return <section className="card project-effort-card" aria-label="Team workload summary"><div className="section-overline">TEAM PRODUCTIVITY</div><h2>Workload by assignee</h2>{members.length ? <div className="project-effort-grid">{members.map(member => <div key={member.name}><strong>{member.name}</strong><small>{member.assigned} active task{member.assigned === 1 ? '' : 's'} · {member.completed} completed</small><span>{member.overdue ? <b className="time-overrun">{member.overdue} overdue</b> : <b className="time-on-track">No overdue tasks</b>}</span></div>)}</div> : <p className="history-empty">Assign tasks to people to see workload summaries here.</p>}</section>
}
function ProjectWorkflowReports({ projects, tasks }) {
  const reports = projectWorkflowReport(projects, tasks)
  return <section className="card project-effort-card" aria-label="Project workflow progress"><div className="section-overline">WORKFLOW STAGES</div><h2>Progress by stage</h2>{reports.some(item => item.total) ? <div className="project-effort-grid">{reports.filter(item => item.total).map(report => <div key={report.project}><strong>{report.project}</strong><small>{report.completed} of {report.total} tasks complete</small><div className="project-workflow-stages">{report.stages.map(stage => <span key={stage.status} title={`${stage.status}: ${stage.count}`}><i style={{ width: `${stage.percent}%` }} />{stage.status} <b>{stage.count}</b></span>)}</div></div>)}</div> : <p className="history-empty">Tasks will be grouped here as you move them through each project workflow.</p>}</section>
}
function MemberTaskHistoryReports({ members, tasks }) {
  const histories = memberTaskHistory(tasks, members)
  const hasHistory = histories.some(member => member.recentCompleted.length)
  return <section className="card project-effort-card" aria-label="Recent completed tasks by member"><div className="section-overline">MEMBER TASK HISTORY</div><h2>Recently completed by teammate</h2>{histories.length && hasHistory ? <div className="project-effort-grid">{histories.map(member => <div key={member.name}><strong>{member.name}</strong>{member.recentCompleted.length ? member.recentCompleted.slice(0, 3).map(task => <span key={task.id}>{task.title} ? {task.project} ? {task.completedAt}</span>) : <small>No completed task history yet</small>}</div>)}</div> : <p className="history-empty">Completed task dates will appear here as your team records work.</p>}</section>
}
function ProjectWorkloadReports({ projects, tasks }) {
  const reports = projectWorkloadReport(projects, tasks)
  const maxTasks = Math.max(1, ...reports.map(item => item.assigned))
  return <section className="card project-effort-card" aria-label="Project workload distribution"><div className="section-overline">ACTIVE WORK</div><h2>Task distribution by project</h2>{reports.length ? <div className="project-effort-grid">{reports.map(item => <div key={item.project}><strong>{item.project}</strong><small>{item.assigned} tasks · {item.members.length} contributor{item.members.length === 1 ? '' : 's'}</small><div className="progress-track" role="img" aria-label={`${item.assigned} tasks, ${item.completed} completed`}><span style={{ width: `${item.assigned / maxTasks * 100}%` }} /></div><span>{item.completed} complete · {item.overdue} overdue</span></div>)}</div> : <p className="history-empty">Add active projects to compare their task workload.</p>}</section>
}
function ProjectsPage({ projects, tasks, members = [], activity, onExportCsv, onCreate, onEdit, onDelete, onDuplicate, onTemplate, onArchive, onRestore }) {
  const [showArchived, setShowArchived] = useState(false)
  const [sort, setSort] = useState('name')
  const shownProjects = sortProjects(projects.filter(project => Boolean(project.archivedAt) === showArchived), sort, tasks)
  const templates = [
    { name: 'Product launch', tag: 'DEVELOPMENT', tasks: ['Define launch scope', 'Build the first milestone', 'Review quality and accessibility', 'Prepare release notes'] },
    { name: 'Design sprint', tag: 'DESIGN', tasks: ['Gather user insights', 'Sketch solution concepts', 'Prototype the best direction', 'Plan the usability review'] },
    { name: 'Documentation hub', tag: 'DOCS', tasks: ['Outline the information architecture', 'Write the getting started guide', 'Add examples and references'] },
  ]
  return <><div className="welcome-row page-title-row"><div><div className="eyebrow"><span className="live-dot" /> THE BIG PICTURE</div><h1>{showArchived ? 'Archived projects' : 'Your projects'}</h1><p className="page-subtitle">Great things take shape one project at a time.</p></div><div className="task-page-actions"><button className="cancel-button" onClick={onExportCsv}>Export CSV</button><label className="select-button project-sort"><span>Sort</span><select aria-label="Sort projects" value={sort} onChange={event => setSort(event.target.value)}><option value="name">Name</option><option value="health">Health</option><option value="progress">Progress</option><option value="targetDate">Target date</option><option value="tasks">Task count</option></select></label><button className="cancel-button" aria-pressed={showArchived} onClick={() => setShowArchived(value => !value)}>{showArchived ? 'View active' : 'View archive'}</button>{!showArchived && <button className="primary-button" onClick={onCreate}><Plus size={17} /> New project</button>}</div></div>
    {!showArchived && <section className="project-templates"><div><div className="section-overline">GET A HEAD START</div><h2>Start from a template</h2></div><div className="project-template-grid">{templates.map(template => <article className="card project-template-card" key={template.name}><Sparkles size={17} /><strong>{template.name}</strong><span>{template.tasks.length} starter tasks</span><button className="text-button" onClick={() => onTemplate(template)}>Use template <ArrowRight size={13} /></button></article>)}</div></section>}
    {!showArchived && <><MemberWorkloadReports tasks={tasks} /><MemberTaskHistoryReports members={members} tasks={tasks} /><ProjectWorkloadReports projects={projects} tasks={tasks} /><ProjectWorkflowReports projects={projects} tasks={tasks} /><TaskDateRangeReports tasks={tasks} /><ProjectEffortReports projects={projects} tasks={tasks} /><ProjectActivitySummaries projects={projects} tasks={tasks} activity={activity} /></>}
    <div className="project-page-grid">{shownProjects.map(project => { const progress = milestoneProgress(project.milestones); const health = projectHealth(project, tasks); return <article className="card project-detail-card" key={project.name}><div className="project-detail-top"><div className={`project-avatar large ${project.color}`}>{project.initials}</div><div className="project-actions">{project.archivedAt ? <button className="text-button" onClick={() => onRestore(project.name)}>Restore</button> : <><button className="icon-button subtle" aria-label={`Edit ${project.name}`} onClick={() => onEdit(project)}><Pencil size={15} /></button><button className="icon-button subtle" aria-label={`Duplicate ${project.name}`} onClick={() => onDuplicate(project)}><Copy size={15} /></button><button className="icon-button subtle" aria-label={`Archive ${project.name}`} onClick={() => onArchive(project.name)}><Archive size={15} /></button><button className="icon-button subtle delete-action" aria-label={`Delete ${project.name}`} onClick={() => onDelete(project.name)}><Trash2 size={15} /></button></>}</div></div><span className={`project-tag ${project.color}`}>{project.tag}</span><h2>{project.name}</h2><p>{project.archivedAt ? `Archived ${project.archivedAt}. Restore this project to return it to your active workspace.` : 'A thoughtful space to plan, create, and ship your best work.'}</p>{!project.archivedAt && <div className={`project-health`} data-health={health.health.toLowerCase().replace(' ', '-')}><span>{health.health}</span><small>{health.overdueTasks ? `${health.overdueTasks} overdue task${health.overdueTasks === 1 ? '' : 's'}` : health.total ? `${health.completed}/${health.total} tasks complete` : 'No task activity yet'}</small></div>}{!project.archivedAt && <div className="project-detail-progress"><div><span>Project progress</span><strong>{health.progress}%</strong></div><div className="progress-track"><span className={project.color} style={{ width: `${health.progress}%` }} /></div></div>}{!project.archivedAt && project.milestones?.length > 0 && <div className="project-timeline"><strong>Milestones · {progress.completed}/{progress.total} complete</strong><div className="milestone-progress-track" role="progressbar" aria-label={`${project.name} milestone progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}><span style={{ width: `${progress.percent}%` }} /></div>{project.targetDate && <span>Project target · {project.targetDate}</span>}{progress.overdue > 0 && <span className="milestone-overdue">{progress.overdue} overdue</span>}{project.milestones.map(milestone => <div className={`milestone-summary ${milestone.done ? 'milestone-complete' : ''}`} key={milestone.id}><span><i />{milestone.title}</span>{milestone.description && <small>{milestone.description}</small>}{milestone.dueDate && <time>{milestone.dueDate}{!milestone.done && milestone.dueDate < dateOffset(0) ? ' · Overdue' : ''}</time>}</div>)}</div>}{!project.archivedAt && project.targetDate && !project.milestones?.length && <div className="project-timeline"><strong>Project target</strong><span>{project.targetDate}</span></div>}<div className="project-detail-footer"><span><CheckCircle2 size={15} />{health.total ? `${health.completed} / ${health.total}` : project.tasks} tasks</span><span>{project.archivedAt ? 'Archived' : 'Active'}</span></div></article>})}</div>{shownProjects.length === 0 && <div className="card empty-projects"><Sparkles size={24} /><h2>{showArchived ? 'No archived projects' : 'Your next big thing starts here'}</h2><p>{showArchived ? 'When a project is no longer active, archive it here and restore it any time.' : 'Create your first project and give your ideas a home.'}</p>{!showArchived && <button className="primary-button" onClick={onCreate}><Plus size={16} /> Create project</button>}</div>}</>
}
function CalendarPage({ tasks, onAddDeadline }) {
  const [month, setMonth] = useState(new Date())
  const [view, setView] = useState('Month')
  const [selectedDate, setSelectedDate] = useState(dateOffset(0))
  const tasksByDate = useMemo(() => tasks.reduce((map, task) => { if (!task.dueDate) return map; map.set(task.dueDate, [...(map.get(task.dueDate) || []), task]); return map }, new Map()), [tasks])
  const year = month.getFullYear(), monthIndex = month.getMonth()
  const first = new Date(year, monthIndex, 1).getDay()
  const days = new Date(year, monthIndex + 1, 0).getDate()
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const selected = new Date(`${selectedDate}T12:00:00`)
  const weekStart = new Date(selected.getFullYear(), selected.getMonth(), selected.getDate() - selected.getDay())
  const weekDates = Array.from({ length: 7 }, (_, index) => dateOffset(index, weekStart))
  const selectedTasks = tasksByDate.get(selectedDate) || []
  const selectedLabel = new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
  const renderDay = date => <button key={date} className={`calendar-day-select ${date === selectedDate ? 'chosen' : ''}`} aria-pressed={date === selectedDate} onClick={() => { setSelectedDate(date); setMonth(new Date(`${date}T12:00:00`)) }}><strong>{new Date(`${date}T12:00:00`).toLocaleDateString('en', { weekday: 'short' })}</strong><span>{new Date(`${date}T12:00:00`).getDate()}</span><small>{(tasksByDate.get(date) || []).length} tasks</small></button>
  const shiftDate = amount => { const next = shiftCalendarDate(selectedDate, view, amount); setSelectedDate(next); setMonth(new Date(`${next}T12:00:00`)) }
  return <><div className="welcome-row page-title-row"><div><div className="eyebrow"><span className="live-dot" /> STAY AHEAD OF THE DAY</div><h1>Your calendar</h1><p className="page-subtitle">A little planning makes space for a lot of doing.</p></div><button className="primary-button" onClick={() => onAddDeadline(selectedDate)}><Plus size={17} /> Add deadline</button></div><div className="card calendar-card"><div className="calendar-head"><div><div className="section-overline">YOUR SCHEDULE · {view.toUpperCase()}</div><h2>{view === 'Month' ? month.toLocaleDateString('en', { month: 'long', year: 'numeric' }) : view === 'Week' ? `${weekStart.toLocaleDateString('en', { month: 'short', day: 'numeric' })} – ${new Date(`${weekDates[6]}T12:00:00`).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })}` : selectedLabel}</h2></div><div className="calendar-controls"><label className="select-button"><span className="sr-only">Calendar view</span><select value={view} onChange={event => setView(event.target.value)} aria-label="Calendar view"><option>Month</option><option>Week</option><option>Day</option></select></label><button className="icon-button subtle" onClick={() => view === 'Month' ? setMonth(new Date(year, monthIndex - 1, 1)) : shiftDate(view === 'Week' ? -7 : -1)} aria-label="Previous period"><ArrowDown className="rotate-left" size={16} /></button><button className="select-button" onClick={() => { setMonth(new Date()); setSelectedDate(dateOffset(0)) }}>Today</button><button className="icon-button subtle" onClick={() => view === 'Month' ? setMonth(new Date(year, monthIndex + 1, 1)) : shiftDate(view === 'Week' ? 7 : 1)} aria-label="Next period"><ArrowRight size={16} /></button></div></div>{view === 'Month' ? <div className="calendar-grid">{labels.map(day => <div className="calendar-weekday" key={day}>{day}</div>)}{Array.from({ length: first }, (_, index) => <div key={`blank-${index}`} className="calendar-cell blank" />)}{Array.from({ length: days }, (_, index) => { const day = index + 1; const date = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`; const dueTasks = tasksByDate.get(date) || []; return <div key={day} className={`calendar-cell ${dateOffset(0) === date ? 'today' : ''} ${selectedDate === date ? 'selected-date' : ''}`}><button className="calendar-day-select" aria-pressed={selectedDate === date} aria-label={`${date}, ${dueTasks.length} deadlines`} onClick={() => setSelectedDate(date)}>{day}</button>{dueTasks.slice(0, 2).map(task => <i className="calendar-event" key={task.id} title={task.title}>{task.title}</i>)}{dueTasks.length > 2 && <small className="calendar-more">+{dueTasks.length - 2} more</small>}</div>})}</div> : <div className={`calendar-agenda-grid ${view === 'Day' ? 'single-day' : ''}`}>{(view === 'Week' ? weekDates : [selectedDate]).map(date => <section className="calendar-agenda-day" key={date}><header>{renderDay(date)}</header>{(tasksByDate.get(date) || []).length ? (tasksByDate.get(date) || []).map(task => <div className="calendar-agenda-row" key={task.id}><span className={`project-dot ${task.color}`} /><strong>{task.title}</strong><span className={`priority-pill ${task.priority.toLowerCase()}`}>{task.priority}</span></div>) : <p className="calendar-empty-day">No deadlines</p>}</section>)}</div>}</div><section className="card selected-day-card"><div className="card-heading"><div><div className="section-overline">SELECTED DAY</div><h2>{selectedLabel}</h2></div><button className="text-button" onClick={() => onAddDeadline(selectedDate)}><Plus size={14} /> Add task</button></div>{selectedTasks.length ? <div className="task-list">{selectedTasks.map(task => <div className="calendar-agenda-row" key={task.id}><span className={`project-dot ${task.color}`} /><strong>{task.title}</strong><span className={`priority-pill ${task.priority.toLowerCase()}`}>{task.priority}</span>{task.done && <CheckCircle2 size={15} aria-label="Completed" />}</div>)}</div> : <p className="calendar-empty-day">No deadlines for this day.</p>}</section></>
}function SettingsPage({ workspace, setWorkspace, onExport, onImport, onRecover, onRecoverDeleted, onStartTour }) {
  const importInput = useRef(null)
  const [activityFilter, setActivityFilter] = useState('All activity')
  const [memberName, setMemberName] = useState('')
  const [memberError, setMemberError] = useState('')
  const addMember = event => { event.preventDefault(); try { setWorkspace(value => ({ ...value, members: addWorkspaceMember(value.members, memberName) })); setMemberName(''); setMemberError('') } catch (error) { setMemberError(error.message) } }
  const removeMember = name => { if (!window.confirm(`Remove ${name} from this workspace? Their tasks will become unassigned.`)) return; setWorkspace(value => removeWorkspaceMember(value, name)) }
  const sessions = [...workspace.focusSessions].reverse().slice(0, 8)
  const activityKinds = [...new Set((workspace.activity || []).map(item => item.kind))]
  const visibleActivity = (workspace.activity || []).filter(item => activityFilter === 'All activity' || item.kind === activityFilter).slice(-30).reverse()
  const dashboardOrder = normalizeDashboardOrder(workspace.dashboard?.order)
  return <><div className="welcome-row page-title-row"><div><div className="eyebrow"><span className="live-dot" /> MAKE IT YOURS</div><h1>Settings</h1><p className="page-subtitle">A workspace that works the way you do.</p></div><button className="cancel-button" onClick={onStartTour}>Take the product tour</button></div><div className="settings-grid">
    <div className="card settings-card"><div className="section-overline">APPEARANCE</div><h2>Make it feel like home</h2><p>Pick the look that feels right for your workspace.</p><div className="theme-options"><button className={`theme-option ${workspace.theme === 'light' ? 'chosen' : ''}`} onClick={() => setWorkspace(value => ({ ...value, theme: 'light' }))}><Sun size={19} /><span>Light</span>{workspace.theme === 'light' && <CheckCircle2 size={16} />}</button><button className={`theme-option ${workspace.theme === 'dark' ? 'chosen' : ''}`} onClick={() => setWorkspace(value => ({ ...value, theme: 'dark' }))}><Moon size={19} /><span>Dark</span>{workspace.theme === 'dark' && <CheckCircle2 size={16} />}</button></div></div>
    <div className="card settings-card"><div className="section-overline">WORKSPACE MEMBERS</div><h2>Manage task owners</h2><p>Assignments use this workspace member list. Removing someone keeps their tasks and clears their assignment.</p><form className="member-add-form" onSubmit={addMember}><label htmlFor="workspace-member-name">Member name</label><input id="workspace-member-name" value={memberName} onChange={event => setMemberName(event.target.value)} maxLength={60} placeholder="Add a teammate" /><button className="primary-button" type="submit">Add member</button></form>{memberError && <p className="form-error" role="alert">{memberError}</p>}{workspace.members?.length ? <ul className="workspace-activity-list">{workspace.members.map(member => <li key={member}><span><strong>{member}</strong><small>Workspace member</small></span><button className="text-button delete-action" onClick={() => removeMember(member)}>Remove</button></li>)}</ul> : <p className="history-empty">Add a member to assign and report on tasks.</p>}</div><div className="card settings-card"><div className="section-overline">FOCUS PREFERENCES</div><h2>Choose your focus length</h2><p>Completed sessions are saved to your activity history.</p><div className="focus-duration-options">{[15, 25, 45, 60].map(minutes => <button key={minutes} className={`theme-option ${workspace.focusMinutes === minutes ? 'chosen' : ''}`} aria-pressed={workspace.focusMinutes === minutes} onClick={() => setWorkspace(value => ({ ...value, focusMinutes: minutes }))}>{minutes} min{workspace.focusMinutes === minutes && <CheckCircle2 size={16} />}</button>)}</div><label className="custom-focus-length">Custom focus length (5–120 min)<input type="number" min="5" max="120" value={workspace.focusMinutes} onChange={event => setWorkspace(value => ({ ...value, focusMinutes: Math.min(120, Math.max(5, Number(event.target.value) || 5)) }))} /></label><div className="focus-streak-summary"><Flame size={15} /><span>{calculateFocusStreak(workspace.focusSessions)} day focus streak</span></div><h3 className="history-heading">Recent focus sessions</h3>{sessions.length ? <ul className="focus-history">{sessions.map(session => <li key={session.id}><span>{new Date(`${session.date}T12:00:00`).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })}</span><strong>{session.minutes} min</strong></li>)}</ul> : <p className="history-empty">Finished focus sessions will appear here.</p>}</div>
    <div className="card settings-card"><div className="section-overline">PRODUCTIVITY GOALS</div><h2>Set a daily target</h2><p>Your dashboard shows today's progress against these goals.</p><div className="goal-settings-fields"><label>Tasks per day<input type="number" min="1" max="20" value={workspace.goals.tasks} onChange={event => setWorkspace(value => ({ ...value, goals: { ...value.goals, tasks: Math.min(20, Math.max(1, Number(event.target.value) || 1)) } }))} /></label><label>Focus minutes per day<input type="number" min="15" max="480" step="15" value={workspace.goals.focusMinutes} onChange={event => setWorkspace(value => ({ ...value, goals: { ...value.goals, focusMinutes: Math.min(480, Math.max(15, Number(event.target.value) || 15)) } }))} /></label></div></div>
    <div className="card settings-card"><div className="section-overline">DASHBOARD LAYOUT</div><h2>Show the widgets you use</h2><p>Your widget choices and compact spacing are saved on this device.</p><div className="notification-options">{[['stats', 'Productivity stats'], ['goals', 'Daily goals'], ['activity', 'Activity chart'], ['focus', 'Focus timer'], ['projects', 'Project summary']].map(([widget, label]) => <label className="notification-option" key={widget}><span><strong>{label}</strong></span><input type="checkbox" checked={workspace.dashboard?.widgets?.[widget] !== false} onChange={event => setWorkspace(value => ({ ...value, dashboard: { ...value.dashboard, widgets: { ...value.dashboard?.widgets, [widget]: event.target.checked } } }))} /></label>)}</div><label className="notification-option"><span><strong>Compact dashboard</strong><small>Reduce vertical spacing between dashboard cards.</small></span><input type="checkbox" checked={workspace.dashboard?.compact === true} onChange={event => setWorkspace(value => ({ ...value, dashboard: { ...value.dashboard, compact: event.target.checked } }))} /></label></div>
    <div className="card settings-card"><div className="section-overline">WIDGET ORDER</div><h2>Arrange your dashboard</h2><p>Drag a widget to a new position or use the arrow buttons. Your order is saved in this workspace.</p><ol className="dashboard-order-list">{dashboardOrder.map((widget, index) => <li key={widget} draggable onDragStart={event => event.dataTransfer.setData('text/plain', widget)} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const source = event.dataTransfer.getData('text/plain'); setWorkspace(value => ({ ...value, dashboard: { ...value.dashboard, order: moveDashboardWidget(value.dashboard?.order, source, widget) } })) }}><span aria-hidden="true">⠿</span>{({ stats: 'Productivity stats', goals: 'Daily goals', activity: 'Activity chart', focus: 'Focus timer', projects: 'Project summary' })[widget]}<small>#{index + 1}</small><button aria-label={`Move ${widget} up`} disabled={index === 0} onClick={() => setWorkspace(value => ({ ...value, dashboard: { ...value.dashboard, order: moveDashboardWidget(value.dashboard?.order, widget, dashboardOrder[index - 1]) } }))}>↑</button><button aria-label={`Move ${widget} down`} disabled={index === dashboardOrder.length - 1} onClick={() => setWorkspace(value => ({ ...value, dashboard: { ...value.dashboard, order: moveDashboardWidget(value.dashboard?.order, widget, dashboardOrder[index + 1]) } }))}>↓</button></li>)}</ol><button className="text-button" onClick={() => setWorkspace(value => ({ ...value, dashboard: { ...value.dashboard, order: ['stats', 'goals', 'activity', 'focus', 'projects'] } }))}>Reset to default order</button></div>
    <div className="card settings-card"><div className="section-overline">YOUR PROFILE</div><h2>Alex Morgan</h2><p>Product designer · Studio workspace</p><div className="settings-profile"><div className="profile-avatar big-avatar">AM</div><div><strong>Personal productivity</strong><span>Member since October 2024</span></div></div></div>
    <div className="card settings-card"><div className="section-overline">NOTIFICATIONS</div><h2>Choose what to hear about</h2><p>Control small in-app alerts while DevTrack is open.</p><div className="notification-options">{[['taskChanges', 'Task changes', 'Confirm task edits and removals'], ['focusSessions', 'Focus sessions', 'Tell me when a timer finishes'], ['deadlines', 'Deadlines today', 'Remind me about tasks due today'], ['overdue', 'Overdue tasks', 'Show overdue tasks when the workspace opens'], ['upcoming', 'Upcoming deadlines', 'Show deadlines within the next three days']].map(([key, label, description]) => <label className="notification-option" key={key}><span><strong>{label}</strong><small>{description}</small></span><input type="checkbox" checked={workspace.notifications[key]} onChange={event => setWorkspace(value => ({ ...value, notifications: { ...value.notifications, [key]: event.target.checked } }))} /></label>)}</div><label className="notification-option"><span><strong>Upcoming reminder window</strong><small>Choose how far ahead upcoming tasks appear.</small></span><select aria-label="Upcoming reminder window" value={workspace.notifications.upcomingDays || 3} onChange={event => setWorkspace(value => ({ ...value, notifications: { ...value.notifications, upcomingDays: Number(event.target.value) } }))}>{[1, 3, 5, 7, 14].map(days => <option key={days} value={days}>{days} days</option>)}</select></label></div>
    <div className="card settings-card"><div className="section-overline">TASK WORKFLOWS</div><h2>Saved task templates</h2><p>Reusable task checklists and defaults stay in this workspace.</p>{workspace.taskTemplates?.length ? <ul className="workspace-activity-list">{workspace.taskTemplates.map(template => <li key={template.id}><span><strong>{template.name}</strong><small>{template.priority} priority ? {template.category} ? {template.subtasks.length} checklist steps</small></span><button className="text-button delete-action" aria-label={`Delete task template ${template.name}`} onClick={() => { if (window.confirm(`Delete the ?${template.name}? template?`)) setWorkspace(value => ({ ...value, taskTemplates: deleteTaskTemplate(value.taskTemplates, template.id) })) }}>Delete</button></li>)}</ul> : <p className="history-empty">Save task defaults from the new task form to build a reusable template.</p>}</div>
    <div className="card settings-card"><div className="section-overline">WORKSPACE DATA</div><h2>Back up your work</h2><p>Export tasks, projects, focus history, and preferences to a JSON file.</p><div className="backup-actions"><button className="primary-button" onClick={onExport}>Export backup</button><button className="cancel-button" onClick={() => importInput.current?.click()}>Import backup</button><button className="cancel-button" onClick={onRecover}>Recover saved snapshot</button><button className="cancel-button" onClick={onRecoverDeleted}>Restore deleted workspace</button><input ref={importInput} className="visually-hidden" type="file" accept="application/json,.json" aria-label="Choose workspace backup file" onChange={event => { const file = event.target.files?.[0]; if (file) onImport(file); event.target.value = '' }} /></div><p className="field-hint">Import supports replacement or merge. Deleted workspaces are saved as local recovery snapshots and can be restored here.</p></div>
    <div className="card settings-card"><div className="section-overline">RECENT CHANGES</div><h2>Workspace activity</h2><p>Recent task and project changes in this workspace.</p>{workspace.activity?.length ? <><label className="select-button"><span>Filter history</span><select aria-label="Filter activity history" value={activityFilter} onChange={event => setActivityFilter(event.target.value)}><option>All activity</option>{activityKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label><ul className="workspace-activity-list">{visibleActivity.map(item => <li key={`${item.id}-${item.kind}`}><span><strong>{item.title}</strong><small>{item.kind}</small></span><time dateTime={item.timestamp || `${item.date}T12:00:00`}>{new Date(item.timestamp || `${item.date}T12:00:00`).toLocaleString('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time></li>)}</ul>{visibleActivity.length === 0 && <p className="history-empty">No activity matches this filter.</p>}</> : <p className="history-empty">Task and project updates will appear here as you work.</p>}</div>
  </div></>
}
function AddTaskDialog({ task, initialDueDate, projects, tasks, members = [], taskTemplates = [], onSaveTemplate, onClose, onSave }) {
  const [title, setTitle] = useState(task?.title || '')
  const [project, setProject] = useState(task?.project || projects[0]?.name || 'Personal')
  const [dueDate, setDueDate] = useState(task?.dueDate ?? initialDueDate ?? (task?.due === 'No deadline' ? '' : task?.due === 'Tomorrow' ? dateOffset(1) : dateOffset(0)))
  const [priority, setPriority] = useState(task?.priority || 'Medium')
  const [assignee, setAssignee] = useState(task?.assignee || '')
  const [estimatedMinutes, setEstimatedMinutes] = useState(task?.estimatedMinutes || 0)
  const [actualMinutes, setActualMinutes] = useState(task?.actualMinutes || 0)
  const [recurrence, setRecurrence] = useState(task?.recurrence || 'Never')
  const [recurrenceRule, setRecurrenceRule] = useState(() => normalizeRecurrenceRule(task?.recurrenceRule))
  const [category, setCategory] = useState(task?.category || 'General')
  const [tags, setTags] = useState(task?.tags?.join(', ') || '')
  const [subtasks, setSubtasks] = useState((task?.subtasks || []).map(item => item.text).join('\n'))
  const [notes, setNotes] = useState(task?.notes || '')
  const [links, setLinks] = useState((task?.links || []).join('\n'))
  const [dependencies, setDependencies] = useState(task?.dependencies || [])
  const [parentTaskId, setParentTaskId] = useState(task?.parentTaskId || '')
  const [comments, setComments] = useState(task?.comments || [])
  const [comment, setComment] = useState('')
  const [attachments, setAttachments] = useState(task?.attachments || [])
  const applyTaskTemplate = id => {
    const template = taskTemplates.find(item => String(item.id) === String(id))
    if (!template) return
    setPriority(template.priority)
    setCategory(template.category)
    setTags(template.tags.join(', '))
    setRecurrence(template.recurrence)
    setRecurrenceRule(template.recurrenceRule)
    setEstimatedMinutes(template.estimatedMinutes)
    setSubtasks(template.subtasks.map(item => item.text).join('\n'))
    setNotes(template.notes)
    setError('')
  }
  const [error, setError] = useState('')
  const fileRef = useRef(null)
  useEffect(() => { const close = event => event.key === 'Escape' && onClose(); window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close) }, [onClose])
  const addAttachment = event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > 300 * 1024) { setError('Attachments must be 300 KB or smaller to fit safely in your local workspace.'); return }
    const reader = new FileReader()
    reader.onload = () => setAttachments(current => [...current, { name: file.name.slice(0, 120), type: file.type, size: file.size, data: reader.result }].slice(0, 10))
    reader.onerror = () => setError('This file could not be read. Try another file.')
    reader.readAsDataURL(file)
  }
  const save = event => {
    event.preventDefault()
    if (!title.trim()) { setError('Enter a task name.'); return }
    const deadlineError = taskDeadlineInputError(dueDate)
    if (deadlineError) { setError(deadlineError); return }
    const timeError = taskTimeInputError(estimatedMinutes, 'Estimated time') || taskTimeInputError(actualMinutes, 'Actual time')
    if (timeError) { setError(timeError); return }
    const rawLinks = links.split('\n').map(value => value.trim()).filter(Boolean)
    if (normalizeTaskLinks(rawLinks).length !== rawLinks.length) { setError('Each task link must be a valid http or https URL.'); return }
    const selectedDependencies = dependencies.filter(id => String(id) !== String(task?.id))
    onSave({ title, project, assignee: assignee.trim(), dueDate, priority, estimatedMinutes: Number(estimatedMinutes) || 0, actualMinutes: Number(actualMinutes) || 0, category, tags, recurrence, recurrenceRule, notes, links: rawLinks, parentTaskId, subtasks: subtasks.split('\n').map(text => text.trim()).filter(Boolean).map((text, index) => ({ id: `subtask-${index}`, text, done: task?.subtasks?.find(item => item.text === text)?.done || false })), dependencies: selectedDependencies, comments: [...comments, ...(comment.trim() ? [{ id: Date.now(), text: comment.trim(), date: dateOffset(0) }] : [])], attachments })
  }
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}><form className="add-task-modal task-detail-modal" role="dialog" aria-modal="true" aria-labelledby="task-dialog-title" onSubmit={save} noValidate>
    <div className="modal-top"><span className="stat-icon lavender"><ListTodo size={18} /></span><button type="button" className="icon-button subtle" onClick={onClose} aria-label="Close"><X size={19} /></button></div>
    <div className="section-overline">A SMALL STEP FORWARD</div><h2 id="task-dialog-title">{task ? 'Update your task' : 'Create a task'}</h2><p>Plan the details, links, and next steps for this task.</p>
    {!task && taskTemplates.length > 0 && <label className="task-input-label" htmlFor="task-template-select">Start from a task template<select id="task-template-select" defaultValue="" onChange={event => applyTaskTemplate(event.target.value)}><option value="">Choose a template</option>{taskTemplates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}</select></label>}
    <label className="task-input-label" htmlFor="new-task">Task name</label><input id="new-task" autoFocus required value={title} onChange={event => setTitle(event.target.value)} placeholder="e.g. Polish the landing page" maxLength={120} />
    <div className="task-form-grid"><label><span>Project</span><select value={project} onChange={event => setProject(event.target.value)}><option>Personal</option>{projects.map(item => <option key={item.name}>{item.name}</option>)}</select></label><label><span>Assignee</span><select aria-label="Assign task to workspace member" value={assignee} onChange={event => setAssignee(event.target.value)}><option value="">Unassigned</option>{members.map(member => <option key={member} value={member}>{member}</option>)}</select></label><label><span>Parent task</span><select aria-label="Parent task" value={parentTaskId} onChange={event => setParentTaskId(event.target.value)}><option value="">No parent</option>{tasks.filter(item => String(item.id) !== String(task?.id) && !item.archivedAt).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><label><span>Due date</span><input type="date" value={dueDate} onChange={event => setDueDate(event.target.value)} /></label><label><span>Priority</span><select value={priority} onChange={event => setPriority(event.target.value)}>{['Low', 'Medium', 'High'].map(option => <option key={option}>{option}</option>)}</select></label><label><span>Repeat</span><select value={recurrence} onChange={event => setRecurrence(event.target.value)}>{['Never', 'Daily', 'Weekly', 'Monthly', 'Custom'].map(option => <option key={option}>{option}</option>)}</select></label></div>
    {recurrence === 'Custom' && <div className="task-form-grid task-time-fields"><label><span>Repeat every</span><input type="number" min="1" max="365" value={recurrenceRule.interval} onChange={event => setRecurrenceRule(current => normalizeRecurrenceRule({ ...current, interval: Number(event.target.value) }))} /></label><label><span>Interval unit</span><select value={recurrenceRule.frequency} onChange={event => setRecurrenceRule(current => normalizeRecurrenceRule({ ...current, frequency: event.target.value }))}>{['Daily', 'Weekly', 'Monthly'].map(value => <option key={value}>{value}</option>)}</select></label>{recurrenceRule.frequency === 'Weekly' && <fieldset className="recurrence-weekdays"><legend>Repeat on</legend>{[['Sun',0],['Mon',1],['Tue',2],['Wed',3],['Thu',4],['Fri',5],['Sat',6]].map(([label, day]) => <label key={day}><input type="checkbox" checked={recurrenceRule.weekdays.includes(day)} onChange={event => setRecurrenceRule(current => normalizeRecurrenceRule({ ...current, weekdays: event.target.checked ? [...current.weekdays, day] : current.weekdays.filter(value => value !== day) }))} />{label}</label>)}</fieldset>}</div>}{recurrence !== 'Never' && <div className="task-form-grid task-time-fields"><label><span>Repeat until</span><input type="date" value={recurrenceRule.endDate} onChange={event => setRecurrenceRule(current => normalizeRecurrenceRule({ ...current, endDate: event.target.value }))} /></label><label><span>Maximum occurrences</span><input type="number" min="0" max="1000" value={recurrenceRule.maxOccurrences || ''} placeholder="No limit" onChange={event => setRecurrenceRule(current => normalizeRecurrenceRule({ ...current, maxOccurrences: Number(event.target.value) }))} /></label></div>}
    <div className="task-form-grid task-time-fields"><label><span>Estimated time (minutes)</span><input type="number" min="0" max="100000" value={estimatedMinutes} onChange={event => setEstimatedMinutes(event.target.value)} /></label><label><span>Actual time logged (minutes)</span><input type="number" min="0" max="100000" value={actualMinutes} onChange={event => setActualMinutes(event.target.value)} /></label></div>
    <label className="task-input-label project-type-label" htmlFor="task-category">Category</label><input className="project-category-select" id="task-category" list="task-category-options" value={category} onChange={event => setCategory(event.target.value)} maxLength={32} /><datalist id="task-category-options">{['General', 'Feature', 'Bug', 'Refactor', 'Documentation', 'Research'].map(option => <option key={option} value={option} />)}</datalist>
    <label className="task-input-label project-type-label" htmlFor="task-tags">Tags <span className="field-hint">comma separated</span></label><input id="task-tags" value={tags} onChange={event => setTags(event.target.value)} placeholder="e.g. frontend, urgent" maxLength={180} />
    <label className="task-input-label project-type-label" htmlFor="task-checklist"><ListChecks size={14} /> Checklist <span className="field-hint">one item per line</span></label><textarea id="task-checklist" rows="3" value={subtasks} onChange={event => setSubtasks(event.target.value)} placeholder="Break the task into small steps" />
    <label className="task-input-label project-type-label" htmlFor="task-notes">Notes</label><textarea id="task-notes" rows="3" maxLength={5000} value={notes} onChange={event => setNotes(event.target.value)} placeholder="Context, acceptance criteria, or reminders" />
    <label className="task-input-label project-type-label" htmlFor="task-links"><Link2 size={14} /> Links <span className="field-hint">one http(s) link per line</span></label><textarea id="task-links" rows="2" value={links} onChange={event => setLinks(event.target.value)} placeholder="https://example.com/spec" />
    {tasks.filter(item => String(item.id) !== String(task?.id) && !item.archivedAt).length > 0 && <fieldset className="task-dependencies"><legend>Depends on</legend>{tasks.filter(item => String(item.id) !== String(task?.id) && !item.archivedAt).map(item => <label key={item.id}><input type="checkbox" checked={dependencies.some(id => String(id) === String(item.id))} onChange={event => { if (event.target.checked && wouldCreateDependencyCycle(tasks, task?.id, item.id)) { setError('This dependency would create a cycle.'); return } setDependencies(current => event.target.checked ? [...current, item.id] : current.filter(id => String(id) !== String(item.id))); setError('') }} />{item.title}{item.done ? ' · complete' : ''}</label>)}</fieldset>}
    <div className="task-detail-tools"><div><label className="task-input-label" htmlFor="task-file"><Paperclip size={14} /> Attach a file <span className="field-hint">max 300 KB</span></label><input ref={fileRef} id="task-file" type="file" onChange={addAttachment} /></div>{attachments.length > 0 && <ul className="task-attachment-list">{attachments.map((file, index) => <li key={`${file.name}-${index}`}><a href={file.data} download={file.name}>{file.name}</a><button type="button" className="text-button" onClick={() => setAttachments(items => items.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></li>)}</ul>}</div>
    <div className="task-comments"><div className="task-input-label"><MessageSquare size={14} /> Comments and notes</div>{comments.slice(-5).map(item => <p className="task-comment" key={item.id}>{item.text}<small>{item.date}</small></p>)}<textarea rows="2" value={comment} onChange={event => setComment(event.target.value)} placeholder="Add a comment" maxLength={1000} /></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {!task && <button type="button" className="text-button" onClick={() => onSaveTemplate({ priority, category, tags, recurrence, recurrenceRule, estimatedMinutes, subtasks: subtasks.split('\n').map(text => text.trim()).filter(Boolean).map((text, index) => ({ id: `template-step-${index}`, text })), notes })}>Save these task settings as a template</button>}
    <div className="modal-actions"><button type="button" className="cancel-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button">{task ? <Check size={16} /> : <Plus size={16} />}{task ? 'Save changes' : 'Add task'}</button></div>
  </form></div>
}
function ProjectDialog({ project, onClose, onSave }) {
  const [name, setName] = useState(project?.name || '')
  const [tag, setTag] = useState(project?.tag || 'DEVELOPMENT')
  const [targetDate, setTargetDate] = useState(project?.targetDate || '')
  const [milestones, setMilestones] = useState(normalizeMilestones(project?.milestones))
  const [statuses, setStatuses] = useState(normalizeProjectStatuses(project?.statuses).slice(1, -1).join('\n'))
  useEffect(() => { const close = event => event.key === 'Escape' && onClose(); window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close) }, [onClose])
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}><form className="add-task-modal" onSubmit={event => { event.preventDefault(); onSave({ name, tag, targetDate, milestones: normalizeMilestones(milestones), statuses: normalizeProjectStatuses(statuses) }) }}><div className="modal-top"><span className="stat-icon mint"><FolderKanban size={18} /></span><button type="button" className="icon-button subtle" onClick={onClose} aria-label="Close"><X size={19} /></button></div><div className="section-overline">GIVE YOUR IDEA A HOME</div><h2>{project ? 'Edit project' : 'Create a project'}</h2><p>Set up a dedicated space to plan the work and track each stage.</p><label className="task-input-label" htmlFor="project-name">Project name</label><input id="project-name" autoFocus required value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Portfolio refresh" maxLength={50} /><label className="task-input-label project-type-label" htmlFor="project-tag">Category</label><select className="project-category-select" id="project-tag" value={tag} onChange={event => setTag(event.target.value)}>{['DEVELOPMENT', 'DESIGN', 'DOCS', 'PERSONAL', 'RESEARCH'].map(option => <option key={option}>{option}</option>)}</select><label className="task-input-label project-type-label" htmlFor="project-target">Target date</label><input id="project-target" type="date" value={targetDate} onChange={event => setTargetDate(event.target.value)} /><div className="milestone-editor"><label className="task-input-label">Milestones <span className="field-hint">title, description, due date and completion</span></label>{milestones.map((item, index) => <fieldset className="milestone-fields" key={item.id}><legend>Milestone {index + 1}</legend><input aria-label={`Milestone ${index + 1} title`} placeholder="Title" maxLength={100} value={item.title} onChange={event => setMilestones(items => items.map((milestone, row) => row === index ? { ...milestone, title: event.target.value } : milestone))} /><textarea aria-label={`Milestone ${index + 1} description`} placeholder="Description" maxLength={500} rows="2" value={item.description} onChange={event => setMilestones(items => items.map((milestone, row) => row === index ? { ...milestone, description: event.target.value } : milestone))} /><input aria-label={`Milestone ${index + 1} due date`} type="date" value={item.dueDate} onChange={event => setMilestones(items => items.map((milestone, row) => row === index ? { ...milestone, dueDate: event.target.value } : milestone))} /><label><input type="checkbox" checked={item.done} onChange={event => setMilestones(items => items.map((milestone, row) => row === index ? { ...milestone, done: event.target.checked } : milestone))} /> Complete</label><button type="button" className="text-button delete-action" onClick={() => setMilestones(items => items.filter((_, row) => row !== index))}>Remove milestone</button></fieldset>)}{milestones.length < 8 && <button type="button" className="cancel-button" onClick={() => setMilestones(items => [...items, { id: `milestone-${Date.now()}`, title: '', description: '', dueDate: '', done: false }])}>Add milestone</button>}</div><label className="task-input-label project-type-label" htmlFor="project-statuses">Workflow stages <span className="field-hint">custom middle stages, one per line</span></label><textarea id="project-statuses" rows="2" maxLength={300} value={statuses} onChange={event => setStatuses(event.target.value)} placeholder="In progress\nIn review" /><p className="field-hint">Todo and Done stay available; the board adds these stages between them.</p><div className="modal-actions"><button type="button" className="cancel-button" onClick={onClose}>Cancel</button><button type="submit" className="primary-button">{project ? <Check size={16} /> : <Plus size={16} />}{project ? 'Save project' : 'Create project'}</button></div></form></div>
}

export default App
