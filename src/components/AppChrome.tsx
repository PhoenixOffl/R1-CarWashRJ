"use client";

import { usePathname } from "next/navigation";
import DashboardShell from "@/components/DashboardShell";
import { DesktopNav, MobileNav, PageHeader, type NavLink } from "@/components/Chrome";

type Props = {
  children: React.ReactNode;
  main: NavLink[];
  menu: NavLink[];
  desktop: NavLink[];
  who: string;
  logout: () => void | Promise<void>;
};

export default function AppChrome({ children, main, menu, desktop, who, logout }: Props) {
  const path = usePathname();
  if (path === "/dashboard") {
    return (
      <>
        <div className="r-dashboard-desktop-only">
          <DashboardShell who={who} logout={logout}>{children}</DashboardShell>
        </div>
        <div className="r-dashboard-mobile-only">
          <MobileNav links={main} />
          <div className="r-container"><PageHeader links={menu} who={who} logout={logout} />{children}</div>
        </div>
      </>
    );
  }
  return (
    <>
      <DesktopNav links={desktop} />
      <MobileNav links={main} />
      <div className="r-container">
        <PageHeader links={menu} who={who} logout={logout} />
        {children}
      </div>
    </>
  );
}
