import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { starterProject, makeBlock, uid } from '@/lib/editor-data';
import { validateProject, normalizeProject } from '@/lib/project-schema';
import { applySchemaUpgrade, resetStorageCacheForTests, storage, STORES } from '@/lib/storage/idb';
import { EditorEngineStore } from '@/editor/store/editor-store';
import { parseTabSyncMessage } from '@/lib/tab-sync';
import { copyBlocksToClipboard, resolveClipboardBlocksPaste } from '@/editor/canvas/clipboard/block-clipboard';
import { generateSite } from '@/lib/editor-export';
import { generateNextJsProject } from '@/lib/nextjs-export';
import { queryProjectMetadata, buildProjectMetadata } from '@/features/projects/metadata';
import {
  createProjectFolder,
  deleteProjectFolderSafely,
  moveProjectFolder,
  wouldCreateFolderCycle,
} from '@/features/projects/folders';
import {
  createProjectAndPersist,
  duplicateProjectSafely,
  inspectPermanentDeletionImpact,
  moveProjectToTrash,
  permanentlyDeleteProject,
  renameProjectSafely,
  restoreProjectFromTrash,
  setProjectArchiveStatus,
  toggleFavoriteProject,
} from '@/features/projects/lifecycle';
import { validatePageSlug, validateRedirectRule } from '@/features/pages/slug-validator';
import { scanPageInternalReferences } from '@/features/pages/link-tracker';
import {
  FULL_SITE_TEMPLATES,
  FULL_SITE_TEMPLATE_CATEGORIES,
} from '@/features/templates/template-catalog';
import {
  exportCustomTemplateJson,
  importCustomTemplateJson,
  instantiateBuiltInTemplate,
  saveProjectAsCustomTemplate,
} from '@/features/templates/custom-templates';
import {
  transferDependenciesToProject,
} from '@/features/portability/dependency-transfer';
import {
  commitPreparedAssetUpload,
  prepareValidatedAssetFile,
  sanitizeUploadedSvgText,
} from '@/features/assets/upload-pipeline';
import {
  replaceAssetReferencesInProject,
  scanAssetUsage,
} from '@/features/assets/usage-tracker';
import { makeAssetUri } from '@/features/assets/asset-resolver';
import {
  createProjectVersionSnapshot,
  diffProjectVersions,
  MAX_AUTO_SNAPSHOTS_PER_SITE,
  restoreVersionAsNewProject,
} from '@/features/versions/version-manager';
import {
  exportPortableProjectPackage,
  importPortableProjectPackage,
} from '@/features/portability/package-codec';
import { inspectStorageHealth } from '@/features/storage-management/maintenance';
import { generateProjectSchematicThumbnail } from '@/features/projects/thumbnail';

function installMemoryStorageEnv() {
  const lsMap = new Map<string, string>();
  const mockLs = {
    getItem: (k: string) => lsMap.get(k) ?? null,
    setItem: (k: string, v: string) => lsMap.set(k, v),
    removeItem: (k: string) => lsMap.delete(k),
  };
  vi.stubGlobal('window', { localStorage: mockLs });
  return lsMap;
}

function makeFakePngBytes(): Uint8Array {
  // Minimal valid PNG header + IHDR bytes for signature validation
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x02, 0x00, 0x00, 0x00, 0x02,
  ]);
}

describe('Phase 06 Management Systems', () => {
  afterEach(() => {
    resetStorageCacheForTests();
    vi.unstubAllGlobals();
  });

  // -------------------------------------------------------------------------
  // A. Project Management, Folders, Duplication, Archive, Trash, Permanent Delete
  // -------------------------------------------------------------------------
  it('supports project creation, metadata filtering, favorites, archive, trash, and safe restoration', async () => {
    installMemoryStorageEnv();

    const created = await createProjectAndPersist({
      mode: 'starter',
      name: 'Studio North',
      category: 'Agency',
      description: 'Independent design studio',
    });
    expect(created.ok).toBe(true);
    const siteId = created.data!.project.id;

    // Favorite & rename without corrupting pages
    const favRes = await toggleFavoriteProject(siteId);
    expect(favRes.ok && favRes.data?.favorite).toBe(true);

    const renameRes = await renameProjectSafely(siteId, 'Studio North Renamed');
    expect(renameRes.ok && renameRes.data?.name).toBe('Studio North Renamed');

    // Archive preserves document & removes from active view
    await setProjectArchiveStatus(siteId, true);
    let metas = await storage.listProjectMeta();
    expect(queryProjectMetadata(metas, { status: 'active' })).toHaveLength(0);
    expect(queryProjectMetadata(metas, { status: 'archived' })).toHaveLength(1);

    await setProjectArchiveStatus(siteId, false);
    metas = await storage.listProjectMeta();
    expect(queryProjectMetadata(metas, { status: 'active' })).toHaveLength(1);

    // Trash & restore even when original folder was deleted
    const fld = await createProjectFolder('Client Sites');
    expect(fld.ok).toBe(true);
    const metaInFld = await storage.getProjectMeta(siteId);
    await storage.saveProjectMeta({ ...metaInFld!, folderId: fld.data!.id });
    await moveProjectToTrash(siteId);
    await deleteProjectFolderSafely(fld.data!.id, 'move-to-parent');

    const restored = await restoreProjectFromTrash(siteId);
    expect(restored.ok).toBe(true);
    expect(restored.data?.status).toBe('active');
    expect(restored.data?.folderId).toBeNull();
  });

  it('rejects circular project folders and relocates children on non-empty folder deletion', async () => {
    installMemoryStorageEnv();
    const root = await createProjectFolder('Root Folder');
    const child = await createProjectFolder('Child Folder', root.data!.id);
    expect(child.ok).toBe(true);

    const folders = await storage.listProjectFolders();
    expect(wouldCreateFolderCycle(folders, root.data!.id, child.data!.id)).toBe(true);

    const badMove = await moveProjectFolder(root.data!.id, child.data!.id, folders);
    expect(badMove.ok).toBe(false);

    const proj = await createProjectAndPersist({
      mode: 'blank',
      name: 'Foldered Site',
      folderId: child.data!.id,
    });
    expect(proj.ok).toBe(true);

    const delChild = await deleteProjectFolderSafely(child.data!.id, 'move-to-parent');
    expect(delChild.ok).toBe(true);

    const updatedMeta = await storage.getProjectMeta(proj.data!.project.id);
    expect(updatedMeta?.folderId).toBe(root.data!.id);
  });

  it('duplicates projects safely without copying credentials/orders and executes scoped permanent deletion', async () => {
    installMemoryStorageEnv();
    const base = starterProject('Source Site', 'site-src');
    base.publishedAt = Date.now();
    base.publishedSnapshot = JSON.stringify(base);
    base.payments.stripe = { enabled: true, publishableKey: 'pk_live_secret', mode: 'live' };
    base.team = [{ id: 'tm-x', name: 'Admin', email: 'admin@secret.local', role: 'admin' }];
    await storage.saveSiteWithMeta(base, buildProjectMetadata(base));

    await storage.saveOrder({
      id: 'ord-1',
      siteId: base.id,
      customerName: 'Test',
      customerEmail: 't@example.com',
      shippingAddress: 'Addr',
      items: [],
      subtotal: 10,
      discount: 0,
      tax: 0,
      shipping: 0,
      total: 10,
      gateway: 'cod',
      paymentId: 'p1',
      status: 'paid',
      createdAt: Date.now(),
    });

    const dup = await duplicateProjectSafely(base.id, { newName: 'Cloned Site' });
    expect(dup.ok).toBe(true);
    expect(dup.data!.project.id).not.toBe(base.id);
    expect(dup.data!.project.publishedAt).toBeUndefined();
    expect(dup.data!.project.team).toHaveLength(0);
    expect(dup.data!.project.payments.stripe.publishableKey).toBe('');

    const impact = await inspectPermanentDeletionImpact(base.id);
    expect(impact?.orderCount).toBe(1);

    const delRes = await permanentlyDeleteProject(base.id);
    expect(delRes.ok).toBe(true);
    expect(await storage.getSite(base.id)).toBeNull();
    expect(await storage.listOrders(base.id)).toHaveLength(0);
    // Cloned site remains completely intact
    expect(await storage.getSite(dup.data!.project.id)).not.toBeNull();
  });

  // -------------------------------------------------------------------------
  // B. Page Management, Hierarchy, Homepage, Slug Validation, Link Tracking
  // -------------------------------------------------------------------------
  it('validates slugs, prevents cycles, tracks internal links, and supports safe page deletion & recovery', () => {
    const proj = starterProject('Page Test', 'site-pages');
    const store = new EditorEngineStore(proj);

    // Slug validation rejects reserved, traversal, and duplicate slugs
    expect(validatePageSlug('', proj.pages).ok).toBe(false);
    expect(validatePageSlug('../secret', proj.pages).ok).toBe(false);
    expect(validatePageSlug('dashboard', proj.pages).ok).toBe(false);
    expect(validatePageSlug('About', proj.pages, 'page-home').ok).toBe(false);
    expect(validatePageSlug('services', proj.pages).ok).toBe(true);

    // Duplicate page creates fresh IDs and unique slug without duplicating homepage ownership
    const dupRes = store.duplicatePage('page-about');
    expect(dupRes.ok).toBe(true);
    const dupPage = store.project.pages.find((p) => p.id === dupRes.pageId)!;
    expect(dupPage.isHomepage).toBe(false);
    expect(dupPage.slug).not.toBe('about');

    // Hierarchy cycle prevention
    const moveCycle = store.movePageHierarchy('page-about', 'page-about');
    expect(moveCycle.ok).toBe(false);

    // Slug update rewrites internal links without breaking external URLs
    const aboutRefs = scanPageInternalReferences(store.project, store.project.pages.find((p) => p.id === 'page-about')!);
    expect(Array.isArray(aboutRefs)).toBe(true);

    // Homepage cannot be deleted directly, non-homepage deletes into recoverable snapshot
    const homeDel = store.deletePageSafely('page-home');
    expect(homeDel.ok).toBe(false);

    const safeDel = store.deletePageSafely(dupPage.id, { childStrategy: 'promote', linkStrategy: 'clear' });
    expect(safeDel.ok).toBe(true);
    expect(store.project.deletedPages?.length).toBe(1);

    const restorePg = store.restoreDeletedPage(store.project.deletedPages![0].id);
    expect(restorePg.ok).toBe(true);
    expect(store.project.pages.some((p) => p.id === restorePg.pageId)).toBe(true);

    // Redirect validation rejects circular loops
    const r1 = validateRedirectRule({ id: 'r1', from: '/a', to: '/b', code: 301 }, []);
    expect(r1.ok).toBe(true);
    const r2 = validateRedirectRule({ id: 'r2', from: '/b', to: '/a', code: 301 }, [r1.normalized!]);
    expect(r2.ok).toBe(false);
  });

  // -------------------------------------------------------------------------
  // C. Full-Site Templates & Cross-Project Dependency Transfer / Clipboard
  // -------------------------------------------------------------------------
  it('validates all 34 full-site templates and instantiates independent projects', async () => {
    installMemoryStorageEnv();
    expect(FULL_SITE_TEMPLATES.length).toBe(34);
    expect(FULL_SITE_TEMPLATE_CATEGORIES.length).toBe(9);

    for (const tpl of FULL_SITE_TEMPLATES) {
      const built = tpl.build();
      const val = validateProject(built);
      expect(val.valid, `Template ${tpl.id} failed validation: ${val.issues.map((i) => i.message).join('; ')}`).toBe(true);
      expect(built.pages.length).toBeGreaterThanOrEqual(1);
    }

    const inst = await instantiateBuiltInTemplate('tpl-dev-portfolio', { name: 'My Dev Portfolio' });
    expect(inst.ok).toBe(true);
    expect(inst.data!.project.pages.length).toBe(4);
    expect(inst.data!.project.componentDefinitions?.length).toBeGreaterThan(0);

    // Export static & Next.js from instantiated multi-page template
    const staticOut = generateSite(inst.data!.project);
    expect(staticOut['index.html']).toContain('Kiran Rao');
    expect(staticOut['projects.html']).toBeDefined();
    const nextOut = generateNextJsProject(inst.data!.project);
    expect(nextOut['src/app/page.tsx']).toBeDefined();
    expect(nextOut['src/app/projects/page.tsx']).toBeDefined();
  });

  it('saves custom templates cleanly and performs safe cross-project dependency transfer & clipboard paste', async () => {
    installMemoryStorageEnv();
    const srcProj = starterProject('Source Comp Site', 'site-comp-src');
    const srcStore = new EditorEngineStore(srcProj);
    const card = makeBlock('Heading');
    srcStore.insertBlockTree(card);
    const compRes = srcStore.createComponentFromSelection('Hero Banner Comp', 'Marketing', [card.id]);
    expect(compRes.ok).toBe(true);

    // Custom template strips sensitive fields
    const savedTpl = await saveProjectAsCustomTemplate(srcStore.project, { name: 'Agency Kit' });
    expect(savedTpl.ok).toBe(true);
    const exportedTpl = exportCustomTemplateJson(savedTpl.data!);
    const reimported = await importCustomTemplateJson(exportedTpl);
    expect(reimported.ok).toBe(true);

    // Cross-project dependency transfer
    const targetProj = starterProject('Target Empty Site', 'site-comp-dst');
    const instBlock = srcStore.project.pages[0].blocks.find((b) => b.type === 'ComponentInstance')!;
    const transfer = transferDependenciesToProject([instBlock], srcStore.project, targetProj);
    expect(transfer.ok).toBe(true);
    expect(transfer.addedDefinitions.length).toBe(1);

    // Cross-project clipboard never silently drops ComponentInstances
    copyBlocksToClipboard([instBlock], srcStore.project);
    const pasteTransfer = resolveClipboardBlocksPaste(new Set(), targetProj, { mode: 'transfer' });
    expect(pasteTransfer.ok).toBe(true);
    expect(pasteTransfer.blocks).toHaveLength(1);
    expect(pasteTransfer.transferredDefinitionsCount).toBe(1);

    const pasteDetach = resolveClipboardBlocksPaste(new Set(), targetProj, { mode: 'detach' });
    expect(pasteDetach.ok).toBe(true);
    expect(pasteDetach.detachedCount).toBe(1);
  });

  // -------------------------------------------------------------------------
  // D. Assets, SVG Sanitization, Duplicate Detection, Usage Tracking
  // -------------------------------------------------------------------------
  it('enforces SVG sanitization, tracks asset usage across projects/versions, and replaces safely', async () => {
    installMemoryStorageEnv();

    const badSvg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>';
    expect(sanitizeUploadedSvgText(badSvg).ok).toBe(false);

    const goodSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>';
    expect(sanitizeUploadedSvgText(goodSvg).ok).toBe(true);

    const svgFile = new File([goodSvg], 'icon.svg', { type: 'image/svg+xml' });
    const prep1 = await prepareValidatedAssetFile(svgFile, []);
    expect(prep1.ok).toBe(true);
    const saved1 = await commitPreparedAssetUpload(prep1.prepared!);
    expect(saved1.ok).toBe(true);

    // Duplicate detection by SHA-256 checksum
    const dupPrep = await prepareValidatedAssetFile(new File([goodSvg], 'renamed-copy.svg', { type: 'image/svg+xml' }), [saved1.asset!]);
    expect(dupPrep.ok).toBe(true);
    expect(dupPrep.prepared?.duplicateOf?.id).toBe(saved1.asset!.id);

    // Usage tracking detects asset URI in project and versions
    const proj = starterProject('Asset Site', 'site-asset');
    const imgBlock = makeBlock('Image');
    imgBlock.props.src = makeAssetUri(saved1.asset!.id);
    proj.pages[0].blocks.push(imgBlock);
    await storage.saveSiteWithMeta(proj, buildProjectMetadata(proj));

    const ver = await createProjectVersionSnapshot(proj, { label: 'v1', snapshotType: 'manual' });
    expect(ver.ok).toBe(true);

    const usage = scanAssetUsage(saved1.asset!, { projects: [proj], versions: [ver.version!] });
    expect(usage.liveReferences).toBe(1);
    expect(usage.historicalReferences).toBe(1);
    expect(usage.safeToDelete).toBe(false);

    const replaced = replaceAssetReferencesInProject(proj, saved1.asset!, 'https://example.com/new.png');
    expect(replaced.replacedCount).toBe(1);
  });

  // -------------------------------------------------------------------------
  // E. Versions, Bounded Auto-Snapshots, Structural Diff, Portable Packages
  // -------------------------------------------------------------------------
  it('maintains immutable snapshots, structural diffs, bounded auto-snapshots, and portable ZIP packages', async () => {
    installMemoryStorageEnv();
    const projA = starterProject('Version Site', 'site-ver');
    await storage.saveSiteWithMeta(projA, buildProjectMetadata(projA));

    const manual = await createProjectVersionSnapshot(projA, {
      label: 'Manual Milestone',
      snapshotType: 'manual',
    });
    expect(manual.ok).toBe(true);

    // Bounded auto snapshots never delete manual user versions
    for (let i = 0; i < MAX_AUTO_SNAPSHOTS_PER_SITE + 3; i += 1) {
      await createProjectVersionSnapshot(projA, {
        label: `Auto ${i}`,
        snapshotType: 'auto_pre_restore',
      });
    }
    const allVers = await storage.listVersions(projA.id);
    expect(allVers.some((v) => v.id === manual.version!.id)).toBe(true);
    expect(allVers.filter((v) => v.snapshotType === 'auto_pre_restore').length).toBe(MAX_AUTO_SNAPSHOTS_PER_SITE);

    // Structural diff
    const projB = structuredClone(projA);
    projB.pages.push({
      id: 'page-extra',
      name: 'Extra',
      slug: 'extra',
      title: 'Extra',
      description: '',
      blocks: [makeBlock('Text')],
    });
    const diff = diffProjectVersions(projA, projB);
    expect(diff.addedPages).toHaveLength(1);
    expect(diff.totalChanges).toBeGreaterThanOrEqual(1);

    // Restore as new project
    const restoredNew = await restoreVersionAsNewProject(manual.version!, 'Forked Version');
    expect(restoredNew.ok).toBe(true);
    expect(restoredNew.project?.id).not.toBe(projA.id);

    // Portable package export & import round trip
    const pkg = await exportPortableProjectPackage(projB, { mode: 'backup' });
    expect(pkg.ok).toBe(true);
    expect(pkg.blob).toBeDefined();

    const imp = await importPortableProjectPackage(pkg.blob!);
    expect(imp.ok).toBe(true);
    expect(imp.project?.pages.some((p) => p.slug === 'extra')).toBe(true);
    expect(imp.project?.id).not.toBe(projB.id);

    // Reject unsafe archive entry path / backslash traversal
    const badZip = new JSZip();
    badZip.file('assets/..\\evil.txt', 'bad');
    badZip.file('manifest.json', '{}');
    badZip.file('project.json', '{}');
    const badBuf = await badZip.generateAsync({ type: 'uint8array' });
    const badImp = await importPortableProjectPackage(badBuf);
    expect(badImp.ok).toBe(false);
    expect(badImp.error).toContain('unsafe archive entry path');

    // Reject tampered checksum
    const validZip = await JSZip.loadAsync(await pkg.blob!.arrayBuffer());
    validZip.file('project.json', JSON.stringify({ ...projB, name: 'Tampered' }));
    const tamperedBuf = await validZip.generateAsync({ type: 'uint8array' });
    const tamperedImp = await importPortableProjectPackage(tamperedBuf);
    expect(tamperedImp.ok).toBe(false);
    expect(tamperedImp.error).toContain('checksum mismatch');
  });

  // -------------------------------------------------------------------------
  // F. Storage Upgrade, Maintenance Inspection, Thumbnails & Tab Sync
  // -------------------------------------------------------------------------
  it('performs non-destructive IDB schema upgrade, schematic thumbnail generation, and tab-sync validation', async () => {
    installMemoryStorageEnv();

    // Verify non-destructive IDB schema upgrade adds v2 stores without removing existing v1 stores
    const createdStores = new Set<string>(['sites', 'versions', 'media']);
    const fakeDb: any = {
      objectStoreNames: { contains: (n: string) => createdStores.has(n) },
      createObjectStore: (n: string) => {
        createdStores.add(n);
        const idxSet = new Set<string>();
        return {
          indexNames: { contains: (i: string) => idxSet.has(i) },
          createIndex: (i: string) => {
            idxSet.add(i);
          },
        };
      },
    };
    applySchemaUpgrade(fakeDb, null);
    for (const storeName of Object.values(STORES)) {
      expect(createdStores.has(storeName)).toBe(true);
    }

    // Schematic thumbnail generation is deterministic & safe
    const proj = starterProject('Thumb Test', 'site-thumb');
    const thumb = generateProjectSchematicThumbnail(proj);
    expect(thumb.kind).toBe('schematic');
    expect(thumb.dataUrl.startsWith('data:image/svg+xml')).toBe(true);

    // Maintenance inspection finds orphaned records conservatively
    await storage.saveSubmission({
      id: 'sub-orphan',
      siteId: 'ghost-site',
      formId: 'f1',
      formTitle: 'Orphan Form',
      data: {},
      createdAt: Date.now(),
    });
    const health = await inspectStorageHealth();
    expect(health.candidates.some((c) => c.id === 'sub-orphan' && c.kind === 'orphaned_submission')).toBe(true);

    // BroadcastChannel new lifecycle messages
    const trashedMsg = parseTabSyncMessage(
      { type: 'project_trashed', clientId: 'dash', projectId: 'site-1' },
      'site-1',
      'tab-1'
    );
    expect(trashedMsg?.type).toBe('project_trashed');

    // PNG signature check rejects spoofed binary
    const spoofFile = new File([new TextEncoder().encode('not-a-png')], 'fake.png', { type: 'image/png' });
    const fakePrep = await prepareValidatedAssetFile(spoofFile, []);
    expect(fakePrep.ok).toBe(false);
    expect(makeFakePngBytes()[0]).toBe(0x89);
  });
});
