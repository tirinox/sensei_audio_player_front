// The API is served from the same origin (Vite proxies /api in dev), so the session cookie goes with every request
export class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

export async function api(path, {method = 'GET', body} = {}) {
    const response = await fetch(`/api${path}`, {
        method,
        headers: body === undefined ? {} : {'Content-Type': 'application/json'},
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
        throw new ApiError(response.status, `${method} ${path}: ${response.status}`);
    }
    return response.json();
}

export function normalizeCode(code = '') {
    return code.trim().toUpperCase();
}
