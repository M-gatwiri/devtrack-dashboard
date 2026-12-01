import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateStreak, dateOffset, dueDateLabel, filterTasks, normalizeTaskTags, normalizeTasks } from '../src/lib/productivity.js'

const referenceDate = new Date(2026, 11, 1, 12)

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
