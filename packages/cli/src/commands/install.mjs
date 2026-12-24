import {
  operationResult,
  operationFailure,
} from '@devel-solid/conventions-utils';
import { inspectProject, healthResult } from '../utils/health.mjs';
import { applyInstallation } from '../utils/installation.mjs';

export function install({ repoRoot, dryRun }, dependencies) {
  const result = operationResult('install');
  try {
    const project = inspectProject(repoRoot, dependencies, { install: true });
    if (project.initial.blocked) return healthResult(result, project.initial);
    return applyInstallation(project, result, { dryRun });
  } catch (error) {
    return operationFailure(result, error);
  }
}
