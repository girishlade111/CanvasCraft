import 'server-only';
import { z } from 'zod';
import { starterProject } from '@/lib/editor-data';
import { normalizeProject, validateProject } from '@/lib/project-schema';
import type { SiteProject } from '@/lib/editor-types';
import { ApiError } from '../errors/api-errors';

export const SAFE_ID_RE = /^[A-Za-z0-9_-]{3,128}$/;

export const SafeIdSchema = z.string().regex(SAFE_ID_RE, 'Invalid resource identifier.');

export const AccountUpdateSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80).optional(),
    preferences: z
      .object({
        defaultExportTarget: z.enum(['staticHtml', 'nextJs']).optional(),
        compactDashboard: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const ProjectCreateSchema = z
  .object({
    id: SafeIdSchema.optional(),
    operationId: SafeIdSchema,
    name: z.string().trim().min(1).max(120),
    description: z.string().max(500).optional(),
    category: z.string().max(60).optional(),
    folderId: SafeIdSchema.nullable().optional(),
    document: z.unknown(),
  })
  .strict();

export const ProjectMetadataUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(500).optional(),
    category: z.string().max(60).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    folderId: SafeIdSchema.nullable().optional(),
    favorite: z.boolean().optional(),
  })
  .strict();

export const ProjectSaveRevisionSchema = z
  .object({
    baseRevision: z.number().int().min(0),
    operationId: SafeIdSchema,
    document: z.unknown(),
    forceOverwrite: z.boolean().optional(),
  })
  .strict();

export const ProjectLifecycleActionSchema = z
  .object({
    operationId: SafeIdSchema.optional(),
    confirmationText: z.string().max(150).optional(),
  })
  .strict();

export const ProjectDuplicateSchema = z
  .object({
    operationId: SafeIdSchema,
    name: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const FolderCreateSchema = z
  .object({
    id: SafeIdSchema.optional(),
    name: z.string().trim().min(1).max(80),
    parentId: SafeIdSchema.nullable().optional(),
  })
  .strict();

export const FolderUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    parentId: SafeIdSchema.nullable().optional(),
  })
  .strict();

export const AssetReserveSchema = z
  .object({
    operationId: SafeIdSchema,
    assetId: SafeIdSchema.optional(),
    projectId: SafeIdSchema,
    name: z.string().trim().min(1).max(160),
    mimeType: z.string().trim().min(3).max(120),
    expectedSizeBytes: z.number().int().positive().max(25 * 1024 * 1024),
    width: z.number().int().min(0).max(16384).default(0),
    height: z.number().int().min(0).max(16384).default(0),
    fontFamily: z.string().max(120).optional(),
    altText: z.string().max(300).optional(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/i, 'Invalid SHA-256 hex digest.').optional(),
  })
  .strict();

export const AssetMetadataUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    altText: z.string().max(300).optional(),
    caption: z.string().max(400).optional(),
    projectIdToLink: SafeIdSchema.optional(),
  })
  .strict();

export const VersionCreateSchema = z
  .object({
    operationId: SafeIdSchema,
    label: z.string().trim().min(1).max(120),
    description: z.string().max(400).optional(),
    snapshotType: z.enum(['manual', 'auto_pre_restore', 'auto_pre_import', 'auto_pre_bulk', 'publish']).default('manual'),
  })
  .strict();

export const VersionRestoreSchema = z
  .object({
    operationId: SafeIdSchema,
    mode: z.enum(['replace_current', 'as_new_project']).default('replace_current'),
    newProjectName: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

/**
 * Validates and sanitizes an incoming SiteProject document against CanvasCraft's
 * canonical Zod + structural schema before cloud persistence.
 * Strips private local-only operational artifacts (member passwords, gateway keys,
 * workflow tokens, form submissions, orders) so they are never persisted as cloud design data.
 */
export function validateAndSanitizeCloudDocument(
  rawDocument: unknown,
  fallbackProjectId: string
): { project: SiteProject; excludedCategories: string[]; serializedJson: string; sizeBytes: number } {
  const val = validateProject(rawDocument);
  if (val.fatal) {
    throw new ApiError(
      'INVALID_REQUEST',
      `Invalid website document: ${val.issues[0]?.message || 'schema validation failed.'}`
    );
  }

  const normalized = normalizeProject(rawDocument, starterProject('Cloud Project', fallbackProjectId));
  if (normalized.fatal) {
    throw new ApiError('INVALID_REQUEST', normalized.issues[0]?.message || 'Document normalization failed.');
  }

  const doc = structuredClone(normalized.project);
  doc.id = fallbackProjectId;

  const excludedCategories: string[] = [];
  if (doc.payments?.razorpay?.keyId || doc.payments?.stripe?.publishableKey || doc.payments?.paypal?.clientId) {
    excludedCategories.push('payment_gateway_credentials');
    doc.payments = {
      razorpay: { enabled: false, keyId: '', mode: 'test' },
      stripe: { enabled: false, publishableKey: '', mode: 'test' },
      paypal: { enabled: false, clientId: '', mode: 'sandbox' },
      taxPercent: doc.payments?.taxPercent ?? 0,
      shippingFlat: doc.payments?.shippingFlat ?? 0,
      currency: doc.payments?.currency ?? '$',
    };
  }
  if (doc.workflows && doc.workflows.length > 0) {
    excludedCategories.push('workflow_tokens');
    doc.workflows = [];
  }
  if (doc.deletedPages && doc.deletedPages.length > 0) {
    excludedCategories.push('local_deleted_page_cache');
    doc.deletedPages = [];
  }

  const serializedJson = JSON.stringify(doc);
  const sizeBytes = new TextEncoder().encode(serializedJson).byteLength;

  return {
    project: doc,
    excludedCategories,
    serializedJson,
    sizeBytes,
  };
}
