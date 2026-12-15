import postgres from "postgres";

/**
 * E2E test infrastructure. This module deliberately imports nothing from the
 * application: tests must set the environment (DATABASE_URL) BEFORE importing
 * app modules, which are then imported dynamically from the test file.
 */

export const ADMIN_DATABASE_URL =
  process.env.TEST_DATABASE_ADMIN_URL ?? "postgres://postgres:postgres@localhost:5432/postgres";

/** Creates a fresh test database, dropping any previous one. */
export async function createTestDatabase(): Promise<string> {
  const dbName = `maille_test_${crypto.randomUUID().replaceAll("-", "")}`;
  const admin = postgres(ADMIN_DATABASE_URL, { max: 1 });
  try {
    await admin`DROP DATABASE IF EXISTS ${admin(dbName)}`;
    await admin`CREATE DATABASE ${admin(dbName)}`;
  } finally {
    await admin.end();
  }
  return dbName;
}

/** Drops the test database (best-effort), terminating any lingering connections. */
export async function dropTestDatabase(dbName: string): Promise<void> {
  const admin = postgres(ADMIN_DATABASE_URL, { max: 1 });
  try {
    await admin`SELECT pg_terminate_backend(pid)
      FROM pg_stat_activity
      WHERE datname = ${dbName} AND pid <> pg_backend_pid()`;
    await admin`DROP DATABASE IF EXISTS ${admin(dbName)}`;
  } catch {
    // best-effort cleanup
  } finally {
    await admin.end();
  }
}
