/**
 * Live SDK smoke against a running MediBook API.
 * Not run in default CI — opt in with MEDIBOOK_SDK_INTEGRATION=1 and API on MEDIBOOK_API_BASE_URL (default http://127.0.0.1:3000).
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { MediBookClient } from '../../sdk/medibook.js';

const RUN = process.env.MEDIBOOK_SDK_INTEGRATION === '1';
const BASE = process.env.MEDIBOOK_API_BASE_URL || 'http://127.0.0.1:3000';

function uniqueSlotIso() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 14);
  d.setUTCHours(14, 0, 0, 0);
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

describe.skipIf(!RUN)('MediBookClient integration (live server)', () => {
  let client;

  beforeAll(() => {
    client = new MediBookClient('patient@example.com', 'password123', { baseUrl: BASE });
  });

  it('should authenticate and receive tokens', async () => {
    await client.authenticate();
    expect(client.accessToken).toBeTruthy();
    expect(client.refreshToken).toBeTruthy();
    expect(client.tokenExpiresAt).toBe(3600);
  });

  it('should book then cancel an appointment', async () => {
    await client.authenticate();
    const slot = uniqueSlotIso();
    const booked = await client.bookAppointment(
      'prov_test123',
      slot,
      'telehealth',
      'Integration SDK booking reason phrase ok',
    );
    expect(booked.id).toBeTruthy();
    expect(booked.status).toBe('confirmed');

    const cancelled = await client.cancelAppointment(booked.id, 'Integration test cleanup reason here');
    expect(cancelled.success).toBe(true);
  });
});
