import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { sendDueReminders, sendDueRenewalNotices } = vi.hoisted(() => ({
  sendDueReminders: vi.fn(),
  sendDueRenewalNotices: vi.fn(),
}));
vi.mock('@/lib/services/reminders', () => ({ sendDueReminders }));
vi.mock('@/lib/services/renewalNotices', () => ({ sendDueRenewalNotices }));

const { GET } = await import('@/app/api/cron/reminders/route');

const call = (secret = 'secret') =>
  GET(new Request('https://app.example', { headers: { authorization: `Bearer ${secret}` } }));

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('CRON_SECRET', 'secret');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  sendDueReminders.mockResolvedValue({ due: 1 });
  sendDueRenewalNotices.mockResolvedValue({ due: 2 });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('GET /api/cron/reminders', () => {
  it('runs both jobs', async () => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ reminders: { due: 1 }, renewalNotices: { due: 2 } });
  });

  it('reports a failed job without losing the other', async () => {
    sendDueReminders.mockRejectedValue(new Error('push down'));
    const response = await call();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ reminders: null, renewalNotices: { due: 2 } });
  });

  it('keeps the reminders result when the renewal job fails', async () => {
    sendDueRenewalNotices.mockRejectedValue(new Error('db down'));
    const response = await call();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ reminders: { due: 1 }, renewalNotices: null });
  });

  it('fails the run when a renewal notice could not be sent', async () => {
    sendDueRenewalNotices.mockResolvedValue({ due: 1, failed: 1 });
    expect((await call()).status).toBe(500);
  });

  it('refuses a wrong secret', async () => {
    expect((await call('nope')).status).toBe(401);
    expect(sendDueRenewalNotices).not.toHaveBeenCalled();
  });
});
