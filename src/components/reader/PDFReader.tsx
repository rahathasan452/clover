import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Book } from '../../types/book';
import { ReaderTheme, ViewMode, HighlightTarget, Bookmark } from '../../types/reader';
import { BBox } from '../../types/layout';
import { PageRenderScheduler } from '../../services/pdfService';
import {
  isBookSavedOffline,
  saveBookOffline,
  removeOfflineBook,
} from '../../services/pdfCacheService';
import { resolveAssetUrl, resolveLocalPath, getAuthHeaders } from '../../services/hfStorage';
import {
  saveReadingProgress,
  getAllBookmarks,
  toggleBookmark,
  removeBookmark,
  getSavedViewMode,
  saveViewMode,
  getSavedBookZoom,
  saveBookZoom,
} from '../../services/storageService';
import {
  renderMultiPageScreenshot,
  copyScreenshotToClipboard,
} from '../../services/screenshotService';
import { usePdfDocument } from '../../hooks/reader/usePdfDocument';
import { useReaderKeyboard } from '../../hooks/reader/useReaderKeyboard';
import { useTextSelectionDock } from '../../hooks/reader/useTextSelectionDock';
import { PDFPage } from './PDFPage';
import { ReaderToolbar } from './ReaderToolbar';
import { TOCDrawer } from './TOCDrawer';
import { PageSelectionDock } from './PageSelectionDock';
import { ScreenshotModal } from './ScreenshotModal';
import { TextSelectionDock } from './TextSelectionDock';
import {
  UserHighlight,
  getBookHighlights,
  removeBookHighlight,
  removeHighlightsOnPage,
} from '../../services/highlightService';
import { Toast, ToastState } from '../common/Toast';
import { Loader2, AlertCircle, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';

const EMPTY_HIGHLIGHTS: UserHighlight[] = [];
const EMPTY_BBOXES: BBox[] = [];

interface PDFReaderProps {
  book: Book;
  initialPage?: number;
  highlightTarget?: HighlightTarget | null;
  currentTheme: ReaderTheme;
  disableShortcuts?: boolean;
  onThemeChange: (theme: ReaderTheme) => void;
  onOpenSearch: (bookIdFilter?: string, categoryFilter?: string, initialQuery?: string) => void;
  onBackToLibrary: () => void;
  onEditBook?: (book: Book) => void;
  onPageSync?: (page: number) => void;
}

export function PDFReader({
  book,
  initialPage = 1,
  highlightTarget,
  currentTheme,
  disableShortcuts = false,
  onThemeChange,
  onOpenSearch,
  onBackToLibrary,
  onEditBook,
  onPageSync,
}: PDFReaderProps) {
  const [currentPage, setCurrentPage] = useState<number>(
    highlightTarget?.page || initialPage || 1
  );
  const [scale, setScale] = useState<number>(() => getSavedBookZoom(book.id) ?? 1.25);
  const [rotation, setRotation] = useState<number>(0);
  const [viewMode, setViewMode] = useState<ViewMode>(() => getSavedViewMode());
  const [isTOCSidebarOpen, setIsTOCSidebarOpen] = useState(false);
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [userHighlights, setUserHighlights] = useState<UserHighlight[]>(() =>
    getBookHighlights(book.id)
  );

  // Measured unscaled PDF page dimensions (default US Letter 612x792pt until active page measures)
  const [basePagePt, setBasePagePt] = useState<{ w: number; h: number }>({
    w: 612,
    h: 792,
  });

  // Offline & Multi-page screenshot state
  const [isOfflineSaved, setIsOfflineSaved] = useState<boolean>(() =>
    isBookSavedOffline(book.id)
  );
  const [offlineSavingProgress, setOfflineSavingProgress] = useState<number | null>(null);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [isScreenshotModalOpen, setIsScreenshotModalOpen] = useState(false);
  const [isQuickCapturing, setIsQuickCapturing] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const scheduler = useMemo(() => new PageRenderScheduler(), [book.id]);
  const renderedPagesSetRef = useRef<Set<number>>(new Set());
  const currentPageRef = useRef<number>(currentPage);
  currentPageRef.current = currentPage;
  const scaleRef = useRef<number>(scale);
  scaleRef.current = scale;

  const hasMeasuredBookRef = useRef(false);
  useEffect(() => {
    hasMeasuredBookRef.current = false;
  }, [book.id]);

  const handleZoomChange = useCallback(
    (nextScale: number) => {
      const clamped = Math.max(0.35, Math.min(3.0, Number(nextScale.toFixed(2))));
      setScale(clamped);
      saveBookZoom(book.id, clamped);
    },
    [book.id]
  );

  const handleInitialMeasure = useCallback((wPt: number, hPt: number) => {
    hasMeasuredBookRef.current = true;
    setBasePagePt({ w: wPt, h: hPt });
  }, []);

  const handleMobileAutoFit = useCallback(
    (mobileScale: number) => {
      if (getSavedBookZoom(book.id) === null) {
        setScale(mobileScale);
      }
    },
    [book.id]
  );

  // Load & manage PDFDocumentProxy lifecycle (destroys cleanly on unmount or book switch)
  const {
    pdfDoc,
    isLoading,
    error,
    streamStats,
    retry: retryLoadPdf,
  } = usePdfDocument({
    book,
    initialTargetPage: highlightTarget?.page || initialPage || 1,
    containerRef,
    onBasePageMeasured: handleInitialMeasure,
    onMobileAutoFit: handleMobileAutoFit,
  });

  const effectiveTotalPages = pdfDoc?.numPages || book.totalPages || 1;

  // Group highlights by page number with a stable map to avoid PDFPage re-renders
  const pageHighlights = useMemo(() => {
    const map = new Map<number, UserHighlight[]>();
    for (const hl of userHighlights) {
      const list = map.get(hl.pageNumber) || [];
      list.push(hl);
      map.set(hl.pageNumber, list);
    }
    return map;
  }, [userHighlights]);

  const selectedPagesSet = useMemo(() => new Set(selectedPages), [selectedPages]);

  const { selectionDock, clearSelectionDock } = useTextSelectionDock(
    containerRef,
    currentPageRef
  );

  const hasExistingHighlight = useMemo(() => {
    if (!selectionDock) return false;
    return userHighlights.some(
      (h) =>
        h.pageNumber === selectionDock.pageNumber &&
        (selectionDock.text.includes(h.text) || h.text.includes(selectionDock.text))
    );
  }, [selectionDock, userHighlights]);

  const handleHighlightAdded = useCallback(
    (newHl: UserHighlight) => {
      setUserHighlights((prev) => [newHl, ...prev]);
      setToast({
        message: 'Highlight added',
        type: 'success',
        action: {
          label: 'Undo',
          onClick: () => {
            const updated = removeBookHighlight(book.id, newHl.id);
            setUserHighlights(updated);
          },
        },
      });
    },
    [book.id]
  );

  const handleRemoveHighlight = useCallback(
    (highlightId: string) => {
      const updated = removeBookHighlight(book.id, highlightId);
      setUserHighlights(updated);
      setToast({ message: 'Highlight removed', type: 'info' });
    },
    [book.id]
  );

  const handleRemoveSelectionHighlights = useCallback(
    (pageNumber: number, text: string) => {
      const updated = removeHighlightsOnPage(book.id, pageNumber, text);
      setUserHighlights(updated);
      setToast({ message: 'Highlight removed', type: 'info' });
    },
    [book.id]
  );

  useEffect(() => {
    return () => {
      scheduler.destroy();
    };
  }, [scheduler]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [book.id]);

  useEffect(() => {
    onPageSync?.(currentPage);
  }, [currentPage, onPageSync]);

  useEffect(() => {
    scheduler.setActivePage(currentPage, renderedPagesSetRef.current.has(currentPage));
  }, [scheduler, currentPage]);

  useEffect(() => {
    renderedPagesSetRef.current.clear();
  }, [scale, rotation, book.id]);

  const scrollContainerToElement = useCallback((pageEl: HTMLElement, smooth: boolean = false) => {
    const container = containerRef.current;
    if (!container) return;
    const containerRect = container.getBoundingClientRect();
    const elRect = pageEl.getBoundingClientRect();
    const targetTop = container.scrollTop + (elRect.top - containerRect.top) - 24;
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: smooth ? 'smooth' : 'auto',
    });
  }, []);

  const isScrollingProgrammatically = useRef(false);
  const userScrolledSinceJumpRef = useRef(false);

  // Keep reader locked onto currentPage ONLY when zooming, rotating, or switching view mode
  useEffect(() => {
    if (!pdfDoc) return;

    const targetPage = currentPageRef.current;
    isScrollingProgrammatically.current = true;
    scheduler.setActivePage(targetPage, false);

    if (viewMode === 'continuous') {
      const pageEl = document.getElementById(`pdf-page-${targetPage}`);
      if (pageEl) {
        scrollContainerToElement(pageEl, false);
      }
    }

    const timer = setTimeout(() => {
      isScrollingProgrammatically.current = false;
    }, 350);

    return () => clearTimeout(timer);
  }, [scale, rotation, pdfDoc, scheduler, viewMode, scrollContainerToElement]);

  // Load bookmarks, offline status, and user highlights on book mount
  useEffect(() => {
    setBookmarks(getAllBookmarks(book.id));
    setIsOfflineSaved(isBookSavedOffline(book.id));
    setUserHighlights(getBookHighlights(book.id));
  }, [book.id]);

  const handleViewModeChange = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    saveViewMode(mode);
  }, []);

  const handlePageMeasured = useCallback((wPt: number, hPt: number) => {
    if (!hasMeasuredBookRef.current && wPt > 50 && hPt > 50) {
      hasMeasuredBookRef.current = true;
      setBasePagePt({ w: wPt, h: hPt });
    }
  }, []);

  const handlePageRendered = useCallback(
    (pageNum: number) => {
      renderedPagesSetRef.current.add(pageNum);
      scheduler.markPageRendered(pageNum);
    },
    [scheduler]
  );

  // Navigate / Scroll to page reliably (optionally focusing a specific normalized y-fraction for search BBoxes)
  const scrollToPage = useCallback(
    (pageNum: number, smooth: boolean = true, focusBBoxY?: number) => {
      const clamped = Math.max(1, Math.min(effectiveTotalPages, pageNum));
      setCurrentPage(clamped);
      saveReadingProgress(book.id, clamped, effectiveTotalPages);

      const container = containerRef.current;
      if (viewMode === 'single' || viewMode === 'dual') {
        if (container && focusBBoxY !== undefined) {
          requestAnimationFrame(() => {
            const pageEl = document.getElementById(`pdf-page-${clamped}`);
            if (pageEl) {
              const offset = pageEl.offsetHeight * focusBBoxY - container.clientHeight * 0.35;
              container.scrollTo({
                top: Math.max(0, offset),
                behavior: smooth ? 'smooth' : 'auto',
              });
            }
          });
        } else {
          container?.scrollTo({ top: 0, behavior: 'auto' });
        }
        return;
      }

      isScrollingProgrammatically.current = true;

      const performScroll = (attempts = 0) => {
        const pageElement = document.getElementById(`pdf-page-${clamped}`);
        if (pageElement && container) {
          if (focusBBoxY !== undefined) {
            const containerRect = container.getBoundingClientRect();
            const elRect = pageElement.getBoundingClientRect();
            const bboxOffset =
              pageElement.offsetHeight * focusBBoxY - container.clientHeight * 0.38;
            const targetTop =
              container.scrollTop + (elRect.top - containerRect.top) + bboxOffset;
            container.scrollTo({
              top: Math.max(0, targetTop),
              behavior: smooth ? 'smooth' : 'auto',
            });
          } else {
            scrollContainerToElement(pageElement, smooth);
          }
          setTimeout(
            () => {
              isScrollingProgrammatically.current = false;
            },
            smooth ? 550 : 120
          );
        } else if (attempts < 20) {
          setTimeout(() => performScroll(attempts + 1), 50);
        } else {
          isScrollingProgrammatically.current = false;
        }
      };

      performScroll();
    },
    [book.id, effectiveTotalPages, viewMode, scrollContainerToElement]
  );

  // Jump ONLY once per initial book open or per unique search hit (never snap back when scrolling past!)
  const hasInitialJumpedRef = useRef(false);
  const lastJumpedHitIdRef = useRef<number | string | null>(null);
  const hasCenteredBboxForHitRef = useRef<number | string | null>(null);

  useEffect(() => {
    hasInitialJumpedRef.current = false;
    lastJumpedHitIdRef.current = null;
    hasCenteredBboxForHitRef.current = null;
    userScrolledSinceJumpRef.current = false;
  }, [book.id]);

  useEffect(() => {
    if (!pdfDoc) return;

    if (highlightTarget?.page) {
      const hitKey =
        highlightTarget.hitId ?? `${highlightTarget.page}:${highlightTarget.searchQuery || ''}`;
      const isNewHit = lastJumpedHitIdRef.current !== hitKey;

      if (isNewHit) {
        lastJumpedHitIdRef.current = hitKey;
        hasInitialJumpedRef.current = true;
        userScrolledSinceJumpRef.current = false;
        const firstBox = highlightTarget.bboxes?.[0];
        const centerY = firstBox ? (firstBox[1] + firstBox[3]) / 2 : undefined;
        if (firstBox) hasCenteredBboxForHitRef.current = hitKey;
        scrollToPage(highlightTarget.page, false, centerY);
        return;
      }

      if (
        !userScrolledSinceJumpRef.current &&
        hasCenteredBboxForHitRef.current !== hitKey &&
        highlightTarget.bboxes?.length > 0
      ) {
        hasCenteredBboxForHitRef.current = hitKey;
        const firstBox = highlightTarget.bboxes[0];
        const centerY = (firstBox[1] + firstBox[3]) / 2;
        scrollToPage(highlightTarget.page, true, centerY);
      }
    } else if (!hasInitialJumpedRef.current) {
      hasInitialJumpedRef.current = true;
      scrollToPage(initialPage || 1, false);
    }
  }, [pdfDoc, highlightTarget, initialPage, scrollToPage]);

  // Fast O(1)-ish scroll tracking in continuous mode
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !pdfDoc || viewMode !== 'continuous') return;

    let ticking = false;
    const handleScroll = () => {
      if (isScrollingProgrammatically.current) return;
      userScrolledSinceJumpRef.current = true;

      if (!ticking) {
        window.requestAnimationFrame(() => {
          if (isScrollingProgrammatically.current) {
            ticking = false;
            return;
          }
          const scrollTop = container.scrollTop;
          const currentH = rotation === 90 || rotation === 270 ? basePagePt.w : basePagePt.h;
          const approxPagePitch = currentH * scale + 24;
          const centerGuess = Math.max(
            1,
            Math.min(effectiveTotalPages, Math.floor((scrollTop + 220) / approxPagePitch) + 1)
          );

          const containerRect = container.getBoundingClientRect();
          const targetY = containerRect.top + Math.min(220, containerRect.height * 0.35);

          let bestPage = currentPageRef.current;
          let minDistance = Infinity;

          const candidatePages = new Set<number>();
          for (
            let p = Math.max(1, centerGuess - 10);
            p <= Math.min(effectiveTotalPages, centerGuess + 10);
            p++
          ) {
            candidatePages.add(p);
          }
          for (
            let p = Math.max(1, currentPageRef.current - 6);
            p <= Math.min(effectiveTotalPages, currentPageRef.current + 6);
            p++
          ) {
            candidatePages.add(p);
          }

          for (const p of candidatePages) {
            const pageEl = document.getElementById(`pdf-page-${p}`);
            if (pageEl) {
              const rect = pageEl.getBoundingClientRect();
              if (rect.top <= targetY && rect.bottom >= targetY) {
                bestPage = p;
                break;
              }
              const dist = Math.abs(rect.top - targetY);
              if (dist < minDistance) {
                minDistance = dist;
                bestPage = p;
              }
            }
          }

          setCurrentPage((prev) => {
            if (prev !== bestPage) {
              saveReadingProgress(book.id, bestPage, effectiveTotalPages);
              return bestPage;
            }
            return prev;
          });

          ticking = false;
        });
        ticking = true;
      }
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    return () => container.removeEventListener('scroll', handleScroll);
  }, [pdfDoc, book.id, effectiveTotalPages, viewMode, basePagePt.h, basePagePt.w, scale, rotation]);

  // Save or remove full offline copy in IndexedDB
  const handleToggleOfflineSave = useCallback(async () => {
    if (offlineSavingProgress !== null) return;

    if (isOfflineSaved) {
      await removeOfflineBook(book.id);
      setIsOfflineSaved(false);
      setToast({
        message: 'Removed full offline copy (visited page chunks remain cached)',
        type: 'info',
      });
      return;
    }

    const cleanPath = (book.pdfUrl || `data/pdfs/${book.id}.pdf`).replace(/^\//, '');
    const primaryUrl = resolveAssetUrl(cleanPath);
    const localFallbackUrl = resolveLocalPath(cleanPath);
    const headers = getAuthHeaders();

    try {
      setOfflineSavingProgress(1);
      try {
        await saveBookOffline(book.id, primaryUrl, headers, (pct) => {
          setOfflineSavingProgress(pct);
        });
      } catch {
        await saveBookOffline(book.id, localFallbackUrl, {}, (pct) => {
          setOfflineSavingProgress(pct);
        });
      }
      setIsOfflineSaved(true);
      setToast({
        message: `✓ "${book.title}" saved for 100% instant offline reading!`,
        type: 'success',
      });
    } catch (err: any) {
      setToast({
        message: err?.message || 'Failed to save book offline',
        type: 'error',
      });
    } finally {
      setOfflineSavingProgress(null);
    }
  }, [book.id, book.pdfUrl, book.title, isOfflineSaved, offlineSavingProgress]);

  // Bookmark Toggle & Remove
  const handleToggleBookmark = useCallback(() => {
    toggleBookmark(book.id, currentPage);
    setBookmarks(getAllBookmarks(book.id));
  }, [book.id, currentPage]);

  const handleRemoveBookmark = useCallback(
    (bookmarkId: string) => {
      const updated = removeBookmark(book.id, bookmarkId);
      setBookmarks(updated);
      setToast({ message: 'Bookmark removed', type: 'info' });
    },
    [book.id]
  );

  const isCurrentPageBookmarked = bookmarks.some((b) => b.page === currentPage);

  // Fit to screen width (handles rotation & dual spread)
  const handleFitWidth = useCallback(() => {
    if (containerRef.current) {
      const isRotatedSideways = rotation === 90 || rotation === 270;
      const pageWidth = isRotatedSideways ? basePagePt.h : basePagePt.w;
      const pad = window.innerWidth < 768 ? 16 : 48;
      const containerWidth = Math.max(240, containerRef.current.clientWidth - pad);
      const divisor = viewMode === 'dual' ? pageWidth * 2 + 16 : pageWidth;
      const targetScale = Math.max(0.35, Math.min(2.5, containerWidth / divisor));
      handleZoomChange(targetScale);
    }
  }, [rotation, basePagePt.h, basePagePt.w, viewMode, handleZoomChange]);

  // Rotate PDF by 90 degrees clockwise (0 -> 90 -> 180 -> 270)
  const handleRotate = useCallback(() => {
    setRotation((r) => (r + 90) % 360);
  }, []);

  // Multi-Page Screenshot Handlers
  const handleToggleSelectionMode = useCallback(() => {
    setIsSelectionMode((prev) => {
      const next = !prev;
      if (next && selectedPages.length === 0) {
        setSelectedPages([currentPage]);
      }
      return next;
    });
  }, [currentPage, selectedPages.length]);

  const handleToggleSelectPage = useCallback((pageNum: number) => {
    setSelectedPages((prev) => {
      if (prev.includes(pageNum)) {
        return prev.filter((p) => p !== pageNum);
      }
      return [...prev, pageNum].sort((a, b) => a - b);
    });
  }, []);

  const handleToggleCurrentPage = useCallback(() => {
    handleToggleSelectPage(currentPage);
  }, [currentPage, handleToggleSelectPage]);

  const handleSelectAllPages = useCallback(() => {
    setSelectedPages(Array.from({ length: effectiveTotalPages }, (_, i) => i + 1));
  }, [effectiveTotalPages]);

  const handleClearSelectedPages = useCallback(() => {
    setSelectedPages([]);
  }, []);

  const handleQuickCopyScreenshot = useCallback(async () => {
    if (!pdfDoc || selectedPages.length === 0) return;

    try {
      setIsQuickCapturing(true);
      const blobPromise = renderMultiPageScreenshot(
        pdfDoc,
        selectedPages,
        {
          scale: 2.0,
          rotation,
          layout: 'vertical',
          theme: 'original',
          currentReaderTheme: currentTheme,
          showPageNumbers: true,
          showBookTitle: true,
        },
        book.title
      ).then((result) => {
        result.canvas.width = 0;
        result.canvas.height = 0;
        return result.blob;
      });

      await copyScreenshotToClipboard(blobPromise);
      setToast({
        message: `✓ Copied ${selectedPages.length} ${
          selectedPages.length === 1 ? 'page' : 'pages'
        } to clipboard!`,
        type: 'success',
      });
    } catch (err: any) {
      console.error('Quick copy error:', err);
      setToast({
        message: err?.message || 'Failed to copy to clipboard',
        type: 'error',
      });
    } finally {
      setIsQuickCapturing(false);
    }
  }, [pdfDoc, selectedPages, rotation, currentTheme, book.title]);

  const handleOpenScreenshotModal = useCallback(() => {
    if (selectedPages.length === 0) {
      setSelectedPages([currentPage]);
    }
    setIsScreenshotModalOpen(true);
  }, [currentPage, selectedPages.length]);

  // Keyboard Shortcuts (respecting modals & browser modifiers)
  useReaderKeyboard({
    disabled: disableShortcuts,
    currentPage,
    totalPages: effectiveTotalPages,
    viewMode,
    scale,
    isScreenshotModalOpen,
    hasSelectionDock: Boolean(selectionDock),
    isSelectionMode,
    isTOCSidebarOpen,
    onScrollToPage: scrollToPage,
    onZoomChange: handleZoomChange,
    onFitWidth: handleFitWidth,
    onRotate: handleRotate,
    onToggleTOC: () => setIsTOCSidebarOpen((prev) => !prev),
    onToggleBookmark: handleToggleBookmark,
    onToggleSelectionMode: handleToggleSelectionMode,
    onOpenSearch: () => onOpenSearch(book.id, book.category),
    onCloseScreenshotModal: () => setIsScreenshotModalOpen(false),
    onCloseSelectionDock: clearSelectionDock,
    onExitSelectionMode: () => setIsSelectionMode(false),
    onCloseTOC: () => setIsTOCSidebarOpen(false),
    onBackToLibrary,
  });

  const touchStartRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; scale: number } | null>(null);

  // Ctrl+Wheel / Trackpad Pinch & 2-finger Touch Pinch zoom on reader canvas
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleNativeWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.1 : -0.1;
      setScale((prev) => {
        const next = Math.max(0.35, Math.min(3.0, Number((prev + step).toFixed(2))));
        saveBookZoom(book.id, next);
        return next;
      });
    };

    const handleNativeTouchMove = (e: TouchEvent) => {
      if (!pinchStartRef.current || e.touches.length !== 2) return;
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (dist > 0 && pinchStartRef.current.dist > 0) {
        const ratio = dist / pinchStartRef.current.dist;
        const next = Math.max(
          0.35,
          Math.min(3.0, Number((pinchStartRef.current.scale * ratio).toFixed(2)))
        );
        setScale(next);
      }
    };

    container.addEventListener('wheel', handleNativeWheel, { passive: false });
    container.addEventListener('touchmove', handleNativeTouchMove, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleNativeWheel);
      container.removeEventListener('touchmove', handleNativeTouchMove);
    };
  }, [book.id]);

  const handleMainTouchStart = useCallback((e: React.TouchEvent<HTMLElement>) => {
    userScrolledSinceJumpRef.current = true;
    if (e.touches.length === 2) {
      touchStartRef.current = null;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = {
        dist: Math.hypot(dx, dy),
        scale: scaleRef.current,
      };
      return;
    }
    pinchStartRef.current = null;
    if (e.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      t: Date.now(),
    };
  }, []);

  const handleMainTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      if (pinchStartRef.current && e.touches.length < 2) {
        pinchStartRef.current = null;
        saveBookZoom(book.id, scaleRef.current);
      }
      if (!touchStartRef.current || viewMode === 'continuous') return;
      const start = touchStartRef.current;
      touchStartRef.current = null;

      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) return;
      const container = containerRef.current;
      if (container && container.scrollWidth > container.clientWidth + 6) return;
      if (Date.now() - start.t > 550) return;

      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;

      if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.8) {
        const step = viewMode === 'dual' ? 2 : 1;
        if (dx < 0 && currentPage < effectiveTotalPages) {
          scrollToPage(Math.min(effectiveTotalPages, currentPage + step), false);
        } else if (dx > 0 && currentPage > 1) {
          scrollToPage(Math.max(1, currentPage - step), false);
        }
      }
    },
    [viewMode, currentPage, effectiveTotalPages, scrollToPage, book.id]
  );

  const isRotatedSideways = rotation === 90 || rotation === 270;
  const unscaledW = isRotatedSideways ? basePagePt.h : basePagePt.w;
  const unscaledH = isRotatedSideways ? basePagePt.w : basePagePt.h;
  const estimatedWidth = unscaledW * scale;
  const estimatedHeight = unscaledH * scale;

  return (
    <div className="h-[100dvh] flex flex-col bg-reader-desk transition-colors relative overflow-hidden">
      {/* Top Reading Toolbar */}
      <ReaderToolbar
        bookTitle={book.title}
        currentPage={currentPage}
        totalPages={effectiveTotalPages}
        scale={scale}
        rotation={rotation}
        viewMode={viewMode}
        currentTheme={currentTheme}
        isBookmarked={isCurrentPageBookmarked}
        isOfflineSaved={isOfflineSaved}
        offlineSavingProgress={offlineSavingProgress}
        streamStats={streamStats}
        isSelectionMode={isSelectionMode}
        selectedPagesCount={selectedPages.length}
        onPageChange={(p) => scrollToPage(p, viewMode !== 'single')}
        onZoomChange={handleZoomChange}
        onFitWidth={handleFitWidth}
        onRotate={handleRotate}
        onViewModeChange={handleViewModeChange}
        onThemeChange={onThemeChange}
        onToggleTOC={() => setIsTOCSidebarOpen((prev) => !prev)}
        onToggleBookmark={handleToggleBookmark}
        onToggleOfflineSave={handleToggleOfflineSave}
        onToggleSelectionMode={handleToggleSelectionMode}
        onOpenSearch={() => onOpenSearch(book.id, book.category)}
        onBackToLibrary={onBackToLibrary}
        onEditBook={onEditBook ? () => onEditBook(book) : undefined}
      />

      {/* Table of Contents, Bookmarks & Highlights Drawer */}
      <TOCDrawer
        isOpen={isTOCSidebarOpen}
        onClose={() => setIsTOCSidebarOpen(false)}
        toc={book.toc || []}
        bookmarks={bookmarks}
        highlights={userHighlights}
        currentPage={currentPage}
        onSelectPage={(p) => scrollToPage(p, viewMode !== 'single')}
        onRemoveBookmark={handleRemoveBookmark}
        onRemoveHighlight={handleRemoveHighlight}
        onCopyHighlights={(msg) => setToast({ message: msg, type: 'success' })}
      />

      {/* Main Viewport (Reader Desk Canvas) */}
      <main
        ref={containerRef}
        onWheel={() => {
          userScrolledSinceJumpRef.current = true;
        }}
        onTouchStart={handleMainTouchStart}
        onTouchEnd={handleMainTouchEnd}
        className={`flex-1 min-h-0 w-full overflow-y-auto overflow-x-auto px-2 sm:px-6 py-4 sm:py-8 bg-reader-desk transition-colors ${
          isSelectionMode ? 'pb-24' : ''
        }`}
      >
        {isLoading ? (
          <div className="py-24 flex flex-col items-center gap-4 text-muted animate-fade-in">
            <Loader2 className="w-10 h-10 animate-spin text-sky-400" />
            <p className="text-sm font-semibold text-main">
              Opening Linearized PDF Stream (Page {currentPage} first)...
            </p>
            <p className="text-xs text-dim">
              Fetching initial 256 KB header — skipping remaining pages until needed
            </p>
          </div>
        ) : error ? (
          <div className="py-24 flex flex-col items-center gap-4 text-center max-w-md mx-auto p-6 glass-panel rounded-3xl border border-red-500/20">
            <AlertCircle className="w-12 h-12 text-rose-500" />
            <h3 className="text-base font-semibold text-main">Failed to Load PDF</h3>
            <p className="text-xs text-muted leading-relaxed">{error}</p>
            <div className="flex items-center gap-2 mt-2">
              <button
                type="button"
                onClick={retryLoadPdf}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={onBackToLibrary}
                className="px-4 py-2 rounded-xl bg-surface-elevated hover:bg-surface border border-subtle text-main text-xs font-semibold transition-colors"
              >
                Back to Library
              </button>
            </div>
          </div>
        ) : pdfDoc && viewMode === 'single' ? (
          /* Single-Page Offline-Style Reader Mode (with silent next/prev page prefetch!) */
          <div className="w-fit min-w-full mx-auto flex flex-col items-center gap-4">
            <div className="relative flex items-center justify-center w-full">
              {currentPage > 1 && (
                <button
                  type="button"
                  onClick={() => scrollToPage(currentPage - 1, false)}
                  className="flex fixed left-3 bottom-5 md:bottom-auto md:left-5 md:top-1/2 md:-translate-y-1/2 z-20 p-2.5 md:p-3 rounded-2xl glass-panel border border-subtle hover:border-sky-500/40 text-muted hover:text-sky-500 shadow-xl transition-all active:scale-95"
                  title="Previous Page (←)"
                  aria-label="Previous Page"
                >
                  <ChevronLeft className="w-5 h-5 md:w-6 md:h-6" />
                </button>
              )}

              <PDFPage
                key={currentPage}
                pdfDoc={pdfDoc}
                scheduler={scheduler}
                pageNumber={currentPage}
                scale={scale}
                rotation={rotation}
                shouldRender={true}
                estimatedWidth={estimatedWidth}
                estimatedHeight={estimatedHeight}
                highlightBboxes={
                  highlightTarget?.page === currentPage ? highlightTarget.bboxes : EMPTY_BBOXES
                }
                userHighlights={pageHighlights.get(currentPage) || EMPTY_HIGHLIGHTS}
                isActivePage={true}
                isSelectionMode={isSelectionMode}
                isSelected={selectedPagesSet.has(currentPage)}
                onToggleSelect={handleToggleSelectPage}
                onPageMeasured={handlePageMeasured}
                onPageRendered={handlePageRendered}
                onRemoveHighlight={handleRemoveHighlight}
              />

              {currentPage < effectiveTotalPages && (
                <button
                  type="button"
                  onClick={() => scrollToPage(currentPage + 1, false)}
                  className="flex fixed right-3 bottom-5 md:bottom-auto md:right-5 md:top-1/2 md:-translate-y-1/2 z-20 p-2.5 md:p-3 rounded-2xl glass-panel border border-subtle hover:border-sky-500/40 text-muted hover:text-sky-500 shadow-xl transition-all active:scale-95"
                  title="Next Page (→)"
                  aria-label="Next Page"
                >
                  <ChevronRight className="w-5 h-5 md:w-6 md:h-6" />
                </button>
              )}
            </div>

            {/* Silent hidden prefetch of next & previous page so turning pages is 0ms */}
            <div className="sr-only pointer-events-none h-0 overflow-hidden" aria-hidden="true">
              {[currentPage + 1, currentPage - 1]
                .filter((p) => p >= 1 && p <= effectiveTotalPages)
                .map((prefetchPage) => (
                  <PDFPage
                    key={`prefetch-${prefetchPage}`}
                    pdfDoc={pdfDoc}
                    scheduler={scheduler}
                    pageNumber={prefetchPage}
                    scale={scale}
                    rotation={rotation}
                    shouldRender={true}
                    estimatedWidth={estimatedWidth}
                    estimatedHeight={estimatedHeight}
                    highlightBboxes={EMPTY_BBOXES}
                    userHighlights={EMPTY_HIGHLIGHTS}
                    isActivePage={false}
                    onPageRendered={handlePageRendered}
                    onRemoveHighlight={handleRemoveHighlight}
                  />
                ))}
            </div>
          </div>
        ) : pdfDoc && viewMode === 'dual' ? (
          /* Edge-Style Two-Page Spread Mode */
          (() => {
            const leftPage = currentPage % 2 === 1 ? currentPage : currentPage - 1;
            const rightPage = leftPage + 1 <= effectiveTotalPages ? leftPage + 1 : null;

            return (
              <div className="w-fit min-w-full mx-auto flex flex-col items-center gap-4">
                <div className="relative flex flex-col md:flex-row items-center md:items-start justify-center gap-6 w-full">
                  {leftPage > 1 && (
                    <button
                      type="button"
                      onClick={() => scrollToPage(Math.max(1, leftPage - 2), false)}
                      className="flex fixed left-3 bottom-5 md:bottom-auto md:left-5 md:top-1/2 md:-translate-y-1/2 z-20 p-2.5 md:p-3 rounded-2xl glass-panel border border-subtle hover:border-sky-500/40 text-muted hover:text-sky-500 shadow-xl transition-all active:scale-95"
                      title="Previous Spread (←)"
                      aria-label="Previous Spread"
                    >
                      <ChevronLeft className="w-5 h-5 md:w-6 md:h-6" />
                    </button>
                  )}

                  {/* Left Page */}
                  <PDFPage
                    key={leftPage}
                    pdfDoc={pdfDoc}
                    scheduler={scheduler}
                    pageNumber={leftPage}
                    scale={scale}
                    rotation={rotation}
                    shouldRender={true}
                    estimatedWidth={estimatedWidth}
                    estimatedHeight={estimatedHeight}
                    highlightBboxes={
                      highlightTarget?.page === leftPage ? highlightTarget.bboxes : EMPTY_BBOXES
                    }
                    userHighlights={pageHighlights.get(leftPage) || EMPTY_HIGHLIGHTS}
                    isActivePage={currentPage === leftPage}
                    isSelectionMode={isSelectionMode}
                    isSelected={selectedPagesSet.has(leftPage)}
                    onToggleSelect={handleToggleSelectPage}
                    onPageMeasured={handlePageMeasured}
                    onPageRendered={handlePageRendered}
                    onRemoveHighlight={handleRemoveHighlight}
                  />

                  {/* Right Page */}
                  {rightPage && (
                    <PDFPage
                      key={rightPage}
                      pdfDoc={pdfDoc}
                      scheduler={scheduler}
                      pageNumber={rightPage}
                      scale={scale}
                      rotation={rotation}
                      shouldRender={true}
                      estimatedWidth={estimatedWidth}
                      estimatedHeight={estimatedHeight}
                      highlightBboxes={
                        highlightTarget?.page === rightPage ? highlightTarget.bboxes : EMPTY_BBOXES
                      }
                      userHighlights={pageHighlights.get(rightPage) || EMPTY_HIGHLIGHTS}
                      isActivePage={currentPage === rightPage}
                      isSelectionMode={isSelectionMode}
                      isSelected={selectedPagesSet.has(rightPage)}
                      onToggleSelect={handleToggleSelectPage}
                      onPageMeasured={handlePageMeasured}
                      onPageRendered={handlePageRendered}
                      onRemoveHighlight={handleRemoveHighlight}
                    />
                  )}

                  {rightPage && rightPage < effectiveTotalPages && (
                    <button
                      type="button"
                      onClick={() =>
                        scrollToPage(Math.min(effectiveTotalPages, leftPage + 2), false)
                      }
                      className="flex fixed right-3 bottom-5 md:bottom-auto md:right-5 md:top-1/2 md:-translate-y-1/2 z-20 p-2.5 md:p-3 rounded-2xl glass-panel border border-subtle hover:border-sky-500/40 text-muted hover:text-sky-500 shadow-xl transition-all active:scale-95"
                      title="Next Spread (→)"
                      aria-label="Next Spread"
                    >
                      <ChevronRight className="w-5 h-5 md:w-6 md:h-6" />
                    </button>
                  )}
                </div>

                {/* Prefetch adjacent spread pages */}
                <div className="sr-only pointer-events-none h-0 overflow-hidden" aria-hidden="true">
                  {[leftPage - 2, leftPage - 1, leftPage + 2, leftPage + 3]
                    .filter(
                      (p) => p >= 1 && p <= effectiveTotalPages && p !== leftPage && p !== rightPage
                    )
                    .map((prefetchPage) => (
                      <PDFPage
                        key={`prefetch-${prefetchPage}`}
                        pdfDoc={pdfDoc}
                        scheduler={scheduler}
                        pageNumber={prefetchPage}
                        scale={scale}
                        rotation={rotation}
                        shouldRender={true}
                        estimatedWidth={estimatedWidth}
                        estimatedHeight={estimatedHeight}
                        highlightBboxes={EMPTY_BBOXES}
                        userHighlights={EMPTY_HIGHLIGHTS}
                        isActivePage={false}
                        onPageRendered={handlePageRendered}
                        onRemoveHighlight={handleRemoveHighlight}
                      />
                    ))}
                </div>
              </div>
            );
          })()
        ) : pdfDoc ? (
          /* Continuous Windowed Virtualized Mode (Loads currentPage FIRST, then ±2..3 neighbors) */
          <div className="w-fit min-w-full mx-auto space-y-6">
            {Array.from({ length: effectiveTotalPages }).map((_, index) => {
              const pageNum = index + 1;
              const isHighlightTarget = highlightTarget?.page === pageNum;
              const isSelected = selectedPagesSet.has(pageNum);
              const distance = Math.abs(pageNum - currentPage);
              const shouldRender =
                (pageNum >= currentPage - 2 && pageNum <= currentPage + 3) ||
                isHighlightTarget;

              return (
                <PDFPage
                  key={pageNum}
                  pdfDoc={pdfDoc}
                  scheduler={scheduler}
                  pageNumber={pageNum}
                  scale={scale}
                  rotation={rotation}
                  shouldRender={shouldRender}
                  estimatedWidth={estimatedWidth}
                  estimatedHeight={estimatedHeight}
                  highlightBboxes={isHighlightTarget ? highlightTarget.bboxes : EMPTY_BBOXES}
                  userHighlights={pageHighlights.get(pageNum) || EMPTY_HIGHLIGHTS}
                  isActivePage={currentPage === pageNum}
                  isSelectionMode={isSelectionMode}
                  isSelected={isSelected}
                  onToggleSelect={handleToggleSelectPage}
                  onPageMeasured={distance === 0 ? handlePageMeasured : undefined}
                  onPageRendered={handlePageRendered}
                  onRemoveHighlight={handleRemoveHighlight}
                />
              );
            })}
          </div>
        ) : null}
      </main>

      {/* Microsoft Edge Text Selection Dock */}
      {selectionDock && (
        <TextSelectionDock
          bookId={book.id}
          selectedText={selectionDock.text}
          pageNumber={selectionDock.pageNumber}
          position={selectionDock.position}
          rects={selectionDock.rects}
          hasExistingHighlight={hasExistingHighlight}
          onClose={clearSelectionDock}
          onSearchInBook={(selectedQuery) => {
            onOpenSearch(book.id, book.category, selectedQuery);
          }}
          onHighlightAdded={handleHighlightAdded}
          onRemoveHighlight={() => {
            handleRemoveSelectionHighlights(selectionDock.pageNumber, selectionDock.text);
          }}
        />
      )}

      {/* Floating Selection Dock */}
      {isSelectionMode && (
        <PageSelectionDock
          selectedPages={selectedPages}
          currentPage={currentPage}
          totalPages={effectiveTotalPages}
          isCapturing={isQuickCapturing}
          onToggleCurrentPage={handleToggleCurrentPage}
          onSelectAll={handleSelectAllPages}
          onClearSelection={handleClearSelectedPages}
          onQuickCopy={handleQuickCopyScreenshot}
          onOpenAdvancedModal={handleOpenScreenshotModal}
          onExitSelectionMode={() => setIsSelectionMode(false)}
        />
      )}

      {/* Screenshot & Export Modal */}
      <ScreenshotModal
        isOpen={isScreenshotModalOpen}
        onClose={() => setIsScreenshotModalOpen(false)}
        pdfDoc={pdfDoc}
        bookTitle={book.title}
        currentPage={currentPage}
        totalPages={effectiveTotalPages}
        initialSelectedPages={selectedPages}
        currentReaderTheme={currentTheme}
        rotation={rotation}
        onCopySuccess={(msg) => setToast({ message: msg, type: 'success' })}
      />

      {/* Feedback Toast Notification */}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
