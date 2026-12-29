import { GlobeOff, Loader, WifiOff } from "lucide-react";

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useIsOnline } from "@/hooks/use-is-online";
import { cn } from "@/lib/utils";
import { useSync } from "@/stores/sync";

import { Badge } from "../ui/badge";

export function SyncStatus() {
  const { state } = useSidebar();
  const isOnline = useIsOnline();
  const mutationsQueue = useSync((state) => state.mutationsQueue);
  const subscriptionConnected = useSync((state) => state.subscriptionConnected);
  const collapsed = state === "collapsed";

  const queueLength = mutationsQueue.length;
  const hasQueuedMutations = queueLength > 0;
  const isSyncDisconnected = isOnline && !subscriptionConnected;

  if (!isOnline) {
    return (
      <SidebarGroup className="px-0">
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <div
                className={cn(
                  "flex items-center gap-2 px-2 py-1.5",
                  collapsed && "justify-center px-0",
                )}
              >
                <Badge
                  variant="destructive"
                  className={cn("h-6 font-normal", collapsed && "px-1.5")}
                >
                  <GlobeOff className="size-3" />
                  {!collapsed && <span>Offline</span>}
                </Badge>
              </div>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    );
  }

  if (isSyncDisconnected) {
    return (
      <SidebarGroup className="px-0">
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <div
                className={cn(
                  "flex items-center gap-2 px-2 py-1.5",
                  collapsed && "justify-center px-0",
                )}
              >
                <Badge
                  variant="destructive"
                  className={cn("h-6 font-normal", collapsed && "px-1.5")}
                >
                  <WifiOff className="size-3" />
                  {!collapsed && (
                    <span>
                      Sync lost
                      {hasQueuedMutations && ` (${queueLength})`}
                    </span>
                  )}
                  {collapsed && hasQueuedMutations && (
                    <span>{queueLength}</span>
                  )}
                </Badge>
              </div>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    );
  }

  if (hasQueuedMutations) {
    return (
      <SidebarGroup className="px-0">
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem>
              <div
                className={cn(
                  "flex items-center gap-2 px-2 py-1.5",
                  collapsed && "justify-center px-0",
                )}
              >
                <Badge
                  variant="secondary"
                  className={cn(
                    "h-6 font-normal text-muted-foreground",
                    collapsed && "px-1.5",
                  )}
                >
                  <Loader className="size-3 animate-spin" />
                  {!collapsed && (
                    <span>
                      {queueLength} event{queueLength > 1 ? "s" : ""} syncing...
                    </span>
                  )}
                  {collapsed && <span>{queueLength}</span>}
                </Badge>
              </div>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    );
  }

  return null;
}
