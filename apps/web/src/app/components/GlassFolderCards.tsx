import React, { useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { cx } from '../format';
import { IconButton } from '../ui';
import { IconArrowRight, IconDownload, IconFile, IconFolder } from '../../components/common/Icons';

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
  onDownload?: (item: FolderCardDoc) => void;
  isSelected?: boolean;
  isOpen?: boolean;
  className?: string;
}

const TONE_STYLES: Record<'cyan' | 'violet' | 'amber', { accent: string; soft: string; glow: string }> = {
  cyan: {
    accent: 'var(--k-cyan)',
    soft: 'var(--k-cyan-soft)',
    glow: 'rgba(34,211,238,0.16)',
  },
  violet: {
    accent: 'var(--k-violet)',
    soft: 'var(--k-violet-soft)',
    glow: 'rgba(167,139,250,0.16)',
  },
  amber: {
    accent: 'var(--k-amber)',
    soft: 'var(--k-amber-soft)',
    glow: 'rgba(251,191,36,0.16)',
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
  onDownload,
  isSelected = false,
  isOpen = false,
  className,
}) => {
  const { reducedMotion } = useApp();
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
      x: Math.max(-3, Math.min(3, deltaY * 2.6)),
      y: Math.max(-3, Math.min(3, -deltaX * 2.6)),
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
    : `perspective(840px) rotateX(${tilt.x.toFixed(2)}deg) rotateY(${tilt.y.toFixed(2)}deg) ${isHovered ? 'translateY(-2px)' : ''}`;

  if (type === 'folder') {
    const lifted = !reducedMotion && (isHovered || activeOpen);
    return (
      <div
        ref={cardRef}
        className={cx(
          'group relative pt-4 outline-none select-none cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)] rounded-2xl',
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
        {/* Back folder tab + backplate */}
        <div
          className="relative mx-2 h-3 w-20 rounded-t-xl border border-b-0 border-[var(--k-line-strong)] bg-[var(--k-inset)]"
          style={{
            boxShadow: activeOpen ? `0 -2px 12px ${palette.glow}` : undefined,
          }}
        />
        <div className="relative rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)]/90 pt-5">
          {/* Layered inner document sheets peeking out */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-1.5 h-10 rounded-t-xl border border-white/10 bg-[var(--k-raised)]/80"
            style={{
              transform: lifted ? 'translateY(-7px) rotate(-1.5deg)' : 'translateY(0px)',
              transition: reducedMotion ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-2.5 h-10 rounded-t-xl border border-white/15 bg-[var(--k-panel-solid)]/90"
            style={{
              transform: lifted ? 'translateY(-4px) rotate(1.1deg)' : 'translateY(0px)',
              transition: reducedMotion ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />

          {/* Frosted glass front pocket */}
          <div
            className={cx(
              'relative flex h-full flex-col rounded-2xl border p-4 backdrop-blur-xl',
              activeOpen
                ? 'border-[var(--k-cyan)] bg-[var(--k-panel)]/92'
                : 'border-[var(--k-line-strong)] bg-[var(--k-panel)]/84 group-hover:border-[var(--k-cyan)]/55',
            )}
            style={{
              boxShadow: activeOpen
                ? `0 10px 26px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.14)`
                : 'inset 0 1px 0 rgba(255,255,255,0.1)',
              transform: !reducedMotion && activeOpen ? 'translateY(2px)' : undefined,
              transition: reducedMotion ? 'none' : 'border-color 180ms ease, box-shadow 200ms ease, transform 200ms ease',
            }}
          >
            <div className="flex items-start gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--k-line)]"
                style={{ background: palette.soft, color: palette.accent }}
              >
                <IconFolder size={19} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="k-title truncate text-[13px] text-[var(--k-t1)]">{name}</h4>
                  {badge ? (
                    <span
                      className="k-mono shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{ background: palette.soft, color: palette.accent }}
                    >
                      {badge}
                    </span>
                  ) : null}
                </div>
                {subtitle ? (
                  <p className="mt-0.5 truncate text-[11px] text-[var(--k-t3)]">{subtitle}</p>
                ) : null}
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 k-mono text-[10.5px] text-[var(--k-t3)]">
                  {count !== undefined ? <span>{count} {count === 1 ? 'item' : 'items'}</span> : null}
                  {date ? <span>{date}</span> : null}
                </div>
              </div>
            </div>

            <div className="mt-3.5 flex items-center justify-between border-t border-[var(--k-line)]/60 pt-2.5">
              <span className="k-mono text-[10.5px] font-semibold" style={{ color: activeOpen ? palette.accent : 'var(--k-t3)' }}>
                {activeOpen ? 'Folder open' : 'Open folder'}
              </span>
              <IconButton
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen?.(doc);
                }}
                aria-label={`${activeOpen ? 'Collapse' : 'Open'} ${name}`}
                className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-1.5 text-[var(--k-t3)] hover:border-[var(--k-cyan)] hover:text-[var(--k-cyan)]"
              >
                <IconArrowRight
                  size={12}
                  className={cx(!reducedMotion && 'transition-transform duration-200', activeOpen && 'rotate-90')}
                />
              </IconButton>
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
        'group relative flex flex-col overflow-hidden rounded-2xl border p-4 backdrop-blur-xl outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)]',
        isSelected
          ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)]'
          : 'border-[var(--k-line)] bg-[var(--k-panel)]/82 hover:border-[var(--k-line-strong)]',
        className,
      )}
      style={{
        transform: transformStyle,
        boxShadow: isSelected
          ? `0 8px 22px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.14)`
          : 'inset 0 1px 0 rgba(255,255,255,0.08)',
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
      {/* Subtle dog-ear corner */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-0 top-0 h-5 w-5 border-b border-l border-[var(--k-line)] bg-[var(--k-inset)]/80"
        style={{ clipPath: 'polygon(0 0, 100% 100%, 0 100%)' }}
      />

      <div className="flex items-start gap-3">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--k-line)]"
          style={{ background: palette.soft, color: palette.accent }}
        >
          <IconFile size={18} />
        </div>
        <div className="min-w-0 flex-1 pr-3">
          <h4 className="k-title line-clamp-2 text-[12.5px] leading-snug text-[var(--k-t1)]">{name}</h4>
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
          <span className="k-mono text-[10.5px] text-[var(--k-t3)]">Inspect document</span>
          {onDownload ? (
            <IconButton
              onClick={(e) => {
                e.stopPropagation();
                onDownload(doc);
              }}
              aria-label={`Open PDF for ${name}`}
              className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-1.5 text-[var(--k-t3)] hover:border-[var(--k-cyan)] hover:text-[var(--k-cyan)]"
            >
              <IconDownload size={12} />
            </IconButton>
          ) : (
            <IconArrowRight size={13} className="text-[var(--k-t3)]" />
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
  onFileOpen,
  onFileDownload,
  className,
}) => {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const resolvedFolderId = openFolderId !== undefined ? openFolderId : internalSelectedId;
  const resolvedFileId = selectedFileId !== undefined ? selectedFileId : internalSelectedId;

  return (
    <div className={cx('grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3', className)} role="list">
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
          <IconFolder size={40} className="mb-3 text-[var(--k-t4)]" />
          <p className="k-title text-[14px] text-[var(--k-t2)]">No documents in this folder</p>
          <p className="mt-1 text-[11px] text-[var(--k-t3)]">Select another folder or create a new draft</p>
        </div>
      ) : null}
    </div>
  );
};

export default GlassFolderCards;