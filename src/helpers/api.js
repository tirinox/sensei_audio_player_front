// The API is served from the same origin (Vite proxies /api in dev), so the session cookie goes with every request
export class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function cookie(name) {
    return document.cookie.split('; ').find(c => c.startsWith(name + '='))?.slice(name.length + 1);
}

export async function api(path, {method = 'GET', body} = {}) {
    const headers = body === undefined ? {} : {'Content-Type': 'application/json'};
    if (method !== 'GET') {
        headers['X-CSRFToken'] = cookie('csrftoken') || '';  // Django sets it on /login and /me
    }
    const response = await fetch(`/api${path}`, {
        method,
        headers,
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
