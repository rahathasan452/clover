import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  X,
  Loader2,
  BookOpen,
  Target,
  ChevronDown,
  ChevronUp,
  Layers,
  ArrowRight,
  Sparkles,
  Cpu,
  Type,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import {
  SearchResultsGrouped,
  SearchHit,
  SearchMode,
  VectorModelStatus,
} from '../../types/search';
import { Book } from '../../types/book';
import { SearchResultItem } from './SearchResultItem';
import { resolveAssetUrl, resolveLocalPath } from '../../services/hfStorage';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  books: Book[];
  isSearching: boolean;
  isIndexLoaded: boolean;
  totalRecords: number;
  groupedResults: SearchResultsGrouped[];
  totalMatches: number;
  activeQuery: string;
  vectorStatus?: VectorModelStatus;
  onWarmupVectors?: (force?: boolean) => void;
  onSearch: (
    query: string,
    bookIdFilter?: string | string[],
    categoryFilter?: string | string[],
    tagFilter?: string | string[],
    mode?: SearchMode
  ) => void;
  onSelectHit: (hit: SearchHit) => void;
  initialBookFilter?: string;
  initialCategoryFilter?: string;
  initialQuery?: string;
}

export function GlobalSearchModal({
  isOpen,
  onClose,
  books,
  isSearching,
  isIndexLoaded,
  totalRecords,
  groupedResults,
  totalMatches,
  activeQuery,
  vectorStatus,
  onWarmupVectors,
  onSearch,
  onSelectHit,
  initialBookFilter,
  initialCategoryFilter,
  initialQuery,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState(activeQuery);
  const [searchMode, setSearchMode] = useState<SearchMode>('hybrid');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategoryFilter || 'All');
  const [selectedBookFilter, setSelectedBookFilter] = useState<string>(initialBookFilter || '');
  const [sortBy, setSortBy] = useState<'page' | 'score'>('score');
  const [expandedBooks, setExpandedBooks] = useState<Record<string, boolean>>({});
  const [activeHitIndex, setActiveHitIndex] = useState<number>(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const hitRefsMap = useRef<Map<string, HTMLDivElement>>(new Map());
  const wasOpenRef = useRef(false);

  const categoryStats = useMemo(() => {
    const map = new Map<string, number>();
    books.forEach((b) => {
      const cat = b.category?.trim() || 'Uncategorized';
      map.set(cat, (map.get(cat) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [books]);

  const categoryFilteredBooks = useMemo(() => {
    return books.filter((b) => {
      if (selectedCategory !== 'All' && (b.category?.trim() || 'Uncategorized') !== selectedCategory) {
        return false;
      }
      return true;
    });
  }, [books, selectedCategory]);

  // Reset filters and prefill query cleanly whenever the modal opens
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      onWarmupVectors?.();
      if (initialBookFilter) {
        setSelectedBookFilter(initialBookFilter);
        const book = books.find((b) => b.id === initialBookFilter);
        setSelectedCategory(book?.category?.trim() || initialCategoryFilter || 'All');
      } else {
        setSelectedBookFilter('');
        setSelectedCategory(initialCategoryFilter || 'All');
      }
      if (initialQuery !== undefined) {
        setQuery(initialQuery);
      }
      setTimeout(() => inputRef.current?.focus(), 50);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialBookFilter, initialCategoryFilter, initialQuery, books, onWarmupVectors]);

  // Debounced hybrid search (also clears results when backspacing to empty)
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (trimmed.length === 0) {
      if (activeQuery) {
        onSearch('');
      }
      return;
    }

    const timer = setTimeout(() => {
      onSearch(
        query,
        selectedBookFilter || undefined,
        selectedCategory !== 'All' ? selectedCategory : undefined,
        undefined,
        searchMode
      );
    }, 150);
    return () => clearTimeout(timer);
  }, [isOpen, query, selectedBookFilter, selectedCategory, searchMode, activeQuery, onSearch]);

  useEffect(() => {
    if (groupedResults.length > 0) {
      const exp: Record<string, boolean> = {};
      groupedResults.forEach((g) => {
        exp[g.bookId] = true;
      });
      setExpandedBooks(exp);
    }
  }, [groupedResults]);

  const sortedGroupedResults = useMemo(() => {
    return groupedResults.map((group) => {
      const hitsCopy = [...group.hits];
      if (sortBy === 'page') {
        hitsCopy.sort((a, b) => {
          if (a.page !== b.page) return a.page - b.page;
          const aY = a.bboxes?.[0]?.[1] ?? 0;
          const bY = b.bboxes?.[0]?.[1] ?? 0;
          return aY - bY;
        });
      } else {
        hitsCopy.sort((a, b) => (b.score || 0) - (a.score || 0));
      }
      return {
        ...group,
        hits: hitsCopy,
      };
    });
  }, [groupedResults, sortBy]);

  const flatHits = useMemo(() => {
    const out: SearchHit[] = [];
    for (const group of sortedGroupedResults) {
      if (expandedBooks[group.bookId] !== false) {
        out.push(...group.hits);
      }
    }
    return out;
  }, [sortedGroupedResults, expandedBooks]);

  useEffect(() => {
    setActiveHitIndex(0);
  }, [activeQuery, sortedGroupedResults.length]);

  useEffect(() => {
    const activeHit = flatHits[activeHitIndex];
    if (!activeHit) return;
    const el = hitRefsMap.current.get(activeHit.id);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activeHitIndex, flatHits]);

  const handleModalKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (flatHits.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveHitIndex((prev) => (prev + 1) % flatHits.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveHitIndex((prev) => (prev - 1 + flatHits.length) % flatHits.length);
    } else if (e.key === 'Enter') {
      const targetTag = (e.target as HTMLElement)?.tagName;
      if (targetTag === 'BUTTON' || targetTag === 'SELECT') return;
      const selected = flatHits[activeHitIndex];
      if (selected) {
        e.preventDefault();
        onSelectHit(selected);
        onClose();
      }
    }
  };

  const toggleBookExpand = (bookId: string) => {
    setExpandedBooks((prev) => ({
      ...prev,
      [bookId]: !prev[bookId],
    }));
  };

  const handleCategorySelect = (cat: string) => {
    setSelectedCategory(cat);
    if (selectedBookFilter) {
      const currentBook = books.find((b) => b.id === selectedBookFilter);
      if (cat !== 'All' && (currentBook?.category?.trim() || 'Uncategorized') !== cat) {
        setSelectedBookFilter('');
      }
    }
  };

  const handleClearFilters = () => {
    setSelectedCategory('All');
    setSelectedBookFilter('');
  };

  const getBookById = (bookId: string) => books.find((b) => b.id === bookId);

  const getSelectedBookTitle = () => {
    const b = books.find((x) => x.id === selectedBookFilter);
    return b ? b.title : '';
  };

  const hasActiveFilters = selectedCategory !== 'All' || selectedBookFilter !== '';
  const vectorizedCount = vectorStatus?.vectorizedBooks || 0;

  return (
    <Modal isOpen={isOpen} onClose={onClose} ariaLabel="Global Hybrid Search" maxWidth="max-w-4xl">
      <div className="space-y-3" onKeyDown={handleModalKeyDown}>
        {/* Search Header Input */}
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search concepts or keywords across books"
            placeholder={
              selectedBookFilter
                ? `Hybrid search inside "${getSelectedBookTitle().substring(0, 35)}${getSelectedBookTitle().length > 35 ? '…' : ''}"`
                : selectedCategory !== 'All'
                ? `Ask a concept or keyword across ${selectedCategory} (${categoryFilteredBooks.length} books)...`
                : `Ask a concept or search keywords across all ${books.length} books...`
            }
            className="w-full px-4 py-3.5 pl-11 pr-20 rounded-2xl bg-surface-elevated border border-strong focus:border-sky-500 text-main text-base outline-none transition-all shadow-inner placeholder:text-muted/60"
          />
          <Search className="w-5 h-5 text-sky-400 absolute left-3.5 top-4" />

          <div className="absolute right-3 top-3 flex items-center gap-1">
            {isSearching ? (
              <Loader2 className="w-5 h-5 text-sky-400 animate-spin mr-1" />
            ) : query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  onSearch('');
                  inputRef.current?.focus();
                }}
                aria-label="Clear search query"
                className="px-2 py-1 rounded-lg text-xs text-muted hover:text-main hover:bg-black/5 dark:hover:bg-white/10"
                title="Clear query"
              >
                Clear
              </button>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close search"
              title="Close search (Esc)"
              className="p-1.5 rounded-lg text-muted hover:text-main hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Obsidian Seek-Style Search Engine Bar: Hybrid vs Semantic vs BM25 + Local Model Status */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-elevated/50 px-3 py-2 rounded-xl border border-subtle">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-muted mr-1">Engine:</span>
            <button
              type="button"
              onClick={() => setSearchMode('hybrid')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                searchMode === 'hybrid'
                  ? 'bg-violet-500 text-white shadow-md shadow-violet-500/25'
                  : 'text-muted hover:text-main hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              title="Reciprocal Rank Fusion of Dense Semantic Vectors + MiniSearch BM25"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Hybrid (Seek RRF)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSearchMode('semantic');
                onWarmupVectors?.(true);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                searchMode === 'semantic'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
                  : 'text-muted hover:text-main hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              title="Pure Dense Vector Search using local Snowflake Arctic-Embed deep learning embeddings"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Semantic Vector</span>
            </button>

            <button
              type="button"
              onClick={() => setSearchMode('keyword')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                searchMode === 'keyword'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/25'
                  : 'text-muted hover:text-main hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              title="Lexical BM25 Keyword Ranking via MiniSearch"
            >
              <Type className="w-3.5 h-3.5" />
              <span>BM25 Keyword</span>
            </button>
          </div>

          {/* Local Deep-Learning Embedding Status Pill */}
          <div className="flex items-center gap-2 text-[11px] font-mono">
            {vectorStatus?.state === 'loading' ? (
              <span className="flex items-center gap-1.5 text-violet-700 dark:text-violet-300 bg-violet-500/15 px-2.5 py-0.5 rounded-full border border-violet-500/30">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>
                  Loading Arctic Model{vectorStatus.progress ? ` (${vectorStatus.progress}%)` : '...'}
                </span>
              </span>
            ) : vectorizedCount > 0 ? (
              <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/25">
                <Sparkles className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>
                  {vectorizedCount}/{books.length} books vectorized •{' '}
                  {vectorStatus?.state === 'ready' ? 'Model Ready' : 'On-Device'}
                </span>
              </span>
            ) : (
              <span
                className="text-dim"
                title="Run Studio Vector Backfill or ingest books to enable Dense Semantic Vectors"
              >
                BM25 Active • 0/{books.length} vector shards found
              </span>
            )}
          </div>
        </div>

        {/* Clean Category Selector Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 text-xs font-semibold text-muted mr-1 shrink-0">
              <Layers className="w-3.5 h-3.5 text-sky-500" />
              <span>Category:</span>
            </div>

            <button
              type="button"
              onClick={() => handleCategorySelect('All')}
              className={`px-3 py-1 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 ${
                selectedCategory === 'All'
                  ? 'bg-sky-500 text-slate-950 font-bold shadow-md shadow-sky-500/25 border border-sky-400'
                  : 'bg-surface-elevated/70 text-muted hover:text-main hover:bg-surface-elevated border border-subtle'
              }`}
            >
              <span>All</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  selectedCategory === 'All'
                    ? 'bg-slate-950/20 text-slate-950 font-extrabold'
                    : 'bg-black/10 dark:bg-white/10 text-muted'
                }`}
              >
                {books.length}
              </span>
            </button>

            {categoryStats.map((cat) => {
              const isSelected = selectedCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => handleCategorySelect(cat.name)}
                  className={`px-3 py-1 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-sky-500 text-slate-950 font-bold shadow-md shadow-sky-500/25 border border-sky-400'
                      : 'bg-surface-elevated/70 text-muted hover:text-main hover:bg-surface-elevated border border-subtle'
                  }`}
                >
                  <span>{cat.name}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      isSelected
                        ? 'bg-slate-950/20 text-slate-950 font-extrabold'
                        : 'bg-black/10 dark:bg-white/10 text-muted'
                    }`}
                  >
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-[11px] text-rose-600 dark:text-rose-400 hover:underline font-semibold flex items-center gap-1 ml-auto"
            >
              <X className="w-3 h-3" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>

        {/* Secondary Filter & Results Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted border-b border-subtle pb-2.5 pt-0.5">
          <div className="flex flex-wrap items-center gap-3">
            {/* Book Scope Selector */}
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-main">Book:</span>
              <select
                value={selectedBookFilter}
                onChange={(e) => setSelectedBookFilter(e.target.value)}
                aria-label="Filter search by book"
                className="bg-surface-elevated text-main px-2.5 py-1 rounded-lg border border-subtle focus:border-sky-500 outline-none text-xs max-w-[240px] truncate"
              >
                <option value="">
                  {selectedCategory !== 'All'
                    ? `All ${selectedCategory} Books (${categoryFilteredBooks.length})`
                    : `All Books (${books.length})`}
                </option>
                {categoryFilteredBooks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title.length > 42 ? `${b.title.substring(0, 42)}…` : b.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort Order Toggle */}
            <div className="flex items-center gap-1 bg-surface-elevated px-1.5 py-0.5 rounded-lg border border-subtle">
              <span className="font-semibold text-muted text-[11px] mr-1">Order:</span>
              <button
                type="button"
                onClick={() => setSortBy('score')}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-all ${
                  sortBy === 'score'
                    ? 'bg-sky-500 text-slate-950 font-bold shadow-sm'
                    : 'text-dim hover:text-main'
                }`}
              >
                Relevance
              </button>
              <button
                type="button"
                onClick={() => setSortBy('page')}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-all ${
                  sortBy === 'page'
                    ? 'bg-sky-500 text-slate-950 font-bold shadow-sm'
                    : 'text-dim hover:text-main'
                }`}
              >
                Page 1→9
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 font-mono">
            {totalMatches > 0 ? (
              <span className="text-sky-600 dark:text-sky-400 font-semibold">
                {totalMatches} matches in {sortedGroupedResults.length}{' '}
                {sortedGroupedResults.length === 1 ? 'book' : 'books'}
                {selectedCategory !== 'All' && ` [${selectedCategory}]`}
              </span>
            ) : isIndexLoaded ? (
              <span className="text-dim">
                {categoryFilteredBooks.length} books • {totalRecords.toLocaleString()} blocks
              </span>
            ) : (
              <span className="text-sky-600 dark:text-sky-400 flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" /> Indexing Library...
              </span>
            )}
          </div>
        </div>

        {/* Search Results Area */}
        <div role="listbox" aria-label="Search results" className="max-h-[58vh] overflow-y-auto space-y-3.5 pr-1">
          {sortedGroupedResults.length > 0 ? (
            sortedGroupedResults.map((group) => {
              const isExpanded = expandedBooks[group.bookId] !== false;
              const bookObj = getBookById(group.bookId);
              const coverUrl = bookObj ? resolveAssetUrl(bookObj.coverUrl) : '';

              return (
                <div
                  key={group.bookId}
                  className="rounded-2xl border border-subtle overflow-hidden bg-surface-elevated/60 shadow-sm"
                >
                  <button
                    type="button"
                    onClick={() => toggleBookExpand(group.bookId)}
                    className="w-full text-left p-3 sm:p-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-sky-500/10 transition-colors border-b border-subtle/50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {coverUrl && (
                        <img
                          src={coverUrl}
                          alt={group.bookTitle}
                          className="w-8 h-11 object-cover rounded-md shadow shrink-0 border border-subtle"
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            const cleanPath = (bookObj?.coverUrl || `data/covers/${group.bookId}.jpg`).replace(/^\//, '');
                            const localUrl = resolveLocalPath(cleanPath);
                            const absoluteLocal = new URL(localUrl, window.location.origin).href;
                            if (target.src !== absoluteLocal) {
                              target.src = localUrl;
                            } else {
                              target.style.display = 'none';
                            }
                          }}
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-main truncate">
                            {group.bookTitle}
                          </h4>
                          {group.category && (
                            <span className="px-2 py-0.2 rounded-md bg-black/5 dark:bg-white/5 text-muted text-[10px] font-medium border border-subtle shrink-0 hidden sm:inline-block">
                              {group.category}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted truncate">{group.author}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2.5 py-1 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300 text-xs font-semibold border border-sky-500/35">
                        {group.totalMatches} {group.totalMatches === 1 ? 'match' : 'matches'}
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-muted" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-muted" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="p-3 sm:p-4 space-y-2.5 animate-fade-in bg-surface-elevated/40 dark:bg-black/20">
                      {group.hits.map((hit) => {
                        const isSelected = flatHits[activeHitIndex]?.id === hit.id;
                        return (
                          <SearchResultItem
                            key={hit.id}
                            hit={hit}
                            query={query}
                            isSelected={isSelected}
                            itemRef={(el) => {
                              if (el) hitRefsMap.current.set(hit.id, el);
                              else hitRefsMap.current.delete(hit.id);
                            }}
                            onSelectHit={(h) => {
                              onSelectHit(h);
                              onClose();
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          ) : query.trim().length > 0 && !isSearching ? (
            <div className="text-center py-12 space-y-3 text-muted">
              <Target className="w-10 h-10 mx-auto opacity-40 text-sky-400" />
              <div>
                <p className="text-sm font-semibold text-main">
                  No matches found for "{query}"
                  {selectedCategory !== 'All' ? ` in category "${selectedCategory}"` : ''}
                </p>
                <p className="text-xs text-dim mt-1">
                  {searchMode === 'semantic' && vectorizedCount === 0
                    ? 'No vector shards (.bin) generated yet — switch to Hybrid/BM25 or click "Add Book / Studio" to generate vectors!'
                    : hasActiveFilters
                    ? 'Try searching across all categories or checking for typos.'
                    : 'Try rephrasing conceptually or switching search engine mode above.'}
                </p>
              </div>

              {hasActiveFilters && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shadow-md shadow-sky-600/20 transition-all"
                  >
                    <span>Search Across All Categories Instead</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-12 space-y-2 text-muted">
              <BookOpen className="w-10 h-10 mx-auto opacity-35 text-sky-400" />
              <p className="text-sm font-semibold text-main">
                Obsidian Seek-Style Hybrid Book Search
              </p>
              <p className="text-xs text-dim max-w-md mx-auto">
                Combines local <strong>Dense Semantic Vectors</strong> (conceptual meaning) +{' '}
                <strong>MiniSearch BM25</strong> (exact keywords) with sub-pixel PDF bounding-box highlights.
              </p>
              <p className="text-[11px] text-dim pt-1">
                Tip: Use <kbd className="px-1.5 py-0.5 rounded bg-surface-elevated border border-subtle font-mono">↑</kbd>{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-surface-elevated border border-subtle font-mono">↓</kbd> and{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-surface-elevated border border-subtle font-mono">Enter</kbd> to jump straight to a result.
              </p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
