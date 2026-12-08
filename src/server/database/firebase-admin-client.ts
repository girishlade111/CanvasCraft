import 'server-only';
import { applicationDefault, cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage, type Storage } from 'firebase-admin/storage';
import { getServerEnvStatus } from '../config/server-env';
import { ApiError } from '../errors/api-errors';

export interface FirebaseAdminHandles {
  app: App;
  auth: Auth;
  db: Firestore;
  storage: Storage;
  storageBucket: string;
  projectId: string;
}

let cachedHandles: FirebaseAdminHandles | null = null;

/**
 * Returns singleton Firebase Admin SDK instances when server credentials are
 * legitimately configured. Fails closed with PROVIDER_UNAVAILABLE otherwise.
 */
export function getFirebaseAdmin(): FirebaseAdminHandles {
  if (cachedHandles) return cachedHandles;

  const env = getServerEnvStatus();
  if (!env.cloudConfigured || !env.credentials) {
    throw new ApiError(
      'PROVIDER_UNAVAILABLE',
      `Cloud backend is unavailable (missing configuration: ${env.missingFields.join(', ') || 'credentials'}). CanvasCraft remains functional in local-only mode.`
    );
  }

  let app: App;
  if (getApps().length > 0) {
    app = getApp();
  } else if (env.credentials.serviceAccountJson) {
    app = initializeApp({
      credential: cert({
        projectId: env.credentials.serviceAccountJson.project_id,
        clientEmail: env.credentials.serviceAccountJson.client_email,
        privateKey: env.credentials.serviceAccountJson.private_key,
      }),
      projectId: env.credentials.projectId,
      storageBucket: env.credentials.storageBucket,
    });
  } else {
    app = initializeApp({
      credential: applicationDefault(),
      projectId: env.credentials.projectId,
      storageBucket: env.credentials.storageBucket,
    });
  }

  cachedHandles = {
    app,
    auth: getAuth(app),
    db: getFirestore(app),
    storage: getStorage(app),
    storageBucket: env.credentials.storageBucket,
    projectId: env.credentials.projectId,
  };
  return cachedHandles;
}

export function resetFirebaseAdminCacheForTests(): void {
  cachedHandles = null;
}
