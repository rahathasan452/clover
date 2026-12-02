import { useState, useEffect, useCallback } from 'react';

export interface SelectionDockState {
  text: string;
  pageNumber: number;
  position: { top: number; left: number };
  rects: { x: number; y: number; w: number; h: number }[];
}

export function useTextSelectionDock(
  containerRef: React.RefObject<HTMLDivElement>,
  currentPageRef: React.MutableRefObject<number>
) {
  const [selectionDock, setSelectionDock] = useState<SelectionDockState | null>(null);

  const clearSelectionDock = useCallback(() => {
    setSelectionDock(null);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMouseUp = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;

      const rawText = sel.toString().trim();
      if (!rawText) return;

      const anchorNode = sel.anchorNode;
      const focusNode = sel.focusNode;
      const anchorEl = (
        anchorNode instanceof HTMLElement ? anchorNode : anchorNode?.parentElement
      ) as HTMLElement | null;
      const focusEl = (
        focusNode instanceof HTMLElement ? focusNode : focusNode?.parentElement
      ) as HTMLElement | null;

      const pageEl =
        anchorEl?.closest('[id^="pdf-page-"]') || focusEl?.closest('[id^="pdf-page-"]');
      if (!pageEl) return;

      const pageIdMatch = pageEl.id.match(/pdf-page-(\d+)/);
      const pageNum = pageIdMatch ? parseInt(pageIdMatch[1], 10) : currentPageRef.current;

      try {
        const range = sel.getRangeAt(0);
        const clientRect = range.getBoundingClientRect();
        if (clientRect.width === 0 && clientRect.height === 0) return;

        const pageBox = pageEl.getBoundingClientRect();
        if (pageBox.width <= 0 || pageBox.height <= 0) return;

        const rawRects = Array.from(range.getClientRects());
        const normalizedRects = rawRects.map((r) => ({
          x: Math.max(0, (r.left - pageBox.left) / pageBox.width),
          y: Math.max(0, (r.top - pageBox.top) / pageBox.height),
          w: Math.min(1, r.width / pageBox.width),
          h: Math.min(1, r.height / pageBox.height),
        }));

        const dockWidth = 330;
        const dockHeight = 44;
        let top = clientRect.top - dockHeight - 12;
        if (top < 65) {
          top = clientRect.bottom + 12;
        }
        let left = clientRect.left + clientRect.width / 2 - dockWidth / 2;
        left = Math.max(16, Math.min(window.innerWidth - dockWidth - 16, left));

        setSelectionDock({
          text: rawText,
          pageNumber: pageNum,
          position: { top, left },
          rects: normalizedRects,
        });
      } catch (err) {
        console.warn('Selection positioning error:', err);
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('.text-selection-dock')) {
        return;
      }
      setSelectionDock(null);
    };

    container.addEventListener('mouseup', handleMouseUp);
    container.addEventListener('touchend', handleMouseUp);
    document.addEventListener('mousedown', handleMouseDown);

    return () => {
      container.removeEventListener('mouseup', handleMouseUp);
      container.removeEventListener('touchend', handleMouseUp);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [containerRef, currentPageRef]);

  return { selectionDock, clearSelectionDock };
}
