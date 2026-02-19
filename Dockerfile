# Stage 1: Build
FROM oven/bun:1 AS builder

WORKDIR /app

# Install dependencies
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

# Copy source
COPY tsconfig.json ./
COPY src/ src/

# Build TypeScript
RUN bun run tsc

# Build UI
COPY ui/ ui/
RUN cd ui && bun install && bun run vite build

# Stage 2: Runtime
FROM oven/bun:1-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install Playwright browsers (optional, for browser tool)
# RUN bunx playwright install chromium --with-deps

WORKDIR /app

# Copy built artifacts
COPY --from=builder /app/dist/ dist/
COPY --from=builder /app/ui/dist/ ui/dist/
COPY --from=builder /app/node_modules/ node_modules/
COPY package.json ./
COPY scripts/ scripts/

# Create data directory
RUN mkdir -p /data

ENV NODE_ENV=production
ENV MINECLAW_DATA_DIR=/data

EXPOSE 3100

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD bun -e "fetch('http://localhost:3100/api/health').then(r => r.ok ? process.exit(0) : process.exit(1)).catch(() => process.exit(1))"

CMD ["bun", "dist/index.js", "gateway"]
