import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('contextual');

// Anthropic-style contextual retrieval:
// Before embedding each chunk, prepend a brief document-level context summary.
// This helps the embedding model understand what each chunk is about in context.

export async function addContextToChunks(
  chunks: Array<{ content: string; index: number }>,
  documentSummary: string,
): Promise<Array<{ content: string; context: string; index: number }>> {
  if (!documentSummary) {
    return chunks.map((c) => ({ ...c, context: '' }));
  }

  return chunks.map((chunk) => {
    // Build contextual prefix
    const context = buildChunkContext(documentSummary, chunk.content, chunk.index, chunks.length);
    return {
      ...chunk,
      context,
    };
  });
}

function buildChunkContext(
  documentSummary: string,
  chunkContent: string,
  chunkIndex: number,
  totalChunks: number,
): string {
  // Keep context concise - it gets prepended to the chunk for embedding
  const position = totalChunks > 1 ? ` (part ${chunkIndex + 1}/${totalChunks})` : '';
  return `[Document context: ${documentSummary}${position}]`;
}

export function buildEmbeddingText(content: string, context: string): string {
  if (!context) return content;
  return `${context}\n\n${content}`;
}

// Generate a brief summary of a document for contextual retrieval
// Uses a simple heuristic: first paragraph + key phrases
export function generateDocumentSummary(fullText: string): string {
  const lines = fullText.split('\n').filter((l) => l.trim());

  // Take first meaningful paragraph (up to 200 chars)
  const firstParagraph = lines.slice(0, 3).join(' ').slice(0, 200);

  if (firstParagraph.length < 50 && lines.length > 3) {
    // Document might start with a title/header, include more
    return lines.slice(0, 5).join(' ').slice(0, 300);
  }

  return firstParagraph;
}
