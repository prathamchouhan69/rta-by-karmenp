import { createPool } from '../db/index.ts';

export function getPoolSafe() {
  return createPool();
}
