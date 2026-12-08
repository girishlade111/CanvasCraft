import 'server-only';
import type { CloudApplicationMode } from '@/lib/cloud-types';

export interface ServerFirebaseCredentials {
  projectId: string;
  storageBucket: string;
  serviceAccountJson?: {
    project_id: string;
    client_email: string;
    private_key: string;
  };
  useApplicationDefaultCredentials: boolean;
  emulatorMode: boolean;
}

export interface ServerEnvStatus {
  mode: CloudApplicationMode;
  cloudConfigured: boolean;
  missingFields: string[];
  projectId: string | null;
  storageBucket: string | null;
  workspaceQuotaBytes: number;
  projectMaxBytes: number;
  assetMaxBytes: number;
  credentials: ServerFirebaseCredentials | null;
}

const DEFAULT_WORKSPACE_QUOTA_BYTES = 250 * 1024 * 1024;
const DEFAULT_PROJECT_MAX_BYTES = 15 * 1024 * 1024;
const DEFAULT_ASSET_MAX_BYTES = 25 * 1024 * 1024;

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/**
 * Validates server-only Firebase Admin, Firestore, Storage, and quota configuration.
 * Fails closed: returns cloudConfigured: false if server credentials/project are incomplete.
 * Never logs or exposes private keys or credentials.
 */
export function getServerEnvStatus(): ServerEnvStatus {
  const projectId =
    (process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '').trim();
  const storageBucket =
    (
      process.env.FIREBASE_STORAGE_BUCKET ||
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
      (projectId ? `${projectId}.firebasestorage.app` : '')
    ).trim();

  const rawServiceAccount = (process.env.FIREBASE_SERVICE_ACCOUNT_KEY || '').trim();
  const gacPath = (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim();
  const emulatorHost =
    (process.env.FIREBASE_AUTH_EMULATOR_HOST || '').trim() ||
    (process.env.FIRESTORE_EMULATOR_HOST || '').trim();
  const isProd = process.env.NODE_ENV === 'production';

  const workspaceQuotaBytes = parsePositiveInt(
    process.env.CANVASCRAFT_WORKSPACE_QUOTA_BYTES,
    DEFAULT_WORKSPACE_QUOTA_BYTES
  );
  const projectMaxBytes = parsePositiveInt(
    process.env.CANVASCRAFT_PROJECT_MAX_BYTES,
    DEFAULT_PROJECT_MAX_BYTES
  );

  let parsedSa:
    | { project_id: string; client_email: string; private_key: string }
    | undefined;
  const missingFields: string[] = [];

  if (!projectId) {
    missingFields.push('FIREBASE_PROJECT_ID');
  }

  if (rawServiceAccount) {
    try {
      const candidate = JSON.parse(rawServiceAccount) as Record<string, unknown>;
      if (
        typeof candidate.project_id === 'string' &&
        typeof candidate.client_email === 'string' &&
        typeof candidate.private_key === 'string' &&
        candidate.private_key.includes('PRIVATE KEY')
      ) {
        parsedSa = {
          project_id: candidate.project_id,
          client_email: candidate.client_email,
          private_key: candidate.private_key.replace(/\\n/g, '\n'),
        };
      } else {
        missingFields.push('FIREBASE_SERVICE_ACCOUNT_KEY(invalid_shape)');
      }
    } catch {
      missingFields.push('FIREBASE_SERVICE_ACCOUNT_KEY(invalid_json)');
    }
  } else if (!gacPath && (!emulatorHost || isProd)) {
    missingFields.push('FIREBASE_SERVICE_ACCOUNT_KEY_OR_GOOGLE_APPLICATION_CREDENTIALS');
  }

  const cloudConfigured = missingFields.length === 0 && Boolean(projectId) && Boolean(storageBucket);

  return {
    mode: cloudConfigured ? 'CLOUD_CONFIGURED' : 'LOCAL_ONLY',
    cloudConfigured,
    missingFields,
    projectId: projectId || null,
    storageBucket: storageBucket || null,
    workspaceQuotaBytes,
    projectMaxBytes,
    assetMaxBytes: DEFAULT_ASSET_MAX_BYTES,
    credentials: cloudConfigured
      ? {
          projectId,
          storageBucket,
          serviceAccountJson: parsedSa,
          useApplicationDefaultCredentials: Boolean(gacPath && !parsedSa),
          emulatorMode: Boolean(emulatorHost && !isProd),
        }
      : null,
  };
}
