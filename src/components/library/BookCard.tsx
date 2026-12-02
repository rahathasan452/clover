import React, { useState, useEffect } from 'react';
import { BookOpen, Search, CheckCircle2, WifiOff, Pencil, ExternalLink } from 'lucide-react';
import { Book } from '../../types/book';
import { ReadingProgress } from '../../types/reader';
import { getReadingProgress } from '../../services/storageService';
import { isBookSavedOffline } from '../../services/pdfCacheService';
import { resolveAssetUrl, resolveLocalPath } from '../../services/hfStorage';
import { prewarmBook } from '../../services/pdfService';

interface BookCardProps {
  book: Book;
  progress?: ReadingProgress | null;
  savedOffline?: boolean;
  onSelectBook: (book: Book, initialPage?: number) => void;
  onSearchInBook: (book: Book) => void;
  onEditBook?: (book: Book) => void;
}

export function buildBookUrl(bookId: string, page: number = 1): string {
  const params = new URLSearchParams();
  params.set('book', bookId);
  if (page > 1) params.set('page', String(page));
  return `?${params.toString()}`;
}

export function BookCard({
  book,
  progress: progressProp,
  savedOffline: savedOfflineProp,
  onSelectBook,
  onSearchInBook,
  onEditBook,
}: BookCardProps) {
  const progress = progressProp !== undefined ? progressProp : getReadingProgress(book.id);
  const targetPage = progress?.currentPage || 1;
  const savedOffline = savedOfflineProp !== undefined ? savedOfflineProp : isBookSavedOffline(book.id);
  const coverUrl = resolveAssetUrl(book.coverUrl);
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
  }, [coverUrl]);

  const bookHref = buildBookUrl(book.id, targetPage);

  const handlePrewarm = () => {
    void prewarmBook(book.id, book.pdfUrl);
  };

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return; // Allow browser Ctrl+Click / Middle-click to open in new tab
    }
    e.preventDefault();
    onSelectBook(book, targetPage);
  };

  return (
    <div
      onMouseEnter={handlePrewarm}
      onTouchStart={handlePrewarm}
      className="group relative rounded-2xl overflow-hidden border border-subtle hover:border-sky-500/40 transition-all duration-300 ease-out hover:-translate-y-1.5 hover:shadow-xl hover:shadow-black/10 flex flex-col bg-surface"
    >
      {/* Cover Image Area with Apple Books 3D Spine Crease */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-surface-elevated flex items-center justify-center border-b border-subtle/50">
        <a
          href={bookHref}
          onClick={handleLinkClick}
          className="block w-full h-full cursor-pointer"
          aria-label={`Open ${book.title}`}
        >
          {!coverFailed ? (
            <img
              src={coverUrl}
              alt={book.title}
              loading="lazy"
              className="w-full h-full object-cover object-top transition-transform duration-300 ease-out group-hover:scale-105"
              onError={(e) => {
                const target = e.target as HTMLImageElement;
                const cleanPath = (book.coverUrl || `data/covers/${book.id}.jpg`).replace(/^\//, '');
                const localUrl = resolveLocalPath(cleanPath);
                const absoluteLocal = new URL(localUrl, window.location.origin).href;
                if (target.src !== absoluteLocal) {
                  target.src = localUrl;
                } else {
                  setCoverFailed(true);
                }
              }}
            />
          ) : (
            <div className="w-full h-full p-4 flex flex-col items-center justify-center text-center gap-2 bg-gradient-to-br from-sky-500/10 via-surface to-sky-600/10">
              <BookOpen className="w-8 h-8 text-sky-500/60" />
              <span className="text-xs font-semibold text-main line-clamp-3 leading-snug">
                {book.title}
              </span>
            </div>
          )}

          {/* Apple Books 3D Physical Spine Crease Reflection */}
          <div className="book-spine-crease" />

          {/* Offline Pinned Badge */}
          {savedOffline && (
            <div
              title="Saved for 100% offline reading"
              className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-emerald-950/85 backdrop-blur-md text-[10px] font-semibold text-emerald-300 border border-emerald-500/40 flex items-center gap-1 z-10"
            >
              <WifiOff className="w-2.5 h-2.5 text-emerald-400" />
              <span>Offline</span>
            </div>
          )}

          {/* Reading Progress Badge */}
          {progress && progress.percent > 0 && (
            <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/80 backdrop-blur-md text-[10px] font-semibold text-sky-300 border border-sky-500/30 flex items-center gap-1 z-10">
              {progress.percent === 100 && <CheckCircle2 className="w-3 h-3 text-sky-400" />}
              <span>{progress.percent}%</span>
            </div>
          )}
        </a>

        {/* Hover Fluid Action Overlay (sibling to <a> to keep valid accessible DOM) */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200 flex items-end p-2.5 z-20 pointer-events-none">
          <div className="w-full flex items-center justify-between gap-1 pointer-events-auto">
            <button
              type="button"
              onClick={() => onSelectBook(book, targetPage)}
              className="flex-1 py-1.5 px-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-sky-600/30 transition-all active:scale-95"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{progress ? 'Resume' : 'Read'}</span>
            </button>
            <a
              href={bookHref}
              target="_blank"
              rel="noopener noreferrer"
              title="Open book in new browser tab"
              aria-label={`Open ${book.title} in new tab`}
              className="p-1.5 rounded-xl bg-white/20 hover:bg-sky-500/50 text-white backdrop-blur-md transition-all active:scale-95"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => onSearchInBook(book)}
              title="Search in this book"
              aria-label={`Search inside ${book.title}`}
              className="p-1.5 rounded-xl bg-white/20 hover:bg-sky-500/50 text-white backdrop-blur-md transition-all active:scale-95"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            {onEditBook && (
              <button
                type="button"
                onClick={() => onEditBook(book)}
                title="Edit book details (Title, Author, Category, Tags)"
                aria-label={`Edit metadata for ${book.title}`}
                className="p-1.5 rounded-xl bg-white/20 hover:bg-amber-500/60 text-white backdrop-blur-md transition-all active:scale-95"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Book Metadata - Clean & Clutter-Free */}
      <div className="p-3.5 flex-1 flex flex-col justify-between">
        <div>
          <a
            href={bookHref}
            onClick={handleLinkClick}
            className="text-xs sm:text-sm font-semibold text-main group-hover:text-sky-500 transition-colors line-clamp-2 cursor-pointer leading-snug block"
            title={book.title}
          >
            {book.title}
          </a>
          <p className="text-[11px] text-muted mt-1 truncate" title={book.author}>
            {book.author}
          </p>
        </div>

        <div className="mt-2.5">
          <div className="pt-2 border-t border-subtle flex items-center justify-between gap-1.5 text-[10px] text-dim font-mono">
            <span className="shrink-0">{book.totalPages} pp.</span>
            <div className="flex items-center gap-1 min-w-0">
              {book.category && (
                <span className="text-sky-600 dark:text-sky-400 font-sans font-medium truncate">
                  {book.category}
                </span>
              )}
              <button
                type="button"
                onClick={() => onSearchInBook(book)}
                title="Search in this book"
                aria-label={`Search inside ${book.title}`}
                className="sm:hidden p-1 rounded-md hover:bg-surface-elevated text-dim hover:text-sky-500 transition-colors shrink-0"
              >
                <Search className="w-3 h-3" />
              </button>
              {onEditBook && (
                <button
                  type="button"
                  onClick={() => onEditBook(book)}
                  title="Edit metadata"
                  aria-label={`Edit metadata for ${book.title}`}
                  className="p-1 rounded-md hover:bg-surface-elevated text-dim hover:text-sky-500 transition-colors opacity-75 sm:opacity-0 group-hover:opacity-100 shrink-0"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Reading Progress Bar */}
          {progress && progress.percent > 0 && (
            <div className="w-full bg-subtle/40 h-1 rounded-full overflow-hidden mt-2">
              <div
                className="bg-sky-500 h-full rounded-full transition-all"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
