import {
  parseCategoryCountsResponse,
  parseMealsResponse,
  type SourceMeal,
} from './source-shape.ts';

// A constant, never taken from a request, so the import cannot be pointed at
// another host (SEC-17).
export const SOURCE_ORIGIN = 'https://sls.swo.bayern';
const APP_USER_AGENT = 'coburg-campus-companion/0.1.0';
// Exported so a test pins the values SEC-19 requires, rather than only the
// behaviour of an overridden one.
export const DEFAULT_TIMEOUT_MS = 10_000;
export const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

export const SOURCE_CATEGORIES = [
  'main',
  'vegan',
  'night',
  'side',
  'dessert',
  'salad',
  'pasta_counter',
  'food_truck',
] as const;

export type SourceCategory = (typeof SOURCE_CATEGORIES)[number];

export type SourceClient = {
  fetchCategoryCounts: (date: string, locationName: string) => Promise<Map<string, number>>;
  fetchMeals: (
    date: string,
    locationName: string,
    category: SourceCategory,
  ) => Promise<SourceMeal[]>;
};

export type SourceClientOptions = {
  /** Sent in the User-Agent so the operator can get in touch (FR-35). */
  contactEmail: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
};

/** Reads the body with a hard byte ceiling, so an endless response cannot fill memory. */
async function readCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    throw new Error('upstream response had no body');
  }

  // Annotated because Response.body is typed as a stream of `any` here, which
  // would spread an untyped value through the loop below.
  const reader: ReadableStreamDefaultReader<Uint8Array> = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = '';

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;

      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error(`upstream response exceeded ${String(maxBytes)} bytes`);
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }

  return text + decoder.decode();
}

export function createSourceClient(options: SourceClientOptions): SourceClient {
  if (options.contactEmail.trim() === '') {
    throw new Error('contactEmail is required: the import must identify itself (FR-35)');
  }

  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const userAgent = `${APP_USER_AGENT} (+mailto:${options.contactEmail})`;

  async function postJson(path: string, body: unknown): Promise<unknown> {
    const response = await fetcher(`${SOURCE_ORIGIN}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json',
        'user-agent': userAgent,
      },
      body: JSON.stringify(body),
      // A redirect is never followed: it is the one way a pinned host could
      // still end up sending us somewhere else (SEC-17).
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`${path} returned HTTP ${String(response.status)}`);
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      throw new Error(`${path} returned content-type "${contentType}", expected JSON`);
    }

    return JSON.parse(await readCapped(response, MAX_RESPONSE_BYTES)) as unknown;
  }

  return {
    async fetchCategoryCounts(date, locationName) {
      return parseCategoryCountsResponse(
        await postJson('/api/categorie', {
          location_name: locationName,
          date,
          categories: SOURCE_CATEGORIES.map((category) => [category]),
        }),
      );
    },

    async fetchMeals(date, locationName, category) {
      return parseMealsResponse(
        await postJson('/api/meals', {
          date,
          location_name: locationName,
          categories: [category],
        }),
      );
    },
  };
}
