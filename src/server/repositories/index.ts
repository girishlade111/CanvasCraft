import 'server-only';
import type { CloudBackendRepositories } from './contracts';
import { FirestoreCloudRepositories } from './firestore/firestore-repositories';
import { MemoryTestRepositories } from './dev-adapter/memory-test-repositories';

const firestoreRepo = new FirestoreCloudRepositories();
let testRepoOverride: MemoryTestRepositories | null = null;

export function setTestRepositoriesForTests(repo: MemoryTestRepositories | null): void {
  if (process.env.NODE_ENV !== 'test' || !process.env.VITEST) {
    throw new Error('Test repository override is strictly restricted to Vitest unit tests.');
  }
  testRepoOverride = repo;
}

/**
 * Returns the active server backend repositories.
 * Production and local Next.js dev server strictly use FirestoreCloudRepositories (which fails
 * closed if server credentials are unconfigured). MemoryTestRepositories runs only in Vitest.
 */
export function getCloudRepositories(): CloudBackendRepositories {
  if (process.env.NODE_ENV === 'test' && process.env.VITEST && testRepoOverride) {
    return testRepoOverride;
  }
  return firestoreRepo;
}
