import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQuickActionConfirmation,
  defaultQuickEventWindow,
  formatLocalDateTimeInput,
  validateQuickDocInput,
  validateQuickEventInput,
  validateQuickTaskInput,
} from './quick-action-helpers';

test('defaultQuickEventWindow returns chronological local datetime strings 1h apart', () => {
  const fixedNow = new Date(2026, 10, 30, 9, 25, 0, 0).getTime();
  const win = defaultQuickEventWindow(fixedNow);
  assert.equal(win.startLocal, formatLocalDateTimeInput(new Date(2026, 10, 30, 10, 0, 0, 0)));
  assert.equal(win.endLocal, formatLocalDateTimeInput(new Date(2026, 10, 30, 11, 0, 0, 0)));
});

test('validateQuickDocInput enforces non-empty title and trims content', () => {
  const invalid = validateQuickDocInput({ title: '   ', initialContent: 'hello' });
  assert.equal(invalid.ok, false);

  const valid = validateQuickDocInput({ title: '  Q3 Site Audit  ', initialContent: '  Summary notes  ' });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.title, 'Q3 Site Audit');
    assert.equal(valid.value.initialContent, 'Summary notes');
  }
});

test('validateQuickTaskInput enforces title and falls back to @default task list', () => {
  const empty = validateQuickTaskInput({ title: '', notes: '', taskListId: '' });
  assert.equal(empty.ok, false);

  const valid = validateQuickTaskInput({ title: '  Approve steel batch  ', notes: '  Call vendor ', taskListId: '' });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.title, 'Approve steel batch');
    assert.equal(valid.value.notes, 'Call vendor');
    assert.equal(valid.value.taskListId, '@default');
  }
});

test('validateQuickEventInput validates required summary and chronological start/end window', () => {
  const noSummary = validateQuickEventInput({
    summary: ' ',
    startLocal: '2026-11-30T10:00',
    endLocal: '2026-11-30T11:00',
    location: '',
    description: '',
  });
  assert.equal(noSummary.ok, false);

  const inverted = validateQuickEventInput({
    summary: 'Review meeting',
    startLocal: '2026-11-30T12:00',
    endLocal: '2026-11-30T11:00',
    location: '',
    description: '',
  });
  assert.equal(inverted.ok, false);

  const valid = validateQuickEventInput({
    summary: '  Dispatch review  ',
    startLocal: '2026-11-30T10:00',
    endLocal: '2026-11-30T11:00',
    location: '  Bhopal HQ  ',
    description: '  Weekly check-in  ',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.summary, 'Dispatch review');
    assert.equal(valid.value.location, 'Bhopal HQ');
    assert.equal(valid.value.description, 'Weekly check-in');
    assert.ok(valid.value.startIso.endsWith('Z'));
    assert.ok(valid.value.endIso.endsWith('Z'));
  }
});

test('buildQuickActionConfirmation formats explicit confirmation metadata per service', () => {
  const docConfirm = buildQuickActionConfirmation('doc', 'Project Brief');
  assert.equal(docConfirm.service, 'Google Docs');
  assert.equal(docConfirm.destructive, false);
  assert.match(docConfirm.title, /Create document "Project Brief" in Google Docs\?/);

  const taskConfirm = buildQuickActionConfirmation('task', 'Check dispatch gate');
  assert.equal(taskConfirm.service, 'Google Tasks');
  assert.match(taskConfirm.title, /Create task "Check dispatch gate" in Google Tasks\?/);

  const calConfirm = buildQuickActionConfirmation('event', 'Client sync', 'Custom calendar detail');
  assert.equal(calConfirm.service, 'Google Calendar');
  assert.equal(calConfirm.description, 'Custom calendar detail');
});
