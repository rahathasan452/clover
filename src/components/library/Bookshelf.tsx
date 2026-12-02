import React, { useState, useMemo, useEffect } from 'react';
import { Book } from '../../types/book';
import { BookCard } from './BookCard';
import {
  Search,
  BookOpen,
  Layers,
  Tag as TagIcon,
  ChevronDown,
  X,
  RotateCcw,
  AlertCircle,
  RefreshCw,
  ArrowUpDown,
  WifiOff,
  Clock,
} from 'lucide-react';
import { prewarmBook } from '../../services/pdfService';
import { getAllReadingProgress } from '../../services/storageService';
import { getOfflineBookIds } from '../../services/pdfCacheService';
import { resolveAssetUrl, resolveLocalPath } from '../../services/hfStorage';

type SortOption = 'recent' | 'title' | 'author' | 'progress' | 'pages';

interface BookshelfProps {
  books: Book[];
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onSelectBook: (book: Book, initialPage?: number) => void;
  onOpenSearch: (filterBookId?: string, categoryFilter?: string) => void;
  onEditBook?: (book: Book) => void;
}

export function Bookshelf({
  books,
  isLoading,
  error,
  onRetry,
  onSelectBook,
  onOpenSearch,
  onEditBook,
}: BookshelfProps) {
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedTag, setSelectedTag] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [offlineOnly, setOfflineOnly] = useState(false);

  const progressMap = useMemo(() => getAllReadingProgress(), [books]);
  const offlineSet = useMemo(() => new Set(getOfflineBookIds()), [books]);

  // Extract all unique categories dynamically (including Uncategorized if present)
  const categories = useMemo(() => {
    const set = new Set<string>();
    books.forEach((b) => {
      set.add(b.category?.trim() || 'Uncategorized');
    });
    return ['All', ...Array.from(set)];
  }, [books]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    counts.set('All', books.length);
    for (const b of books) {
      const cat = b.category?.trim() || 'Uncategorized';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return counts;
  }, [books]);

  // Extract tags for the selected category
  const availableTags = useMemo(() => {
    const set = new Set<string>();
    books.forEach((b) => {
      const cat = b.category?.trim() || 'Uncategorized';
      if (selectedCategory === 'All' || cat === selectedCategory) {
        if (b.tags && Array.isArray(b.tags)) {
          b.tags.forEach((t) => set.add(t));
        }
      }
    });
    return ['All', ...Array.from(set).sort()];
  }, [books, selectedCategory]);

  // Continue Reading strip: up to 4 most recently read books in progress
  const inProgressBooks = useMemo(() => {
    return books
      .map((b) => ({ book: b, progress: progressMap[b.id] }))
      .filter(
        (item) =>
          item.progress &&
          item.progress.currentPage > 0 &&
          item.progress.percent < 100
      )
      .sort(
        (a, b) =>
          (b.progress?.lastReadTimestamp || 0) - (a.progress?.lastReadTimestamp || 0)
      )
      .slice(0, 4);
  }, [books, progressMap]);

  const filteredBooks = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const matched = books
      .map((book, index) => ({ book, index }))
      .filter(({ book: b }) => {
        const cat = b.category?.trim() || 'Uncategorized';
        if (selectedCategory !== 'All' && cat !== selectedCategory) {
          return false;
        }
        if (selectedTag !== 'All') {
          if (!b.tags || !b.tags.includes(selectedTag)) return false;
        }
        if (offlineOnly && !offlineSet.has(b.id)) {
          return false;
        }
        if (q) {
          const matchesTitle = b.title.toLowerCase().includes(q);
          const matchesAuthor = b.author.toLowerCase().includes(q);
          const matchesTags = b.tags?.some((t) => t.toLowerCase().includes(q));
          const matchesCategory = cat.toLowerCase().includes(q);
          return matchesTitle || matchesAuthor || matchesTags || matchesCategory;
        }
        return true;
      });

    matched.sort((a, b) => {
      switch (sortBy) {
        case 'title':
          return a.book.title.localeCompare(b.book.title);
        case 'author':
          return a.book.author.localeCompare(b.book.author);
        case 'progress': {
          const pa = progressMap[a.book.id]?.percent ?? -1;
          const pb = progressMap[b.book.id]?.percent ?? -1;
          if (pb !== pa) return pb - pa;
          return a.index - b.index;
        }
        case 'pages':
          return (b.book.totalPages || 0) - (a.book.totalPages || 0);
        case 'recent':
        default: {
          const ta = progressMap[a.book.id]?.lastReadTimestamp || 0;
          const tb = progressMap[b.book.id]?.lastReadTimestamp || 0;
          if (tb !== ta) return tb - ta;
          return a.index - b.index;
        }
      }
    });

    return matched.map((m) => m.book);
  }, [books, filterQuery, selectedCategory, selectedTag, offlineOnly, offlineSet, sortBy, progressMap]);

  const hasActiveFilters =
    selectedCategory !== 'All' ||
    selectedTag !== 'All' ||
    offlineOnly ||
    filterQuery.trim().length > 0;

  // Silently pre-warm top books into IndexedDB during browser idle time for 0ms instant open
  useEffect(() => {
    if (books.length > 0 && typeof window !== 'undefined') {
      const timer = setTimeout(() => {
        books.slice(0, 3).forEach((b) => {
          void prewarmBook(b.id, b.pdfUrl);
        });
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [books]);

  const handleResetFilters = () => {
    setSelectedCategory('All');
    setSelectedTag('All');
    setOfflineOnly(false);
    setFilterQuery('');
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5 sm:space-y-6 animate-fade-in">
      {/* Inline error notice if catalog refresh failed with stale books visible */}
      {error && books.length > 0 && (
        <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            <span className="truncate">{error}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 font-semibold flex items-center gap-1 shrink-0 transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      {/* Continue Reading Strip (Visible when user has active in-progress books and no filters active) */}
      {!isLoading && inProgressBooks.length > 0 && !hasActiveFilters && (
        <section aria-label="Continue Reading" className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted">
            <Clock className="w-3.5 h-3.5 text-sky-500" />
            <span>Continue Reading</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {inProgressBooks.map(({ book, progress }) => {
              const coverUrl = resolveAssetUrl(book.coverUrl);
              return (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => onSelectBook(book, progress.currentPage)}
                  className="group text-left p-2.5 rounded-2xl bg-surface hover:bg-surface-elevated border border-subtle hover:border-sky-500/40 transition-all flex items-center gap-3 shadow-xs"
                >
                  <div className="w-10 h-14 rounded-lg overflow-hidden bg-surface-elevated border border-subtle shrink-0">
                    <img
                      src={coverUrl}
                      alt={book.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        const cleanPath = (book.coverUrl || `data/covers/${book.id}.jpg`).replace(/^\//, '');
                        const localUrl = resolveLocalPath(cleanPath);
                        const absoluteLocal = new URL(localUrl, window.location.origin).href;
                        if (target.src !== absoluteLocal) {
                          target.src = localUrl;
                        } else {
                          target.style.display = 'none';
                        }
                      }}
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h3 className="text-xs font-semibold text-main group-hover:text-sky-500 transition-colors truncate">
                      {book.title}
                    </h3>
                    <div className="flex items-center justify-between text-[10px] font-mono text-dim">
                      <span>
                        p. {progress.currentPage} / {book.totalPages}
                      </span>
                      <span className="text-sky-600 dark:text-sky-400 font-semibold">
                        {progress.percent}%
                      </span>
                    </div>
                    <div className="w-full bg-subtle/40 h-1 rounded-full overflow-hidden">
                      <div
                        className="bg-sky-500 h-full rounded-full transition-all"
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Apple Books Minimalist Control Bar */}
      <div className="space-y-3 pb-3 border-b border-subtle">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Categories Segmented Control */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            <div className="flex items-center gap-1 text-xs font-semibold text-muted mr-1 shrink-0">
              <Layers className="w-3.5 h-3.5 text-sky-500" />
              <span>Category:</span>
            </div>

            <div className="inline-flex p-1 rounded-2xl bg-surface-elevated/70 border border-subtle gap-1 shrink-0">
              {categories.map((cat) => {
                const count = categoryCounts.get(cat) || 0;
                const isSelected = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      setSelectedTag('All');
                    }}
                    className={`px-3 py-1 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-surface text-main font-semibold shadow-sm border border-subtle/80'
                        : 'text-muted hover:text-main hover:bg-surface/50'
                    }`}
                  >
                    <span>{cat}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                        isSelected
                          ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 font-bold'
                          : 'bg-black/5 dark:bg-white/10 text-dim'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Side: Offline toggle, Tag Select, Sort, Filter Input & Global Search Action */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            {/* Offline Filter Toggle */}
            {offlineSet.size > 0 && (
              <button
                type="button"
                onClick={() => setOfflineOnly((v) => !v)}
                aria-pressed={offlineOnly}
                title="Show only books saved for offline reading"
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-all shrink-0 ${
                  offlineOnly
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'bg-surface border-subtle text-muted hover:text-main hover:border-sky-500/40'
                }`}
              >
                <WifiOff className="w-3.5 h-3.5 text-emerald-500" />
                <span className="hidden xl:inline">Offline ({offlineSet.size})</span>
              </button>
            )}

            {/* Tag Dropdown Select */}
            {availableTags.length > 1 && (
              <div className="inline-flex items-center gap-1">
                <div className="relative inline-flex items-center">
                  <TagIcon className="w-3.5 h-3.5 text-sky-500 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-10" />
                  <select
                    value={selectedTag}
                    onChange={(e) => setSelectedTag(e.target.value)}
                    aria-label="Filter books by tag"
                    className="appearance-none pl-8 pr-8 py-1.5 rounded-xl bg-surface border border-subtle hover:border-sky-500/40 text-main text-xs font-medium outline-none transition-all cursor-pointer shadow-sm focus:ring-2 focus:ring-sky-500/20"
                    title="Filter books by tag"
                  >
                    <option value="All">
                      All Tags ({availableTags.length > 1 ? availableTags.length - 1 : 0})
                    </option>
                    {availableTags
                      .filter((t) => t !== 'All')
                      .map((tag) => (
                        <option key={tag} value={tag}>
                          {tag}
                        </option>
                      ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-muted pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>
                {selectedTag !== 'All' && (
                  <button
                    type="button"
                    onClick={() => setSelectedTag('All')}
                    aria-label="Clear tag filter"
                    className="p-1.5 rounded-xl bg-surface border border-subtle hover:border-rose-500/30 text-muted hover:text-main text-xs transition-colors"
                    title="Clear tag filter"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Sort Selector */}
            <div className="relative inline-flex items-center">
              <ArrowUpDown className="w-3.5 h-3.5 text-sky-500 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 z-10" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort books"
                title="Sort books"
                className="appearance-none pl-8 pr-7 py-1.5 rounded-xl bg-surface border border-subtle hover:border-sky-500/40 text-main text-xs font-medium outline-none transition-all cursor-pointer shadow-sm"
              >
                <option value="recent">Recent</option>
                <option value="title">Title A–Z</option>
                <option value="author">Author A–Z</option>
                <option value="progress">Progress</option>
                <option value="pages">Most Pages</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-muted pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
            </div>

            {/* Title / Author Quick Filter Input */}
            <div className="relative flex-1 sm:w-48">
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter titles or authors..."
                aria-label="Filter titles or authors"
                className="w-full px-3.5 py-1.5 pl-8 pr-7 rounded-xl bg-surface border border-subtle hover:border-sky-500/40 focus:border-sky-500 text-main text-xs outline-none transition-colors shadow-sm placeholder:text-dim"
              />
              <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
              {filterQuery && (
                <button
                  type="button"
                  onClick={() => setFilterQuery('')}
                  aria-label="Clear filter query"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-muted hover:text-main"
                  title="Clear query"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* OCR Full-Text Search Action */}
            <button
              type="button"
              onClick={() =>
                onOpenSearch(undefined, selectedCategory !== 'All' ? selectedCategory : undefined)
              }
              className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-sky-600/20 transition-all shrink-0 active:scale-95"
              title="Search OCR text & embeddings across books"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Full Text Search</span>
            </button>
          </div>
        </div>

        {/* Active Filter Pill Bar (Appears only when filtering to reduce clutter) */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 animate-fade-in">
            <div className="flex flex-wrap items-center gap-2 text-muted">
              <span>
                Showing <strong className="text-main font-semibold">{filteredBooks.length}</strong> of{' '}
                {books.length} books
              </span>
              {selectedCategory !== 'All' && (
                <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 font-medium text-[11px] flex items-center gap-1">
                  Category: {selectedCategory}
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('All')}
                    aria-label="Clear category filter"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              )}
              {selectedTag !== 'All' && (
                <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400 font-medium text-[11px] flex items-center gap-1">
                  Tag: {selectedTag}
                  <button
                    type="button"
                    onClick={() => setSelectedTag('All')}
                    aria-label="Clear tag filter"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              )}
              {offlineOnly && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium text-[11px] flex items-center gap-1">
                  Offline Only
                  <button
                    type="button"
                    onClick={() => setOfflineOnly(false)}
                    aria-label="Clear offline filter"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="flex items-center gap-1 text-[11px] text-muted hover:text-main transition-colors font-medium"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset filters</span>
            </button>
          </div>
        )}
      </div>

      {/* Books Grid / Loading / Error / Empty */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl aspect-[3/4] animate-pulse bg-surface border border-subtle"
            />
          ))}
        </div>
      ) : error && books.length === 0 ? (
        <div className="text-center py-16 px-4 rounded-2xl border border-rose-500/25 bg-surface space-y-3">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <h3 className="text-sm font-semibold text-main">Failed to Load Library Catalog</h3>
          <p className="text-xs text-muted max-w-md mx-auto">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-all shadow-md shadow-sky-600/20"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Loading</span>
            </button>
          )}
        </div>
      ) : filteredBooks.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-6">
          {filteredBooks.map((book) => (
            <BookCard
              key={book.id}
              book={book}
              progress={progressMap[book.id] || null}
              savedOffline={offlineSet.has(book.id)}
              onSelectBook={onSelectBook}
              onSearchInBook={() => onOpenSearch(book.id, book.category)}
              onEditBook={onEditBook}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-16 rounded-2xl border border-subtle bg-surface space-y-3">
          <BookOpen className="w-10 h-10 text-muted mx-auto opacity-40" />
          <h3 className="text-sm font-semibold text-main">No books match the filter</h3>
          <p className="text-xs text-muted max-w-sm mx-auto">
            Try resetting your search query or tag selection to view all books.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="px-3.5 py-1.5 rounded-xl bg-surface-elevated text-xs font-semibold text-main hover:bg-surface border border-subtle transition-all"
          >
            Show All Books
          </button>
        </div>
      )}
    </div>
  );
}
