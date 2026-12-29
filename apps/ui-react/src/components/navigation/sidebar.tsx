import { Link } from "@tanstack/react-router";
import { Calendar, LayoutDashboard } from "lucide-react";
import * as React from "react";

import { Logo } from "@/components/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";
import {
  AccountIcon,
  ActivityIcon,
  BudgetIcon,
  CategoryIcon,
  FundIcon,
  MovementIcon,
  ProjectIcon,
} from "@/lib/icons";
import { useAuth } from "@/stores/auth";

import { NavMain } from "./nav-main";
import { SidebarCalculator } from "./sidebar-calculator";
import { SyncStatus } from "./sync-status";
import { UserNavigation } from "./user-navigation";

const data = {
  navAnalysis: [
    {
      title: "Dashboard",
      url: "/",
      icon: LayoutDashboard,
      exact: true,
    },
    {
      title: "Months",
      url: "/months",
      icon: Calendar,
      items: [
        {
          title: "Current",
          url: "/months/current",
        },
        {
          title: "Past",
          url: "/months/past",
        },
      ],
    },
  ],
  navLinks: [
    {
      title: "Activities",
      url: "/activities",
      icon: ActivityIcon,
      items: [
        {
          title: "Needs reconciliation",
          url: "/activities?view=reconcile",
        },
      ],
    },
    {
      title: "Movements",
      url: "/movements",
      icon: MovementIcon,
      items: [
        {
          title: "To link",
          url: "/movements?view=to-link",
        },
      ],
    },
  ],
  navFoundations: [
    {
      title: "Accounts",
      url: "/accounts",
      icon: AccountIcon,
    },
    {
      title: "Funds",
      url: "/funds",
      icon: FundIcon,
    },
    {
      title: "Categories",
      url: "/categories",
      icon: CategoryIcon,
    },
    {
      title: "Projects",
      url: "/projects",
      icon: ProjectIcon,
    },
    {
      title: "Budgets",
      url: "/budgets",
      icon: BudgetIcon,
    },
  ],
};

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const user = useAuth((state) => state.user);
  const [calculatorOpen, setCalculatorOpen] = React.useState(false);

  if (!user) {
    throw new Error("no user available");
  }

  React.useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.metaKey && e.key === "m") {
        e.preventDefault();
        setCalculatorOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <Sidebar variant="inset" {...props}>
      <SidebarHeader className="border-b border-sidebar-border pb-2">
        <div className="flex h-8 items-center gap-1">
          <Link
            to="/"
            className="flex h-8 min-w-0 flex-1 items-center gap-2 px-2 text-sidebar-foreground group-data-[collapsible=icon]:justify-center"
            aria-label="Maille dashboard"
          >
            <Logo className="h-4 w-7 shrink-0 text-muted-foreground" />
            <span className="font-serif text-xl leading-none tracking-[-0.01em] group-data-[collapsible=icon]:hidden">
              Maille
            </span>
          </Link>
          <div className="group-data-[collapsible=icon]:hidden">
            <UserNavigation user={user} compact />
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <NavMain title="Analysis" items={data.navAnalysis} />
        <NavMain title="Links" items={data.navLinks} />
        <NavMain title="Foundations" items={data.navFoundations} />
      </SidebarContent>
      <SidebarFooter>
        <SyncStatus />
        <SidebarCalculator
          open={calculatorOpen}
          onToggle={() => setCalculatorOpen((prev) => !prev)}
          onClose={() => setCalculatorOpen(false)}
        />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
