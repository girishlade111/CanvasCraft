import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeBlock, starterProject } from '@/lib/editor-data';
import { resetStorageCacheForTests, storage } from '@/lib/storage/idb';
import type { MediaAsset } from '@/lib/editor-types';
import { blockRegistry } from '@/editor/registry';
import { FULL_SITE_TEMPLATES } from '@/features/templates/template-catalog';
import { scanAssetUsage } from '@/features/assets/usage-tracker';
import { importPortableProjectPackage } from '@/features/portability/package-codec';
import { permanentlyDeleteProject } from '@/features/projects/lifecycle';
import { validateAdapterRegistryCoverage } from '@/editor/export/adapters/adapter-registry';
import { compileWebsiteExport } from '@/editor/export/core/export-compiler';
import { createImmutableExportSnapshot } from '@/editor/export/core/export-snapshot';
import { generateSite } from '@/lib/editor-export';
import { generateNextJsProject } from '@/lib/nextjs-export';

const VALID_PNG_BYTES = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82,
  0, 0, 0, 2, 0, 0, 0, 2, 8, 6, 0, 0, 0, 114, 182, 13, 36,
  0, 0, 0, 16, 73, 68, 65, 84, 120, 156, 99, 248, 255, 255, 63, 3,
  16, 0, 0, 9, 251, 3, 253, 86, 46, 22, 179, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

// Minimal valid WOFF2 header signature ('wOF2') + padding for packaging verification
const VALID_WOFF2_BYTES = new Uint8Array([
  0x77, 0x4f, 0x46, 0x32, 0x00, 0x01, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x30, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
]);

afterEach(() => {
  resetStorageCacheForTests();
  vi.unstubAllGlobals();
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.clear();
  }
});

describe('Phase 06 management compatibility fixes', () => {
  it('flags unknown deletion risk when optional stores are omitted and detects recoveryRecords usage', () => {
    const project = starterProject('Usage Fix Site', 'site-u1');
    const dummyAsset: MediaAsset = {
      id: 'asset-u1',
      name: 'usage.png',
      folder: 'images',
      mimeType: 'image/png',
      assetKind: 'image',
      width: 10,
      height: 10,
      sizeBytes: VALID_PNG_BYTES.byteLength,
      dataUrl: '',
      createdAt: Date.now(),
    };
    const omittedReport = scanAssetUsage(dummyAsset, { projects: [project] });
    expect(omittedReport.hasUnknownRisk).toBe(true);
    expect(omittedReport.safeToDelete).toBe(false);

    const safeReport = scanAssetUsage(dummyAsset, {
      projects: [project],
      versions: [],
      customTemplates: [],
      recoveryRecords: [
        {
          id: 'rec-1',
          siteId: 'site-u1',
          reason: 'interrupted_import',
          rawPayload: JSON.stringify({ heroImage: 'cc-asset://asset-u1' }),
          issues: [],
          createdAt: Date.now(),
        },
      ],
    });
    expect(safeReport.hasUnknownRisk).toBe(false);
    expect(safeReport.references.some((r) => r.locationType === 'recovery')).toBe(true);
    expect(safeReport.safeToDelete).toBe(false);
  });

  it('aborts oversized streaming decompression before memory exhaustion on bomb archives', async () => {
    const zip = new JSZip();
    zip.file(
      'manifest.json',
      JSON.stringify({ formatVersion: 1, mode: 'backup', appVersion: '0.1.0' })
    );
    // Repeating compressible payload exceeding 26MB text limit while tiny compressed size
    const hugeChunk = 'A'.repeat(27 * 1024 * 1024);
    zip.file('project.json', JSON.stringify({ hugeChunk }));
    const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 9 } });
    const res = await importPortableProjectPackage(blob);
    expect(res.ok).toBe(false);
    expect(res.error?.toLowerCase()).toMatch(/exceeds|size limit/);
  });

  it('clears activeSiteId from localStorage when permanently deleting active site', async () => {
    const lsMap = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => lsMap.get(k) ?? null,
        setItem: (k: string, v: string) => lsMap.set(k, v),
        removeItem: (k: string) => lsMap.delete(k),
        clear: () => lsMap.clear(),
      },
    });
    const site = starterProject('Active Delete Check', 'site-del-check');
    await storage.saveSite(site);
    storage.setActiveSiteId('site-del-check');
    expect(storage.getActiveSiteId()).toBe('site-del-check');

    const del = await permanentlyDeleteProject('site-del-check');
    expect(del.ok).toBe(true);
    expect(storage.getActiveSiteId()).toBeNull();
  });
});

describe('Phase 07 Export Architecture & Adapter Coverage', () => {
  it('covers 100% of all 115 registered blocks with explicit adapter metadata and zero missing/extra entries', () => {
    const cov = validateAdapterRegistryCoverage();
    expect(cov.totalRegistryBlocks).toBe(115);
    expect(cov.missingFromAdapterRegistry).toEqual([]);
    expect(cov.extraInAdapterRegistry).toEqual([]);
    expect(cov.ok).toBe(true);
  });

  it('renders genuine HTML and genuine Next.js TSX for all 115 registered blocks without placeholders or native <select>', async () => {
    const project = starterProject('All 115 Blocks Export', 'site-all-115');
    const allBlocks = blockRegistry.list().map((def, i) => {
      if (def.type === 'ComponentInstance') {
        const cdefId = 'comp-fixture';
        project.componentDefinitions = [
          {
            id: cdefId,
            name: 'Fixture Banner',
            category: 'Banners',
            createdAt: Date.now(),
            updatedAt: Date.now(),
            rootTree: [
              {
                id: 'comp-inner-h',
                type: 'Heading',
                props: { text: 'Expanded Component Banner', level: 'h3' },
                styles: { padding: '8px 0' },
              },
            ],
            properties: [],
            variants: [],
            slots: [],
          },
        ];
        const b = makeBlock('Heading');
        b.id = `block-115-${i}`;
        b.type = 'ComponentInstance';
        b.props = { label: 'Fixture Instance' };
        b.componentInstance = { definitionId: cdefId, nodeOverrides: {} };
        return b;
      }
      const blk = makeBlock(def.type);
      blk.id = `block-115-${i}`;
      return blk;
    });

    project.pages = [
      {
        ...project.pages[0],
        blocks: allBlocks,
      },
    ];

    const staticRes = await compileWebsiteExport(
      project,
      { target: 'staticHtml', includeSeoFiles: true, baseUrl: 'https://example.com' },
      { generateZip: false }
    );
    expect(staticRes.ok).toBe(true);
    const staticHtml = staticRes.files.get('index.html')?.textContent || '';
    expect(staticHtml).not.toContain('<!-- Unsupported block');
    expect(staticHtml).not.toMatch(/<select\b/i);
    expect(staticHtml).toContain('Expanded Component Banner');
    expect(staticRes.files.get('js/runtime.js')?.textContent).toBeTruthy();

    const nextRes = await compileWebsiteExport(
      project,
      { target: 'nextJs', includeSeoFiles: true, baseUrl: 'https://example.com' },
      { generateZip: false }
    );
    expect(nextRes.ok).toBe(true);
    const pageTsx = nextRes.files.get('src/app/page.tsx')?.textContent || '';
    expect(pageTsx).not.toContain('{/*');
    expect(pageTsx).toContain('Expanded Component Banner');
    for (const entry of nextRes.files.values()) {
      if (entry.path.endsWith('.tsx')) {
        expect(entry.textContent || '').not.toMatch(/<select\b/i);
      }
    }
  });

  it('compiles all 34 built-in templates cleanly for both Static HTML and Next.js targets', async () => {
    expect(FULL_SITE_TEMPLATES).toHaveLength(34);
    for (const tpl of FULL_SITE_TEMPLATES) {
      const proj = tpl.build();
      const staticOut = await compileWebsiteExport(
        proj,
        { target: 'staticHtml', codeMode: 'readable', packageLocalAssets: false, includeLocalFonts: false },
        { generateZip: false }
      );
      expect(staticOut.ok, `Static template ${tpl.id} failed: ${staticOut.error}`).toBe(true);
      expect(staticOut.files.has('index.html')).toBe(true);

      const nextOut = await compileWebsiteExport(
        proj,
        { target: 'nextJs', codeMode: 'readable', packageLocalAssets: false, includeLocalFonts: false },
        { generateZip: false }
      );
      expect(nextOut.ok, `Next.js template ${tpl.id} failed: ${nextOut.error}`).toBe(true);
      expect(nextOut.files.has('src/app/page.tsx')).toBe(true);
      expect(nextOut.files.has('package.json')).toBe(true);
    }
  });

  it('preserves snapshot immutability, nested routes, link rewriting, custom breakpoints, variants, and fonts', async () => {
    const project = starterProject('Studio Atelier', 'site-atelier');
    project.breakpoints = [
      { id: 'tablet', name: 'Tablet Custom', maxWidth: 900, previewWidth: 820, enabled: true },
      { id: 'mobile', name: 'Mobile Custom', maxWidth: 640, previewWidth: 390, enabled: true },
    ];

    const imgAsset: MediaAsset = {
      id: 'asset-hero-png',
      name: 'Hero Photo.png',
      folder: 'images',
      assetKind: 'image',
      mimeType: 'image/png',
      width: 1200,
      height: 800,
      sizeBytes: VALID_PNG_BYTES.byteLength,
      dataUrl: '',
      blobRef: 'asset-hero-png',
      variants: [
        { id: 'var-480', width: 480, height: 320, mimeType: 'image/png', sizeBytes: VALID_PNG_BYTES.byteLength, blobRef: 'blob-var-480', createdAt: Date.now() },
      ],
      createdAt: Date.now(),
    };

    const fontAsset: MediaAsset = {
      id: 'asset-font-woff2',
      name: 'BrandDisplay.woff2',
      folder: 'fonts',
      assetKind: 'font',
      mimeType: 'font/woff2',
      width: 0,
      height: 0,
      sizeBytes: VALID_WOFF2_BYTES.byteLength,
      dataUrl: '',
      blobRef: 'asset-font-woff2',
      fontFamily: 'BrandDisplay',
      createdAt: Date.now(),
    };

    project.theme.headingFont = 'BrandDisplay';

    const assetBlobs = new Map<string, Blob>([
      ['asset-hero-png', new Blob([VALID_PNG_BYTES], { type: 'image/png' })],
      ['blob-var-480', new Blob([VALID_PNG_BYTES], { type: 'image/png' })],
      ['asset-font-woff2', new Blob([VALID_WOFF2_BYTES], { type: 'font/woff2' })],
    ]);

    project.pages[0].blocks = [
      {
        id: 'nav-top',
        type: 'Navbar',
        props: {
          brand: 'Studio Atelier',
          links: [
            { label: 'Design', url: '/services/design' },
            { label: 'Home', url: '/' },
          ],
        },
        styles: { padding: '16px 24px' },
      },
      {
        id: 'hero-pic',
        type: 'Image',
        props: { src: 'cc-asset://asset-hero-png', alt: 'Studio hero pottery' },
        styles: { width: '100%' },
        responsive: { tablet: { width: '80%' } },
      },
    ];

    project.pages[1] = {
      id: 'page-nested-design',
      name: 'Design Services',
      slug: 'services/design',
      title: 'Design Services',
      description: 'Nested route page',
      updatedAt: Date.now(),
      blocks: [
        {
          id: 'nested-h1',
          type: 'Heading',
          props: { text: 'Nested Design Page', level: 'h1' },
          styles: { padding: '24px' },
        },
        {
          id: 'nested-btn',
          type: 'Button',
          props: { label: 'Back Home', url: '/' },
          styles: {},
        },
      ],
    };

    // Export immutable draft without altering project dirty fields
    const beforeSnapshotStr = JSON.stringify(project);
    const snap = createImmutableExportSnapshot(project, { sourceKind: 'draft' });
    expect(snap.ok).toBe(true);
    expect(Object.isFrozen(snap.snapshot!.project)).toBe(true);

    const staticRes = await compileWebsiteExport(
      project,
      {
        target: 'staticHtml',
        staticRouteStrategy: 'directory',
        baseUrl: 'https://atelier.example.com',
        packageLocalAssets: true,
        includeResponsiveVariants: true,
        includeLocalFonts: true,
        includeSeoFiles: true,
        includeManifest: true,
        includeReadme: true,
      },
      { loaders: { mediaAssets: [imgAsset, fontAsset], assetBlobs }, generateZip: true }
    );

    expect(JSON.stringify(project)).toBe(beforeSnapshotStr);
    expect(staticRes.ok).toBe(true);
    expect(staticRes.files.has('index.html')).toBe(true);
    expect(staticRes.files.has('services/design/index.html')).toBe(true);
    expect(staticRes.files.has('css/styles.css')).toBe(true);
    expect(staticRes.files.has('sitemap.xml')).toBe(true);
    expect(staticRes.files.has('export-manifest.json')).toBe(true);
    expect(staticRes.files.has('README.md')).toBe(true);

    const cssText = staticRes.files.get('css/styles.css')?.textContent || '';
    expect(cssText).toContain('@media (max-width:900px)');
    expect(cssText).toContain("@font-face{font-family:'BrandDisplay'");
    expect(cssText).toContain('font-display:swap');
    expect(cssText).not.toContain('cc-asset://');

    const nestedHtml = staticRes.files.get('services/design/index.html')?.textContent || '';
    expect(nestedHtml).toContain('href="../../css/styles.css"');
    expect(nestedHtml).toContain('href="../../index.html"');

    const rootHtml = staticRes.files.get('index.html')?.textContent || '';
    expect(rootHtml).toContain('href="services/design/index.html"');
    expect(rootHtml).toContain('srcset="');
    expect(rootHtml).toContain('sizes="(max-width: 640px) 100vw, 1120px"');
    expect(rootHtml).toContain('480w');

    // Deduplicated binary image asset + font packaged inside ZIP
    expect(staticRes.zipBlob).toBeTruthy();
    const reopened = await JSZip.loadAsync(await staticRes.zipBlob!.arrayBuffer());
    const manifestEntry = reopened.file('export-manifest.json');
    expect(manifestEntry).toBeTruthy();
    const parsedManifest = JSON.parse(await manifestEntry!.async('string'));
    expect(parsedManifest.format).toBe('canvascraft-website-export');
    expect(parsedManifest.packagedAssets.length).toBeGreaterThanOrEqual(2);
    expect(parsedManifest.routes).toContain('/services/design/');
  });

  it('supports partial export with dependency closure, missing asset detection, secret scrubbing, and cancellation', async () => {
    const project = starterProject('Partial Security Test', 'site-part');
    project.pages[0].blocks = [
      {
        id: 'link-to-shop',
        type: 'Button',
        props: { label: 'Go Shop', url: '/shop' },
        styles: {},
      },
      {
        id: 'missing-pic',
        type: 'Image',
        props: { src: 'cc-asset://does-not-exist-999', alt: 'Missing' },
        styles: {},
      },
      {
        id: 'xss-text',
        type: 'Text',
        props: { text: '<script>alert("xss")</script>' },
        styles: {},
      },
    ];
    project.workflows = [
      {
        id: 'wf-secret',
        name: 'Private Secret Workflow',
        enabled: true,
        trigger: 'order_paid',
        actionType: 'webhook',
        actionTarget: 'https://internal.secret.local/hook?token=SECRET_XYZ',
        payloadTemplate: '{{SECRET_TOKEN}}',
      },
    ];

    // Strict mode blocks incomplete export cleanly when a referenced asset is missing
    const strictMissingRes = await compileWebsiteExport(
      project,
      {
        target: 'nextJs',
        includeAllPages: false,
        selectedPageIds: [project.pages[0].id],
        excludedLinkPolicy: 'include_linked',
        packageLocalAssets: true,
        allowDegradedMissingAssets: false,
      },
      { generateZip: false }
    );
    expect(strictMissingRes.ok).toBe(false);
    expect(strictMissingRes.preflight.diagnostics.some((d) => d.code === 'ASSET_MISSING_LOCAL' && d.severity === 'error')).toBe(true);

    // Explicitly approved degraded export preserves closure and emits warning
    const closureRes = await compileWebsiteExport(
      project,
      {
        target: 'nextJs',
        includeAllPages: false,
        selectedPageIds: [project.pages[0].id],
        excludedLinkPolicy: 'include_linked',
        packageLocalAssets: true,
        allowDegradedMissingAssets: true,
      },
      { generateZip: false }
    );
    expect(closureRes.ok).toBe(true);
    // Dependency closure automatically brought in Shop page
    expect(closureRes.files.has('src/app/shop/page.tsx')).toBe(true);
    expect(closureRes.preflight.summary.missingAssetCount).toBe(1);
    expect(
      closureRes.preflight.diagnostics.some((d) => d.code === 'ASSET_MISSING_LOCAL' && d.severity === 'warning')
    ).toBe(true);

    // Ensure private payment keys & workflow secrets never leak into exported source
    for (const entry of closureRes.files.values()) {
      if (entry.kind === 'text' && entry.textContent) {
        expect(entry.textContent).not.toContain('rzp_test_demo_key');
        expect(entry.textContent).not.toContain('SECRET_XYZ');
        expect(entry.textContent).not.toContain('<script>alert');
      }
    }

    // AbortSignal cancellation check
    const controller = new AbortController();
    controller.abort();
    const cancelledRes = await compileWebsiteExport(
      project,
      { target: 'staticHtml' },
      { signal: controller.signal }
    );
    expect(cancelledRes.ok).toBe(false);
    expect(cancelledRes.cancelled).toBe(true);
  });

  it('keeps legacy generateSite and generateNextJsProject facades backward-compatible', () => {
    const project = starterProject('Facade Check', 'site-facade');
    const html = generateSite(project);
    const next = generateNextJsProject(project);
    expect(html['index.html']).toContain('Facade Check');
    expect(next['src/app/page.tsx']).toBeTruthy();
    expect(next['package.json']).toContain('"next": "15.5.29"');
  });
});
