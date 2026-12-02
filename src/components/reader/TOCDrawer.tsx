import React, { useState, useMemo } from 'react';
import { TOCItem } from '../../types/book';
import { Bookmark } from '../../types/reader';
import { UserHighlight } from '../../services/highlightService';
import {
  ListTree,
  Bookmark as BookmarkIcon,
  Highlighter,
  X,
  ChevronRight,
  Trash2,
  Search,
  Copy,
} from 'lucide-react';

interface TOCDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  toc: TOCItem[];
  bookmarks: Bookmark[];
  highlights?: UserHighlight[];
  currentPage: number;
  onSelectPage: (page: number) => void;
  onRemoveBookmark?: (bookmarkId: string) => void;
  onRemoveHighlight?: (highlightId: string) => void;
  onCopyHighlights?: (message: string) => void;
}

const HIGHLIGHT_DOT_CLASS: Record<UserHighlight['color'], string> = {
  yellow: 'bg-yellow-400',
  green: 'bg-emerald-400',
  blue: 'bg-sky-400',
  pink: 'bg-pink-400',
};

export function TOCDrawer({
  isOpen,
  onClose,
  toc,
  bookmarks,
  highlights = [],
  currentPage,
  onSelectPage,
  onRemoveBookmark,
  onRemoveHighlight,
  onCopyHighlights,
}: TOCDrawerProps) {
  const [tab, setTab] = useState<'toc' | 'bookmarks' | 'highlights'>('toc');
  const [tocFilter, setTocFilter] = useState('');

  // Find the active chapter (last TOC entry whose start page <= currentPage)
  const activeTocIndex = useMemo(() => {
    let activeIdx = -1;
    for (let i = 0; i < toc.length; i++) {
      if (toc[i].page <= currentPage) {
        activeIdx = i;
      } else if (toc[i].page > currentPage) {
        break;
      }
    }
    return activeIdx;
  }, [toc, currentPage]);

  const filteredToc = useMemo(() => {
    const q = tocFilter.trim().toLowerCase();
    return toc
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => !q || item.title.toLowerCase().includes(q));
  }, [toc, tocFilter]);

  const sortedHighlights = useMemo(() => {
    return [...highlights].sort((a, b) => {
      if (a.pageNumber !== b.pageNumber) return a.pageNumber - b.pageNumber;
      return a.createdAt - b.createdAt;
    });
  }, [highlights]);

  const handleExportHighlightsMarkdown = async () => {
    if (sortedHighlights.length === 0) return;
    const md = sortedHighlights
      .map((hl) => `- **p. ${hl.pageNumber}:** "${hl.text.replace(/\s+/g, ' ').trim()}"`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(md);
      onCopyHighlights?.(`Copied ${sortedHighlights.length} highlights as Markdown!`);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = md;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      onCopyHighlights?.(`Copied ${sortedHighlights.length} highlights as Markdown!`);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] animate-fade-in"
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Contents, Bookmarks and Highlights"
        className="fixed inset-y-0 left-0 z-50 w-80 max-w-[88vw] sm:w-96 glass-panel bg-surface-elevated/95 border-r border-subtle shadow-2xl flex flex-col animate-slide-right backdrop-blur-xl"
      >
        {/* Header Tabs */}
        <div className="p-3 sm:p-4 border-b border-subtle flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-surface border border-subtle flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setTab('toc')}
              className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-all truncate ${
                tab === 'toc'
                  ? 'bg-sky-600 text-white shadow shadow-sky-600/30'
                  : 'text-muted hover:text-main'
              }`}
            >
              <ListTree className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">TOC ({toc.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('bookmarks')}
              className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-all truncate ${
                tab === 'bookmarks'
                  ? 'bg-sky-600 text-white shadow shadow-sky-600/30'
                  : 'text-muted hover:text-main'
              }`}
            >
              <BookmarkIcon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Marks ({bookmarks.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('highlights')}
              className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-all truncate ${
                tab === 'highlights'
                  ? 'bg-sky-600 text-white shadow shadow-sky-600/30'
                  : 'text-muted hover:text-main'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Notes ({highlights.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-2 rounded-xl text-muted hover:text-main hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* TOC Filter Input (shown when TOC has > 10 entries) */}
        {tab === 'toc' && toc.length > 10 && (
          <div className="px-4 pt-3 pb-1">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-dim absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tocFilter}
                onChange={(e) => setTocFilter(e.target.value)}
                placeholder="Filter chapters..."
                aria-label="Filter table of contents"
                className="w-full pl-8 pr-7 py-1.5 rounded-xl bg-surface border border-subtle focus:border-sky-500 text-xs text-main outline-none placeholder:text-dim"
              />
              {tocFilter && (
                <button
                  type="button"
                  onClick={() => setTocFilter('')}
                  aria-label="Clear TOC filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted hover:text-main"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Highlights Export Header */}
        {tab === 'highlights' && sortedHighlights.length > 0 && (
          <div className="px-4 pt-3 pb-1 flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted font-medium">
              {sortedHighlights.length} {sortedHighlights.length === 1 ? 'highlight' : 'highlights'}
            </span>
            <button
              type="button"
              onClick={handleExportHighlightsMarkdown}
              className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-600 dark:text-sky-300 border border-sky-500/30 text-[11px] font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Copy className="w-3 h-3" />
              <span>Copy Markdown</span>
            </button>
          </div>
        )}

        {/* Content List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-1">
          {tab === 'toc' ? (
            toc.length === 0 ? (
              <div className="text-center py-12 text-muted space-y-2">
                <ListTree className="w-8 h-8 mx-auto opacity-30 text-sky-400" />
                <p className="text-xs">No table of contents available for this book.</p>
              </div>
            ) : filteredToc.length === 0 ? (
              <div className="text-center py-10 text-muted text-xs">
                No chapters match "{tocFilter}".
              </div>
            ) : (
              filteredToc.map(({ item, idx }) => {
                const isCurrent = idx === activeTocIndex;
                const indentClass =
                  item.level === 1
                    ? 'pl-2 font-medium text-main text-sm'
                    : item.level === 2
                    ? 'pl-6 text-xs text-muted font-normal'
                    : 'pl-10 text-[11px] text-dim';

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      onSelectPage(item.page);
                      onClose();
                    }}
                    className={`w-full text-left py-2 px-3 rounded-xl transition-all flex items-center justify-between group hover:bg-sky-500/10 ${indentClass} ${
                      isCurrent
                        ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 font-semibold border border-sky-500/35'
                        : ''
                    }`}
                  >
                    <span className="truncate pr-2">{item.title}</span>
                    <span className="text-[11px] font-mono text-dim group-hover:text-sky-400 shrink-0">
                      p. {item.page}
                    </span>
                  </button>
                );
              })
            )
          ) : tab === 'bookmarks' ? (
            bookmarks.length > 0 ? (
              bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  className="w-full rounded-xl bg-surface hover:bg-sky-500/10 border border-subtle hover:border-sky-500/40 transition-all flex items-center justify-between group"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectPage(bm.page);
                      onClose();
                    }}
                    className="flex-1 text-left p-3 flex items-center justify-between gap-2 min-w-0"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <BookmarkIcon className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                      <span className="text-xs font-medium text-main truncate">{bm.title}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[11px] font-mono text-dim">p. {bm.page}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-muted group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </button>
                  {onRemoveBookmark && (
                    <button
                      type="button"
                      onClick={() => onRemoveBookmark(bm.id)}
                      title="Delete bookmark"
                      aria-label={`Delete bookmark on page ${bm.page}`}
                      className="p-2 mr-1.5 rounded-lg text-dim hover:text-rose-500 hover:bg-rose-500/10 transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))
            ) : (
              <div className="text-center py-12 text-muted space-y-2">
                <BookmarkIcon className="w-8 h-8 mx-auto opacity-30 text-amber-400" />
                <p className="text-xs font-semibold text-main">No bookmarks yet</p>
                <p className="text-[11px] text-dim max-w-xs mx-auto">
                  Click the bookmark icon on the toolbar (or press B) to bookmark important pages.
                </p>
              </div>
            )
          ) : sortedHighlights.length > 0 ? (
            <div className="space-y-2">
              {sortedHighlights.map((hl) => (
                <div
                  key={hl.id}
                  className="rounded-xl bg-surface hover:bg-sky-500/10 border border-subtle hover:border-sky-500/40 transition-all p-2.5 space-y-1.5 group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPage(hl.pageNumber);
                        onClose();
                      }}
                      className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          HIGHLIGHT_DOT_CLASS[hl.color] || 'bg-yellow-400'
                        }`}
                      />
                      <span>Page {hl.pageNumber}</span>
                    </button>

                    {onRemoveHighlight && (
                      <button
                        type="button"
                        onClick={() => onRemoveHighlight(hl.id)}
                        title="Remove highlight"
                        aria-label={`Remove highlight on page ${hl.pageNumber}`}
                        className="p-1 rounded-lg text-dim hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectPage(hl.pageNumber);
                      onClose();
                    }}
                    className="w-full text-left text-xs text-muted group-hover:text-main leading-relaxed line-clamp-3"
                  >
                    &ldquo;{hl.text}&rdquo;
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-muted space-y-2">
              <Highlighter className="w-8 h-8 mx-auto opacity-30 text-amber-400" />
              <p className="text-xs font-semibold text-main">No highlights yet</p>
              <p className="text-[11px] text-dim max-w-xs mx-auto">
                Select any text on a PDF page to highlight it in yellow, green, blue, or pink.
              </p>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
