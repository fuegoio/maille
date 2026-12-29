import { logger } from "@/logger";
import { yoga } from "@/api";
import { auth } from "@/auth";
import { handleMcpRequest } from "@/mcp";

/**
 * Paths reached by MCP clients (any origin, bearer tokens, no cookies): the
 * MCP endpoint, OAuth discovery, and the OAuth token/registration endpoints.
 */
const isPublicOAuthPath = (path: string) =>
  path === "/mcp" ||
  path.startsWith("/.well-known/") ||
  path === "/auth/jwks" ||
  /^\/auth\/oauth2\/(token|register|revoke|introspect|userinfo)$/.test(path);

export const startServer = (port?: number) => {
  logger.info("Starting GraphQL server...");

  const server = Bun.serve({
    port,
    idleTimeout: 0,
    fetch: async (request: Request, server: Bun.Server<unknown>) => {
      logger.debug({ url: request.url }, "New request incoming");

      const pathname = new URL(request.url).pathname;

      // Strip /api
      let path = pathname.replace(/^\/api/, "");

      let res: Response;

      if (request.method === "OPTIONS") {
        // Handle CORS preflight requests
        res = new Response("Departed");
      } else if (pathname.startsWith("/.well-known/")) {
        // OAuth discovery documents served by Better Auth at the origin root
        res = await auth.handler(request);
        path = pathname;
      } else if (path === "/mcp") {
        // MCP server, authenticated with OAuth access tokens
        res = await handleMcpRequest(request);
      } else if (path.startsWith("/auth")) {
        // Handle better-auth endpoints
        res = await auth.handler(request);
      } else if (path.startsWith("/graphql")) {
        // Handle GraphQL requests
        res = await yoga.fetch(request, server);
      } else {
        res = new Response("Not found", { status: 404 });
      }

      // Responses may have immutable headers (e.g. Response.json from libraries)
      res = new Response(res.body, res);

      // Apply CORS headers to the response
      if (isPublicOAuthPath(path)) {
        res.headers.set("Access-Control-Allow-Origin", "*");
        res.headers.set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
        res.headers.set(
          "Access-Control-Allow-Headers",
          "Content-Type, Authorization, DPoP, Mcp-Protocol-Version, Mcp-Session-Id, Mcp-Method, Mcp-Name, Last-Event-ID",
        );
        res.headers.set("Access-Control-Expose-Headers", "WWW-Authenticate, Mcp-Session-Id");
      } else {
        res.headers.set("Access-Control-Allow-Origin", "http://localhost:5173");
        res.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        res.headers.set(
          "Access-Control-Allow-Headers",
          "Content-Type, Authorization, x-graphql-event-stream-token",
        );
        res.headers.set("Access-Control-Allow-Credentials", "true");
      }

      res.headers.set("X-Accel-Buffering", "no");

      // Return the response
      return res;
    },
  });

  logger.info(`Server is running on ${`http://${server.hostname}:${server.port}`}/api`);

  return server;
};
