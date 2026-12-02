import { Book } from '../../types/book';

export interface StudioHealth {
  ok: boolean;
  mode: 'local';
  ocrEngine: string;
  embedModel: string;
  device: string;
  hfRepo: string;
  hasHfToken: boolean;
  hasGeminiKey: boolean;
  totalBooks: number;
  indexedBooks: number;
  markerBooks: number;
  totalPassages: number;
  taxonomy: Record<string, string[]>;
}

export interface StagedBookDraft {
  localKey: string;
  file: File;
  stagedId?: string;
  isAnalyzing: boolean;
  title: string;
  author: string;
  totalPages: number;
  category: string;
  tags: string[];
  suggestionSource?: string;
  isDuplicate?: boolean;
  duplicateType?: string;
  duplicateBook?: {
    id: string;
    title: string;
    author: string;
    totalPages: number;
    category: string;
  };
  duplicateAction?: 'replace' | 'skip' | 'version';
  ingestStatus: 'draft' | 'running' | 'done' | 'error';
  ingestStep?: string;
  ingestPercent?: number;
  error?: string;
}

export function buildFallbackTaxonomy(books: Book[]): Record<string, string[]> {
  const map: Record<string, Set<string>> = {
    Trading: new Set(['Technical Analysis', 'Price Action', 'Risk Management']),
    Programming: new Set(['Algorithms', 'Architecture']),
    Mathematics: new Set(['Probability', 'Linear Algebra']),
  };
  for (const b of books) {
    const cat = b.category || 'Uncategorized';
    if (!map[cat]) map[cat] = new Set();
    for (const t of b.tags || []) map[cat].add(t);
  }
  const out: Record<string, string[]> = {};
  for (const [k, s] of Object.entries(map)) out[k] = Array.from(s);
  return out;
}

export function checkInstantClientDuplicate(
  file: File,
  existingBooks: Book[],
  queuedDrafts: StagedBookDraft[]
): {
  isDuplicate: boolean;
  duplicateType?: string;
  duplicateBook?: {
    id: string;
    title: string;
    author: string;
    totalPages: number;
    category: string;
  };
} {
  const cleanName = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
  const normFile = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const fileSize = file.size;

  // 1. Check against catalog books
  for (const b of existingBooks) {
    const bTitleNorm = (b.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const bIdNorm = (b.id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const bSize = b.fileSize || 0;

    // A. Exact or near-exact file size match (within 512 bytes for PDF linearization delta)
    if (fileSize > 25000 && bSize > 25000 && Math.abs(fileSize - bSize) <= 512) {
      return {
        isDuplicate: true,
        duplicateType: 'exact_file_size',
        duplicateBook: {
          id: b.id,
          title: b.title,
          author: b.author,
          totalPages: b.totalPages,
          category: b.category || '',
        },
      };
    }

    // B. Exact normalized title or slug match
    if (normFile && (normFile === bTitleNorm || normFile === bIdNorm)) {
      return {
        isDuplicate: true,
        duplicateType: 'exact_title',
        duplicateBook: {
          id: b.id,
          title: b.title,
          author: b.author,
          totalPages: b.totalPages,
          category: b.category || '',
        },
      };
    }

    // C. Stem containment for titles of length >= 12
    if (normFile.length >= 12 && (bTitleNorm.includes(normFile) || normFile.includes(bTitleNorm))) {
      return {
        isDuplicate: true,
        duplicateType: 'similar_title',
        duplicateBook: {
          id: b.id,
          title: b.title,
          author: b.author,
          totalPages: b.totalPages,
          category: b.category || '',
        },
      };
    }
  }

  // 2. Check against other drafts already in the queue
  for (const d of queuedDrafts) {
    if (d.file) {
      const dNorm = d.file.name.replace(/\.pdf$/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const sameName = d.file.name.toLowerCase() === file.name.toLowerCase();
      const sameSize = fileSize > 25000 && d.file.size === fileSize;
      if (sameName || sameSize || (normFile && normFile === dNorm)) {
        return {
          isDuplicate: true,
          duplicateType: 'queued_batch_duplicate',
          duplicateBook: {
            id: d.localKey,
            title: d.title,
            author: d.author,
            totalPages: d.totalPages,
            category: d.category || '',
          },
        };
      }
    }
  }

  return { isDuplicate: false };
}
