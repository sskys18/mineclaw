import { parseExpression } from 'cron-parser';
import type { CronJob } from './types.js';
import { executeCronJob } from './executor.js';
import { getConfig } from '../config/loader.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('cron');

const timers = new Map<string, ReturnType<typeof setTimeout>>();
let running = false;

export function startCronService(): void {
  if (running) return;
  running = true;

  const cfg = getConfig();
  const jobs = cfg.cron.jobs.filter((j) => j.enabled);

  for (const job of jobs) {
    scheduleJob(job);
  }

  log.info({ jobCount: jobs.length }, 'Cron service started');
}

export function stopCronService(): void {
  running = false;
  for (const [id, timer] of timers) {
    clearTimeout(timer);
  }
  timers.clear();
  log.info('Cron service stopped');
}

function scheduleJob(job: CronJob): void {
  try {
    const interval = parseExpression(job.schedule);
    const nextDate = interval.next().toDate();
    const delay = nextDate.getTime() - Date.now();

    if (delay < 0) {
      // Already past, schedule for next occurrence
      const next = interval.next().toDate();
      scheduleAt(job, next);
    } else {
      scheduleAt(job, nextDate);
    }
  } catch (err) {
    log.error({ err, jobId: job.id, schedule: job.schedule }, 'Invalid cron schedule');
  }
}

function scheduleAt(job: CronJob, date: Date): void {
  const delay = Math.max(0, date.getTime() - Date.now());

  // Clear existing timer
  const existing = timers.get(job.id);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(async () => {
    if (!running) return;

    await executeCronJob(job);

    // Reschedule
    scheduleJob(job);
  }, delay);

  timers.set(job.id, timer);
  log.debug({ jobId: job.id, nextRun: date.toISOString() }, 'Job scheduled');
}

export async function runJobNow(jobId: string): Promise<void> {
  const cfg = getConfig();
  const job = cfg.cron.jobs.find((j) => j.id === jobId);
  if (!job) throw new Error(`Cron job not found: ${jobId}`);
  await executeCronJob(job);
}

export function listScheduledJobs(): Array<{ id: string; scheduled: boolean }> {
  const cfg = getConfig();
  return cfg.cron.jobs.map((j) => ({
    id: j.id,
    scheduled: timers.has(j.id),
  }));
}
