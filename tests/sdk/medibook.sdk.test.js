import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { MediBookClient, MediBookError } from '../../sdk/medibook.js';

function mockJsonResponse(ok, status, body) {
  return {
    ok,
    status,
    json: async () => body,
  };
}

describe('MediBookClient SDK', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
  });

  describe('@positive', () => {
    it('[Task3.1] should resolve with token when authenticate with valid credentials', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(true, 200, {
          access_token: 'access-token-abc',
          refresh_token: 'refresh-token-xyz',
          expires_in: 3600,
        }),
      );

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });
      await client.authenticate();

      expect(client.accessToken).toBe('access-token-abc');
      expect(client.refreshToken).toBe('refresh-token-xyz');
      expect(client.tokenExpiresAt).toBe(3600);
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      const [url, init] = globalThis.fetch.mock.calls[0];
      expect(url).toBe('http://example.test/auth/login');
      expect(init.method).toBe('POST');
      expect(init.headers['Content-Type']).toBe('application/json');
      expect(JSON.parse(init.body)).toEqual({
        email: 'patient@example.com',
        password: 'password123',
      });
    });

    it('[Task3.3] should resolve with booking object when bookAppointment after auth', async () => {
      globalThis.fetch
        .mockResolvedValueOnce(
          mockJsonResponse(true, 200, {
            access_token: 'jwt-123',
            refresh_token: 'r',
            expires_in: 3600,
          }),
        )
        .mockResolvedValueOnce(
          mockJsonResponse(true, 201, {
            id: 'apt_1',
            status: 'confirmed',
            provider_id: 'prov_test123',
          }),
        );

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });
      await client.authenticate();
      const booking = await client.bookAppointment(
        'prov_test123',
        '2026-12-01T15:00:00Z',
        'telehealth',
        'Annual checkup visit today',
      );

      expect(booking.id).toBe('apt_1');
      expect(booking.status).toBe('confirmed');

      const bookCall = globalThis.fetch.mock.calls[1];
      expect(bookCall[0]).toBe('http://example.test/appointments');
      expect(bookCall[1].headers.Authorization).toBe('Bearer jwt-123');
    });

    it('[Task3.5] should resolve on success when cancelAppointment', async () => {
      globalThis.fetch
        .mockResolvedValueOnce(
          mockJsonResponse(true, 200, {
            access_token: 'jwt-999',
            refresh_token: 'r',
            expires_in: 3600,
          }),
        )
        .mockResolvedValueOnce(
          mockJsonResponse(true, 200, {
            id: 'apt_9',
            status: 'cancelled',
            cancelled_at: '2026-01-01T00:00:00Z',
            cancellation_reason: 'No longer needed',
          }),
        );

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });
      await client.authenticate();
      const result = await client.cancelAppointment('apt_9', 'No longer needed');

      expect(result.success).toBe(true);
      expect(result.message).toBe('Appointment cancelled');
      expect(globalThis.fetch.mock.calls[1][0]).toBe('http://example.test/appointments/apt_9');
      const delInit = globalThis.fetch.mock.calls[1][1];
      expect(delInit.method).toBe('DELETE');
      expect(delInit.headers.Authorization).toBe('Bearer jwt-999');
      expect(JSON.parse(delInit.body)).toEqual({ cancellation_reason: 'No longer needed' });
    });
  });

  describe('@negative', () => {
    it('[Task3.2] should reject with error when authenticate with invalid credentials', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(false, 401, {
          error: 'Invalid email or password',
          code: 'INVALID_CREDENTIALS',
        }),
      );

      const client = new MediBookClient('patient@example.com', 'wrong', {
        baseUrl: 'http://example.test',
      });

      await expect(client.authenticate()).rejects.toMatchObject({
        name: 'MediBookError',
        message: 'Invalid email or password',
        statusCode: 401,
        errorCode: 'INVALID_CREDENTIALS',
      });
      expect(globalThis.fetch.mock.calls[0][0]).toBe('http://example.test/auth/login');
    });

    it('[Task3.4] should reject when bookAppointment without calling authenticate first', async () => {
      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });

      await expect(
        client.bookAppointment('prov_test123', '2026-12-01T15:00:00Z', 'telehealth', 'Reason text ok'),
      ).rejects.toMatchObject({
        name: 'MediBookError',
        statusCode: 401,
        errorCode: 'NOT_AUTHENTICATED',
        message: 'Not authenticated',
      });

      expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it('should reject when cancelAppointment without calling authenticate first', async () => {
      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });

      await expect(client.cancelAppointment('apt_1', 'No longer needed here')).rejects.toMatchObject({
        name: 'MediBookError',
        statusCode: 401,
        errorCode: 'NOT_AUTHENTICATED',
      });
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it('should throw auth error when token expired mid-session during bookAppointment', async () => {
      globalThis.fetch
        .mockResolvedValueOnce(
          mockJsonResponse(true, 200, {
            access_token: 'jwt-exp',
            refresh_token: 'r',
            expires_in: 3600,
          }),
        )
        .mockResolvedValueOnce(
          mockJsonResponse(false, 401, { error: 'Invalid or expired token' }),
        );

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });
      await client.authenticate();

      await expect(
        client.bookAppointment('prov_test123', '2026-12-01T15:00:00Z', 'telehealth', 'Reason text ok'),
      ).rejects.toMatchObject({
        name: 'MediBookError',
        statusCode: 401,
        message: 'Invalid or expired token',
      });
    });

    it('should reject with client validation when bookAppointment has empty provider id', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(true, 200, {
          access_token: 'jwt-val',
          refresh_token: 'r',
          expires_in: 3600,
        }),
      );

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });
      await client.authenticate();

      await expect(client.bookAppointment('   ', '2026-12-01T15:00:00Z', 'telehealth', 'Reason text ok')).rejects.toMatchObject({
        name: 'MediBookError',
        statusCode: 400,
        errorCode: 'VALIDATION_ERROR',
      });
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });

    it('should reject with 404 error when cancelAppointment with non-existent ID', async () => {
      globalThis.fetch
        .mockResolvedValueOnce(
          mockJsonResponse(true, 200, {
            access_token: 'jwt-del',
            refresh_token: 'r',
            expires_in: 3600,
          }),
        )
        .mockResolvedValueOnce(
          mockJsonResponse(false, 404, { error: 'Appointment not found' }),
        );

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });
      await client.authenticate();

      await expect(client.cancelAppointment('apt_missing', 'reason')).rejects.toMatchObject({
        name: 'MediBookError',
        statusCode: 404,
        message: 'Appointment not found',
      });
    });

    it('should surface API slot-unavailable message when bookAppointment returns 409', async () => {
      globalThis.fetch
        .mockResolvedValueOnce(
          mockJsonResponse(true, 200, {
            access_token: 'jwt-409',
            refresh_token: 'r',
            expires_in: 3600,
          }),
        )
        .mockResolvedValueOnce(
          mockJsonResponse(false, 409, { error: 'This time slot is no longer available' }),
        );

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });
      await client.authenticate();

      await expect(
        client.bookAppointment('prov_test123', '2026-12-01T15:00:00Z', 'telehealth', 'Reason text ok here'),
      ).rejects.toMatchObject({
        name: 'MediBookError',
        statusCode: 409,
        message: 'This time slot is no longer available',
      });
    });

    it('should surface server error messages instead of swallowing them', async () => {
      globalThis.fetch.mockResolvedValueOnce(
        mockJsonResponse(false, 401, { error: 'Invalid email or password' }),
      );

      const client = new MediBookClient('x@y.com', 'bad', { baseUrl: 'http://example.test' });
      try {
        await client.authenticate();
        expect.fail('authenticate should throw');
      } catch (err) {
        expect(err).toBeInstanceOf(MediBookError);
        expect(err.message).toBe('Invalid email or password');
      }
    });
  });

  describe('@edge', () => {
    it('should use fallback message when authenticate fails with non-JSON body', async () => {
      globalThis.fetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => {
          throw new SyntaxError('Unexpected token');
        },
      });

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });

      await expect(client.authenticate()).rejects.toMatchObject({
        name: 'MediBookError',
        message: 'Authentication failed',
        statusCode: 500,
      });
    });

    it('should use fallback message when authenticate fails with empty error payload', async () => {
      globalThis.fetch.mockResolvedValueOnce(mockJsonResponse(false, 403, {}));

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });

      await expect(client.authenticate()).rejects.toMatchObject({
        name: 'MediBookError',
        message: 'Authentication failed',
        statusCode: 403,
      });
    });

    it('should use fallback message when bookAppointment fails with unreadable JSON', async () => {
      globalThis.fetch
        .mockResolvedValueOnce(
          mockJsonResponse(true, 200, {
            access_token: 'jwt-badjson',
            refresh_token: 'r',
            expires_in: 3600,
          }),
        )
        .mockResolvedValueOnce({
          ok: false,
          status: 502,
          json: async () => {
            throw new Error('parse error');
          },
        });

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });
      await client.authenticate();

      await expect(
        client.bookAppointment('prov_test123', '2026-12-01T15:00:00Z', 'telehealth', 'Reason text ok here'),
      ).rejects.toMatchObject({
        name: 'MediBookError',
        message: 'Booking failed',
        statusCode: 502,
      });
    });
  });

  describe('@bonus', () => {
    it('should reject with network error when authenticate network fails', async () => {
      globalThis.fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });

      await expect(client.authenticate()).rejects.toBeInstanceOf(TypeError);
    });

    it('should reject when bookAppointment network fails', async () => {
      globalThis.fetch
        .mockResolvedValueOnce(
          mockJsonResponse(true, 200, {
            access_token: 'jwt-net',
            refresh_token: 'r',
            expires_in: 3600,
          }),
        )
        .mockRejectedValueOnce(new Error('network down'));

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });
      await client.authenticate();

      await expect(
        client.bookAppointment('prov_test123', '2026-12-01T15:00:00Z', 'telehealth', 'Reason text ok'),
      ).rejects.toThrow(/network down/);
    });

    it('should reject when cancelAppointment network fails', async () => {
      globalThis.fetch
        .mockResolvedValueOnce(
          mockJsonResponse(true, 200, {
            access_token: 'jwt-can',
            refresh_token: 'r',
            expires_in: 3600,
          }),
        )
        .mockRejectedValueOnce(new TypeError('Failed to fetch'));

      const client = new MediBookClient('patient@example.com', 'password123', {
        baseUrl: 'http://example.test',
      });
      await client.authenticate();

      await expect(client.cancelAppointment('apt_1', 'Reason long enough')).rejects.toBeInstanceOf(TypeError);
    });
  });
});
