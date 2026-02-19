import { execSync, spawn } from 'node:child_process';
import { z } from 'zod';
import { tool } from 'ai';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('tool:bash');

export const bashTool = tool({
  description: 'Execute a shell command and return the output. Use for file operations, system commands, and automation.',
  parameters: z.object({
    command: z.string().describe('The shell command to execute'),
    timeout: z.number().optional().describe('Timeout in milliseconds (default: 30000)'),
  }),
  execute: async ({ command, timeout = 30000 }) => {
    log.info({ command: command.slice(0, 200) }, 'Executing shell command');

    try {
      const output = execSync(command, {
        encoding: 'utf-8',
        timeout,
        maxBuffer: 10 * 1024 * 1024,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      return {
        exitCode: 0,
        stdout: output.slice(0, 50000),
        stderr: '',
      };
    } catch (err: unknown) {
      const execErr = err as { status?: number; stdout?: string; stderr?: string; message?: string };
      return {
        exitCode: execErr.status ?? 1,
        stdout: (execErr.stdout || '').slice(0, 50000),
        stderr: (execErr.stderr || execErr.message || '').slice(0, 10000),
      };
    }
  },
});
