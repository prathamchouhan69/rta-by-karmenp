import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORKSPACE_SCOPES,
  encodeEmailRfc2822,
  formatSheetRange,
  classifyDriveMimeType,
  extractDocPlainText,
  getDocAppendIndex,
  extractGmailHeader,
  buildConfirmationSummary,
  hasOpenBalance,
  isSafeHttpUrl,
  assertValidChatSpaceName,
  assertValidChatMessageName,
  assertValidPersonResourceName,
} from './workspace-helpers.ts';

test('WORKSPACE_SCOPES excludes enterprise/app-only scopes rejected by OAuth brand', () => {
  const joined = WORKSPACE_SCOPES.join('\n');
  assert.equal(joined.includes('/auth/keep'), false);
  assert.equal(joined.includes('/auth/chat.app.'), false);
  assert.equal(joined.includes('/auth/chat.admin.'), false);
  assert.equal(joined.includes('/auth/chat.import'), false);
  assert.equal(joined.includes('/auth/chat.memberships.app'), false);
  assert.equal(WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/drive'), true);
  assert.equal(WORKSPACE_SCOPES.includes('https://www.googleapis.com/auth/spreadsheets'), true);
});

test('encodeEmailRfc2822 outputs valid base64url UTF-8 RFC-2822 payload', () => {
  const encoded = encodeEmailRfc2822({
    to: 'ops@example.com',
    cc: 'audit@example.com',
    subject: 'Dispatch Update — ₹1,25,000',
    body: 'Hello team,\nReady for site delivery.',
  });
  assert.equal(/[+/=]/.test(encoded), false);
  const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const decoded = Buffer.from(b64, 'base64').toString('utf8');
  assert.match(decoded, /^To: ops@example\.com/m);
  assert.match(decoded, /^Cc: audit@example\.com/m);
  assert.match(decoded, /^Subject: Dispatch Update — ₹1,25,000/m);
  assert.match(decoded, /Ready for site delivery\./);
});

test('formatSheetRange quotes sheet names containing spaces or punctuation cleanly', () => {
  assert.equal(formatSheetRange('Ledger2026', 'A1:D20'), 'Ledger2026!A1:D20');
  assert.equal(formatSheetRange("Site 'Kolar' Q4", 'A1:Z50'), "'Site ''Kolar'' Q4'!A1:Z50");
  assert.equal(formatSheetRange('', 'B2:E10'), 'B2:E10');
});

test('classifyDriveMimeType categorizes Google Workspace and binary files', () => {
  assert.deepEqual(classifyDriveMimeType('application/vnd.google-apps.spreadsheet'), {
    kind: 'Google Sheet',
    tone: 'violet',
  });
  assert.deepEqual(classifyDriveMimeType('application/vnd.google-apps.folder'), {
    kind: 'Folder',
    tone: 'amber',
  });
  assert.deepEqual(classifyDriveMimeType('application/pdf'), {
    kind: 'PDF',
    tone: 'rose',
  });
});

test('extractDocPlainText and getDocAppendIndex handle Google Docs body content', () => {
  const doc = {
    body: {
      content: [
        { endIndex: 1 },
        {
          endIndex: 25,
          paragraph: {
            elements: [{ textRun: { content: 'Quarry Dispatch ' } }, { textRun: { content: 'Summary\n' } }],
          },
        },
      ],
    },
  };
  assert.equal(extractDocPlainText(doc), 'Quarry Dispatch Summary');
  assert.equal(getDocAppendIndex(doc), 24);
  assert.equal(getDocAppendIndex(undefined), 1);
});

test('extractGmailHeader matches case-insensitively', () => {
  const headers = [
    { name: 'Subject', value: 'GST Filing' },
    { name: 'From', value: 'accounts@karm.in' },
  ];
  assert.equal(extractGmailHeader(headers, 'subject'), 'GST Filing');
  assert.equal(extractGmailHeader(headers, 'Date'), '');
});

test('buildConfirmationSummary builds descriptive single and bulk confirmation metadata', () => {
  const single = buildConfirmationSummary({
    service: 'Google Drive',
    actionLabel: 'delete_file',
    verb: 'Delete',
    targets: ['Q4-Reconciliation.pdf'],
    destructive: true,
  });
  assert.equal(single.title, 'Delete "Q4-Reconciliation.pdf" in Google Drive?');
  assert.equal(single.destructive, true);
  assert.deepEqual(single.affectedItems, ['Q4-Reconciliation.pdf']);

  const bulk = buildConfirmationSummary({
    service: 'Google Drive',
    actionLabel: 'delete_files',
    verb: 'Delete',
    targets: ['a.pdf', 'b.pdf', 'c.pdf'],
    destructive: true,
  });
  assert.equal(bulk.title, 'Delete 3 items in Google Drive?');
  assert.equal(bulk.affectedItems.length, 3);
});

test('hasOpenBalance parses varied zero and positive numeric formats', () => {
  assert.equal(hasOpenBalance('0'), false);
  assert.equal(hasOpenBalance('0.00'), false);
  assert.equal(hasOpenBalance(' 0.0 '), false);
  assert.equal(hasOpenBalance(0), false);
  assert.equal(hasOpenBalance(null), false);
  assert.equal(hasOpenBalance('0.01'), true);
  assert.equal(hasOpenBalance('1,25,000.50'), true);
  assert.equal(hasOpenBalance(4500), true);
});

test('isSafeHttpUrl permits only http and https URLs', () => {
  assert.equal(isSafeHttpUrl('https://docs.google.com/document/d/123'), true);
  assert.equal(isSafeHttpUrl('http://localhost:3000/test'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,hi'), false);
  assert.equal(isSafeHttpUrl('not a url'), false);
  assert.equal(isSafeHttpUrl(null), false);
});

test('resource name assertions validate Google Chat and People resource paths', () => {
  assert.equal(assertValidChatSpaceName('spaces/AAAABBBB123'), 'spaces/AAAABBBB123');
  assert.throws(() => assertValidChatSpaceName('spaces/../users/me'));
  assert.equal(assertValidChatMessageName('spaces/AAA123/messages/msg_45.6'), 'spaces/AAA123/messages/msg_45.6');
  assert.throws(() => assertValidChatMessageName('spaces/AAA123/messages/../../x'));
  assert.equal(assertValidPersonResourceName('people/c123456789'), 'people/c123456789');
  assert.throws(() => assertValidPersonResourceName('people/me/connections?bad=1'));
});

