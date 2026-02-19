import { getMemoryDb } from './schema.js';
import { generateEmbedding } from './embeddings.js';
import { chunkText } from './chunker.js';
import { addContextToChunks, buildEmbeddingText, generateDocumentSummary } from './contextual.js';
import { hybridSearch, type SearchOptions, type SearchResult } from './hybrid-search.js';
import { rerankResults } from './reranker.js';
import { generateId } from '../shared/utils.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('memory');

export async function indexDocument(params: {
  sourceId: string;
  sourceType: string;
  content: string;
  metadata?: Record<string, unknown>;
  tags?: string[];
}): Promise<string[]> {
  const db = getMemoryDb();

  // Chunk the content
  const chunks = chunkText(params.content);
  if (chunks.length === 0) return [];

  // Generate document summary for contextual retrieval
  const docSummary = generateDocumentSummary(params.content);

  // Add context to chunks
  const contextualChunks = await addContextToChunks(chunks, docSummary);

  const chunkIds: string[] = [];

  for (const chunk of contextualChunks) {
    const id = generateId(16);

    // Insert chunk
    db.prepare(`
      INSERT INTO memory_chunks (id, source_id, source_type, content, context, metadata, chunk_index, token_count, tags)
      VALUES (@id, @sourceId, @sourceType, @content, @context, @metadata, @chunkIndex, @tokenCount, @tags)
    `).run({
      id,
      sourceId: params.sourceId,
      sourceType: params.sourceType,
      content: chunk.content,
      context: chunk.context,
      metadata: JSON.stringify(params.metadata || {}),
      chunkIndex: chunk.index,
      tokenCount: estimateTokens(chunk.content),
      tags: JSON.stringify(params.tags || []),
    });

    // Generate and store embedding
    try {
      const embeddingText = buildEmbeddingText(chunk.content, chunk.context);
      const embedding = await generateEmbedding(embeddingText);

      db.prepare(`
        INSERT INTO memory_vec (id, embedding)
        VALUES (@id, @embedding)
      `).run({
        id,
        embedding: JSON.stringify(embedding),
      });
    } catch (err) {
      log.warn({ err, chunkId: id }, 'Failed to generate embedding for chunk');
    }

    chunkIds.push(id);
  }

  log.info({
    sourceId: params.sourceId,
    chunks: chunkIds.length,
    sourceType: params.sourceType,
  }, 'Document indexed');

  return chunkIds;
}

export async function searchMemory(opts: SearchOptions): Promise<SearchResult[]> {
  // Hybrid search (vector + BM25 + RRF + decay)
  const results = await hybridSearch(opts);

  // Rerank with Gemini Flash
  const reranked = await rerankResults(opts.query, results, opts.limit || 5);

  // Update access timestamps
  const db = getMemoryDb();
  const updateStmt = db.prepare(`
    UPDATE memory_chunks SET accessed_at = datetime('now'), access_count = access_count + 1
    WHERE id = @id
  `);
  for (const r of reranked) {
    updateStmt.run({ id: r.id });
  }

  return reranked;
}

export function deleteBySource(sourceId: string): number {
  const db = getMemoryDb();

  // Get chunk IDs for vector table cleanup
  const chunks = db.prepare('SELECT id FROM memory_chunks WHERE source_id = @sourceId')
    .all({ sourceId }) as Array<{ id: string }>;

  // Delete from vector table
  for (const chunk of chunks) {
    try {
      db.prepare('DELETE FROM memory_vec WHERE id = @id').run({ id: chunk.id });
    } catch { /* Vector table might not exist */ }
  }

  // Delete from chunks (triggers handle FTS cleanup)
  db.prepare('DELETE FROM memory_chunks WHERE source_id = @sourceId')
    .run({ sourceId });

  const { changes } = db.prepare('SELECT changes() as changes').get() as { changes: number };
  log.info({ sourceId, deleted: changes }, 'Memory deleted by source');
  return changes;
}

export function getChunk(id: string): { content: string; context: string; metadata: Record<string, unknown> } | null {
  const db = getMemoryDb();
  const row = db.prepare('SELECT content, context, metadata FROM memory_chunks WHERE id = @id')
    .get({ id }) as { content: string; context: string; metadata: string } | undefined;

  if (!row) return null;
  return {
    content: row.content,
    context: row.context || '',
    metadata: JSON.parse(row.metadata || '{}'),
  };
}

export function getStats(): { totalChunks: number; totalSources: number; dbSizeBytes: number } {
  const db = getMemoryDb();
  const chunks = db.prepare('SELECT COUNT(*) as count FROM memory_chunks').get() as { count: number };
  const sources = db.prepare('SELECT COUNT(DISTINCT source_id) as count FROM memory_chunks').get() as { count: number };

  return {
    totalChunks: chunks.count,
    totalSources: sources.count,
    dbSizeBytes: 0, // Would need file size check
  };
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
