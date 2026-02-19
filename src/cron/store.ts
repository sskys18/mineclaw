import { Database } from 'bun:sqlite';
import { resolve } from 'node:path';
import { getDataDir } from '../infra/paths.js';
import type { CronRunLog } from './types.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('cron-store');

let db: InstanceType<typeof Database> | null = null;

function getDb(): InstanceType<typeof Database> {
  if (db) return db;

  const dbPath = resolve(getDataDir(), 'memory', 'memory.db');
  db = new Database(dbPath, { strict: true });

  db.run(`
    CREATE TABLE IF NOT EXISTS cron_runs (
      id TEXT PRIMARY KEY,
      job_id TEXT NOT NULL,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      status TEXT NOT NULL DEFAULT 'running',
      result TEXT,
      error TEXT
    )
  `);
  db.run('CREATE INDEX IF NOT EXISTS idx_cron_runs_job ON cron_runs(job_id)');
  db.run('CREATE INDEX IF NOT EXISTS idx_cron_runs_started ON cron_runs(started_at)');

  return db;
}

export function logCronRun(run: CronRunLog): void {
  const database = getDb();
  database.prepare(`
    INSERT INTO cron_runs (id, job_id, started_at, completed_at, status, result, error)
    VALUES (@id, @jobId, @startedAt, @completedAt, @status, @result, @error)
  `).run({
    id: run.id,
    jobId: run.jobId,
    startedAt: run.startedAt,
    completedAt: run.completedAt || null,
    status: run.status,
    result: run.result || null,
    error: run.error || null,
  });
}

export function updateCronRun(id: string, updates: Partial<CronRunLog>): void {
  const database = getDb();
  if (updates.completedAt || updates.status || updates.result || updates.error) {
    database.prepare(`
      UPDATE cron_runs
      SET completed_at = COALESCE(@completedAt, completed_at),
          status = COALESCE(@status, status),
          result = COALESCE(@result, result),
          error = COALESCE(@error, error)
      WHERE id = @id
    `).run({
      id,
      completedAt: updates.completedAt || null,
      status: updates.status || null,
      result: updates.result || null,
      error: updates.error || null,
    });
  }
}

export function getRecentRuns(jobId: string, limit = 10): CronRunLog[] {
  const database = getDb();
  return database.prepare(`
    SELECT id, job_id as jobId, started_at as startedAt, completed_at as completedAt,
           status, result, error
    FROM cron_runs
    WHERE job_id = @jobId
    ORDER BY started_at DESC
    LIMIT @limit
  `).all({ jobId, limit }) as CronRunLog[];
}
