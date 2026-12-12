function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function requirePort(name: string): number {
  const raw = requireEnv(name);
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be an integer between 1 and 65535, got "${raw}"`);
  }
  return port;
}

/**
 * Only the import sends this, so it is read on demand rather than at startup:
 * the API must not refuse to boot over a variable it never uses.
 */
export function requireImportContactEmail(): string {
  return requireEnv('IMPORT_CONTACT_EMAIL');
}

export const config = {
  databaseUrl: requireEnv('DATABASE_URL'),
  port: requirePort('API_PORT'),
} as const;
