import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MediBookClient } from '../../sdk/medibook.js';

function mockJsonResponse(ok, status, body) {
  return {
    ok,
    status,
    json: async () => body,
  };
}

describe('MediBookClient SDK client-side validation', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
  });

  describe('@bonus', () => {
    describe('@negative', () => {
    it('should reject authenticate when email is blank without calling fetch', async () => {
      const client = new MediBookClient('  ', 'password123', { baseUrl: 'http://example.test' });
      await expect(client.authenticate()).rejects.toMatchObject({
        name: 'MediBookError',
        errorCode: 'VALIDATION_ERROR',
      });
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it('should reject bookAppointment when type is invalid before calling fetch', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(true, 200, {
          access_token: 'jwt-v',
          refresh_token: 'r',
          expires_in: 3600,
        }),
      );
      const client = new MediBookClient('patient@example.com', 'password123', { baseUrl: 'http://example.test' });
      await client.authenticate();

      await expect(
        client.bookAppointment('prov_test123', '2026-12-01T15:00:00Z', 'walk-in', 'Reason text ok here'),
      ).rejects.toMatchObject({ name: 'MediBookError', errorCode: 'VALIDATION_ERROR' });
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });

    it('should reject bookAppointment when reason is too short', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(true, 200, {
          access_token: 'jwt-v3',
          refresh_token: 'r',
          expires_in: 3600,
        }),
      );
      const client = new MediBookClient('patient@example.com', 'password123', { baseUrl: 'http://example.test' });
      await client.authenticate();

      await expect(
        client.bookAppointment('prov_test123', '2026-12-01T15:00:00Z', 'telehealth', 'short'),
      ).rejects.toMatchObject({
        name: 'MediBookError',
        errorCode: 'VALIDATION_ERROR',
        message: 'Reason must be between 10 and 500 characters',
      });
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });

    it('should reject cancelAppointment when cancellation reason is blank', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(true, 200, {
          access_token: 'jwt-v4',
          refresh_token: 'r',
          expires_in: 3600,
        }),
      );
      const client = new MediBookClient('patient@example.com', 'password123', { baseUrl: 'http://example.test' });
      await client.authenticate();

      await expect(client.cancelAppointment('apt_1', '   ')).rejects.toMatchObject({
        name: 'MediBookError',
        errorCode: 'VALIDATION_ERROR',
      });
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });
    });

    describe('@edge', () => {
    it('should reject bookAppointment when slot datetime is not parseable', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(true, 200, {
          access_token: 'jwt-v2',
          refresh_token: 'r',
          expires_in: 3600,
        }),
      );
      const client = new MediBookClient('patient@example.com', 'password123', { baseUrl: 'http://example.test' });
      await client.authenticate();

      await expect(
        client.bookAppointment('prov_test123', 'not-a-date', 'telehealth', 'Reason text ok here'),
      ).rejects.toMatchObject({ name: 'MediBookError', errorCode: 'VALIDATION_ERROR' });
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });
    });
  });
});
