import type { BBox, WordBBox } from './layout';

export type { BBox, WordBBox };

export type SearchMode = 'hybrid' | 'semantic' | 'keyword';

export interface SearchRecord {
  id: string;
  bookId: string;
  bookTitle: string;
  author: string;
  page: number;
  text: string;
  words?: WordBBox[];
}

export interface SearchHit {
  id: string;
  bookId: string;
  bookTitle: string;
  author: string;
  category?: string;
  page: number;
  snippet: string;
  matchedWords: string[];
  bboxes: BBox[];
  score: number;
  semanticScore?: number;
  lexicalScore?: number;
  matchSource?: 'hybrid' | 'semantic' | 'keyword';
}

export interface SearchResultsGrouped {
  bookId: string;
  bookTitle: string;
  author: string;
  category?: string;
  coverUrl?: string;
  totalMatches: number;
  bestScore?: number;
  hits: SearchHit[];
}

export interface VectorModelStatus {
  state: 'idle' | 'loading' | 'ready' | 'error';
  progress?: number;
  modelName?: string;
  vectorizedBooks?: number;
  totalVectorChunks?: number;
  error?: string;
}

