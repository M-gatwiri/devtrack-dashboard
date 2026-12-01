export function dateOffset(days, base = new Date()) {
  const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function dueDateLabel(value, base = new Date()) {
  if (!value) return 'No deadline'
  if (value === dateOffset(0, base)) return 'Today'
  if (value === dateOffset(1, base)) return 'Tomorrow'
  return new Date(`${value}T12:00:00`).toLocaleDateString('en', { month: 'short', day: '2-digit' })
}

export function normalizeTasks(tasks, base = new Date()) {
  return tasks.map(task => {
    const dueDate = task.dueDate || (task.due === 'Today' ? dateOffset(0, base) : task.due === 'Tomorrow' ? dateOffset(1, base) : task.due === 'No deadline' ? '' : dateOffset(4, base))
    return { ...task, dueDate, due: dueDateLabel(dueDate, base), category: task.category || 'General', tags: normalizeTaskTags(task.tags) }
  })
}

export function normalizeTaskTags(value) {
  const tags = Array.isArray(value) ? value : String(value || '').split(',')
  return [...new Set(tags.map(tag => String(tag).trim().replace(/^#/, '').slice(0, 24)).filter(Boolean))].slice(0, 6)
}

export function calculateStreak(tasks, base = new Date()) {
  const completedDays = new Set(tasks.filter(task => task.completedAt).map(task => task.completedAt))
  let offset = completedDays.has(dateOffset(0, base)) ? 0 : 1
  let streak = 0
  while (completedDays.has(dateOffset(-offset, base))) { streak += 1; offset += 1 }
  return streak
}

export function filterTasks(tasks, { query = '', status = 'All tasks', priority = 'All priorities', sort = 'manual' } = {}, base = new Date()) {
  const search = query.trim().toLowerCase()
  const today = dateOffset(0, base)
  const priorityRank = { High: 0, Medium: 1, Low: 2 }
  const filtered = tasks.filter(task => {
    const matchesSearch = !search || `${task.title} ${task.project} ${task.priority} ${task.category || ''} ${(task.tags || []).join(' ')}`.toLowerCase().includes(search)
    const matchesPriority = priority === 'All priorities' || task.priority === priority
    const matchesStatus = status === 'All tasks'
      || (status === 'Today' && task.dueDate === today && !task.done)
      || (status === 'Upcoming' && Boolean(task.dueDate) && task.dueDate > today && !task.done)
      || (status === 'Overdue' && Boolean(task.dueDate) && task.dueDate < today && !task.done)
      || (status === 'Completed' && task.done)
    return matchesSearch && matchesPriority && matchesStatus
  })

  if (sort === 'priority') return filtered.sort((a, b) => (priorityRank[a.priority] ?? 3) - (priorityRank[b.priority] ?? 3))
  if (sort === 'dueDate') return filtered.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
  return filtered
}
