export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function sanitizeDownloadName(name: string, ext?: string): string {
  const cleaned = name
    .trim()
    .replace(/[\0<>:"/\\|?*\x00-\x1f]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');

  const base = cleaned || 'karm-export';
  if (!ext) return base;
  const normalizedExt = ext.startsWith('.') ? ext.slice(1).toLowerCase() : ext.toLowerCase();
  if (!normalizedExt) return base;
  return base.toLowerCase().endsWith(`.${normalizedExt}`) ? base : `${base}.${normalizedExt}`;
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  const dataLines = rows.map((row) =>
    headers.map((_, idx) => escapeCsvCell(idx < row.length ? row[idx] : '')).join(','),
  );
  return [headerLine, ...dataLines].join('\r\n');
}

export function formatSummaryDocumentText(
  title: string,
  meta: Record<string, string>,
  sections: Array<{ heading: string; lines: string[] }> = [],
): string {
  const out: string[] = [title.trim() || 'KARM Record', '='.repeat(Math.max(12, title.trim().length)), ''];
  for (const [key, value] of Object.entries(meta)) {
    out.push(`${key}: ${value}`);
  }
  for (const section of sections) {
    out.push('', section.heading, '-'.repeat(Math.max(8, section.heading.length)));
    for (const line of section.lines) {
      out.push(line);
    }
  }
  out.push('');
  return out.join('\n');
}

export function triggerBrowserDownload(
  filename: string,
  content: string,
  mimeType = 'text/csv;charset=utf-8',
): boolean {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return false;
  }
  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = sanitizeDownloadName(filename);
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}
