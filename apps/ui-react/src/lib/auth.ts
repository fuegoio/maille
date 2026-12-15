import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import {
  deviceAuthorizationClient,
  inferAdditionalFields,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { baseApiURL } from "./api";

export const authClient = createAuthClient({
  baseURL: baseApiURL + "/auth",
  plugins: [
    deviceAuthorizationClient(),
    // Forwards the signed OAuth query of /login and /consent to the API, so
    // signing in or consenting resumes an MCP client's authorization flow.
    oauthProviderClient(),
    inferAdditionalFields({
      user: {
        currency: {
          type: "string",
        },
        startingDate: {
          type: "date",
        },
      },
    }),
  ],
});

/** Whether the page was opened by the API in the middle of an OAuth authorization. */
export const isOAuthFlow = () =>
  new URLSearchParams(window.location.search).has("sig");

/**
 * During an OAuth flow, signing in answers with the next step of the
 * authorization (`{ redirect: true, url }`), which the auth client follows.
 */
export const isOAuthRedirect = (data: unknown) =>
  typeof data === "object" &&
  data !== null &&
  "redirect" in data &&
  data.redirect === true;

export type User = typeof authClient.$Infer.Session.user;
export type Session = typeof authClient.$Infer.Session.session;
