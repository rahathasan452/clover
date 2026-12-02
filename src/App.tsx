import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { get as getIDB, set as setIDB } from 'idb-keyval';
import { useLibrary } from './hooks/useLibrary';
import { useMultiBookSearch } from './hooks/useMultiBookSearch';
import { Navbar } from './components/common/Navbar';
import { Bookshelf } from './components/library/Bookshelf';
import { PDFReader } from './components/reader/PDFReader';
import { GlobalSearchModal } from './components/search/GlobalSearchModal';
import { HFConfigModal } from './components/library/HFConfigModal';
import { IngestStudioModal } from './components/studio/IngestStudioModal';
import { EditBookModal } from './components/library/EditBookModal';
import { Book } from './types/book';
import { BookLayout } from './types/layout';
import { SearchHit, BBox } from './types/search';
import { HighlightTarget, ReaderTheme } from './types/reader';
import { getSavedTheme, saveTheme } from './services/storageService';
import { resolveAssetUrl, resolveLocalPath, getAuthHeaders } from './services/hfStorage';

export function App() {
  const [currentTheme, setCurrentTheme] = useState<ReaderTheme>('dark');
  const [activeBook, setActiveBook] = useState<Book | null>(null);
  const [activeInitialPage, setActiveInitialPage] = useState<number>(1);
  const [highlightTarget, setHighlightTarget] = useState<HighlightTarget | null>(null);

  // Modals state
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [searchBookFilter, setSearchBookFilter] = useState<string | undefined>(undefined);
  const [searchCategoryFilter, setSearchCategoryFilter] = useState<string | undefined>(undefined);
  const [searchInitialQuery, setSearchInitialQuery] = useState<string | undefined>(undefined);
  const [isHFModalOpen, setIsHFModalOpen] = useState(false);
  const [isStudioModalOpen, setIsStudioModalOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);

  // Library & Multi-Book Hybrid Search Hooks
  const {
    books,
    isLoading: isLibraryLoading,
    error: libraryError,
    refresh: refreshLibrary,
    updateBook,
  } = useLibrary();

  const buildBookRouteUrl = useCallback((bookId: string, page: number = 1) => {
    const url = new URL(window.location.href);
    url.searchParams.set('book', bookId);
    if (page > 1) {
      url.searchParams.set('page', String(page));
    } else {
      url.searchParams.delete('page');
    }
    return `${url.pathname}${url.search}${url.hash}`;
  }, []);

  const buildLibraryUrl = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('book');
    url.searchParams.delete('page');
    return `${url.pathname}${url.search}${url.hash}`;
  }, []);

  // Hydrate initial book from URL (?book=<id>&page=<n>) once catalog loads, and sync browser Back/Forward
  const hasHydratedUrlRef = React.useRef(false);
  useEffect(() => {
    if (books.length === 0) return;

    const syncFromLocation = () => {
      const params = new URLSearchParams(window.location.search);
      const bookId = params.get('book');
      const rawPage = parseInt(params.get('page') || '1', 10);
      const targetPage = !isNaN(rawPage) && rawPage >= 1 ? rawPage : 1;

      if (bookId) {
        const found = books.find((b) => b.id === bookId);
        if (found) {
          setActiveBook(found);
          setActiveInitialPage(targetPage);
          setHighlightTarget(null);
          return;
        }
      }
      setActiveBook(null);
      setHighlightTarget(null);
    };

    if (!hasHydratedUrlRef.current) {
      hasHydratedUrlRef.current = true;
      syncFromLocation();
    }

    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, [books]);

  // Keep activeBook synced if catalog refreshes with updated metadata
  useEffect(() => {
    if (!activeBook) return;
    const fresh = books.find((b) => b.id === activeBook.id);
    if (
      fresh &&
      (fresh.title !== activeBook.title ||
        fresh.author !== activeBook.author ||
        fresh.category !== activeBook.category ||
        fresh.description !== activeBook.description ||
        JSON.stringify(fresh.tags || []) !== JSON.stringify(activeBook.tags || []))
    ) {
      setActiveBook(fresh);
    }
  }, [books, activeBook]);

  // Keep document.title synchronized with active book vs library
  useEffect(() => {
    if (!activeBook) {
      document.title = 'Clover — Personal Digital Library';
    } else {
      document.title = `${activeBook.title} — Clover`;
    }
  }, [activeBook]);

  const allCategories = useMemo(() => {
    const set = new Set<string>();
    books.forEach((b) => {
      if (b.category?.trim()) set.add(b.category.trim());
    });
    return Array.from(set).sort();
  }, [books]);

  const allKnownTags = useMemo(() => {
    const set = new Set<string>();
    books.forEach((b) => {
      b.tags?.forEach((t) => {
        if (t?.trim()) set.add(t.trim());
      });
    });
    return Array.from(set).sort();
  }, [books]);

  const handleSaveBookMetadata = useCallback(
    async (
      bookId: string,
      updates: {
        title: string;
        author: string;
        category: string;
        tags: string[];
        description?: string;
      }
    ) => {
      const res = await updateBook(bookId, updates);
      setActiveBook((prev) => (prev && prev.id === bookId ? { ...prev, ...updates } : prev));
      return res;
    },
    [updateBook]
  );
  const {
    search,
    warmupVectorModel,
    reloadIndex,
    groupedResults,
    totalMatches,
    activeQuery,
    isIndexLoaded,
    isSearching,
    totalRecords,
    vectorStatus,
  } = useMultiBookSearch(books);

  // Initialize theme on mount
  useEffect(() => {
    const saved = getSavedTheme();
    setCurrentTheme(saved);
    saveTheme(saved);
  }, []);

  const handleThemeChange = (theme: ReaderTheme) => {
    setCurrentTheme(theme);
    saveTheme(theme);
  };

  // Global Keyboard Shortcut: Cmd+K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchBookFilter(undefined);
        setSearchCategoryFilter(undefined);
        setSearchInitialQuery(undefined);
        setIsSearchModalOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleOpenSearch = useCallback(
    (bookIdFilter?: string, categoryFilter?: string, initialQuery?: string) => {
      setSearchBookFilter(bookIdFilter);
      setSearchCategoryFilter(categoryFilter);
      setSearchInitialQuery(initialQuery);
      setIsSearchModalOpen(true);
    },
    []
  );

  // Lazily refine paragraph highlight into exact word-level [x0, y0, x1, y1] highlights for that 1 book
  const refineWordHighlightsForHit = useCallback(
    async (book: Book, hit: SearchHit, hitId: number) => {
      const terms = (hit.matchedWords || [])
        .map((w) => w.toLowerCase().replace(/[^a-z0-9]/g, ''))
        .filter((w) => w.length >= 2);
      if (terms.length === 0) return;

      try {
        const cacheKey = `layout_${book.id}`;
        let layout: BookLayout | undefined = await getIDB(cacheKey);
        if (!layout) {
          const cleanPath = (book.layoutUrl || `data/layouts/${book.id}.json`).replace(/^\//, '');
          let res = await fetch(resolveAssetUrl(cleanPath), { headers: getAuthHeaders() });
          if (!res.ok) {
            res = await fetch(resolveLocalPath(cleanPath));
          }
          if (res.ok) {
            layout = await res.json();
            await setIDB(cacheKey, layout);
          }
        }

        const pageObj = layout?.pages?.find((p) => p.page === hit.page);
        if (!pageObj?.blocks) return;

        // Restrict word highlights to the passage region if a passage bbox exists
        const passageBox = hit.bboxes?.[0];
        const wordBoxes: BBox[] = [];

        for (const blk of pageObj.blocks) {
          for (const w of blk.words || []) {
            if (!w.w || !w.b) continue;
            if (passageBox) {
              const cy = (w.b[1] + w.b[3]) / 2;
              if (cy < passageBox[1] - 0.03 || cy > passageBox[3] + 0.03) {
                continue;
              }
            }
            const cw = w.w.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (!cw) continue;
            if (
              terms.some(
                (q) =>
                  cw === q ||
                  (q.length >= 4 && cw.startsWith(q)) ||
                  (cw.length >= 4 && q.startsWith(cw))
              )
            ) {
              wordBoxes.push(w.b);
            }
          }
        }

        if (wordBoxes.length > 0) {
          setHighlightTarget((prev) =>
            prev && prev.hitId === hitId && prev.page === hit.page
              ? {
                  ...prev,
                  bboxes: wordBoxes,
                }
              : prev
          );
        }
      } catch {
        // Passage-level highlight box is already active
      }
    },
    []
  );

  // When a search hit is selected across ANY book
  const handleSelectSearchHit = useCallback(
    (hit: SearchHit) => {
      const targetBook = books.find((b) => b.id === hit.bookId);
      if (!targetBook) return;

      const targetUrl = buildBookRouteUrl(targetBook.id, hit.page);
      const currentParams = new URLSearchParams(window.location.search);
      if (currentParams.get('book') === targetBook.id) {
        window.history.replaceState({ bookId: targetBook.id, page: hit.page }, '', targetUrl);
      } else {
        window.history.pushState({ bookId: targetBook.id, page: hit.page }, '', targetUrl);
      }

      const hitId = Date.now();
      setActiveBook(targetBook);
      setActiveInitialPage(hit.page);
      setHighlightTarget({
        page: hit.page,
        bboxes: hit.bboxes,
        searchQuery: hit.matchedWords.join(' '),
        hitId,
      });
      setIsSearchModalOpen(false);

      if (hit.bboxes.length <= 1) {
        void refineWordHighlightsForHit(targetBook, hit, hitId);
      }
    },
    [books, refineWordHighlightsForHit, buildBookRouteUrl]
  );

  // When opening a book directly from library
  const handleSelectBook = useCallback(
    (book: Book, initialPage: number = 1) => {
      const targetUrl = buildBookRouteUrl(book.id, initialPage);
      window.history.pushState({ bookId: book.id, page: initialPage }, '', targetUrl);
      setActiveBook(book);
      setActiveInitialPage(initialPage);
      setHighlightTarget(null);
    },
    [buildBookRouteUrl]
  );

  const handleBackToLibrary = useCallback(() => {
    const currentParams = new URLSearchParams(window.location.search);
    if (currentParams.has('book')) {
      window.history.pushState({}, '', buildLibraryUrl());
    }
    setActiveBook(null);
    setHighlightTarget(null);
  }, [buildLibraryUrl]);

  const handlePageSync = useCallback(
    (page: number) => {
      if (!activeBook) return;
      const targetUrl = buildBookRouteUrl(activeBook.id, page);
      window.history.replaceState({ bookId: activeBook.id, page }, '', targetUrl);
      document.title = `${activeBook.title} (p. ${page}) — Clover`;
    },
    [activeBook, buildBookRouteUrl]
  );

  const hasOpenModal =
    isSearchModalOpen || isHFModalOpen || isStudioModalOpen || Boolean(editingBook);

  return (
    <div className="min-h-screen flex flex-col bg-primary text-main transition-colors">
      {/* Global Navbar (Only in Bookshelf view) */}
      {!activeBook && (
        <Navbar
          currentTheme={currentTheme}
          onThemeChange={handleThemeChange}
          onOpenSearch={() => handleOpenSearch()}
          onOpenHFModal={() => setIsHFModalOpen(true)}
          onOpenStudio={() => setIsStudioModalOpen(true)}
          totalBooks={books.length}
        />
      )}

      {/* Main View: Bookshelf vs Reader */}
      {activeBook ? (
        <PDFReader
          key={activeBook.id}
          book={activeBook}
          initialPage={activeInitialPage}
          highlightTarget={highlightTarget}
          currentTheme={currentTheme}
          disableShortcuts={hasOpenModal}
          onThemeChange={handleThemeChange}
          onOpenSearch={handleOpenSearch}
          onBackToLibrary={handleBackToLibrary}
          onEditBook={(b) => setEditingBook(b)}
          onPageSync={handlePageSync}
        />
      ) : (
        <Bookshelf
          books={books}
          isLoading={isLibraryLoading}
          error={libraryError}
          onRetry={refreshLibrary}
          onSelectBook={handleSelectBook}
          onOpenSearch={handleOpenSearch}
          onEditBook={(b) => setEditingBook(b)}
        />
      )}

      {/* Global Multi-Book Hybrid Search Modal (Cmd+K) */}
      <GlobalSearchModal
        isOpen={isSearchModalOpen}
        onClose={() => setIsSearchModalOpen(false)}
        books={books}
        isSearching={isSearching}
        isIndexLoaded={isIndexLoaded}
        totalRecords={totalRecords}
        groupedResults={groupedResults}
        totalMatches={totalMatches}
        activeQuery={activeQuery}
        vectorStatus={vectorStatus}
        onWarmupVectors={warmupVectorModel}
        onSearch={search}
        onSelectHit={handleSelectSearchHit}
        initialBookFilter={searchBookFilter}
        initialCategoryFilter={searchCategoryFilter}
        initialQuery={searchInitialQuery}
      />

      {/* 1-Click Book Ingestion, Auto-Tagging, Linearization & Vectorization Studio */}
      <IngestStudioModal
        isOpen={isStudioModalOpen}
        onClose={() => setIsStudioModalOpen(false)}
        onBooksUpdated={() => {
          void refreshLibrary();
          reloadIndex();
        }}
        books={books}
      />

      {/* Hugging Face Cloud Storage Settings Modal */}
      <HFConfigModal
        isOpen={isHFModalOpen}
        onClose={() => setIsHFModalOpen(false)}
        onRefreshCatalog={() => {
          void refreshLibrary();
          reloadIndex();
        }}
      />

      {/* Edit Book Details Modal */}
      <EditBookModal
        isOpen={Boolean(editingBook)}
        onClose={() => setEditingBook(null)}
        book={editingBook}
        allCategories={allCategories}
        allKnownTags={allKnownTags}
        onSave={handleSaveBookMetadata}
      />
    </div>
  );
}
export default App;
