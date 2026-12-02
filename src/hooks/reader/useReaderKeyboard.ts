import { useEffect } from 'react';
import { ViewMode } from '../../types/reader';

interface UseReaderKeyboardOptions {
  disabled?: boolean;
  currentPage: number;
  totalPages: number;
  viewMode: ViewMode;
  scale: number;
  isScreenshotModalOpen: boolean;
  hasSelectionDock: boolean;
  isSelectionMode: boolean;
  isTOCSidebarOpen: boolean;
  onScrollToPage: (page: number, smooth?: boolean) => void;
  onZoomChange: (scale: number) => void;
  onFitWidth: () => void;
  onRotate: () => void;
  onToggleTOC: () => void;
  onToggleBookmark: () => void;
  onToggleSelectionMode: () => void;
  onOpenSearch: () => void;
  onCloseScreenshotModal: () => void;
  onCloseSelectionDock: () => void;
  onExitSelectionMode: () => void;
  onCloseTOC: () => void;
  onBackToLibrary: () => void;
}

export function useReaderKeyboard({
  disabled = false,
  currentPage,
  totalPages,
  viewMode,
  scale,
  isScreenshotModalOpen,
  hasSelectionDock,
  isSelectionMode,
  isTOCSidebarOpen,
  onScrollToPage,
  onZoomChange,
  onFitWidth,
  onRotate,
  onToggleTOC,
  onToggleBookmark,
  onToggleSelectionMode,
  onOpenSearch,
  onCloseScreenshotModal,
  onCloseSelectionDock,
  onExitSelectionMode,
  onCloseTOC,
  onBackToLibrary,
}: UseReaderKeyboardOptions) {
  useEffect(() => {
    if (disabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
        return;
      }

      // Never hijack browser shortcuts (Ctrl+R, Ctrl+S, Ctrl+T, Ctrl+B, Cmd+Plus/Minus, etc.)
      if (e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      switch (e.key) {
        case '[':
        case 'ArrowLeft':
          if (viewMode === 'dual') {
            const prevSpread = Math.max(
              1,
              (currentPage % 2 === 1 ? currentPage : currentPage - 1) - 2
            );
            onScrollToPage(prevSpread, false);
          } else if (currentPage > 1) {
            onScrollToPage(currentPage - 1, viewMode !== 'single');
          }
          break;
        case ']':
        case 'ArrowRight':
          if (viewMode === 'dual') {
            const leftPage = currentPage % 2 === 1 ? currentPage : currentPage - 1;
            const nextSpread = Math.min(totalPages, leftPage + 2);
            onScrollToPage(nextSpread, false);
          } else if (currentPage < totalPages) {
            onScrollToPage(currentPage + 1, viewMode !== 'single');
          }
          break;
        case '+':
        case '=':
          e.preventDefault();
          onZoomChange(Math.min(3.0, Number((scale + 0.15).toFixed(2))));
          break;
        case '-':
        case '_':
          e.preventDefault();
          onZoomChange(Math.max(0.35, Number((scale - 0.15).toFixed(2))));
          break;
        case '0':
          e.preventDefault();
          onFitWidth();
          break;
        case 'r':
        case 'R':
          e.preventDefault();
          onRotate();
          break;
        case 't':
        case 'T':
          onToggleTOC();
          break;
        case 'b':
        case 'B':
          onToggleBookmark();
          break;
        case 's':
        case 'S':
          e.preventDefault();
          onToggleSelectionMode();
          break;
        case '/':
          e.preventDefault();
          onOpenSearch();
          break;
        case 'Escape':
          if (isScreenshotModalOpen) {
            onCloseScreenshotModal();
          } else if (hasSelectionDock) {
            onCloseSelectionDock();
          } else if (isSelectionMode) {
            onExitSelectionMode();
          } else if (isTOCSidebarOpen) {
            onCloseTOC();
          } else {
            onBackToLibrary();
          }
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    disabled,
    currentPage,
    totalPages,
    viewMode,
    scale,
    isScreenshotModalOpen,
    hasSelectionDock,
    isSelectionMode,
    isTOCSidebarOpen,
    onScrollToPage,
    onZoomChange,
    onFitWidth,
    onRotate,
    onToggleTOC,
    onToggleBookmark,
    onToggleSelectionMode,
    onOpenSearch,
    onCloseScreenshotModal,
    onCloseSelectionDock,
    onExitSelectionMode,
    onCloseTOC,
    onBackToLibrary,
  ]);
}
