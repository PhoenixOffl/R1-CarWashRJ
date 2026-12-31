"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { FilePlus, LayoutDashboard, LayoutGrid, Invoice, UserGroup, Gift, Banknote, LogOut, StrokeWidth } from "kubai-icons-react/line";

export interface NavLink { href: string; label: string; icon: string; short?: string }

const navIcons: Record<string, React.ComponentType<{ size?: number; color?: string; trigger?: "hover" | "parent" | "auto" | "none" }>> = {
  "＋": FilePlus, "⌂": LayoutGrid, "▤": Invoice, "♙": UserGroup, "★": Gift,
  "₹": Banknote, "⚙": LayoutDashboard, "📋": Invoice,
};
function NavIcon({ name, size = 20, color = "currentColor" }: { name: string; size?: number; color?: string }) {
  const Icon = navIcons[name];
  return Icon ? <Icon size={size} color={color} trigger="auto" /> : <span>{name}</span>;
}

function isActive(path: string, href: string) {
  if (href === "/") return path === "/";
  return path === href || path.startsWith(href + "/");
}

const TITLES: [string, string][] = [
  ["/invoices", "INVOICE HISTORY"], ["/customers", "CUSTOMERS"], ["/loyalty/register", "LOYALTY CARDS"], ["/loyalty/dashboard", "LOYALTY DASHBOARD"], ["/loyalty/invoices", "LOYALTY — VISIT HISTORY"],
  ["/loyalty", "LOYALTY"], ["/dashboard", "DASHBOARD"], ["/pricing", "PRICE LIST"], ["/users", "USERS"],
];
function titleFor(path: string) {
  if (path === "/") return "NEW INVOICE";
  if (/^\/invoices\/[^/]+\/edit/.test(path)) return "EDIT INVOICE";
  if (/^\/invoices\/[^/]+/.test(path)) return "INVOICE";
  if (/^\/customers\/[^/]+/.test(path)) return "CUSTOMER DETAILS";
  if (/^\/loyalty\/(?!register)[^/]+/.test(path)) return "LOYALTY CARD";
  return TITLES.find(([p]) => isActive(path, p))?.[1] ?? "";
}

export function DesktopNav({ links }: { links: NavLink[] }) {
  const path = usePathname();
  return (
    <nav className="r-navbar" aria-label="Main navigation">
      {links.map((l) => <Link key={l.href} href={l.href} className={isActive(path, l.href) ? "active" : ""}>{l.label}</Link>)}
    </nav>
  );
}

export function MobileNav({ links }: { links: NavLink[] }) {
  const path = usePathname();
  const [pressedHref, setPressedHref] = useState<string | null>(null);
  useEffect(() => setPressedHref(null), [path]);
  const inLoyalty = path === "/loyalty" || path.startsWith("/loyalty/");
  const loyaltyLinks: NavLink[] = [
    { href: "/loyalty/register", label: "Register", short: "Register", icon: "＋" },
    { href: "/loyalty/dashboard", label: "Dashboard", short: "Dashboard", icon: "⌂" },
    { href: "/loyalty/invoices", label: "Invoices", short: "Invoices", icon: "▤" },
    { href: "/loyalty/customer", label: "Customers", short: "Customers", icon: "♙" },
  ];
  const visibleLinks = inLoyalty ? loyaltyLinks : links;
  if (path === "/users" || path.startsWith("/users/") || path === "/pricing" || path.startsWith("/pricing/")) return null;
  return (
    <>
      <nav className="r-mobile-nav" aria-label="Main navigation">
        {visibleLinks.map((l) => {
          const active = pressedHref ? pressedHref === l.href : isActive(path, l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              className={active ? "active" : ""}
              aria-current={isActive(path, l.href) ? "page" : undefined}
              onPointerDown={(event) => {
                if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && !isActive(path, l.href)) {
                  setPressedHref(l.href);
                }
              }}
              onClick={(event) => {
                if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && !isActive(path, l.href)) {
                  setPressedHref(l.href);
                }
              }}
            >
              {active && (
                <motion.span
                  className="nav-active-indicator"
                  layoutId="r1-main-nav-active"
                  transition={{ type: "spring", stiffness: 430, damping: 34, mass: 0.72 }}
                  aria-hidden="true"
                />
              )}
              <motion.span
                className="nav-icon"
                aria-hidden="true"
                animate={active ? { y: [0, -5, 0], scale: [1, 1.18, 1] } : { y: 0, scale: 1 }}
                transition={active
                  ? { duration: 0.45, times: [0, 0.38, 1], ease: ["easeOut", "easeInOut"] }
                  : { duration: 0.16, ease: "easeOut" }}
              >
                <NavIcon name={l.icon} size={24} />
              </motion.span>
              <span className="nav-label">{l.short ?? l.label}</span>
            </Link>
          );
        })}
      </nav>
      <style jsx global>{`
        @media (max-width: 600px) {
          .r-mobile-nav[aria-label="Main navigation"] .nav-label,
          .r-mobile-nav[aria-label="Loyalty navigation"] .nav-label {
            transform: translateX(-4px);
            transition-property: max-width, opacity, transform;
            transition-duration: .24s, .18s, .24s;
            transition-timing-function: ease, ease, cubic-bezier(.2,.8,.2,1);
            transition-delay: 0s, 60ms, 60ms;
          }
          .r-mobile-nav[aria-label="Main navigation"] a.active .nav-label,
          .r-mobile-nav[aria-label="Loyalty navigation"] a.active .nav-label {
            transform: translateX(0);
            transition-delay: 0s, 60ms, 60ms;
          }
          .r-mobile-nav[aria-label="Main navigation"] .nav-icon,
          .r-mobile-nav[aria-label="Loyalty navigation"] .nav-icon {
            transition: color .18s ease;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .r-mobile-nav .nav-label { transition: none !important; }
        }
      `}</style>
    </>
  );
}

export function PageHeader({ links, who, logout }: { links: NavLink[]; who: string; logout: () => void | Promise<void> }) {
  const path = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const open = openAt === path; // closes by itself when the page changes
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => setOpenAt((cur) => ((typeof v === "function" ? v(cur === path) : v) ? path : null));
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const savedTheme = window.localStorage.getItem("r1-theme");
    const nextTheme = savedTheme === "dark" ? "dark" : "light";
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
  }, []);
  const changeTheme = (nextTheme: "light" | "dark") => {
    setTheme(nextTheme);
    window.localStorage.setItem("r1-theme", nextTheme);
    document.documentElement.dataset.theme = nextTheme;
  };
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpenAt(null); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpenAt(null); btn.current?.focus(); } };
    document.addEventListener("click", click); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("click", click); document.removeEventListener("keydown", key); };
  }, [open]);
  const title = titleFor(path);
  if (/^\/invoices\/[^/]+$/.test(path)) return null;
  return (
    <header className="r-header">
      <h1 className="r-brand"><span className="brand-r">R</span><span className="brand-one">1</span> <span className="brand-name">CAR WASH</span>{title && <> — {title}</>}</h1>
      <div className="r-menu-wrap" ref={wrap}>
        <button ref={btn} type="button" className="r-menu-button" aria-label={open ? "Close navigation menu" : "Open navigation menu"} aria-expanded={open} aria-controls="r1-menu" onClick={() => setOpen((o) => !o)}>
          <span className="menu-icon-stack" aria-hidden="true"><span className="menu-stroke-icon"><StrokeWidth size={27} color="currentColor" strokeWidth={3} variant="solid-tint" /></span><span className="menu-close-icon"><span /><span /></span></span>
        </button>
        <div className={"r-menu" + (open ? " open" : "")} id="r1-menu">
          <div className="menu-who">{who}</div>
          {links.map((l) => <Link key={l.href} href={l.href}><span className="menu-item-icon" aria-hidden="true"><NavIcon name={l.icon} size={18} color="currentColor" /></span><span>{l.label}</span></Link>)}
          <div className="r-menu-divider" />
          <div className="r-theme-toggle" role="group" aria-label="Choose theme">
            <button type="button" className={theme === "light" ? "selected" : ""} aria-pressed={theme === "light"} onClick={() => changeTheme("light")}>
              <span className="r-theme-icon" aria-hidden="true">☼</span><span>Light</span>
            </button>
            <button type="button" className={theme === "dark" ? "selected" : ""} aria-pressed={theme === "dark"} onClick={() => changeTheme("dark")}>
              <span className="r-theme-icon" aria-hidden="true">☾</span><span>Dark</span>
            </button>
          </div>
          <div className="r-menu-divider" />
          <form action={logout} style={{ margin: 0 }}>
            <button type="submit" className="logout-option"><span className="menu-item-icon" aria-hidden="true"><LogOut size={18} color="currentColor" /></span><span>Logout</span></button>
          </form>
        </div>
      </div>
    </header>
  );
}
