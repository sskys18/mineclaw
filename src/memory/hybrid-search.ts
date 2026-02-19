import { getMemoryDb } from './schema.js';
import { generateEmbedding } from './embeddings.js';
import { applyDecayScore } from './decay.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('hybrid-search');

export interface SearchOptions {
  query: string;
  limit?: number;
  sourceType?: string;
  tags?: string[];
  timeRange?: { after?: string; before?: string };
  minScore?: number;
}

export interface SearchResult {
  id: string;
  content: string;
  context: string;
  sourceId: string;
  sourceType: string;
  score: number;
  vectorScore: number;
  bm25Score: number;
  createdAt: string;
  metadata: Record<string, unknown>;
}

// Reciprocal Rank Fusion constant
const RRF_K = 60;
// Dedup cosine similarity threshold
const DEDUP_THRESHOLD = 0.95;

export async function hybridSearch(opts: SearchOptions): Promise<SearchResult[]> {
  const db = getMemoryDb();
  const limit = opts.limit || 10;

  // Run vector search and BM25 search in parallel
  const [vectorResults, bm25Results] = await Promise.all([
    vectorSearch(db, opts),
    bm25Search(db, opts),
  ]);

  // Reciprocal Rank Fusion
  const scoreMap = new Map<string, { vectorRank: number; bm25Rank: number; data: SearchResult }>();

  // Process vector results
  for (let i = 0; i < vectorResults.length; i++) {
    const r = vectorResults[i];
    scoreMap.set(r.id, {
      vectorRank: i + 1,
      bm25Rank: Infinity,
      data: r,
    });
  }

  // Process BM25 results
  for (let i = 0; i < bm25Results.length; i++) {
    const r = bm25Results[i];
    const existing = scoreMap.get(r.id);
    if (existing) {
      existing.bm25Rank = i + 1;
    } else {
      scoreMap.set(r.id, {
        vectorRank: Infinity,
        bm25Rank: i + 1,
        data: r,
      });
    }
  }

  // Calculate RRF scores with decay
  const results: SearchResult[] = [];
  for (const [id, entry] of scoreMap) {
    const rrfScore = (1 / (RRF_K + entry.vectorRank)) + (1 / (RRF_K + entry.bm25Rank));
    const decayMultiplier = applyDecayScore(entry.data.createdAt);
    const finalScore = rrfScore * decayMultiplier;

    results.push({
      ...entry.data,
      score: finalScore,
      vectorScore: entry.vectorRank === Infinity ? 0 : 1 / (RRF_K + entry.vectorRank),
      bm25Score: entry.bm25Rank === Infinity ? 0 : 1 / (RRF_K + entry.bm25Rank),
    });
  }

  // Sort by score descending
  results.sort((a, b) => b.score - a.score);

  // Deduplicate (merge results with cosine > 0.95 similarity)
  const deduped = deduplicateResults(results);

  // Apply minimum score filter
  const minScore = opts.minScore ?? 0;
  const filtered = deduped.filter((r) => r.score >= minScore);

  return filtered.slice(0, limit);
}

async function vectorSearch(
  db: ReturnType<typeof getMemoryDb>,
  opts: SearchOptions,
): Promise<SearchResult[]> {
  try {
    const embedding = await generateEmbedding(opts.query);
    const embeddingJson = JSON.stringify(embedding);

    const rows = db.prepare(`
      SELECT v.id, v.distance, c.content, c.context, c.source_id, c.source_type,
             c.created_at, c.metadata
      FROM memory_vec v
      JOIN memory_chunks c ON c.id = v.id
      WHERE 1=1
      ${opts.sourceType ? "AND c.source_type = @sourceType" : ''}
      ${opts.timeRange?.after ? "AND c.created_at >= @after" : ''}
      ${opts.timeRange?.before ? "AND c.created_at <= @before" : ''}
      ORDER BY v.distance
      LIMIT @limit
    `).all({
      embedding: embeddingJson,
      limit: (opts.limit || 10) * 2, // Fetch extra for RRF
      ...(opts.sourceType && { sourceType: opts.sourceType }),
      ...(opts.timeRange?.after && { after: opts.timeRange.after }),
      ...(opts.timeRange?.before && { before: opts.timeRange.before }),
    }) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: r.id as string,
      content: r.content as string,
      context: (r.context as string) || '',
      sourceId: r.source_id as string,
      sourceType: r.source_type as string,
      score: 0,
      vectorScore: 1 - (r.distance as number || 0), // Convert distance to similarity
      bm25Score: 0,
      createdAt: r.created_at as string,
      metadata: JSON.parse((r.metadata as string) || '{}'),
    }));
  } catch (err) {
    log.debug({ err }, 'Vector search failed, returning empty');
    return [];
  }
}

function bm25Search(
  db: ReturnType<typeof getMemoryDb>,
  opts: SearchOptions,
): SearchResult[] {
  try {
    const rows = db.prepare(`
      SELECT c.id, c.content, c.context, c.source_id, c.source_type,
             c.created_at, c.metadata,
             rank as bm25_rank
      FROM memory_fts f
      JOIN memory_chunks c ON c.id = f.id
      WHERE memory_fts MATCH @query
      ${opts.sourceType ? "AND c.source_type = @sourceType" : ''}
      ${opts.timeRange?.after ? "AND c.created_at >= @after" : ''}
      ${opts.timeRange?.before ? "AND c.created_at <= @before" : ''}
      ORDER BY rank
      LIMIT @limit
    `).all({
      query: sanitizeFtsQuery(opts.query),
      limit: (opts.limit || 10) * 2,
      ...(opts.sourceType && { sourceType: opts.sourceType }),
      ...(opts.timeRange?.after && { after: opts.timeRange.after }),
      ...(opts.timeRange?.before && { before: opts.timeRange.before }),
    }) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: r.id as string,
      content: r.content as string,
      context: (r.context as string) || '',
      sourceId: r.source_id as string,
      sourceType: r.source_type as string,
      score: 0,
      vectorScore: 0,
      bm25Score: Math.abs(r.bm25_rank as number || 0),
      createdAt: r.created_at as string,
      metadata: JSON.parse((r.metadata as string) || '{}'),
    }));
  } catch (err) {
    log.debug({ err }, 'BM25 search failed, returning empty');
    return [];
  }
}

function sanitizeFtsQuery(query: string): string {
  // Escape special FTS5 characters and build a simple query
  return query
    .replace(/['"]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .map((w) => `"${w}"`)
    .join(' OR ');
}

function deduplicateResults(results: SearchResult[]): SearchResult[] {
  if (results.length <= 1) return results;

  const deduped: SearchResult[] = [];
  const seen = new Set<string>();

  for (const result of results) {
    // Simple content-based dedup (cosine similarity would require embeddings)
    // Use Jaccard similarity of word sets as a proxy
    let isDupe = false;
    for (const existing of deduped) {
      if (jaccardSimilarity(result.content, existing.content) > DEDUP_THRESHOLD) {
        isDupe = true;
        // Keep the higher-scored version
        break;
      }
    }
    if (!isDupe) {
      deduped.push(result);
    }
  }

  return deduped;
}

function jaccardSimilarity(a: string, b: string): number {
  const setA = new Set(a.toLowerCase().split(/\s+/));
  const setB = new Set(b.toLowerCase().split(/\s+/));
  let intersection = 0;
  for (const word of setA) {
    if (setB.has(word)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
