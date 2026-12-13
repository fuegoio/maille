import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    GOOGLE_CLIENT_ID: z.string(),
    GOOGLE_CLIENT_SECRET: z.string(),
    LOG_LEVEL: z.string().default("info"),
    DATABASE_URL: z.string().default("postgres://postgres:postgres@localhost:5432/maille"),
    // Public origin of the API (e.g. https://maille.example.com). Enables the
    // OAuth-protected MCP server at `${BETTER_AUTH_URL}/api/mcp`.
    BETTER_AUTH_URL: z.url().optional(),
    // Public origin of the web UI, hosting the OAuth login and consent pages.
    // Defaults to BETTER_AUTH_URL (UI and API served from the same origin).
    UI_URL: z.url().optional(),
    // AI workflows (movement-to-activity assistant). Absent key = workflows disabled.
    MISTRAL_API_KEY: z.string().optional(),
    WORKFLOWS_LLM_BASE_URL: z.string().default("https://api.mistral.ai/v1"),
    WORKFLOWS_LLM_MODEL: z.string().default("glm-5-2"),
    WORKFLOWS_MAX_ATTEMPTS: z.coerce.number().default(2),
    WORKFLOWS_TIMEOUT_MS: z.coerce.number().default(120_000),
    WORKFLOWS_RETRY_DELAY_MS: z.coerce.number().default(5_000),
  },
  client: {},
  runtimeEnv: {
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    LOG_LEVEL: process.env.LOG_LEVEL,
    DATABASE_URL: process.env.DATABASE_URL,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    UI_URL: process.env.UI_URL,
    MISTRAL_API_KEY: process.env.MISTRAL_API_KEY,
    WORKFLOWS_LLM_BASE_URL: process.env.WORKFLOWS_LLM_BASE_URL,
    WORKFLOWS_LLM_MODEL: process.env.WORKFLOWS_LLM_MODEL,
    WORKFLOWS_MAX_ATTEMPTS: process.env.WORKFLOWS_MAX_ATTEMPTS,
    WORKFLOWS_TIMEOUT_MS: process.env.WORKFLOWS_TIMEOUT_MS,
    WORKFLOWS_RETRY_DELAY_MS: process.env.WORKFLOWS_RETRY_DELAY_MS,
  },

  /**
   * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially
   * useful for Docker builds.
   */
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
});
