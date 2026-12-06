import assert from 'node:assert/strict';
import test from 'node:test';
import { visitBoardDay, visitScheduleLabel } from '../src/utils/visitSchedule.js';

test('onboarding visit has no appointment time and stays on its Kyiv creation day after edits', () => {
  const visit = { scheduled_datetime: null, created_at: '2026-12-06T22:20:00Z' };
  for (const updated_at of ['2026-12-06T23:00:00Z', '2026-12-10T23:59:00Z']) {
    const edited = { ...visit, updated_at };
    assert.equal(visitScheduleLabel(edited), 'Не заплановано');
    assert.equal(visitScheduleLabel(edited, true), 'Не заплановано');
    assert.equal(visitBoardDay(edited), '2026-12-07');
  }
  assert.equal(visitBoardDay({ updated_at: '2026-12-10T23:59:00Z' }), '');
});

test('an explicit appointment supplies both the label and the Kyiv deep-link day', () => {
  const visit = { scheduled_datetime: '2026-07-17T21:20:00Z', created_at: '2026-07-15T12:00:00Z' };
  assert.equal(visitBoardDay(visit), '2026-07-18');
  const display = new Date(visit.scheduled_datetime).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
  assert.equal(visitScheduleLabel(visit, true), display);
  assert.ok(visitScheduleLabel(visit).includes(display));
});
