import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, Outlet } from "@tanstack/react-router";
import { NuqsAdapter } from "nuqs/adapters/tanstack-router";

import { Toaster } from "@/components/ui/sonner";

const queryClient = new QueryClient();

const RootLayout = () => (
  <QueryClientProvider client={queryClient}>
    <NuqsAdapter>
      <Outlet />
    </NuqsAdapter>
    <Toaster />
  </QueryClientProvider>
);

export const Route = createRootRoute({
  component: RootLayout,
});
