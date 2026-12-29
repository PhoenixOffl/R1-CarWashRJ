"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { FilePlus, LayoutDashboard, Invoice, UserGroup, Gift, Banknote, LogOut } from "kubai-icons-react/line";

type Props = { children: React.ReactNode; who: string; isAdmin: boolean; logout: () => void | Promise<void> };

const billingItems = [
  { href: "/", label: "New Invoice", Icon: FilePlus },
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/invoices", label: "Invoice History", Icon: Invoice },
  { href: "/customers", label: "Customers", Icon: UserGroup },
  { href: "/pricing", label: "Prices", Icon: Banknote, adminOnly: true },
  { href: "/users", label: "Users", Icon: UserGroup, adminOnly: true },
];

const loyaltyItems = [
  { href: "/loyalty/register", label: "Register", Icon: FilePlus },
  { href: "/loyalty/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/loyalty/invoices", label: "Invoice History", Icon: Invoice },
  { href: "/loyalty/customer", label: "Customers", Icon: UserGroup },
  { href: "/pricing", label: "Prices", Icon: Banknote, adminOnly: true },
  { href: "/users", label: "Users", Icon: UserGroup, adminOnly: true },
];

export default function DashboardShell({ children, who, isAdmin, logout }: Props) {
  const path = usePathname();
  const isLoyalty = path.startsWith("/loyalty");
  const [expanded, setExpanded] = useState(true);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [profileOpen, setProfileOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
    const saved = window.localStorage.getItem("r1-theme");
    const next = saved === "dark" ? "dark" : "light";
    setTheme(next);
    document.documentElement.dataset.theme = next;
  }, []);

  const changeTheme = (next: "light" | "dark") => {
    setTheme(next);
    window.localStorage.setItem("r1-theme", next);
    document.documentElement.dataset.theme = next;
  };

  const active = (href: string) => href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
  const visibleItems = (isLoyalty ? loyaltyItems : billingItems).filter(item => !("adminOnly" in item) || !item.adminOnly || isAdmin);

  return (
    <div className="r-dashboard-shell">
      {portalReady && createPortal(
      <motion.aside className="r-dashboard-sidebar" data-expanded={expanded ? "true" : "false"} animate={{ width: expanded ? 264 : 78 }} transition={{ duration: .28, ease: [0.22, 1, 0.36, 1] }} aria-label="R1 Car Wash navigation">
        <div className="r-ds-top">
          <div className="r-ds-brand">
            <span className="r-ds-brand-mark" aria-label="R1 logo">
              <img src="/r1-original-og-logo.png" alt="" />
            </span>
            {expanded && <motion.span className="r-ds-brand-copy" initial={{ opacity: 0, x: -7 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: .2 }}>
              {theme === "dark" ? (
                <img className="r-ds-wordmark-dark" src="/r1-wordmark-dark.webp" alt="R1 Car Wash" />
              ) : (
                <img className="r-ds-wordmark-light" src="/r1-wordmark.png" alt="R1 Car Wash" />
              )}
              <small>MANAGER</small>
            </motion.span>}
            <button className="r-ds-collapse" type="button" onClick={() => setExpanded(v => !v)} aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"} aria-expanded={expanded} title={expanded ? "Collapse sidebar" : "Expand sidebar"}>
              {expanded ? (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
              ) : (
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
              )}
            </button>
          </div>

          <div className="r-ds-theme" role="group" aria-label="Choose theme">
            {expanded ? (
              <>
                <button type="button" className={theme === "light" ? "selected" : ""} onClick={() => changeTheme("light")} aria-pressed={theme === "light"} title="Light theme">
                  {theme === "light" && <motion.span className="r-ds-selection-indicator" layoutId="r1-theme-selection" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                  <span aria-hidden="true">☼</span><span>Light</span>
                </button>
                <button type="button" className={theme === "dark" ? "selected" : ""} onClick={() => changeTheme("dark")} aria-pressed={theme === "dark"} title="Dark theme">
                  {theme === "dark" && <motion.span className="r-ds-selection-indicator" layoutId="r1-theme-selection" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
                  <span aria-hidden="true">☾</span><span>Dark</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                className="r-ds-theme-toggle selected"
                onClick={() => changeTheme(theme === "light" ? "dark" : "light")}
                aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
                title={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
              >
                <motion.span key={theme} aria-hidden="true" initial={{ opacity: 0, rotate: -35, scale: .75 }} animate={{ opacity: 1, rotate: 0, scale: 1 }} transition={{ duration: .2 }}>{theme === "light" ? "☾" : "☼"}</motion.span>
              </button>
            )}
          </div>

          <div className="r-ds-switch" aria-label="Main sections">
            <Link href="/" className={!isLoyalty ? "active" : ""} title="Billing" aria-current={!isLoyalty ? "page" : undefined}>
              {!isLoyalty && <motion.span className="r-ds-selection-indicator" layoutId="r1-section-selection" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
              <Invoice size={18} />{expanded && <span>Billing</span>}
            </Link>
            <Link href="/loyalty/customer" className={isLoyalty ? "active" : ""} title="Loyalty" aria-current={isLoyalty ? "page" : undefined}>
              {isLoyalty && <motion.span className="r-ds-selection-indicator" layoutId="r1-section-selection" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
              <Gift size={18} />{expanded && <span>Loyalty</span>}
            </Link>
          </div>

          <div className="r-ds-nav-label">{expanded ? (isLoyalty ? "LOYALTY" : "BILLING") : ""}</div>
          <nav className="r-ds-nav" aria-label={isLoyalty ? "Loyalty navigation" : "Billing navigation"}>
            {visibleItems.map(({ href, label, Icon }) => (
              <Link key={href} href={href} className={active(href) ? "active" : ""} title={!expanded ? label : undefined} aria-current={active(href) ? "page" : undefined}>
                <Icon size={20} />
                {expanded && <motion.span initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: .2 }}>{label}</motion.span>}
                {active(href) && <motion.i layoutId="r1-dashboard-active" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                {!expanded && <span className="r-ds-tooltip" role="tooltip">{label}</span>}
              </Link>
            ))}
          </nav>
        </div>

        <div className="r-ds-bottom">
          <button className={"r-ds-profile" + (profileOpen ? " open" : "")} type="button" onClick={() => setProfileOpen(v => !v)} aria-expanded={profileOpen} title={!expanded ? "Admin profile" : undefined}>
            <span className="r-ds-avatar">A</span>
            {expanded && <span className="r-ds-profile-copy"><b>ADMIN</b><small>{who}</small></span>}
            {expanded && <span className="r-ds-profile-chevron">{profileOpen ? "⌃" : "⌄"}</span>}
          </button>
          {profileOpen && <form action={logout} className="r-ds-logout"><button type="submit"><LogOut size={17} />{expanded && <span>Logout</span>}</button></form>}
        </div>
      </motion.aside>,
      document.body
      )}
      <div className="r-dashboard-content" data-sidebar-expanded={expanded ? "true" : "false"}>{children}</div>
    </div>
  );
}
