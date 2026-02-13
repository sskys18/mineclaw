# Memory System

## Overview

The memory system provides **persistent context retrieval** using hybrid search (vector similarity + BM25 keyword matching). It supports multiple embedding providers and uses SQLite with the `sqlite-vec` extension for vector storage.

**Directory**: `src/memory/`

---

## Architecture

```
+-------------------+
|  Memory Manager   |
|  (manager.ts)     |
|  2000+ LOC        |
+--------+----------+
         |
    +----+----+
    |         |
+---v---+ +---v--------+
| Vector| | BM25       |
| Search| | Keyword    |
| (vec) | | Search     |
+---+---+ +---+--------+
    |         |
    +----+----+
         |
+--------v----------+
|  Hybrid Ranker     |
|  (hybrid.ts)       |
|  Merge + rerank    |
+--------+-----------+
         |
+--------v----------+
|  SQLite + vec      |
|  (memory-schema.ts)|
+--------------------+
```

---

## Key Files

| File | Purpose |
|------|---------|
| `manager.ts` | Main memory manager (2000+ LOC) |
| `embeddings.ts` | Embedding provider abstraction |
| `embeddings-openai.ts` | OpenAI embeddings |
| `embeddings-gemini.ts` | Google Gemini embeddings |
| `embeddings-voyage.ts` | Voyage AI embeddings |
| `batch-openai.ts` | OpenAI batch processing |
| `batch-gemini.ts` | Gemini batch processing |
| `batch-voyage.ts` | Voyage batch processing |
| `memory-schema.ts` | SQLite schema with sqlite-vec |
| `session-files.ts` | Session transcript indexing |
| `search-manager.ts` | Hybrid search orchestrator |
| `hybrid.ts` | Ranking and result merging |
| `qmd-manager.ts` | QMD (qualified markdown) management |
| `qmd-query-parser.ts` | Query parsing |

---

## Embedding Providers

| Provider | File | Model |
|----------|------|-------|
| OpenAI | `embeddings-openai.ts` | text-embedding-3-small/large |
| Google Gemini | `embeddings-gemini.ts` | embedding-001 |
| Voyage AI | `embeddings-voyage.ts` | voyage-2 |

### Batch Optimization

Each provider has a batch processing module for efficient bulk embedding generation:
- Groups documents into batches
- Respects rate limits
- Handles retries

---

## Storage

### SQLite + sqlite-vec

The memory database uses SQLite with the `sqlite-vec` extension for vector operations:

```sql
-- Simplified schema
CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  content TEXT,
  metadata JSON,
  embedding BLOB,  -- sqlite-vec vector
  created_at DATETIME
);

CREATE INDEX vec_idx ON documents USING vec(embedding);
```

### Location

```
~/.openclaw/memory/memory.db
```

---

## Search

### Hybrid Search

Combines two search strategies:

1. **Vector Search** - Semantic similarity using embeddings
2. **BM25 Search** - Keyword/term frequency matching

### Ranking

**File**: `hybrid.ts`

Results from both strategies are merged using reciprocal rank fusion:

```
final_score = α * vector_score + β * bm25_score
```

With deduplication and token limit enforcement.

---

## Session Indexing

**File**: `session-files.ts`

Session transcripts are automatically indexed into memory:
1. Extract meaningful chunks from conversation
2. Generate embeddings
3. Store with session metadata
4. Enable cross-session context retrieval

---

## QMD (Qualified Markdown)

**Files**: `qmd-manager.ts`, `qmd-query-parser.ts`

QMD files are structured markdown documents with metadata, used for persistent memory entries:

```markdown
---
title: Project Setup
tags: [setup, config]
date: 2024-01-15
---

# Project Setup Notes

The project uses pnpm for package management...
```

---

## Memory Plugins

Memory backends are plugins. The active backend is selected via the `memory` slot:

```json
{
  "plugins": {
    "slots": {
      "memory": "memory-core"    // or "memory-lancedb"
    }
  }
}
```

### Available Backends

| Plugin | Backend | Description |
|--------|---------|-------------|
| `memory-core` | File-backed SQLite | Default, file-based search |
| `memory-lancedb` | LanceDB | Vector database backend |
