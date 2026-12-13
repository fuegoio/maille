import { useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { useState } from "react";

import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { authClient } from "@/lib/auth";

const SCOPE_LABELS: Record<string, { label: string; detail: string }> = {
  "maille:read": {
    label: "Read your ledger",
    detail:
      "Accounts, activities, movements, funds, projects, assets and investments.",
  },
  "maille:write": {
    label: "Edit your ledger",
    detail: "Create and update activities, and reconcile movements with them.",
  },
  offline_access: {
    label: "Stay connected",
    detail: "Keep access without signing in again, until you revoke it.",
  },
  openid: { label: "Identify you", detail: "Your Maille user ID." },
  profile: { label: "Your profile", detail: "Your name and picture." },
  email: { label: "Your email address", detail: "The email of your account." },
};

/** Scopes the user can untick and still grant the rest. */
const OPTIONAL_SCOPES = new Set(["maille:write", "offline_access"]);

export const Route = createFileRoute("/consent")({
  component: RouteComponent,
  loader: async () => {
    const session = await authClient.getSession();
    if (!session.data) {
      // Keep the signed OAuth query: signing in on /login resumes the flow.
      throw redirect({ href: `/login${window.location.search}` });
    }
    return null;
  },
});

/**
 * The OAuth query is signed by the API: read it from the raw URL, untouched by
 * the router's search parsing, so the signature still matches.
 */
const readOAuthQuery = () => {
  const params = new URLSearchParams(window.location.search);
  return {
    clientId: params.get("client_id"),
    redirectUri: params.get("redirect_uri"),
    scopes: (params.get("scope") ?? "").split(" ").filter(Boolean),
  };
};

const describeRedirect = (uri: string | null) => {
  if (!uri) return null;
  try {
    const url = new URL(uri);
    return url.host || uri;
  } catch {
    return uri;
  }
};

function RouteComponent() {
  const [{ clientId, redirectUri, scopes }] = useState(readOAuthQuery);
  const [granted, setGranted] = useState(() => new Set(scopes));
  const [pending, setPending] = useState<"accept" | "deny" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const client = useQuery({
    queryKey: ["oauth-client", clientId],
    enabled: !!clientId,
    queryFn: async () => {
      const { data, error } = await authClient.oauth2.publicClient({
        query: { client_id: clientId! },
      });
      if (error) throw new Error(error.message ?? "Unknown application");
      return data;
    },
  });

  const submit = async (accept: boolean) => {
    setPending(accept ? "accept" : "deny");
    setError(null);
    const { error } = await authClient.oauth2.consent({
      accept,
      scope: accept
        ? scopes.filter((scope) => granted.has(scope)).join(" ")
        : undefined,
    });
    // On success the auth client follows the redirect back to the application.
    if (error) {
      setError(
        error.message ??
          "The authorization request expired. Start again from the app.",
      );
      setPending(null);
    }
  };

  if (!clientId) {
    return (
      <AuthLayout
        title="Nothing to authorize"
        description="This page opens when an application asks to access your ledger."
      >
        <p className="text-sm text-muted-foreground">
          Start the connection again from the application.
        </p>
      </AuthLayout>
    );
  }

  const clientName = client.data?.client_name ?? "An application";
  const destination = describeRedirect(redirectUri);

  return (
    <AuthLayout
      title="Authorize access"
      description={`${clientName} wants to access your Maille ledger.`}
    >
      <div className="space-y-6">
        <dl className="-mt-2 divide-y border-b text-sm">
          <div className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="text-muted-foreground">Application</dt>
            <dd className="truncate text-right font-medium">
              {client.isPending ? (
                <span className="text-muted-foreground">Loading…</span>
              ) : (
                clientName
              )}
            </dd>
          </div>
          {destination && (
            <div className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">Returns to</dt>
              <dd className="truncate text-right font-mono text-xs">
                {destination}
              </dd>
            </div>
          )}
        </dl>

        <fieldset className="space-y-3">
          <legend className="mb-3 text-sm font-medium">
            It will be able to
          </legend>
          {scopes.map((scope) => {
            const info = SCOPE_LABELS[scope] ?? { label: scope, detail: "" };
            const optional = OPTIONAL_SCOPES.has(scope);
            const id = `scope-${scope}`;
            return (
              <div key={scope} className="flex items-start gap-3">
                <Checkbox
                  id={id}
                  className="mt-0.5"
                  checked={granted.has(scope)}
                  disabled={!optional || pending !== null}
                  onCheckedChange={(checked) =>
                    setGranted((previous) => {
                      const next = new Set(previous);
                      if (checked) next.add(scope);
                      else next.delete(scope);
                      return next;
                    })
                  }
                />
                <label
                  htmlFor={id}
                  className="space-y-0.5 text-sm leading-tight"
                >
                  <span className="block font-medium">{info.label}</span>
                  {info.detail && (
                    <span className="block text-muted-foreground">
                      {info.detail}
                    </span>
                  )}
                </label>
              </div>
            );
          })}
        </fieldset>

        {client.isError && (
          <p className="text-sm text-destructive">
            This application is unknown or disabled. Start again from the app.
          </p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="space-y-3">
          <Button
            className="w-full"
            size="lg"
            disabled={pending !== null || client.isError}
            onClick={() => submit(true)}
          >
            {pending === "accept" ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              "Allow"
            )}
          </Button>
          <Button
            variant="outline"
            className="w-full"
            size="lg"
            disabled={pending !== null}
            onClick={() => submit(false)}
          >
            {pending === "deny" ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              "Deny"
            )}
          </Button>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">
          The application name is provided by the application itself. Only
          continue if you started this connection.
        </p>
      </div>
    </AuthLayout>
  );
}
