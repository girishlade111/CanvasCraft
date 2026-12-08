import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { starterProject } from '@/lib/editor-data';
import { sha256HexSync } from '@/lib/crypto-hash';
import { getClientEnvStatus } from '@/lib/env/client-env';
import { getServerEnvStatus } from '@/server/config/server-env';
import { clearRateLimiterForTests } from '@/server/security/request-security';
import { setTestTokenVerifierForTests } from '@/server/auth/verify-caller';
import { setTestRepositoriesForTests } from '@/server/repositories';
import { MemoryTestRepositories } from '@/server/repositories/dev-adapter/memory-test-repositories';
import { validateAndSanitizeCloudDocument } from '@/server/validation/cloud-schemas';
import {
  filterSyncQueueForAccount,
  isAssetVisibleForSession,
  isProjectVisibleForSession,
} from '@/features/cloud-sync/account-cache-scope';
import { compileWebsiteExport } from '@/editor/export/core/export-compiler';
import { GET as getAccount, PATCH as patchAccount } from '@/app/api/account/route';
import { GET as listWorkspaces } from '@/app/api/workspaces/route';
import { GET as listProjects, POST as createProject } from '@/app/api/projects/route';
import {
  DELETE as deleteProject,
  GET as getProject,
  PATCH as patchProject,
} from '@/app/api/projects/[projectId]/route';
import { GET as listRevisions, POST as saveRevision } from '@/app/api/projects/[projectId]/revisions/route';
import { POST as duplicateProject } from '@/app/api/projects/[projectId]/duplicate/route';
import { POST as archiveProject } from '@/app/api/projects/[projectId]/archive/route';
import { POST as trashProject } from '@/app/api/projects/[projectId]/trash/route';
import { POST as restoreProject } from '@/app/api/projects/[projectId]/restore/route';
import { GET as listVersions, POST as createVersion } from '@/app/api/projects/[projectId]/versions/route';
import { POST as restoreVersion } from '@/app/api/projects/[projectId]/versions/[versionId]/restore/route';
import { POST as createFolder } from '@/app/api/folders/route';
import { DELETE as deleteFolder, PATCH as patchFolder } from '@/app/api/folders/[folderId]/route';
import { GET as listAssets } from '@/app/api/assets/route';
import { POST as uploadAsset } from '@/app/api/assets/upload/route';
import { DELETE as deleteAsset, GET as getAsset } from '@/app/api/assets/[assetId]/route';
import { GET as readAssetContent } from '@/app/api/assets/[assetId]/content/route';

const VALID_PNG_BYTES = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
  0, 0, 0, 2, 0, 0, 0, 2, 8, 6, 0, 0, 0, 114, 182, 13, 36,
  0, 0, 0, 16, 73, 68, 65, 84, 120, 156, 99, 248, 255, 255, 63, 3,
  16, 0, 0, 9, 251, 3, 253, 86, 46, 22, 179, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

const TOKEN_A = 'tok_synthetic_account_alpha_0001';
const TOKEN_B = 'tok_synthetic_account_beta_0002';

function makeAuthRequest(
  url: string,
  opts: { method?: string; token?: string; body?: unknown; binary?: Uint8Array; headers?: Record<string, string> } = {}
): Request {
  const headers = new Headers(opts.headers);
  if (opts.token) headers.set('Authorization', `Bearer ${opts.token}`);
  let body: BodyInit | undefined;
  if (opts.binary !== undefined) {
    const buf = new Uint8Array(opts.binary.byteLength);
    buf.set(opts.binary);
    body = buf.buffer;
  } else if (opts.body !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(opts.body);
  }
  return new Request(`http://127.0.0.1:9002${url}`, {
    method: opts.method || 'GET',
    headers,
    body,
  });
}

describe('Phase 08 Backend, Authentication, Cloud Storage & Tenant Isolation', () => {
  let memRepo: MemoryTestRepositories;

  beforeEach(() => {
    clearRateLimiterForTests();
    memRepo = new MemoryTestRepositories();
    setTestRepositoriesForTests(memRepo);
    setTestTokenVerifierForTests(async (token) => {
      if (token === TOKEN_A) {
        return { uid: 'uid-alpha', email: 'alpha@example.test', emailVerified: true, displayName: 'Alpha User' };
      }
      if (token === TOKEN_B) {
        return { uid: 'uid-beta', email: 'beta@example.test', emailVerified: true, displayName: 'Beta User' };
      }
      return null;
    });
  });

  afterEach(() => {
    setTestTokenVerifierForTests(null);
    setTestRepositoriesForTests(null);
    clearRateLimiterForTests();
  });

  it('computes authentic RFC 6234 SHA-256 digests and defaults env safely to LOCAL_ONLY', () => {
    expect(sha256HexSync(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    const clientEnv = getClientEnvStatus();
    const serverEnv = getServerEnvStatus();
    expect(clientEnv.mode).toBe('LOCAL_ONLY');
    expect(serverEnv.mode).toBe('LOCAL_ONLY');
    expect(clientEnv.config).toBeNull();
    expect(serverEnv.credentials).toBeNull();
  });

  it('fails closed when Firestore Admin configuration is absent without test memory override', async () => {
    setTestRepositoriesForTests(null);
    const res = await getAccount(makeAuthRequest('/api/account', { token: TOKEN_A }));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error.code).toBe('PROVIDER_UNAVAILABLE');
  });

  it('enforces server-side authentication on every private API and rejects query-param tokens or mass assignment', async () => {
    const noAuth = await getAccount(makeAuthRequest('/api/account'));
    expect(noAuth.status).toBe(401);
    expect(noAuth.headers.get('cache-control')).toContain('no-store');

    const badToken = await getAccount(makeAuthRequest('/api/account', { token: 'invalid-token-string-123456' }));
    expect(badToken.status).toBe(401);

    const queryToken = await listProjects(makeAuthRequest(`/api/projects?token=${TOKEN_A}`, { token: TOKEN_A }));
    expect(queryToken.status).toBe(401);

    // Valid auth creates personal workspace idempotently
    const ok1 = await getAccount(makeAuthRequest('/api/account', { token: TOKEN_A }));
    expect(ok1.status).toBe(200);
    const data1 = await ok1.json();
    expect(data1.account.uid).toBe('uid-alpha');
    expect(data1.workspace.ownerId).toBe('uid-alpha');
    expect(data1.role).toBe('owner');

    // Repeated login returns same single workspace
    const wsList = await (await listWorkspaces(makeAuthRequest('/api/workspaces', { token: TOKEN_A }))).json();
    expect(wsList.workspaces).toHaveLength(1);

    // Reject client-supplied identity/role spoofing in PATCH /api/account
    const tamper = await patchAccount(
      makeAuthRequest('/api/account', {
        method: 'PATCH',
        token: TOKEN_A,
        body: { displayName: 'New Name', role: 'superadmin', uid: 'uid-beta' },
      })
    );
    expect(tamper.status).toBe(400);
  });

  it('enforces strict two-account tenant isolation across projects, revisions, assets, folders, and versions', async () => {
    // Account A creates a folder, project, version, and uploads a PNG asset
    const projA = starterProject('Alpha Site', 'proj_alpha_01');
    const createRes = await createProject(
      makeAuthRequest('/api/projects', {
        method: 'POST',
        token: TOKEN_A,
        body: { id: 'proj_alpha_01', operationId: 'op_create_a1', name: 'Alpha Site', document: projA },
      })
    );
    expect(createRes.status).toBe(201);

    const folderRes = await createFolder(
      makeAuthRequest('/api/folders', {
        method: 'POST',
        token: TOKEN_A,
        body: { id: 'fld_alpha_01', name: 'Client Sites', parentId: null },
      })
    );
    expect(folderRes.status).toBe(201);

    const verRes = await createVersion(
      makeAuthRequest('/api/projects/proj_alpha_01/versions', {
        method: 'POST',
        token: TOKEN_A,
        body: { operationId: 'op_ver_a1', label: 'Baseline v1' },
      }),
      { params: Promise.resolve({ projectId: 'proj_alpha_01' }) }
    );
    expect(verRes.status).toBe(201);
    const verData = await verRes.json();

    const upRes = await uploadAsset(
      makeAuthRequest('/api/assets/upload', {
        method: 'POST',
        token: TOKEN_A,
        binary: VALID_PNG_BYTES,
        headers: {
          'content-type': 'image/png',
          'x-cc-project-id': 'proj_alpha_01',
          'x-cc-operation-id': 'op_up_a1',
          'x-cc-asset-id': 'ast_alpha_01',
          'x-cc-file-name': 'logo.png',
          'x-cc-mime-type': 'image/png',
        },
      })
    );
    expect(upRes.status).toBe(201);

    // Account B creates its own isolated project
    const projB = starterProject('Beta Site', 'proj_beta_01');
    expect(
      (
        await createProject(
          makeAuthRequest('/api/projects', {
            method: 'POST',
            token: TOKEN_B,
            body: { id: 'proj_beta_01', operationId: 'op_create_b1', name: 'Beta Site', document: projB },
          })
        )
      ).status
    ).toBe(201);

    // Account B CANNOT read, modify, duplicate, archive, trash, or delete Account A's project
    expect((await getProject(makeAuthRequest('/api/projects/proj_alpha_01', { token: TOKEN_B }), { params: Promise.resolve({ projectId: 'proj_alpha_01' }) })).status).toBe(404);
    expect((await patchProject(makeAuthRequest('/api/projects/proj_alpha_01', { method: 'PATCH', token: TOKEN_B, body: { name: 'Hijacked' } }), { params: Promise.resolve({ projectId: 'proj_alpha_01' }) })).status).toBe(404);
    expect((await saveRevision(makeAuthRequest('/api/projects/proj_alpha_01/revisions', { method: 'POST', token: TOKEN_B, body: { baseRevision: 1, operationId: 'op_hijack', document: projA } }), { params: Promise.resolve({ projectId: 'proj_alpha_01' }) })).status).toBe(404);
    expect((await duplicateProject(makeAuthRequest('/api/projects/proj_alpha_01/duplicate', { method: 'POST', token: TOKEN_B, body: { operationId: 'op_dup_hijack' } }), { params: Promise.resolve({ projectId: 'proj_alpha_01' }) })).status).toBe(404);
    expect((await archiveProject(makeAuthRequest('/api/projects/proj_alpha_01/archive', { method: 'POST', token: TOKEN_B, body: { archived: true } }), { params: Promise.resolve({ projectId: 'proj_alpha_01' }) })).status).toBe(404);
    expect((await trashProject(makeAuthRequest('/api/projects/proj_alpha_01/trash', { method: 'POST', token: TOKEN_B }), { params: Promise.resolve({ projectId: 'proj_alpha_01' }) })).status).toBe(404);
    expect((await deleteProject(makeAuthRequest('/api/projects/proj_alpha_01', { method: 'DELETE', token: TOKEN_B, body: { confirmationText: 'Alpha Site' } }), { params: Promise.resolve({ projectId: 'proj_alpha_01' }) })).status).toBe(404);

    // Account B CANNOT list or restore Account A's versions, folders, or private assets
    expect((await listVersions(makeAuthRequest('/api/projects/proj_alpha_01/versions', { token: TOKEN_B }), { params: Promise.resolve({ projectId: 'proj_alpha_01' }) })).status).toBe(404);
    expect((await restoreVersion(makeAuthRequest(`/api/projects/proj_alpha_01/versions/${verData.version.id}/restore`, { method: 'POST', token: TOKEN_B, body: { operationId: 'op_vr_b', mode: 'as_new_project' } }), { params: Promise.resolve({ projectId: 'proj_alpha_01', versionId: verData.version.id }) })).status).toBe(404);
    expect((await patchFolder(makeAuthRequest('/api/folders/fld_alpha_01', { method: 'PATCH', token: TOKEN_B, body: { name: 'Stolen' } }), { params: Promise.resolve({ folderId: 'fld_alpha_01' }) })).status).toBe(404);
    expect((await deleteFolder(makeAuthRequest('/api/folders/fld_alpha_01', { method: 'DELETE', token: TOKEN_B }), { params: Promise.resolve({ folderId: 'fld_alpha_01' }) })).status).toBe(404);
    expect((await getAsset(makeAuthRequest('/api/assets/ast_alpha_01', { token: TOKEN_B }), { params: Promise.resolve({ assetId: 'ast_alpha_01' }) })).status).toBe(404);
    expect((await readAssetContent(makeAuthRequest('/api/assets/ast_alpha_01/content', { token: TOKEN_B }), { params: Promise.resolve({ assetId: 'ast_alpha_01' }) })).status).toBe(404);
    expect((await deleteAsset(makeAuthRequest('/api/assets/ast_alpha_01', { method: 'DELETE', token: TOKEN_B }), { params: Promise.resolve({ assetId: 'ast_alpha_01' }) })).status).toBe(404);

    // Account B CANNOT query Account A's workspace directly
    expect((await listProjects(makeAuthRequest('/api/projects?workspaceId=ws_uid-alpha', { token: TOKEN_B }))).status).toBe(403);
    // Account A CANNOT read Account B's project either
    expect((await getProject(makeAuthRequest('/api/projects/proj_beta_01', { token: TOKEN_A }), { params: Promise.resolve({ projectId: 'proj_beta_01' }) })).status).toBe(404);
  });

  it('enforces revision CAS concurrency control, idempotent retries, trashed-write blocking, and shared asset preservation', async () => {
    const proj = starterProject('CAS Site', 'proj_cas_01');
    await createProject(
      makeAuthRequest('/api/projects', {
        method: 'POST',
        token: TOKEN_A,
        body: { id: 'proj_cas_01', operationId: 'op_c1', name: 'CAS Site', document: proj },
      })
    );

    // Device 1 & Device 2 both start from baseRevision = 1
    const docDev1 = { ...structuredClone(proj), name: 'Device 1 Update' };
    const docDev2 = { ...structuredClone(proj), name: 'Device 2 Update' };

    const r1 = await saveRevision(
      makeAuthRequest('/api/projects/proj_cas_01/revisions', {
        method: 'POST',
        token: TOKEN_A,
        body: { baseRevision: 1, operationId: 'op_rev_dev1', document: docDev1 },
      }),
      { params: Promise.resolve({ projectId: 'proj_cas_01' }) }
    );
    expect(r1.status).toBe(201);
    expect((await r1.json()).revision).toBe(2);

    // Retrying identical operationId returns idempotent replay without advancing revision
    const r1Replay = await saveRevision(
      makeAuthRequest('/api/projects/proj_cas_01/revisions', {
        method: 'POST',
        token: TOKEN_A,
        body: { baseRevision: 1, operationId: 'op_rev_dev1', document: docDev1 },
      }),
      { params: Promise.resolve({ projectId: 'proj_cas_01' }) }
    );
    expect(r1Replay.status).toBe(200);
    expect((await r1Replay.json()).idempotentReplay).toBe(true);

    // Stale write from Device 2 returns 409 conflict without overwriting r2
    const r2Stale = await saveRevision(
      makeAuthRequest('/api/projects/proj_cas_01/revisions', {
        method: 'POST',
        token: TOKEN_A,
        body: { baseRevision: 1, operationId: 'op_rev_dev2', document: docDev2 },
      }),
      { params: Promise.resolve({ projectId: 'proj_cas_01' }) }
    );
    expect(r2Stale.status).toBe(409);

    const revs = await (await listRevisions(makeAuthRequest('/api/projects/proj_cas_01/revisions', { token: TOKEN_A }), { params: Promise.resolve({ projectId: 'proj_cas_01' }) })).json();
    expect(revs.revisions).toHaveLength(2);

    // Trashing blocks stale revision writes until restored
    await trashProject(
      makeAuthRequest('/api/projects/proj_cas_01/trash', { method: 'POST', token: TOKEN_A }),
      { params: Promise.resolve({ projectId: 'proj_cas_01' }) }
    );
    const writeTrashed = await saveRevision(
      makeAuthRequest('/api/projects/proj_cas_01/revisions', {
        method: 'POST',
        token: TOKEN_A,
        body: { baseRevision: 2, operationId: 'op_rev_trashed', document: docDev2 },
      }),
      { params: Promise.resolve({ projectId: 'proj_cas_01' }) }
    );
    expect(writeTrashed.status).toBe(403);

    await restoreProject(
      makeAuthRequest('/api/projects/proj_cas_01/restore', { method: 'POST', token: TOKEN_A }),
      { params: Promise.resolve({ projectId: 'proj_cas_01' }) }
    );
    const writeAfterRestore = await saveRevision(
      makeAuthRequest('/api/projects/proj_cas_01/revisions', {
        method: 'POST',
        token: TOKEN_A,
        body: { baseRevision: 2, operationId: 'op_rev_restored', document: docDev2 },
      }),
      { params: Promise.resolve({ projectId: 'proj_cas_01' }) }
    );
    expect(writeAfterRestore.status).toBe(201);
  });

  it('validates asset signatures, SVG XSS rejection, deduplication, quota limits, and cloud export asset resolution', async () => {
    // Low workspace quota (60 KB) to test quota enforcement deterministically
    memRepo = new MemoryTestRepositories(60 * 1024);
    setTestRepositoriesForTests(memRepo);

    const p1 = starterProject('Asset Host 1', 'proj_ast_1');
    const p2 = starterProject('Asset Host 2', 'proj_ast_2');
    await createProject(makeAuthRequest('/api/projects', { method: 'POST', token: TOKEN_A, body: { id: 'proj_ast_1', operationId: 'op_pa1', name: 'Asset Host 1', document: p1 } }));
    await createProject(makeAuthRequest('/api/projects', { method: 'POST', token: TOKEN_A, body: { id: 'proj_ast_2', operationId: 'op_pa2', name: 'Asset Host 2', document: p2 } }));

    // Fake PNG bytes rejected cleanly
    const spoofed = await uploadAsset(
      makeAuthRequest('/api/assets/upload', {
        method: 'POST',
        token: TOKEN_A,
        binary: new TextEncoder().encode('not-actually-a-png-file'),
        headers: {
          'content-type': 'image/png',
          'x-cc-project-id': 'proj_ast_1',
          'x-cc-operation-id': 'op_bad_png',
          'x-cc-file-name': 'evil.png',
          'x-cc-mime-type': 'image/png',
        },
      })
    );
    expect(spoofed.status).toBe(422);

    // Unsafe SVG rejected
    const badSvg = await uploadAsset(
      makeAuthRequest('/api/assets/upload', {
        method: 'POST',
        token: TOKEN_A,
        binary: new TextEncoder().encode('<svg><script>alert(1)</script></svg>'),
        headers: {
          'content-type': 'image/svg+xml',
          'x-cc-project-id': 'proj_ast_1',
          'x-cc-operation-id': 'op_bad_svg',
          'x-cc-file-name': 'bad.svg',
          'x-cc-mime-type': 'image/svg+xml',
        },
      })
    );
    expect(badSvg.status).toBe(422);

    // Valid PNG upload & SHA-256 deduplication across proj_ast_1 and proj_ast_2
    const goodUp1 = await uploadAsset(
      makeAuthRequest('/api/assets/upload', {
        method: 'POST',
        token: TOKEN_A,
        binary: VALID_PNG_BYTES,
        headers: {
          'content-type': 'image/png',
          'x-cc-project-id': 'proj_ast_1',
          'x-cc-operation-id': 'op_good_1',
          'x-cc-asset-id': 'ast_cloud_hero',
          'x-cc-file-name': 'hero.png',
          'x-cc-mime-type': 'image/png',
        },
      })
    );
    expect(goodUp1.status).toBe(201);

    const goodUp2 = await uploadAsset(
      makeAuthRequest('/api/assets/upload', {
        method: 'POST',
        token: TOKEN_A,
        binary: VALID_PNG_BYTES,
        headers: {
          'content-type': 'image/png',
          'x-cc-project-id': 'proj_ast_2',
          'x-cc-operation-id': 'op_good_2',
          'x-cc-asset-id': 'ast_cloud_dup',
          'x-cc-file-name': 'hero-copy.png',
          'x-cc-mime-type': 'image/png',
        },
      })
    );
    expect(goodUp2.status).toBe(201);
    const dupBody = await goodUp2.json();
    expect(dupBody.deduplicated).toBe(true);
    expect(dupBody.asset.id).toBe('ast_cloud_hero');

    // Deleting proj_ast_1 preserves shared asset referenced by proj_ast_2
    const del1 = await deleteProject(
      makeAuthRequest('/api/projects/proj_ast_1', {
        method: 'DELETE',
        token: TOKEN_A,
        body: { confirmationText: 'Asset Host 1' },
      }),
      { params: Promise.resolve({ projectId: 'proj_ast_1' }) }
    );
    expect(del1.status).toBe(200);
    expect((await del1.json()).preservedSharedAssetIds).toContain('ast_cloud_hero');

    const assetList2 = await (await listAssets(makeAuthRequest('/api/assets?projectId=proj_ast_2', { token: TOKEN_A }))).json();
    expect(assetList2.assets).toHaveLength(1);

    // Export using cloudAssetLoader resolves cc-asset://ast_cloud_hero directly from authorized API
    const exportProj = starterProject('Cloud Export Test', 'proj_exp_cloud');
    exportProj.pages[0].blocks.push({
      id: 'cloud-img-blk',
      type: 'Image',
      props: { src: 'cc-asset://ast_cloud_hero', alt: 'Cloud Image' },
      styles: {},
    });

    const expRes = await compileWebsiteExport(
      exportProj,
      { target: 'staticHtml', packageLocalAssets: true },
      {
        loaders: {
          cloudAssetLoader: async (aid) => {
            const resp = await readAssetContent(
              makeAuthRequest(`/api/assets/${aid}/content`, { token: TOKEN_A }),
              { params: Promise.resolve({ assetId: aid }) }
            );
            if (!resp.ok) return null;
            return {
              bytes: new Uint8Array(await resp.arrayBuffer()),
              mimeType: resp.headers.get('content-type') || 'image/png',
            };
          },
        },
        generateZip: false,
      }
    );
    expect(expRes.ok).toBe(true);
    const exportedHtml = expRes.files.get('index.html')?.textContent || '';
    expect(exportedHtml).not.toContain('cc-asset://ast_cloud_hero');
    expect(exportedHtml).not.toContain(TOKEN_A);
    expect(exportedHtml).not.toContain('uid-alpha');
  });

  it('isolates account-scoped local metadata, pending queues, and scrubs private operational secrets before cloud persistence', () => {
    const metaGuest = { ownerId: null, storageMode: 'LOCAL_ONLY' as const };
    const metaUserA = { ownerId: 'uid-alpha', storageMode: 'CLOUD_SYNCED' as const };
    expect(isProjectVisibleForSession(metaGuest, null)).toBe(true);
    expect(isProjectVisibleForSession(metaGuest, 'uid-beta')).toBe(true);
    expect(isProjectVisibleForSession(metaUserA, 'uid-alpha')).toBe(true);
    expect(isProjectVisibleForSession(metaUserA, 'uid-beta')).toBe(false);
    expect(isProjectVisibleForSession(metaUserA, null)).toBe(false);

    expect(isAssetVisibleForSession({ ownerId: 'uid-alpha' }, 'uid-beta')).toBe(false);
    expect(isAssetVisibleForSession({ ownerId: null }, 'uid-beta')).toBe(true);

    const queue = [
      { id: 'op1', operationId: 'op1', accountId: 'uid-alpha', workspaceId: 'ws_a', projectId: 'p1', operationType: 'save_revision' as const, baseServerRevision: 1, localRevision: 1, requiredAssetIds: [], attemptCount: 0, status: 'pending' as const, nextRetryAt: 0, createdAt: 1, updatedAt: 1 },
      { id: 'op2', operationId: 'op2', accountId: 'uid-beta', workspaceId: 'ws_b', projectId: 'p2', operationType: 'save_revision' as const, baseServerRevision: 1, localRevision: 1, requiredAssetIds: [], attemptCount: 0, status: 'pending' as const, nextRetryAt: 0, createdAt: 1, updatedAt: 1 },
    ];
    expect(filterSyncQueueForAccount(queue, 'uid-beta')).toHaveLength(1);
    expect(filterSyncQueueForAccount(queue, null)).toHaveLength(0);

    const dirtyDoc = starterProject('Secret Check', 'proj_sec');
    const cleanRes = validateAndSanitizeCloudDocument(dirtyDoc, 'proj_sec');
    expect(cleanRes.excludedCategories).toContain('payment_gateway_credentials');
    expect(cleanRes.excludedCategories).toContain('workflow_tokens');
    expect(cleanRes.serializedJson).not.toContain('rzp_test_demo_key');
    expect(cleanRes.serializedJson).not.toContain('pk_test_demo_key');
  });
});
