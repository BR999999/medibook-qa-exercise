import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MediBookClient, MediBookError } from '../../sdk/medibook.js';

function mockJsonResponse(ok, status, body) {
  return {
    ok,
    status,
    json: async () => body,
  };
}

describe('MediBookClient SDK extended API helpers', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
  });

  describe('@positive', () => {
    it('should GET appointment by id with bearer token', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(true, 200, {
          id: 'apt_x',
          status: 'confirmed',
          datetime: '2026-06-01T10:00:00Z',
        }),
      );

      const client = new MediBookClient('a@b.com', 'pw', { baseUrl: 'http://example.test' });
      client.accessToken = 'prefilled-jwt';

      const body = await client.getAppointment('apt_x');
      expect(body.id).toBe('apt_x');
      expect(globalThis.fetch.mock.calls[0][0]).toBe('http://example.test/appointments/apt_x');
      expect(globalThis.fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer prefilled-jwt');
    });

    it('should list appointments with query string filters', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(true, 200, {
          appointments: [{ id: '1' }],
          total: 1,
          limit: 10,
          offset: 0,
        }),
      );

      const client = new MediBookClient('a@b.com', 'pw', { baseUrl: 'http://example.test' });
      client.accessToken = 'jwt-list';

      const body = await client.listAppointments({ status: 'confirmed', limit: '10' });
      expect(body.total).toBe(1);
      const url = globalThis.fetch.mock.calls[0][0];
      expect(String(url)).toContain('status=confirmed');
      expect(String(url)).toContain('limit=10');
    });

    it('should PATCH reschedule and return JSON body', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(true, 200, {
          id: 'apt_r',
          datetime: '2026-07-01T14:00:00Z',
          updated_at: '2026-01-02T00:00:00Z',
        }),
      );

      const client = new MediBookClient('a@b.com', 'pw', { baseUrl: 'http://example.test' });
      client.accessToken = 'jwt-patch';

      const body = await client.rescheduleAppointment('apt_r', '2026-07-01T14:00:00Z');
      expect(body.datetime).toBe('2026-07-01T14:00:00Z');
      const [, init] = globalThis.fetch.mock.calls[0];
      expect(init.method).toBe('PATCH');
      expect(JSON.parse(init.body)).toEqual({ slot_datetime: '2026-07-01T14:00:00Z' });
    });
  });

  describe('@negative', () => {
    it('should use default http://localhost:3000 when baseUrl omitted', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(true, 200, {
          access_token: 't',
          refresh_token: 'r',
          expires_in: 3600,
        }),
      );

      const client = new MediBookClient('patient@example.com', 'password123');
      await client.authenticate();

      expect(globalThis.fetch.mock.calls[0][0]).toBe('http://localhost:3000/auth/login');
    });

    it('should return error JSON from reschedule when API returns 409 (SDK does not throw)', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(false, 409, { error: 'This time slot is no longer available', code: 'SLOT_TAKEN' }),
      );

      const client = new MediBookClient('a@b.com', 'pw', { baseUrl: 'http://example.test' });
      client.accessToken = 'jwt';

      const body = await client.rescheduleAppointment('apt_1', '2026-08-01T11:00:00Z');
      expect(body.error).toBe('This time slot is no longer available');
      expect(body.code).toBe('SLOT_TAKEN');
    });
  });

  describe('@edge', () => {
    it('should not throw on getAppointment when HTTP error (SDK returns parsed JSON)', async () => {
      globalThis.fetch.mockResolvedValueOnce(mockJsonResponse(false, 404, { error: 'Appointment not found' }));

      const client = new MediBookClient('a@b.com', 'pw', { baseUrl: 'http://example.test' });
      client.accessToken = 'jwt';

      const body = await client.getAppointment('missing');
      expect(body.error).toBe('Appointment not found');
    });
  });

  describe('@bonus', () => {
    it('should expose MediBookError as Error subclass', () => {
      const err = new MediBookError('x', 400, 'CODE');
      expect(err).toBeInstanceOf(Error);
      expect(err).toBeInstanceOf(MediBookError);
      expect(err.name).toBe('MediBookError');
    });
  });
});
