#!/usr/bin/env node
import { report } from '../../utils/publisher.mjs';
import { outcome } from '../../utils/outcome.mjs';

await report(outcome);
