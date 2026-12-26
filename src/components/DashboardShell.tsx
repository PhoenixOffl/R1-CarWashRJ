"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { FilePlus, LayoutDashboard, Invoice, UserGroup, Gift, Banknote, LogOut } from "kubai-icons-react/line";

type Props = { children: React.ReactNode; who: string; logout: () => void | Promise<void> };

const items = [
  { href: "/", label: "New Invoice", Icon: FilePlus },
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/invoices", label: "Invoice History", Icon: Invoice },
  { href: "/customers", label: "Customers", Icon: UserGroup },
  { href: "/pricing", label: "Prices", Icon: Banknote },
  { href: "/users", label: "Users", Icon: UserGroup },
];

export default function DashboardShell({ children, who, logout }: Props) {
  const path = usePathname();
  const [expanded, setExpanded] = useState(true);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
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

  return (
    <div className="r-dashboard-shell">
      <motion.aside className="r-dashboard-sidebar" data-expanded={expanded ? "true" : "false"} animate={{ width: expanded ? 264 : 78 }} transition={{ type: "spring", stiffness: 280, damping: 30 }} aria-label="Dashboard navigation">
        <div className="r-ds-brand">
          <span className="r-ds-brand-mark"><b>R</b><strong>1</strong></span>
          {expanded && <motion.span className="r-ds-brand-copy" initial={{ opacity: 0, x: -7 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: .2 }}>CAR WASH <small>MANAGER</small></motion.span>}
          <button className="r-ds-collapse" type="button" onClick={() => setExpanded(v => !v)} aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"} title={expanded ? "Collapse sidebar" : "Expand sidebar"}>{expanded ? "‹" : "›"}</button>
        </div>

        <div className="r-ds-switch" aria-label="Main sections">
          <Link href="/" className={active("/") ? "active" : ""} title="Billing"><Invoice size={19} />{expanded && <span>Billing</span>}</Link>
          <Link href="/loyalty/customer" className={path.startsWith("/loyalty") ? "active" : ""} title="Loyalty"><Gift size={19} />{expanded && <span>Loyalty</span>}</Link>
        </div>

        <div className="r-ds-nav-label">{expanded ? "WORKSPACE" : " "}</div>
        <nav className="r-ds-nav" aria-label="Dashboard pages">
          {items.filter(item => item.href !== "/dashboard" || true).map(({ href, label, Icon }) => (
            <Link key={href} href={href} className={active(href) ? "active" : ""} title={!expanded ? label : undefined} aria-current={active(href) ? "page" : undefined}>
              <Icon size={20} />
              {expanded && <motion.span initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: .2 }}>{label}</motion.span>}
              {active(href) && <motion.i layoutId="r1-dashboard-active" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            </Link>
          ))}
        </nav>

        <div className="r-ds-bottom">
          <div className="r-ds-theme" role="group" aria-label="Choose theme">
            <button type="button" className={theme === "light" ? "selected" : ""} onClick={() => changeTheme("light")} aria-pressed={theme === "light"} title="Light theme">☼{expanded && <span>Light</span>}</button>
            <button type="button" className={theme === "dark" ? "selected" : ""} onClick={() => changeTheme("dark")} aria-pressed={theme === "dark"} title="Dark theme">☾{expanded && <span>Dark</span>}</button>
          </div>
          <button className={"r-ds-profile" + (profileOpen ? " open" : "")} type="button" onClick={() => setProfileOpen(v => !v)} aria-expanded={profileOpen} title={!expanded ? "Admin profile" : undefined}>
            <span className="r-ds-avatar">A</span>
            {expanded && <span className="r-ds-profile-copy"><b>ADMIN</b><small>{who}</small></span>}
            {expanded && <span className="r-ds-profile-chevron">{profileOpen ? "⌃" : "⌄"}</span>}
          </button>
          {profileOpen && <form action={logout} className="r-ds-logout"><button type="submit"><LogOut size={17} />{expanded && <span>Logout</span>}</button></form>}
        </div>
      </motion.aside>
      <div className="r-dashboard-content">{children}</div>
    </div>
  );
}
