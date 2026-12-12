import { createSourceClient, type SourceClient } from '../../src/import/source-client.ts';

// Fixtures built from the response recorded in docs/API_SPECIFICATION.md,
// captured 09.12.2026. No test ever calls the real service: a live fetch
// happens only through `npm run import`.

/** The dish recorded in the spec, with the unused image block left out. */
export const recordedMeal = {
  prod: '10.12.2026',
  rezeptur: 5871,
  rezeptur_id: 5871,
  location_id: 320,
  location_name: 'Coburg Mensa',
  id: '4',
  title: 'Sale: Mac and cheese',
  title_eng: 'Mac and cheese',
  student: 2.35,
  bedienstete: 3.05,
  gaeste: 4.25,
  sonder: 2.65,
  allergens: '1,2,3,14,16,c,f,g,i,j,a1,a3',
  essenssymbole: '65',
  klimateller: false,
  kraeuterkueche: 0,
  co2: 914,
  calorific_kj: 3856,
  calorific: 921,
  fat: 38,
  saturated_fatty_acids: 20.2,
  carbohydrates: 109.4,
  sugar: 8.5,
  fiber: 4.9,
  protein: 32.4,
  salt: 4,
  filename: '5871.jpg',
  image_modified: 612095122406691,
};

/** Salad prices observed 09.12.2026: sonder equals student, unlike main dishes. */
export const saladMeal = {
  ...recordedMeal,
  rezeptur_id: 7001,
  id: '0',
  title: 'Snack: Karottensalat',
  title_eng: 'Carrot salad',
  student: 0.85,
  bedienstete: 0.95,
  gaeste: 1.15,
  sonder: 0.85,
  allergens: 'j',
  essenssymbole: '54',
};

/** A dish the source sends with no codes at all: unknown, never safe (FR-15). */
export const mealWithoutCodes = {
  ...recordedMeal,
  rezeptur_id: 7002,
  title: 'Tagesgericht ohne Angaben',
  title_eng: null,
  allergens: '',
  essenssymbole: '',
};

/** A dish carrying a code that is not in the seeded legend (FR-33). */
export const mealWithUnknownCode = {
  ...recordedMeal,
  rezeptur_id: 7003,
  title: 'Rote Linsenbolognese',
  allergens: 'a1,zz',
  essenssymbole: '53',
};

export function categoryCounts(counts: Record<string, number>): unknown {
  return Object.entries(counts).map(([category, mealsCount]) => ({
    categories: [category],
    meals_count: mealsCount,
  }));
}

// Derived from fetch itself: this tsconfig has no DOM lib, so RequestInfo,
// HeadersInit and RequestRedirect are not defined as globals.
type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = NonNullable<Parameters<typeof fetch>[1]>;

export type RecordedCall = {
  url: string;
  headers: Record<string, string>;
  body: string;
  redirect: FetchInit['redirect'];
};

export type FakeFetcher = {
  fetcher: typeof fetch;
  calls: RecordedCall[];
};

function toRecord(headers: FetchInit['headers']): Record<string, string> {
  if (!headers) return {};
  if (headers instanceof Headers) return Object.fromEntries(headers.entries());
  if (Array.isArray(headers)) return Object.fromEntries(headers);

  // The record form allows undefined values, which Record<string, string> does not.
  const named: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (typeof value === 'string') named[name] = value;
  }
  return named;
}

function urlOf(input: FetchInput): string {
  if (typeof input === 'string') return input;
  return input instanceof URL ? input.href : input.url;
}

/** A fetcher that answers each path from `bodies`, and records every call. */
export function jsonFetcher(bodies: Record<string, unknown>): FakeFetcher {
  const calls: RecordedCall[] = [];

  const fetcher: typeof fetch = (input, init) => {
    const url = urlOf(input);
    calls.push({
      url,
      headers: toRecord(init?.headers),
      body: typeof init?.body === 'string' ? init.body : '',
      redirect: init?.redirect,
    });

    const path = new URL(url).pathname;
    if (!(path in bodies)) {
      return Promise.reject(new Error(`no fixture for ${path}`));
    }

    return Promise.resolve(
      new Response(JSON.stringify(bodies[path]), {
        headers: { 'content-type': 'application/json; charset=utf-8' },
      }),
    );
  };

  return { fetcher, calls };
}

/** date -> category -> the raw meal objects the source would return. */
export type SourcePlan = Record<string, Record<string, unknown[]>>;

export type PlannedSource = {
  source: SourceClient;
  requestCount: () => number;
};

/**
 * A source built on the real client and the real parser, answering from a plan
 * instead of the network. Tests therefore exercise shape validation and code
 * classification exactly as a live run would.
 */
export function plannedSource(plan: SourcePlan): PlannedSource {
  let requests = 0;

  const fetcher: typeof fetch = (input, init) => {
    requests += 1;
    const path = new URL(urlOf(input)).pathname;
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as {
      date?: string;
      categories?: unknown;
    };
    const day = plan[body.date ?? ''] ?? {};

    const answer = (payload: unknown): Promise<Response> =>
      Promise.resolve(
        new Response(JSON.stringify(payload), {
          headers: { 'content-type': 'application/json; charset=utf-8' },
        }),
      );

    if (path === '/api/categorie') {
      return answer(
        Object.entries(day).map(([category, meals]) => ({
          categories: [category],
          meals_count: meals.length,
        })),
      );
    }

    if (path === '/api/meals') {
      const requested = Array.isArray(body.categories) ? String(body.categories[0]) : '';
      return answer(day[requested] ?? []);
    }

    return Promise.reject(new Error(`unexpected path ${path}`));
  };

  return {
    source: createSourceClient({ contactEmail: 'fixture@example.invalid', fetcher }),
    requestCount: () => requests,
  };
}
