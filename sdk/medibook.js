/**
 * MediBook JavaScript SDK
 *
 * This SDK allows applications to interact with the MediBook API
 * for appointment management.
 *
 */

/**
 * Custom error class for MediBook SDK errors
 */
class MediBookError extends Error {
    constructor(message, statusCode, errorCode) {
        super(message);
        this.name = 'MediBookError';
        this.statusCode = statusCode;
        this.errorCode = errorCode;
    }
}

function assertTrimmedString(value, label) {
    if (typeof value !== 'string' || value.trim() === '') {
        throw new MediBookError(`${label} is required`, 400, 'VALIDATION_ERROR');
    }
}

function validateBookArgs(providerId, slotDatetime, type, reason) {
    assertTrimmedString(providerId, 'provider_id');
    assertTrimmedString(slotDatetime, 'slot_datetime');
    if (!['telehealth', 'in-person'].includes(type)) {
        throw new MediBookError('Type must be "telehealth" or "in-person"', 400, 'VALIDATION_ERROR');
    }
    if (typeof reason !== 'string' || reason.length < 10 || reason.length > 500) {
        throw new MediBookError('Reason must be between 10 and 500 characters', 400, 'VALIDATION_ERROR');
    }
    const parsed = new Date(slotDatetime);
    if (Number.isNaN(parsed.getTime())) {
        throw new MediBookError('Invalid slot_datetime', 400, 'VALIDATION_ERROR');
    }
}

function validateCancelArgs(appointmentId, reason) {
    assertTrimmedString(appointmentId, 'appointment_id');
    assertTrimmedString(reason, 'cancellation_reason');
}

class MediBookClient {
    constructor(email, password, options = {}) {
        this.email = email;
        this.password = password;
        this.baseUrl = options.baseUrl || 'http://localhost:3000';
        this.accessToken = null;
        this.refreshToken = null;
        this.tokenExpiresAt = null;
    }

    /**
     * Authenticate with the MediBook API using email/password
     */
    async authenticate() {
        assertTrimmedString(this.email, 'email');
        assertTrimmedString(this.password, 'password');

        const response = await fetch(`${this.baseUrl}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: this.email,
                password: this.password
            })
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new MediBookError(
                data.error || 'Authentication failed',
                response.status,
                data.code
            );
        }
        this.accessToken = data.access_token;
        this.refreshToken = data.refresh_token;
        this.tokenExpiresAt = data.expires_in;
    }

    /**
     * Book an appointment
     */
    async bookAppointment(providerId, slotDatetime, type, reason) {
        if (!this.accessToken) {
            throw new MediBookError('Not authenticated', 401, 'NOT_AUTHENTICATED');
        }
        validateBookArgs(providerId, slotDatetime, type, reason);

        const response = await fetch(`${this.baseUrl}/appointments`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${this.accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                provider_id: providerId,
                slot_datetime: slotDatetime,
                type: type,
                reason: reason
            })
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new MediBookError(
                data.error || 'Booking failed',
                response.status,
                data.code
            );
        }
        return data;
    }

    /**
     * Cancel an appointment
     */
    async cancelAppointment(appointmentId, reason) {
        if (!this.accessToken) {
            throw new MediBookError('Not authenticated', 401, 'NOT_AUTHENTICATED');
        }
        validateCancelArgs(appointmentId, reason);

        const response = await fetch(`${this.baseUrl}/appointments/${appointmentId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${this.accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ cancellation_reason: reason })
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            throw new MediBookError(
                data.error || 'Cancellation failed',
                response.status,
                data.code
            );
        }

        return { success: true, message: 'Appointment cancelled', ...data };
    }

    /**
     * Get appointment details
     */
    async getAppointment(appointmentId) {
        const response = await fetch(
            `${this.baseUrl}/appointments/${appointmentId}`,
            {
                headers: { 'Authorization': `Bearer ${this.accessToken}` }
            }
        );
        return response.json();
    }

    /**
     * List appointments
     */
    async listAppointments(filters = {}) {
        const params = new URLSearchParams(filters);
        const response = await fetch(
            `${this.baseUrl}/appointments?${params.toString()}`,
            {
                headers: { 'Authorization': `Bearer ${this.accessToken}` }
            }
        );
        return response.json();
    }

    /**
     * Reschedule an appointment
     */
    async rescheduleAppointment(appointmentId, newSlotDatetime) {
        const response = await fetch(
            `${this.baseUrl}/appointments/${appointmentId}`,
            {
                method: 'PATCH',
                headers: {
                    'Authorization': `Bearer ${this.accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ slot_datetime: newSlotDatetime })
            }
        );
        return response.json();
    }
}

export { MediBookClient, MediBookError };
export default MediBookClient;
