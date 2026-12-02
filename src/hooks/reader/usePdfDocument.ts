import { useState, useEffect, useRef, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { Book } from '../../types/book';
import { loadPDFDocument, StreamStats } from '../../services/pdfService';
import { resolveAssetUrl, resolveLocalPath, getAuthHeaders } from '../../services/hfStorage';

interface UsePdfDocumentOptions {
  book: Book;
  initialTargetPage: number;
  containerRef: React.RefObject<HTMLDivElement>;
  onBasePageMeasured: (widthPt: number, heightPt: number) => void;
  onMobileAutoFit: (scale: number) => void;
}

export function usePdfDocument({
  book,
  initialTargetPage,
  containerRef,
  onBasePageMeasured,
  onMobileAutoFit,
}: UsePdfDocumentOptions) {
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [streamStats, setStreamStats] = useState<StreamStats | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const activeDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const initialTargetPageRef = useRef(initialTargetPage);
  initialTargetPageRef.current = initialTargetPage;

  const onBasePageMeasuredRef = useRef(onBasePageMeasured);
  onBasePageMeasuredRef.current = onBasePageMeasured;

  const onMobileAutoFitRef = useRef(onMobileAutoFit);
  onMobileAutoFitRef.current = onMobileAutoFit;

  const retry = useCallback(() => {
    setRetryCount((c) => c + 1);
  }, []);

  useEffect(() => {
    let isCancelled = false;

    if (activeDocRef.current) {
      activeDocRef.current.destroy().catch(() => {});
      activeDocRef.current = null;
      setPdfDoc(null);
    }

    setIsLoading(true);
    setError(null);
    setStreamStats(null);

    const cleanPath = (book.pdfUrl || `data/pdfs/${book.id}.pdf`).replace(/^\//, '');
    const primaryUrl = resolveAssetUrl(cleanPath);
    const localFallbackUrl = resolveLocalPath(cleanPath);
    const headers = getAuthHeaders();

    const finalizeDoc = async (doc: pdfjsLib.PDFDocumentProxy) => {
      if (isCancelled) {
        doc.destroy().catch(() => {});
        return;
      }

      try {
        const probePage = Math.max(
          1,
          Math.min(doc.numPages, initialTargetPageRef.current || 1)
        );
        const firstPage = await doc.getPage(probePage);
        if (isCancelled) {
          doc.destroy().catch(() => {});
          return;
        }
        const vp1 = firstPage.getViewport({ scale: 1, rotation: 0 });
        if (vp1.width > 50 && vp1.height > 50) {
          onBasePageMeasuredRef.current(vp1.width, vp1.height);
          if (typeof window !== 'undefined' && window.innerWidth < 768) {
            const availW = (containerRef.current?.clientWidth || window.innerWidth) - 16;
            const mobileScale = Math.max(0.35, Math.min(1.5, availW / vp1.width));
            onMobileAutoFitRef.current(parseFloat(mobileScale.toFixed(2)));
          }
        }
      } catch {
        // Fallback to default page dimensions
      }

      if (isCancelled) {
        doc.destroy().catch(() => {});
        return;
      }

      activeDocRef.current = doc;
      setPdfDoc(doc);
      setIsLoading(false);
    };

    loadPDFDocument(primaryUrl, {
      bookId: book.id,
      knownFileSize: book.fileSize,
      httpHeaders: headers,
      onStreamStats: (stats) => {
        if (!isCancelled) setStreamStats(stats);
      },
    })
      .then(finalizeDoc)
      .catch(() => {
        if (isCancelled) return;
        return loadPDFDocument(localFallbackUrl, {
          bookId: book.id,
          knownFileSize: book.fileSize,
          onStreamStats: (stats) => {
            if (!isCancelled) setStreamStats(stats);
          },
        })
          .then(finalizeDoc)
          .catch((err) => {
            if (!isCancelled) {
              console.error('PDF loading error:', err);
              setError(err?.message || 'Failed to stream PDF document');
              setIsLoading(false);
            }
          });
      });

    return () => {
      isCancelled = true;
      if (activeDocRef.current) {
        activeDocRef.current.destroy().catch(() => {});
        activeDocRef.current = null;
      }
    };
  }, [book.id, book.pdfUrl, book.fileSize, retryCount, containerRef]);

  return {
    pdfDoc,
    isLoading,
    error,
    streamStats,
    retry,
  };
}
