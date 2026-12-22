import React, { useId, useRef, useState } from 'react';
import { MoreHorizontal, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { cx } from '../format';
import { IconArrowRight, IconDownload, IconFile } from '../../components/common/Icons';

export type FolderCardDoc = unknown;

export interface GlassFolderCardProps {
  type: 'folder' | 'file';
  name: string;
  subtitle?: string;
  badge?: string;
  count?: number;
  size?: string;
  date?: string;
  tone?: 'cyan' | 'violet' | 'amber';
  doc?: FolderCardDoc;
  onOpen?: (item: FolderCardDoc) => void;
  onAdd?: (item: FolderCardDoc) => void;
  onDownload?: (item: FolderCardDoc) => void;
  isSelected?: boolean;
  isOpen?: boolean;
  className?: string;
}

const TONE_STYLES: Record<
  'cyan' | 'violet' | 'amber',
  { accent: string; soft: string; glow: string; sheetGrad: string; sheetBorder: string }
> = {
  cyan: {
    accent: 'var(--k-cyan)',
    soft: 'var(--k-cyan-soft)',
    glow: 'rgba(56, 204, 220, 0.2)',
    sheetGrad: 'linear-gradient(135deg, rgba(56, 204, 220, 0.4), rgba(31, 155, 176, 0.22) 55%, rgba(157, 134, 245, 0.32))',
    sheetBorder: 'rgba(56, 204, 220, 0.34)',
  },
  violet: {
    accent: 'var(--k-violet)',
    soft: 'var(--k-violet-soft)',
    glow: 'rgba(157, 134, 245, 0.22)',
    sheetGrad: 'linear-gradient(135deg, rgba(157, 134, 245, 0.42), rgba(110, 76, 224, 0.24) 55%, rgba(56, 204, 220, 0.28))',
    sheetBorder: 'rgba(157, 134, 245, 0.34)',
  },
  amber: {
    accent: 'var(--k-amber)',
    soft: 'var(--k-amber-soft)',
    glow: 'rgba(221, 162, 86, 0.2)',
    sheetGrad: 'linear-gradient(135deg, rgba(221, 162, 86, 0.38), rgba(158, 93, 16, 0.22) 55%, rgba(157, 134, 245, 0.26))',
    sheetBorder: 'rgba(221, 162, 86, 0.34)',
  },
};

export const GlassFolderCard: React.FC<GlassFolderCardProps> = ({
  type,
  name,
  subtitle,
  badge,
  count,
  size,
  date,
  tone,
  doc,
  onOpen,
  onAdd,
  onDownload,
  isSelected = false,
  isOpen = false,
  className,
}) => {
  const { reducedMotion } = useApp();
  const clipUid = useId().replace(/:/g, '');
  const [isHovered, setIsHovered] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const cardRef = useRef<HTMLDivElement>(null);

  const resolvedTone = tone ?? (type === 'folder' ? 'amber' : 'cyan');
  const palette = TONE_STYLES[resolvedTone];
  const activeOpen = isOpen || isSelected;

  const handlePointerMove: React.PointerEventHandler<HTMLDivElement> = (e) => {
    if (reducedMotion || e.pointerType === 'touch') return;
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const deltaX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const deltaY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    setTilt({
      x: Math.max(-4.5, Math.min(4.5, deltaY * 3.4)),
      y: Math.max(-4.5, Math.min(4.5, -deltaX * 3.4)),
    });
  };

  const handlePointerLeave = () => {
    setIsHovered(false);
    setTilt({ x: 0, y: 0 });
  };

  const handleKeyDown: React.KeyboardEventHandler<HTMLDivElement> = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen?.(doc);
    }
  };

  const transformStyle = reducedMotion
    ? undefined
    : `perspective(920px) rotateX(${tilt.x.toFixed(2)}deg) rotateY(${tilt.y.toFixed(2)}deg) ${isHovered ? 'translateY(-3px)' : ''}`;

  if (type === 'folder') {
    const lifted = !reducedMotion && (isHovered || activeOpen);
    const backClipId = `karm-folder-back-${clipUid}`;
    const frontClipId = `karm-folder-front-${clipUid}`;

    return (
      <div
        ref={cardRef}
        className={cx(
          'group relative select-none cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)]',
          className,
        )}
        style={{
          transform: transformStyle,
          transformStyle: reducedMotion ? undefined : 'preserve-3d',
          transition: reducedMotion ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        onPointerEnter={() => setIsHovered(true)}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={() => onOpen?.(doc)}
        onKeyDown={handleKeyDown}
        tabIndex={0}
        role="button"
        aria-label={`${activeOpen ? 'Collapse' : 'Open'} folder ${name}`}
        aria-expanded={activeOpen}
        aria-pressed={isSelected}
      >
        {/* SVG clip paths for authentic curved folder backplate & stepped frosted front pocket */}
        <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
          <defs>
            <clipPath id={backClipId} clipPathUnits="objectBoundingBox">
              <path d="M 0,0.16 Q 0,0.08 0.05,0.08 L 0.42,0.08 C 0.47,0.08 0.50,0 0.56,0 L 0.94,0 Q 1,0 1,0.08 L 1,0.92 Q 1,1 0.94,1 L 0.06,1 Q 0,1 0,0.92 Z" />
            </clipPath>
            <clipPath id={frontClipId} clipPathUnits="objectBoundingBox">
              <path d="M 0,0.08 Q 0,0 0.06,0 L 0.34,0 C 0.40,0 0.43,0.09 0.50,0.09 L 0.94,0.09 Q 1,0.09 1,0.17 L 1,0.91 Q 1,1 0.94,1 L 0.06,1 Q 0,1 0,0.91 Z" />
            </clipPath>
          </defs>
        </svg>

        <div className="relative pt-11">
          {/* Folder back plate with top-right macOS tab */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 bottom-1"
            style={{
              background: 'color-mix(in srgb, var(--k-inset) 96%, var(--k-panel-solid))',
              clipPath: `url(#${backClipId})`,
              border: '1px solid var(--k-line-strong)',
              boxShadow: activeOpen ? `0 8px 28px ${palette.glow}` : undefined,
            }}
          />

          {/* Layered document sheets peeking out cleanly above the pocket & fanning on hover/open */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-4 right-5 top-3.5 h-16 rounded-t-xl border px-3 py-2"
            style={{
              background: palette.sheetGrad,
              borderColor: palette.sheetBorder,
              transform: lifted ? 'translateY(-10px) rotate(-1.8deg)' : 'translateY(0px) rotate(-0.5deg)',
              transition: reducedMotion ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <div className="flex items-center justify-between text-[9px] k-mono text-[var(--k-t1)] opacity-85">
              <span>{badge ?? 'FOLDER'}</span>
              <span>{date ?? 'Synced'}</span>
            </div>
            <div className="mt-1.5 h-1.5 w-3/4 rounded-full bg-[var(--k-line-strong)]" />
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-3 right-3.5 top-6 h-16 rounded-t-xl border px-3 py-2 shadow-sm"
            style={{
              background: 'color-mix(in srgb, var(--k-panel-solid) 94%, transparent)',
              borderColor: 'var(--k-line-strong)',
              transform: lifted ? 'translateY(-5px) rotate(1.3deg)' : 'translateY(0px) rotate(0.3deg)',
              transition: reducedMotion ? 'none' : 'transform 230ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <div className="h-1.5 w-1/2 rounded-full bg-[var(--k-line-strong)]" />
            <div className="mt-1.5 h-1.5 w-2/3 rounded-full bg-[var(--k-line)]" />
          </div>

          {/* Frosted glass front pocket — solid color-mix tint so peeking sheets stay cleanly tucked behind text */}
          <div
            className="relative z-10 flex min-h-[132px] flex-col justify-between p-4 pt-6 backdrop-blur-2xl"
            style={{
              background: activeOpen
                ? 'color-mix(in srgb, var(--k-panel-solid) 96%, transparent)'
                : 'color-mix(in srgb, var(--k-panel-solid) 91%, transparent)',
              clipPath: `url(#${frontClipId})`,
              boxShadow: activeOpen
                ? `0 12px 30px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.22)`
                : '0 8px 20px rgba(0,0,0,0.32), inset 0 1px 0 rgba(255,255,255,0.16)',
              borderTop: `1px solid ${activeOpen ? palette.accent : 'rgba(255,255,255,0.18)'}`,
              transform: !reducedMotion && activeOpen ? 'translateY(2px)' : undefined,
              transition: reducedMotion ? 'none' : 'box-shadow 200ms ease, transform 200ms ease',
            }}
          >
            {/* Subtle specular rim overlay inside pocket */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'linear-gradient(160deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.02) 38%, transparent 72%)',
              }}
            />

            <div className="relative flex items-start justify-between gap-2">
              <div className="min-w-0">
                {badge ? (
                  <div className="k-mono text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: palette.accent }}>
                    {badge}
                  </div>
                ) : null}
                <h4 className="k-title mt-0.5 truncate text-[14.5px] font-bold text-[var(--k-t1)]">{name}</h4>
                {subtitle ? (
                  <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--k-t3)]">{subtitle}</p>
                ) : null}
              </div>
            </div>

            <div className="relative mt-4 flex items-end justify-between gap-2">
              <div className="k-mono text-[11px] text-[var(--k-t2)]">
                {count !== undefined ? (
                  <span>
                    <strong className="text-[var(--k-t1)]">{count}</strong> {count === 1 ? 'item' : 'items'}
                  </span>
                ) : null}
                {date ? <span className="ml-2 text-[var(--k-t3)]">· {date}</span> : null}
              </div>

              {/* Signature lower-right squircle action button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onAdd) onAdd(doc);
                  else onOpen?.(doc);
                }}
                aria-label={onAdd ? `Create new item in ${name}` : `${activeOpen ? 'Collapse' : 'Open'} ${name}`}
                className={cx(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-[transform,opacity,background-color,border-color,color,box-shadow] active:scale-95 focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]',
                  activeOpen
                    ? 'border-[var(--k-cyan)] bg-[var(--k-cyan)] text-[#05141a] shadow-md'
                    : 'border-[var(--k-line-strong)] text-[var(--k-t1)] hover:border-[var(--k-cyan)] hover:text-[var(--k-cyan)]',
                )}
                style={!activeOpen ? { background: 'var(--k-inset)' } : undefined}
              >
                {onAdd ? (
                  <Plus size={15} />
                ) : activeOpen ? (
                  <IconArrowRight size={14} className="rotate-90" />
                ) : (
                  <MoreHorizontal size={15} />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      className={cx(
        'group relative flex flex-col overflow-hidden rounded-2xl border p-4 backdrop-blur-2xl outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)]',
        isSelected
          ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)]'
          : 'border-[var(--k-line)] bg-[var(--k-panel)]/85 hover:border-[var(--k-line-strong)]',
        className,
      )}
      style={{
        transform: transformStyle,
        boxShadow: isSelected
          ? `0 10px 26px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.18)`
          : 'inset 0 1px 0 rgba(255,255,255,0.1)',
        transition: reducedMotion ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease',
      }}
      onPointerEnter={() => setIsHovered(true)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={() => onOpen?.(doc)}
      onKeyDown={handleKeyDown}
      tabIndex={0}
      role="button"
      aria-label={`Open file ${name}`}
      aria-pressed={isSelected}
    >
      {/* Frosted textured top document strip */}
      <div
        aria-hidden="true"
        className="mb-3 h-2 w-full rounded-full"
        style={{ background: palette.sheetGrad }}
      />

      <div className="flex items-start gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--k-line)]"
          style={{ background: palette.soft, color: palette.accent }}
        >
          <IconFile size={18} />
        </div>
        <div className="min-w-0 flex-1 pr-2">
          <h4 className="k-title line-clamp-2 text-[13px] leading-snug text-[var(--k-t1)]">{name}</h4>
          {subtitle ? (
            <p className="mt-0.5 truncate text-[11px] text-[var(--k-t2)]">{subtitle}</p>
          ) : null}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 k-mono text-[10.5px] text-[var(--k-t3)]">
            {badge ? <span style={{ color: palette.accent }}>{badge}</span> : null}
            {size ? <span>{size}</span> : null}
            {date ? <span>{date}</span> : null}
          </div>
        </div>
      </div>

      <div className="mt-auto pt-3.5">
        <div className="flex items-center justify-between border-t border-[var(--k-line)]/55 pt-2.5">
          <span className="k-mono text-[10.5px] text-[var(--k-t3)]">Inspect file</span>
          {onDownload ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDownload(doc);
              }}
              aria-label={`Open PDF for ${name}`}
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--k-line-strong)] bg-[var(--k-panel-solid)]/90 text-[var(--k-t2)] transition-colors hover:border-[var(--k-cyan)] hover:text-[var(--k-cyan)]"
            >
              <IconDownload size={13} />
            </button>
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t3)] group-hover:text-[var(--k-cyan)]">
              <IconArrowRight size={13} />
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

interface GlassFolderCardsProps {
  folders: Array<{
    id: string;
    name: string;
    subtitle?: string;
    badge?: string;
    count: number;
    date?: string;
    tone?: 'cyan' | 'violet' | 'amber';
    doc?: FolderCardDoc;
  }>;
  files: Array<{
    id: string;
    name: string;
    subtitle?: string;
    badge?: string;
    size?: string;
    date?: string;
    tone?: 'cyan' | 'violet' | 'amber';
    doc?: FolderCardDoc;
  }>;
  openFolderId?: string | null;
  selectedFileId?: string | null;
  onFolderOpen?: (item: FolderCardDoc, id: string) => void;
  onFolderAdd?: (item: FolderCardDoc, id: string) => void;
  onFileOpen?: (item: FolderCardDoc, id: string) => void;
  onFileDownload?: (item: FolderCardDoc, id: string) => void;
  className?: string;
}

export const GlassFolderCards: React.FC<GlassFolderCardsProps> = ({
  folders,
  files,
  openFolderId,
  selectedFileId,
  onFolderOpen,
  onFolderAdd,
  onFileOpen,
  onFileDownload,
  className,
}) => {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const resolvedFolderId = openFolderId !== undefined ? openFolderId : internalSelectedId;
  const resolvedFileId = selectedFileId !== undefined ? selectedFileId : internalSelectedId;

  return (
    <div className={cx('grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3', className)} role="list">
      {folders.map((folder) => (
        <GlassFolderCard
          key={folder.id}
          type="folder"
          name={folder.name}
          count={folder.count}
          {...(folder.subtitle !== undefined ? { subtitle: folder.subtitle } : {})}
          {...(folder.badge !== undefined ? { badge: folder.badge } : {})}
          {...(folder.date !== undefined ? { date: folder.date } : {})}
          {...(folder.tone !== undefined ? { tone: folder.tone } : {})}
          doc={folder.doc}
          isSelected={resolvedFolderId === folder.id}
          isOpen={resolvedFolderId === folder.id}
          onOpen={(item) => {
            setInternalSelectedId(folder.id);
            onFolderOpen?.(item, folder.id);
          }}
          {...(onFolderAdd ? { onAdd: (item: FolderCardDoc) => onFolderAdd(item, folder.id) } : {})}
        />
      ))}
      {files.map((file) => (
        <GlassFolderCard
          key={file.id}
          type="file"
          name={file.name}
          {...(file.subtitle !== undefined ? { subtitle: file.subtitle } : {})}
          {...(file.badge !== undefined ? { badge: file.badge } : {})}
          {...(file.size !== undefined ? { size: file.size } : {})}
          {...(file.date !== undefined ? { date: file.date } : {})}
          {...(file.tone !== undefined ? { tone: file.tone } : {})}
          doc={file.doc}
          isSelected={resolvedFileId === file.id}
          onOpen={(item) => {
            setInternalSelectedId(file.id);
            onFileOpen?.(item, file.id);
          }}
          {...(onFileDownload ? { onDownload: (item: FolderCardDoc) => onFileDownload(item, file.id) } : {})}
        />
      ))}
      {folders.length + files.length === 0 ? (
        <div className="col-span-full flex flex-col items-center justify-center rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)]/50 py-14 text-center">
          <p className="k-title text-[14px] text-[var(--k-t2)]">No documents in this folder</p>
          <p className="mt-1 text-[11px] text-[var(--k-t3)]">Select another folder or create a new draft</p>
        </div>
      ) : null}
    </div>
  );
};

export default GlassFolderCards;