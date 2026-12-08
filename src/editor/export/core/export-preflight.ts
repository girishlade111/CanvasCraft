import { sanitizeLinkUrl, sanitizeWebhookUrl } from '@/lib/sanitize';
import { validateRedirectRule } from '@/features/pages/slug-validator';
import { extractTokenIdFromReference } from '@/editor/styles/validation/style-validator';
import { isSupportedStyleProperty } from '@/editor/styles/registry/css-property-registry';
import { getBlockExportAdapterMeta } from '../adapters/adapter-registry';
import type { CollectedAssetDependenciesResult } from '../assets/asset-collector';
import type { PackagedAssetsResult } from '../assets/asset-packager';
import type {
  ExportConfig,
  ExportDiagnostic,
  ExportDocument,
  ExportNode,
  ExportPreflightResult,
} from './export-types';

function collectAllTokensFromStyles(styles: Record<string, unknown> | undefined, out: Set<string>): void {
  if (!styles) return;
  for (const val of Object.values(styles)) {
    if (typeof val !== 'string') continue;
    const direct = extractTokenIdFromReference(val);
    if (direct) out.add(direct);
    for (const m of val.matchAll(/var\(--cc-tok-([A-Za-z0-9_-]+)\)/g)) {
      if (m[1]) out.add(m[1]);
    }
  }
}

function validatePublicBaseUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Runs non-destructive preflight validation over normalized ExportDocument + dependencies
 * before emitting files or packaging ZIPs.
 */
export function runExportPreflight(
  doc: ExportDocument,
  config: ExportConfig,
  initialDiagnostics: readonly ExportDiagnostic[],
  assetDeps: CollectedAssetDependenciesResult,
  packagedAssets?: PackagedAssetsResult
): ExportPreflightResult {
  const diagnostics: ExportDiagnostic[] = [
    ...initialDiagnostics,
    ...assetDeps.diagnostics,
    ...(packagedAssets?.diagnostics || []),
  ];

  const classIdSet = new Set(doc.styleClasses.map((c) => c.id));
  const tokenIdSet = new Set(doc.designTokens.map((t) => t.id));
  const breakpointIdSet = new Set(['desktop', ...doc.breakpoints.map((b) => b.id)]);

  let totalBlockCount = 0;

  const inspectNodes = (nodes: readonly ExportNode[], pageId: string, pageName: string) => {
    for (const node of nodes) {
      totalBlockCount += 1;

      const meta = getBlockExportAdapterMeta(node.type);
      if (!meta) {
        diagnostics.push({
          code: 'PREFLIGHT_MISSING_ADAPTER',
          severity: 'error',
          message: `No export adapter registered for block type "${node.type}".`,
          affectedPageId: pageId,
          affectedPageName: pageName,
          affectedBlockId: node.sourceBlockId,
          affectedBlockType: node.type,
        });
      } else {
        const support = config.target === 'nextJs' ? meta.nextJsMarkup : meta.staticMarkup;
        if (support === 'unsupported') {
          diagnostics.push({
            code: 'PREFLIGHT_UNSUPPORTED_BLOCK',
            severity: 'error',
            message: `Block "${node.type}" is not supported for target "${config.target}".`,
            affectedPageId: pageId,
            affectedPageName: pageName,
            affectedBlockId: node.sourceBlockId,
            affectedBlockType: node.type,
          });
        } else if (support === 'partial') {
          diagnostics.push({
            code: 'PREFLIGHT_PARTIAL_BLOCK',
            severity: 'warning',
            message: meta.notes || `Block "${node.type}" has partial export support on ${config.target}.`,
            affectedPageId: pageId,
            affectedPageName: pageName,
            affectedBlockId: node.sourceBlockId,
            affectedBlockType: node.type,
            targetLimitation: meta.notes,
          });
        }

        if (meta.backendRequirement !== 'none') {
          if (node.type === 'Form' || node.type === 'FormContainer') {
            const endpoint = String(node.props.recipient || node.props.submitUrl || '').trim();
            const safeEndpoint = endpoint ? sanitizeWebhookUrl(endpoint) : '';
            if (!safeEndpoint) {
              diagnostics.push({
                code: 'BACKEND_FORM_NO_ENDPOINT',
                severity: 'info',
                message: `Form "${String(node.props.title || node.sourceBlockId)}" on "${pageName}" has no external webhook URL configured; exported site will perform local browser validation with a configuration notice instead of claiming server delivery.`,
                affectedPageId: pageId,
                affectedPageName: pageName,
                affectedBlockId: node.sourceBlockId,
                affectedBlockType: node.type,
                recommendedAction: 'Set a valid https:// webhook URL or connect a Phase 10 form backend after export.',
              });
            }
          } else {
            diagnostics.push({
              code: `BACKEND_${meta.backendRequirement.toUpperCase()}`,
              severity: 'info',
              message: `${node.type} on "${pageName}": ${meta.notes || `requires backend service (${meta.backendRequirement}) for live server features.`}`,
              affectedPageId: pageId,
              affectedPageName: pageName,
              affectedBlockId: node.sourceBlockId,
              affectedBlockType: node.type,
              targetLimitation: meta.backendRequirement,
            });
          }
        }
      }

      // Class references
      for (const cid of node.classNames || []) {
        if (!classIdSet.has(cid)) {
          diagnostics.push({
            code: 'STYLE_MISSING_CLASS_REF',
            severity: 'warning',
            message: `Block "${node.sourceBlockId}" on "${pageName}" references deleted or missing style class "${cid}".`,
            affectedPageId: pageId,
            affectedPageName: pageName,
            affectedBlockId: node.sourceBlockId,
            affectedBlockType: node.type,
          });
        }
      }

      // Token references & unsupported CSS properties
      const referencedTokens = new Set<string>();
      collectAllTokensFromStyles(node.styles as Record<string, unknown>, referencedTokens);
      for (const k of Object.keys(node.styles || {})) {
        const v = (node.styles as Record<string, unknown>)[k];
        if (v !== undefined && v !== '' && !isSupportedStyleProperty(k)) {
          diagnostics.push({
            code: 'STYLE_UNSUPPORTED_CSS_PROPERTY',
            severity: 'warning',
            message: `CSS property "${k}" on block "${node.sourceBlockId}" is not in the canonical CSS registry and will be omitted.`,
            affectedPageId: pageId,
            affectedPageName: pageName,
            affectedBlockId: node.sourceBlockId,
            affectedBlockType: node.type,
          });
        }
      }
      if (node.responsive) {
        for (const [bpId, bpStyles] of Object.entries(node.responsive)) {
          if (!breakpointIdSet.has(bpId)) {
            diagnostics.push({
              code: 'RESPONSIVE_UNKNOWN_BREAKPOINT',
              severity: 'warning',
              message: `Block "${node.sourceBlockId}" on "${pageName}" has responsive styles for missing breakpoint "${bpId}".`,
              affectedPageId: pageId,
              affectedPageName: pageName,
              affectedBlockId: node.sourceBlockId,
            });
          }
          collectAllTokensFromStyles(bpStyles as Record<string, unknown>, referencedTokens);
        }
      }
      for (const tid of referencedTokens) {
        if (!tokenIdSet.has(tid)) {
          diagnostics.push({
            code: 'STYLE_MISSING_TOKEN_REF',
            severity: 'warning',
            message: `Block "${node.sourceBlockId}" on "${pageName}" references missing design token "${tid}".`,
            affectedPageId: pageId,
            affectedPageName: pageName,
            affectedBlockId: node.sourceBlockId,
          });
        }
      }

      // Check unsafe URLs in props
      const checkUrls = (val: unknown, keyHint = '') => {
        if (typeof val === 'string') {
          if (/(javascript|vbscript):/i.test(val.trim())) {
            diagnostics.push({
              code: 'SECURITY_UNSAFE_URL_STRIPPED',
              severity: 'warning',
              message: `Unsafe script URL detected in "${keyHint || 'link'}" on "${pageName}". It will be sanitized to "#".`,
              affectedPageId: pageId,
              affectedPageName: pageName,
              affectedBlockId: node.sourceBlockId,
              affectedBlockType: node.type,
            });
          } else if (/url$/i.test(keyHint) && val.trim() && sanitizeLinkUrl(val) === '#' && val.trim() !== '#') {
            diagnostics.push({
              code: 'SECURITY_INVALID_URL_SANITIZED',
              severity: 'warning',
              message: `Invalid link URL "${val.slice(0, 60)}" on "${pageName}" was neutralized to "#".`,
              affectedPageId: pageId,
              affectedPageName: pageName,
              affectedBlockId: node.sourceBlockId,
            });
          }
        } else if (Array.isArray(val)) {
          val.forEach((item) => checkUrls(item, keyHint));
        } else if (val && typeof val === 'object') {
          for (const [k, v] of Object.entries(val)) checkUrls(v, k);
        }
      };
      checkUrls(node.props);

      if (node.children.length > 0) {
        inspectNodes(node.children, pageId, pageName);
      }
    }
  };

  for (const page of doc.pages) {
    inspectNodes(page.nodes, page.id, page.name);
  }

  // Redirect rule validation
  if (config.includeRedirects && doc.redirects.length > 0) {
    for (const rule of doc.redirects) {
      if (rule.enabled === false) continue;
      const check = validateRedirectRule(rule, doc.redirects);
      if (!check.ok) {
        diagnostics.push({
          code: 'SEO_INVALID_REDIRECT',
          severity: 'warning',
          message: `Redirect "${rule.from} -> ${rule.to}" is invalid (${check.error}) and will be skipped.`,
          recommendedAction: 'Fix or remove the invalid redirect in SEO Settings.',
        });
      }
    }
  }

  // Base URL validation for SEO sitemap
  if (config.includeSeoFiles && doc.seo.sitemapEnabled && config.baseUrl.trim()) {
    if (!validatePublicBaseUrl(config.baseUrl)) {
      diagnostics.push({
        code: 'SEO_INVALID_BASE_URL',
        severity: 'error',
        message: `Configured Base URL "${config.baseUrl}" is not a valid http:// or https:// URL.`,
        recommendedAction: 'Enter a valid public URL (e.g. https://example.com) or leave Base URL blank.',
      });
    }
  } else if (config.includeSeoFiles && doc.seo.sitemapEnabled && !config.baseUrl.trim()) {
    diagnostics.push({
      code: 'SEO_NO_PUBLIC_BASE_URL',
      severity: 'info',
      message: 'No public Base URL configured: sitemap.xml and absolute canonical URLs are omitted rather than fabricating a domain.',
      recommendedAction: 'Enter your production domain in Base URL to generate sitemap.xml and canonical <link> tags.',
    });
  }

  // External resource reporting
  if (assetDeps.externalUrls.length > 0) {
    diagnostics.push({
      code: 'ASSETS_EXTERNAL_DEPENDENCIES',
      severity: 'info',
      message: `Exported site references ${assetDeps.externalUrls.length} external URL(s) (remote images, videos, or map embeds). Those resources require network access when viewed.`,
    });
  }

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;
  const infoCount = diagnostics.filter((d) => d.severity === 'info').length;

  return {
    canExport: errorCount === 0,
    diagnostics,
    errorCount,
    warningCount,
    infoCount,
    summary: {
      pageCount: doc.pages.length,
      routeCount: doc.routes.length,
      blockCount: totalBlockCount,
      assetCount: packagedAssets ? packagedAssets.assets.length : assetDeps.localAssetIds.size,
      missingAssetCount: packagedAssets ? packagedAssets.missingAssetIds.length : 0,
      externalDependencyCount: assetDeps.externalUrls.length,
      backendFeatureCount: doc.backendDependentBlocks.length,
    },
  };
}
