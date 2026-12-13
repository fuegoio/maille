import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/database";
import { bearer, deviceAuthorization, jwt } from "better-auth/plugins";
import { mcp } from "@better-auth/mcp";
import {
  account,
  deviceCode,
  jwks,
  oauthAccessToken,
  oauthClient,
  oauthClientAssertion,
  oauthClientResource,
  oauthConsent,
  oauthRefreshToken,
  oauthResource,
  session,
  user,
  verification,
} from "./tables";
import { env } from "./env";
import { createUserAccounts } from "./services/users";

export const MCP_READ_SCOPE = "maille:read";
export const MCP_WRITE_SCOPE = "maille:write";

/**
 * The MCP server is enabled when the API knows its public origin: OAuth
 * discovery documents, token audiences and the issuer are all absolute URLs.
 */
const mcpOrigin = env.BETTER_AUTH_URL ? new URL(env.BETTER_AUTH_URL).origin : undefined;
const uiOrigin = env.UI_URL ? new URL(env.UI_URL).origin : mcpOrigin;

export const mcpConfig = mcpOrigin
  ? {
      /** OAuth issuer. The bare origin, so metadata lives at the root well-known paths. */
      issuer: mcpOrigin,
      /** Protected resource identifier, the `aud` of the MCP access tokens. */
      resource: `${mcpOrigin}/api/mcp`,
    }
  : undefined;

const mcpPlugins = mcpConfig
  ? [
      jwt({
        jwt: { issuer: mcpConfig.issuer },
        disableSettingJwtHeader: true,
      }),
      mcp({
        resource: mcpConfig.resource,
        loginPage: `${uiOrigin}/login`,
        consentPage: `${uiOrigin}/consent`,
        scopes: ["openid", "profile", "email", "offline_access", MCP_READ_SCOPE, MCP_WRITE_SCOPE],
        // MCP clients (Vibe, Claude, ChatGPT) register themselves. Every new
        // client still goes through the consent page before getting a token.
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        clientRegistrationDefaultApplicationType: "infer",
      }),
    ]
  : [];

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user,
      session,
      account,
      verification,
      deviceCode,
      jwks,
      oauthClient,
      oauthResource,
      oauthClientResource,
      oauthRefreshToken,
      oauthAccessToken,
      oauthConsent,
      oauthClientAssertion,
    },
  }),
  // The JWT plugin's session-token endpoint would mint JWTs signed with the
  // OAuth access-token key; MCP only needs the key and its JWKS.
  disabledPaths: mcpConfig ? ["/token"] : [],
  plugins: [
    bearer(),
    deviceAuthorization({
      expiresIn: "1800s",
      interval: "5s",
    }),
    ...mcpPlugins,
  ],
  emailAndPassword: {
    enabled: true,
  },
  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
    },
  },
  password: {
    minLength: 8,
    requireSpecialChar: true,
    requireNumber: true,
  },
  trustedOrigins: [
    "http://localhost:3000",
    "http://localhost:5173",
    ...(uiOrigin ? [uiOrigin] : []),
  ],
  user: {
    additionalFields: {
      currency: {
        type: "string",
      },
      startingDate: {
        type: "date",
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await createUserAccounts(user.id);
        },
      },
    },
  },
});
