// GitHub exposes these names in the job history used for release recovery.
export const VALIDATION_JOB = 'Conventions PR validation';
export const PLAN_JOB = 'plan';
export const PUBLISH_JOB = 'Publish to npm';
export const DOWNLOAD_STEP = 'Download the approved PR tarball';
export const PREPARE_STEP =
  'Verify downloaded bytes, reconcile npm and bind the tag';
export const UPLOAD_STEP = 'Upload if authorized';
export const REJECTION_STEP = 'Confirm rejected upload';
export const VERIFY_STEP =
  'Verify registry metadata, downloaded bytes and remote tag';
