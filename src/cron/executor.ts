import type { CronJob } from './types.js';
import { runSubagent } from '../agents/subagent.js';
import { getChannel } from '../channels/registry.js';
import { logCronRun, updateCronRun } from './store.js';
import { generateId } from '../shared/utils.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('cron-exec');

export async function executeCronJob(job: CronJob): Promise<void> {
  const runId = generateId(12);

  logCronRun({
    id: runId,
    jobId: job.id,
    startedAt: new Date().toISOString(),
    status: 'running',
  });

  log.info({ jobId: job.id, prompt: job.prompt.slice(0, 100) }, 'Executing cron job');

  try {
    // Run as isolated subagent
    const result = await runSubagent({
      agentId: job.agentId,
      prompt: job.prompt,
      maxSteps: 5,
    });

    // Deliver result to channel if configured
    if (job.channel && job.peer && result) {
      const channel = getChannel(job.channel);
      if (channel?.isRunning()) {
        await channel.sendMessage(job.peer, result);
      }
    }

    updateCronRun(runId, {
      completedAt: new Date().toISOString(),
      status: 'success',
      result: result.slice(0, 10000),
    });

    log.info({ jobId: job.id, resultLen: result.length }, 'Cron job completed');
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    updateCronRun(runId, {
      completedAt: new Date().toISOString(),
      status: 'error',
      error: errorMsg,
    });

    log.error({ err, jobId: job.id }, 'Cron job failed');
  }
}
