import type { CloudApplicationMode } from '@/lib/cloud-types';

export interface ClientFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface ClientEnvStatus {
  mode: CloudApplicationMode;
  cloudConfigured: boolean;
  googleAuthEnabled: boolean;
  authEmulatorHost: string | null;
  missingFields: string[];
  config: ClientFirebaseConfig | null;
}

function readPublicEnv(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Inspects strictly browser-safe NEXT_PUBLIC_* Firebase configuration.
 * Never defaults to insecure server simulation when configuration is absent.
 */
export function getClientEnvStatus(): ClientEnvStatus {
  const apiKey = readPublicEnv(process.env.NEXT_PUBLIC_FIREBASE_API_KEY);
  const authDomain = readPublicEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN);
  const projectId = readPublicEnv(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
  const storageBucket = readPublicEnv(process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET);
  const messagingSenderId = readPublicEnv(process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID);
  const appId = readPublicEnv(process.env.NEXT_PUBLIC_FIREBASE_APP_ID);
  const authEmulatorHost = readPublicEnv(process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST) || null;

  const missingFields: string[] = [];
  if (!apiKey) missingFields.push('NEXT_PUBLIC_FIREBASE_API_KEY');
  if (!authDomain) missingFields.push('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN');
  if (!projectId) missingFields.push('NEXT_PUBLIC_FIREBASE_PROJECT_ID');
  if (!appId) missingFields.push('NEXT_PUBLIC_FIREBASE_APP_ID');

  const cloudConfigured = missingFields.length === 0;
  const googleAuthEnabled =
    cloudConfigured &&
    readPublicEnv(process.env.NEXT_PUBLIC_FIREBASE_GOOGLE_AUTH_ENABLED).toLowerCase() === 'true';

  return {
    mode: cloudConfigured ? 'CLOUD_CONFIGURED' : 'LOCAL_ONLY',
    cloudConfigured,
    googleAuthEnabled,
    authEmulatorHost,
    missingFields,
    config: cloudConfigured
      ? {
          apiKey,
          authDomain,
          projectId,
          storageBucket: storageBucket || `${projectId}.firebasestorage.app`,
          messagingSenderId,
          appId,
        }
      : null,
  };
}
