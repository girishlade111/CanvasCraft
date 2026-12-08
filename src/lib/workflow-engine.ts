import type { SiteProject, WorkflowLog, WorkflowRule } from './editor-types';
import { uid } from './editor-data';
import { storage } from './storage/idb';
import { sanitizeWebhookUrl } from './sanitize';
import { shouldExecuteExternalWebhook, shouldPersistBusinessRecord } from './preview-policy';

export interface WorkflowRunOptions {
  sandbox?: boolean;
}

export async function runWorkflowsForTrigger(
  project: SiteProject,
  trigger: WorkflowRule['trigger'],
  payload: Record<string, any>,
  options: WorkflowRunOptions = {}
): Promise<WorkflowLog[]> {
  const ctx = { mode: 'site' as const, sandbox: Boolean(options.sandbox) };
  if (!shouldPersistBusinessRecord(ctx) && !shouldExecuteExternalWebhook(ctx)) {
    return [];
  }

  const matching = project.workflows.filter((w) => w.enabled && w.trigger === trigger);
  const logs: WorkflowLog[] = [];

  for (const rule of matching) {
    if (rule.conditionField && rule.conditionValue) {
      const actual = String(payload[rule.conditionField] ?? '').toLowerCase();
      if (!actual.includes(rule.conditionValue.toLowerCase())) {
        continue;
      }
    }

    let status: 'success' | 'failed' = 'success';
    let detail = '';

    try {
      if (rule.actionType === 'add_subscriber') {
        const email = String(payload.email || payload.customerEmail || '').trim();
        if (email) {
          const writeRes = await storage.saveSubscriber({
            id: uid('sub'),
            siteId: project.id,
            email,
            name: String(payload.name || payload.customerName || ''),
            source: `workflow:${rule.name}`,
            createdAt: Date.now(),
          });
          if (!writeRes.ok) {
            status = 'failed';
            detail = writeRes.error || 'Could not persist subscriber.';
          } else {
            detail = `Subscribed ${email} to ${rule.actionTarget}`;
          }
        } else {
          detail = 'Skipped: no email field in payload';
        }
      } else if (rule.actionType === 'whatsapp_alert') {
        const text = (rule.payloadTemplate || 'Event {{trigger}} triggered')
          .replace(/\{\{(\w+)\}\}/g, (_, k) => String(payload[k] ?? trigger));
        detail = `Simulated WhatsApp alert for ${rule.actionTarget}: "${text}" (backend required for delivery)`;
      } else if (rule.actionType === 'google_sheet') {
        detail = `Simulated Sheet row for "${rule.actionTarget}": ${JSON.stringify(payload).slice(0, 120)} (backend required)`;
      } else if (rule.actionType === 'email_alert') {
        detail = `Simulated email alert to ${rule.actionTarget} for ${trigger} (backend required for delivery)`;
      } else if (rule.actionType === 'webhook') {
        const safeUrl = sanitizeWebhookUrl(rule.actionTarget);
        if (safeUrl) {
          try {
            const res = await fetch(safeUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ siteId: project.id, trigger, payload }),
            });
            detail = `POST ${safeUrl} -> HTTP ${res.status}`;
            if (!res.ok) status = 'failed';
          } catch {
            status = 'failed';
            detail = `Webhook request failed (CORS/offline): ${safeUrl}`;
          }
        } else {
          status = 'failed';
          detail = `Blocked invalid or unsafe webhook URL: "${rule.actionTarget}"`;
        }
      }
    } catch (err) {
      status = 'failed';
      detail = err instanceof Error ? err.message : 'Workflow execution error';
    }

    const log: WorkflowLog = {
      id: uid('wlog'),
      siteId: project.id,
      ruleId: rule.id,
      ruleName: rule.name,
      trigger,
      actionType: rule.actionType,
      status,
      detail,
      createdAt: Date.now(),
    };
    const logRes = await storage.saveWorkflowLog(log);
    if (!logRes.ok) {
      log.status = 'failed';
      log.detail = `${log.detail} (log storage failed: ${logRes.error || 'unknown'})`;
    }
    logs.push(log);
  }

  return logs;
}
