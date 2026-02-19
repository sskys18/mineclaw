import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import type { SkillDefinition } from './types.js';
import { getDataDir } from '../infra/paths.js';
import { createSubLogger } from '../infra/logger.js';

const log = createSubLogger('skills');

const loadedSkills = new Map<string, SkillDefinition>();

export function loadSkills(): SkillDefinition[] {
  loadedSkills.clear();

  // Load built-in skills
  const builtInDir = resolve(import.meta.dirname || __dirname, 'built-in');
  loadSkillsFromDir(builtInDir);

  // Load user skills
  const userSkillsDir = resolve(getDataDir(), 'skills');
  loadSkillsFromDir(userSkillsDir);

  // Load project-level skills
  const projectSkillsDir = resolve(process.cwd(), 'skills');
  loadSkillsFromDir(projectSkillsDir);

  log.info({ count: loadedSkills.size }, 'Skills loaded');
  return [...loadedSkills.values()];
}

function loadSkillsFromDir(dir: string): void {
  if (!existsSync(dir)) return;

  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const skillMdPath = join(dir, entry.name, 'SKILL.md');
        if (existsSync(skillMdPath)) {
          try {
            const content = readFileSync(skillMdPath, 'utf-8');
            const skill = parseSkillMd(entry.name, content);
            loadedSkills.set(skill.id, skill);
            log.debug({ id: skill.id }, 'Skill loaded');
          } catch (err) {
            log.warn({ err, skill: entry.name }, 'Failed to load skill');
          }
        }
      }
    }
  } catch (err) {
    log.debug({ dir, err }, 'Cannot read skills directory');
  }
}

function parseSkillMd(id: string, content: string): SkillDefinition {
  // Parse SKILL.md frontmatter-style
  const lines = content.split('\n');
  let name = id;
  let description = '';
  let version = '1.0.0';
  const triggers: string[] = [];
  let systemPromptAddition = '';

  let inBody = false;
  const bodyLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith('# ')) {
      name = line.slice(2).trim();
    } else if (line.startsWith('description:')) {
      description = line.slice(12).trim();
    } else if (line.startsWith('version:')) {
      version = line.slice(8).trim();
    } else if (line.startsWith('triggers:')) {
      triggers.push(...line.slice(9).trim().split(',').map((t) => t.trim()));
    } else if (line.startsWith('---')) {
      inBody = true;
    } else if (inBody) {
      bodyLines.push(line);
    }
  }

  systemPromptAddition = bodyLines.join('\n').trim();

  return { id, name, description, version, triggers, systemPromptAddition };
}

export function getSkill(id: string): SkillDefinition | undefined {
  return loadedSkills.get(id);
}

export function listSkills(): SkillDefinition[] {
  return [...loadedSkills.values()];
}
