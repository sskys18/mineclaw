# Media Handling & Understanding

## Overview

OpenClaw handles media at two levels: **processing** (storage, optimization, serving) and **understanding** (vision analysis, audio transcription). These work together to enable AI analysis of images, audio, video, and documents.

---

## Media Processing

**Directory**: `src/media/`

### Key Files

| File | Purpose |
|------|---------|
| `store.ts` | Media storage and caching |
| `parse.ts` | Media type detection |
| `host.ts` | Media hosting server |
| `fetch.ts` | Media download and caching |
| `audio.ts` | Audio processing |
| `audio-tags.ts` | Audio metadata parsing |
| `image-ops.ts` | Image manipulation |
| `mime.ts` | MIME type detection |
| `png-encode.ts` | PNG encoding |
| `server.ts` | Media server infrastructure |

### Capabilities

- **MIME Detection** - Using `file-type` library for accurate content detection
- **Image Optimization** - Resize, compress, convert formats
- **Audio Processing** - Format conversion, metadata extraction
- **Media Caching** - Local cache with redirect support
- **Media Hosting** - Serve cached media via HTTP for channel delivery

### Storage

```
~/.openclaw/media/     # Cached media files
```

---

## Media Understanding

**Directory**: `src/media-understanding/`

### Architecture

```
+--------------------+
|  Media Runner       |
|  (runner.ts)        |
+--------+-----------+
         |
    +----+----+----+
    |         |    |
+---v---+ +---v--+ +---v--------+
| Vision| | Audio| | Document   |
| (LLM) | | (STT)| | (PDF/etc.) |
+---+---+ +---+--+ +---+--------+
    |         |         |
+---v---------v---------v---+
|  Provider Abstraction      |
|  - Claude Vision           |
|  - GPT-4 Vision            |
|  - Gemini Vision           |
|  - Deepgram (audio)        |
+----------------------------+
```

### Key Files

| File | Purpose |
|------|---------|
| `runner.ts` | Media analysis orchestrator |
| `runner.vision-skip.ts` | Vision capability detection |
| `runner.auto-audio.ts` | Auto-audio processing |
| `runner.deepgram.ts` | Deepgram audio integration |
| `apply.ts` | Apply analysis results to messages |
| `format.ts` | Format analysis output |
| `resolve.ts` | Provider selection |
| `attachments.ts` | Process media attachments |
| `providers/` | Vision/audio provider integrations |
| `scope.ts` | Scoping rules for processing |
| `concurrency.ts` | Concurrency management |
| `audio-preflight.ts` | Audio validation |

### Vision Analysis

Multi-provider vision analysis:
- **Claude** - Anthropic's vision capabilities
- **GPT-4 Vision** - OpenAI's vision model
- **Gemini Vision** - Google's multimodal model

The system selects the best available provider based on configuration and model capabilities.

### Audio Transcription

- **Deepgram** - Primary audio transcription service
- Auto-detection of audio content
- Preflight validation before processing

### Security

- **SSRF Protection** - Validates URLs before fetching
- **Content Validation** - Checks file types and sizes
- **Sandboxed Processing** - Media processing is isolated

---

## Link Understanding

**Directory**: `src/link-understanding/`

### Key Files

| File | Purpose |
|------|---------|
| `detect.ts` | URL detection in messages |
| `apply.ts` | Apply link processing results |
| `format.ts` | Format extracted content |
| `runner.ts` | Link processing orchestrator |
| `index.ts` | URL content fetching |
| `defaults.ts` | Default settings |

### Capabilities

- **URL Detection** - Find URLs in message text
- **Content Extraction** - Mozilla Readability for article extraction
- **Summarization** - AI-powered content summary
- **Browser Integration** - Falls back to Playwright for JS-rendered pages

---

## Text-to-Speech

**Directory**: `src/tts/`

### Key Files

| File | Purpose |
|------|---------|
| `tts.ts` | Main TTS module |
| `prepare-text.ts` | Text preprocessing |

### Providers

- **Edge TTS** - Microsoft Edge TTS service
- Additional providers via extensions

### Capabilities

- Multi-provider synthesis
- Text normalization and preprocessing
- Audio output in common formats
