/**
 * Side-effect policy helper for Editor vs Preview Sandbox vs Staging vs Live Site.
 * Ensures preview mode (`sandbox: true`) never persists business records,
 * analytics, member mutations, or triggers external webhooks.
 */

export type RenderRuntimeMode = 'editor' | 'site';

export interface PreviewPolicyContext {
  mode: RenderRuntimeMode;
  sandbox?: boolean;
}

export function isPreviewSandbox(ctx: PreviewPolicyContext): boolean {
  return ctx.mode === 'editor' || Boolean(ctx.sandbox);
}

export function shouldPersistBusinessRecord(ctx: PreviewPolicyContext): boolean {
  return !isPreviewSandbox(ctx);
}

export function shouldExecuteExternalWebhook(ctx: PreviewPolicyContext): boolean {
  return !isPreviewSandbox(ctx);
}
