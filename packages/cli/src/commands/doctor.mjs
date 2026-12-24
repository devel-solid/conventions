import {
  operationResult,
  operationFailure,
} from '@devel-solid/conventions-utils';
import { inspectProject, healthResult } from '../utils/health.mjs';
import { applyInstallation } from '../utils/installation.mjs';

export function doctor({ repoRoot, fix, dryRun }, dependencies) {
  const result = operationResult('doctor');
  try {
    const project = inspectProject(repoRoot, dependencies);
    if (!fix || project.initial.blocked)
      return healthResult(result, project.initial);
    return applyInstallation(project, result, { dryRun, repair: true });
  } catch (error) {
    return operationFailure(result, error);
  }
}
