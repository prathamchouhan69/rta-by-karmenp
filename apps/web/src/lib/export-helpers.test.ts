import assert from 'node:assert/strict';
import test from 'node:test';
import {
  escapeCsvCell,
  formatFileSize,
  formatSummaryDocumentText,
  sanitizeDownloadName,
  toCsv,
  triggerBrowserDownload,
} from './export-helpers';

test('formatFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatFileSize(0), '0 B');
  assert.equal(formatFileSize(-5), '0 B');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(1536), '1.5 KB');
  assert.equal(formatFileSize(25600), '25 KB');
  assert.equal(formatFileSize(2_621_440), '2.5 MB');
});

test('sanitizeDownloadName strips unsafe characters and normalizes extensions', () => {
  assert.equal(sanitizeDownloadName('Kolar / Challans: Nov 2026', 'csv'), 'Kolar-Challans-Nov-2026.csv');
  assert.equal(sanitizeDownloadName('report.csv', 'csv'), 'report.csv');
  assert.equal(sanitizeDownloadName('   ...   ', 'txt'), 'karm-export.txt');
});

test('escapeCsvCell handles commas, quotes, newlines, and formula prefixes safely', () => {
  assert.equal(escapeCsvCell('Bhopal, MP'), '"Bhopal, MP"');
  assert.equal(escapeCsvCell('Say "Hi"'), '"Say ""Hi"""');
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+42'), "'+42");
  assert.equal(escapeCsvCell(null), '');
});

test('toCsv builds RFC-4180 CRLF output aligned with header columns', () => {
  const csv = toCsv(['Ref', 'Amount', 'Party'], [
    ['INV-01', 1200, 'Apex "Infra", Ltd'],
    ['INV-02', '=CMD'],
  ]);
  assert.equal(
    csv,
    'Ref,Amount,Party\r\nINV-01,1200,"Apex ""Infra"", Ltd"\r\nINV-02,\'=CMD,',
  );
});

test('formatSummaryDocumentText builds readable structured summary text', () => {
  const text = formatSummaryDocumentText(
    'GSTR-3B Summary',
    { Reference: 'GST-2026-01', Status: 'filed' },
    [{ heading: 'Notes', lines: ['Verified against Zoho Books.'] }],
  );
  assert.match(text, /GSTR-3B Summary/);
  assert.match(text, /Reference: GST-2026-01/);
  assert.match(text, /Notes\n-{8}\nVerified against Zoho Books\./);
});

test('triggerBrowserDownload returns false safely outside browser DOM', () => {
  assert.equal(triggerBrowserDownload('sample.csv', 'a,b\r\n1,2'), false);
});
