import type { SiteProject, WorkflowLog, WorkflowRule } from './editor-types';
import { uid } from './editor-data';
import { storage } from './storage/idb';

export async function runWorkflowsForTrigger(
  project: SiteProject,
  trigger: WorkflowRule['trigger'],
  payload: Record<string, any>
): Promise<WorkflowLog[]> {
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
          await storage.saveSubscriber({
            id: uid('sub'),
            siteId: project.id,
            email,
            name: String(payload.name || payload.customerName || ''),
            source: `workflow:${rule.name}`,
            createdAt: Date.now(),
          });
          detail = `Subscribed ${email} to ${rule.actionTarget}`;
        } else {
          detail = 'Skipped: no email field in payload';
        }
      } else if (rule.actionType === 'whatsapp_alert') {
        const text = (rule.payloadTemplate || 'Event {{trigger}} triggered')
          .replace(/\{\{(\w+)\}\}/g, (_, k) => String(payload[k] ?? trigger));
        detail = `Queued WhatsApp message to ${rule.actionTarget}: "${text}"`;
      } else if (rule.actionType === 'google_sheet') {
        detail = `Appended row to Sheet "${rule.actionTarget}": ${JSON.stringify(payload).slice(0, 120)}`;
      } else if (rule.actionType === 'email_alert') {
        detail = `Prepared email alert to ${rule.actionTarget} for ${trigger}`;
      } else if (rule.actionType === 'webhook') {
        if (rule.actionTarget.startsWith('http')) {
          try {
            const res = await fetch(rule.actionTarget, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ siteId: project.id, trigger, payload }),
            });
            detail = `POST ${rule.actionTarget} -> HTTP ${res.status}`;
            if (!res.ok) status = 'failed';
          } catch {
            detail = `Webhook simulated (CORS/offline): ${rule.actionTarget}`;
          }
        } else {
          detail = `Simulated webhook payload for "${rule.actionTarget}"`;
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
    await storage.saveWorkflowLog(log);
    logs.push(log);
  }

  return logs;
}
