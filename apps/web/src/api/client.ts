// Empty means same origin, which is what the dev proxy and the deployment
// both provide. The URL is never hard-coded in a component.
const BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/**
 * Fetches JSON from the API. The caller gets `unknown`: every response is
 * checked by the function that asked for it, so a changed API shows up as an
 * error state rather than as undefined halfway down a render.
 */
export async function getJson(path: string, signal?: AbortSignal): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      headers: { accept: 'application/json' },
      ...(signal ? { signal } : {}),
    });
  } catch (cause) {
    // Offline, DNS failure, connection refused: no status to report.
    throw new ApiError(cause instanceof Error ? cause.message : 'Network request failed', 0);
  }

  if (!response.ok) {
    throw new ApiError(`${path} returned ${String(response.status)}`, response.status);
  }

  try {
    return await response.json();
  } catch {
    throw new ApiError(`${path} did not return JSON`, response.status);
  }
}
