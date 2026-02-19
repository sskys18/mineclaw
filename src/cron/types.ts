export interface CronJob {
  id: string;
  schedule: string;
  agentId?: string;
  prompt: string;
  channel?: string;
  peer?: string;
  enabled: boolean;
  lastRun?: string;
  nextRun?: string;
}

export interface CronRunLog {
  id: string;
  jobId: string;
  startedAt: string;
  completedAt?: string;
  status: 'running' | 'success' | 'error';
  result?: string;
  error?: string;
}
