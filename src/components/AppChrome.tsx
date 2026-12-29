"use client";

import DashboardShell from "@/components/DashboardShell";
import { MobileNav, PageHeader, type NavLink } from "@/components/Chrome";

type Props = {
  children: React.ReactNode;
  main: NavLink[];
  menu: NavLink[];
  desktop: NavLink[];
  who: string;
  isAdmin: boolean;
  logout: () => void | Promise<void>;
};

export default function AppChrome({ children, main, menu, who, isAdmin, logout }: Props) {
  return (
    <>
      <div className="r-dashboard-desktop-only">
        <DashboardShell who={who} isAdmin={isAdmin} logout={logout}>{children}</DashboardShell>
      </div>
      <div className="r-dashboard-mobile-only">
        <MobileNav links={main} />
        <div className="r-container">
          <PageHeader links={menu} who={who} logout={logout} />
          {children}
        </div>
      </div>
    </>
  );
}
