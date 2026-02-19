import { getConfig } from '../config/loader.js';

export interface Chunk {
  content: string;
  index: number;
  tokenEstimate: number;
}

const TARGET_CHUNK_SIZE = 500; // ~500 tokens target
const MAX_CHUNK_SIZE = 1000;
const MIN_CHUNK_SIZE = 50;

export function chunkText(text: string, overlapRatio?: number): Chunk[] {
  const cfg = getConfig();
  const overlap = overlapRatio ?? cfg.memory.chunkOverlap;

  // Split into paragraphs first
  const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim());

  if (paragraphs.length === 0) return [];

  const chunks: Chunk[] = [];
  let currentChunk = '';
  let chunkIndex = 0;

  for (const para of paragraphs) {
    const paraTokens = estimateTokens(para);

    // If paragraph itself is too big, split by sentences
    if (paraTokens > MAX_CHUNK_SIZE) {
      if (currentChunk) {
        chunks.push(makeChunk(currentChunk, chunkIndex++));
        currentChunk = '';
      }
      const subChunks = splitLargeParagraph(para, chunkIndex);
      chunks.push(...subChunks);
      chunkIndex += subChunks.length;
      continue;
    }

    const combinedTokens = estimateTokens(currentChunk + '\n\n' + para);

    if (combinedTokens > TARGET_CHUNK_SIZE && currentChunk) {
      chunks.push(makeChunk(currentChunk, chunkIndex++));

      // Apply overlap: include end of previous chunk
      if (overlap > 0) {
        const overlapSize = Math.floor(estimateTokens(currentChunk) * overlap);
        const words = currentChunk.split(/\s+/);
        const overlapWords = words.slice(-Math.max(1, Math.floor(words.length * overlap)));
        currentChunk = overlapWords.join(' ') + '\n\n' + para;
      } else {
        currentChunk = para;
      }
    } else {
      currentChunk = currentChunk ? currentChunk + '\n\n' + para : para;
    }
  }

  if (currentChunk.trim()) {
    chunks.push(makeChunk(currentChunk, chunkIndex));
  }

  return chunks;
}

function splitLargeParagraph(text: string, startIndex: number): Chunk[] {
  const sentences = text.split(/(?<=[.!?])\s+/);
  const chunks: Chunk[] = [];
  let current = '';
  let index = startIndex;

  for (const sentence of sentences) {
    if (estimateTokens(current + ' ' + sentence) > TARGET_CHUNK_SIZE && current) {
      chunks.push(makeChunk(current, index++));
      current = sentence;
    } else {
      current = current ? current + ' ' + sentence : sentence;
    }
  }

  if (current.trim()) {
    chunks.push(makeChunk(current, index));
  }

  return chunks;
}

function makeChunk(content: string, index: number): Chunk {
  return {
    content: content.trim(),
    index,
    tokenEstimate: estimateTokens(content),
  };
}

function estimateTokens(text: string): number {
  // Rough estimate: ~4 chars per token for English
  return Math.ceil(text.length / 4);
}
