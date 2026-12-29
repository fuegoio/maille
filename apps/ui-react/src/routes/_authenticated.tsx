import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect } from "react";

import { AppSidebar } from "@/components/navigation/sidebar";
import { Button } from "@/components/ui/button";
import { SidebarProvider } from "@/components/ui/sidebar";
import { fetchUserData } from "@/data";
import { useIsOnline } from "@/hooks/use-is-online";
import { authClient } from "@/lib/auth";
import { useAuth } from "@/stores/auth";
import { migrationFlags } from "@/stores/storage";
import { useSync } from "@/stores/sync";

const SESSION_REFRESH_INTERVAL = 1000 * 60 * 60;

export const Route = createFileRoute("/_authenticated")({
  component: AuthenticatedLayout,
  errorComponent: () => {
    const navigate = Route.useNavigate();

    const reload = async () => {
      localStorage.clear();
      await navigate({ to: "/", reloadDocument: true });
    };

    return (
      <div className="flex h-full w-full flex-col items-center justify-center">
        <p className="font-serif text-3xl leading-none font-normal">Error</p>
        <p className="mt-3 text-sm text-muted-foreground">
          An error occurred while loading the page.
        </p>
        <Button className="mt-6" variant="secondary" onClick={reload}>
          Reload
        </Button>
      </div>
    );
  },
  beforeLoad: async ({ location }) => {
    let session = useAuth.getState().session;
    let user = useAuth.getState().user;

    if (!session || !user) {
      const res = await authClient.getSession();
      if (!res.data?.session) {
        useAuth.getState().clear();
        throw redirect({
          to: `/login`,
          search: {
            redirect: location.pathname,
          },
        });
      }

      useAuth.getState().setUser(res.data.user, res.data.session);
      session = res.data.session;
      user = res.data.user;

      await fetchUserData();
    } else if (migrationFlags.refetchUserData) {
      // The persisted stores were migrated from an older schema — refetch so
      // entities carry the fields the stale local state predates.
      try {
        await fetchUserData();
      } finally {
        migrationFlags.refetchUserData = false;
      }
    }

    return {
      session,
      user,
    };
  },
});

function AuthenticatedLayout() {
  const { session: initialSession, user: initialUser } =
    Route.useRouteContext();
  const navigate = Route.useNavigate();

  const setUser = useAuth((state) => state.setUser);

  const sessionData = useQuery({
    queryKey: ["session"],
    queryFn: async () => {
      const res = await authClient.getSession();
      if (res.error) throw new Error("error fetching session");

      if (res.data?.session) {
        setUser(res.data.user, res.data.session);
      } else {
        localStorage.clear();
        await navigate({ to: "/login", reloadDocument: true });
      }
      return res.data;
    },
    refetchInterval: SESSION_REFRESH_INTERVAL,
    initialData: {
      session: initialSession,
      user: initialUser,
    },
  });

  if (!sessionData.data && !sessionData.isError) {
    throw redirect({
      to: "/login",
    });
  }

  const subscribe = useSync((state) => state.subscribe);
  const dequeueMutations = useSync((state) => state.dequeueMutations);
  const subscriptionConnected = useSync((state) => state.subscriptionConnected);
  const online = useIsOnline();

  useEffect(() => {
    if (online) {
      void dequeueMutations();
    }
  }, [online, dequeueMutations]);

  useEffect(() => {
    void subscribe();
  }, [subscribe]);

  useEffect(() => {
    if (!online || subscriptionConnected) return;

    const retryInterval = setInterval(() => {
      void subscribe();
    }, 5000);

    return () => clearInterval(retryInterval);
  }, [online, subscriptionConnected, subscribe]);

  return (
    <SidebarProvider className="flex-col">
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <AppSidebar />
        <Outlet />
      </div>
    </SidebarProvider>
  );
}
