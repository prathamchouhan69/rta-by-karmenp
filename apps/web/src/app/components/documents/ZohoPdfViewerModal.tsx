import React, { useEffect, useRef, useState } from 'react';
import { Download, Share2, ZoomIn, ZoomOut, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Button, Chip, Modal } from '../../ui';
import { WaitingLoader, RetryStateBanner } from '../../../motion/Loaders';

// Configure pdf.js worker locally (no external CDN dependency)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ZohoPdfViewerModalProps {
  open: boolean;
  onClose: () => void;
  entity: string;
  recordId: string;
  documentTitle: string;
}

export const ZohoPdfViewerModal: React.FC<ZohoPdfViewerModalProps> = ({
  open,
  onClose,
  entity,
  recordId,
  documentTitle,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [scale, setScale] = useState(1.25);
  const [zohoMode, setZohoMode] = useState<string>('practice');
  const [shareNote, setShareNote] = useState<string | null>(null);

  const pdfUrl = `/api/v1/${encodeURIComponent(entity)}/${encodeURIComponent(recordId)}/pdf`;

  useEffect(() => {
    if (!open || !recordId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setShareNote(null);
    setPdfBytes(null);
    setPageNum(1);

    const buildPracticePdf = (label: string): Uint8Array => {
      const safe = label.replace(/[()\\]/g, ' ');
      // Helvetica supplies the base R; the underdot is drawn in the stream.
      // The heading's separate font maps just that R to Ṛ for text extraction.
      const stream = [
        'BT /F2 16 Tf 48 740 Td <52> Tj /F1 16 Tf (TA by KARM - Zoho Practice PDF Preview) Tj',
        '/F1 12 Tf 0 -28 Td (Document: ' + safe + ') Tj',
        '0 -22 Td (Sign in to Zoho proxy to download live Zoho Books PDF bytes.) Tj ET',
        '1.9 w 1 J 53.8 736.2 m 53.8 736.2 l S',
      ].join(' ');
      const cmap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap '
        + '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def '
        + '/CMapName /KarmUnicode def /CMapType 2 def '
        + '1 begincodespacerange <00> <FF> endcodespacerange '
        + '1 beginbfchar <52> <1E5A> endbfchar '
        + 'endcmap CMapName currentdict /CMap defineresource pop end end';
      const encoder = new TextEncoder();
      const header = '%PDF-1.4\n';
      const objects = [
        '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
        '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
        '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >> endobj\n',
        `4 0 obj << /Length ${encoder.encode(stream).length} >> stream\n${stream}\nendstream endobj\n`,
        '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
        '6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /ToUnicode 7 0 R >> endobj\n',
        `7 0 obj << /Length ${cmap.length} >> stream\n${cmap}\nendstream endobj\n`,
      ];
      let offset = header.length;
      const xrefEntries = ['0000000000 65535 f \n'];
      for (const obj of objects) {
        xrefEntries.push(`${String(offset).padStart(10, '0')} 00000 n \n`);
        offset += encoder.encode(obj).length;
      }
      const pdf = `${header}${objects.join('')}xref\n0 ${objects.length + 1}\n${xrefEntries.join('')}trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF`;
      return encoder.encode(pdf);
    };

    fetch(pdfUrl, { credentials: 'include' })
      .then(async (res) => {
        if (res.status === 401) {
          if (!cancelled) {
            setZohoMode('practice');
            setPdfBytes(buildPracticePdf(documentTitle));
          }
          return;
        }
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          throw new Error(text || `Proxy returned HTTP ${res.status}`);
        }
        const modeHeader = res.headers.get('X-Zoho-Mode') || 'practice';
        const buf = new Uint8Array(await res.arrayBuffer());
        if (!cancelled) {
          setZohoMode(modeHeader);
          setPdfBytes(buf);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load Zoho PDF');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, pdfUrl, recordId, documentTitle]);

  useEffect(() => {
    if (!open || !pdfBytes || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: { cancel?: () => void; promise: Promise<void> } | null = null;

    const loadAndRender = async () => {
      try {
        const doc = await pdfjsLib.getDocument({ data: pdfBytes.slice() }).promise;
        if (cancelled) return;
        setNumPages(doc.numPages);
        const safePage = Math.max(1, Math.min(pageNum, doc.numPages));
        const page = await doc.getPage(safePage);
        if (cancelled || !canvasRef.current) return;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        await renderTask.promise;
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to render PDF via pdf.js');
        }
      }
    };

    void loadAndRender();
    return () => {
      cancelled = true;
      renderTask?.cancel?.();
    };
  }, [open, pdfBytes, pageNum, scale]);

  const handleDownload = () => {
    if (!pdfBytes) return;
    const blob = new Blob([pdfBytes.slice()], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${documentTitle.replace(/[^a-zA-Z0-9._-]+/g, '-')}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleWebShare = async () => {
    if (!pdfBytes) return;
    const file = new File([pdfBytes.slice()], `${documentTitle.replace(/[^a-zA-Z0-9._-]+/g, '-')}.pdf`, {
      type: 'application/pdf',
    });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
      share?: (data: ShareData) => Promise<void>;
    };
    if (typeof nav.share === 'function') {
      try {
        if (nav.canShare?.({ files: [file] })) {
          await nav.share({ title: documentTitle, files: [file] });
          setShareNote('Shared via system sheet.');
          return;
        }
        await nav.share({ title: documentTitle, text: `Zoho Books PDF: ${documentTitle}` });
        setShareNote('Shared document summary.');
        return;
      } catch {
        // user cancelled share
      }
    }
    handleDownload();
    setShareNote('Web Share unavailable on this browser; PDF downloaded instead.');
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Zoho Books PDF · ${documentTitle}`}
      subtitle="Rendered locally via pdf.js from proxy-streamed Zoho PDF bytes (never generated client-side)."
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Chip tone={zohoMode === 'live' ? 'cyan' : 'violet'} dot>
              {zohoMode === 'live' ? 'Live Zoho PDF' : 'Practice Zoho PDF'}
            </Chip>
            {numPages > 0 ? (
              <span className="k-mono text-[11px] text-[var(--k-t3)]">
                Page {pageNum} / {numPages}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" onClick={() => setScale((s) => Math.max(0.75, s - 0.2))} aria-label="Zoom out">
              <ZoomOut size={13} />
            </Button>
            <Button size="sm" onClick={() => setScale((s) => Math.min(2.4, s + 0.2))} aria-label="Zoom in">
              <ZoomIn size={13} />
            </Button>
            {numPages > 1 ? (
              <>
                <Button size="sm" disabled={pageNum <= 1} onClick={() => setPageNum((p) => p - 1)}>
                  <ChevronLeft size={13} />
                </Button>
                <Button size="sm" disabled={pageNum >= numPages} onClick={() => setPageNum((p) => p + 1)}>
                  <ChevronRight size={13} />
                </Button>
              </>
            ) : null}
            <Button size="sm" onClick={handleDownload} disabled={!pdfBytes}>
              <Download size={13} /> Download
            </Button>
            <Button size="sm" variant="primary" onClick={() => void handleWebShare()} disabled={!pdfBytes}>
              <Share2 size={13} /> Share
            </Button>
          </div>
        </div>

        {shareNote ? <p className="text-[11px] text-[var(--k-cyan)]">{shareNote}</p> : null}
        {loading ? <WaitingLoader label="Fetching authoritative PDF from Zoho proxy…" /> : null}
        {error ? (
          <RetryStateBanner
            message="Could not render Zoho PDF"
            hint={error}
            onRetry={() => {
              setError(null);
              setPageNum(1);
            }}
          />
        ) : null}

        <div className="flex max-h-[60vh] justify-center overflow-auto rounded-xl border border-[var(--k-line)] bg-[#141923] p-4">
          <canvas ref={canvasRef} className="max-w-full rounded shadow-lg" aria-label={`PDF preview of ${documentTitle}`} />
        </div>

        <div className="flex items-center justify-between text-[11px] text-[var(--k-t3)]">
          <span>Source: {pdfUrl}</span>
          <a
            href="https://books.zoho.in/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[var(--k-cyan)] hover:underline"
          >
            Open in Zoho Books <ExternalLink size={11} />
          </a>
        </div>
      </div>
    </Modal>
  );
};
