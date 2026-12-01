import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateStreak, dateOffset, dueDateLabel, normalizeTasks } from '../src/lib/productivity.js'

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
