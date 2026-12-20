"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CircleUser, ClipboardCheck, House, LifeBuoy, Menu, Mountain, X } from "lucide-react";
import { SupportDrawer } from "./SupportDrawer";
import { OPEN_SUPPORT_EVENT } from "@/lib/ui/support";
import { VibeSwitcher } from "./VibeSwitcher";
import { useStore } from "@/lib/storage";
import { isPeerRoomsEnabled, isSupabaseConfigured } from "@/lib/env";

const PEER = isPeerRoomsEnabled && isSupabaseConfigured;

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/check-in", label: "Check-in" },
  { href: "/method", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
  ...(PEER ? [{ href: "/community", label: "Peer rooms" }] : []),
];

const isActive = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

/**
 * Desktop (sm+): full nav, vibe, account, support.
 * Phones: Home, Check-in and Support stay one tap away (Support is a safety feature);
 * everything else lives in a labelled menu, so nothing gets squeezed off narrow screens.
 */
export function Header() {
  const pathname = usePathname();
  const [support, setSupport] = useState(false);
  const [menu, setMenu] = useState(false);
  const { auth } = useStore();
  const signedIn = auth === "signed-in";
  const account = { href: signedIn ? "/settings" : "/login", label: signedIn ? "Account" : "Sign in" };

  useEffect(() => setMenu(false), [pathname]);
  useEffect(() => {
    const open = () => setSupport(true);
    window.addEventListener(OPEN_SUPPORT_EVENT, open);
    return () => window.removeEventListener(OPEN_SUPPORT_EVENT, open);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menu]);

  const pill = (active: boolean) =>
    `inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 sm:px-2.5 transition-colors ${active ? "bg-surface-2 text-fg" : "text-muted hover:text-fg"}`;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-ink/85 backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <Link href="/" aria-label="Steady, go to dashboard" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight">
            <Mountain className="h-5 w-5 text-fg" aria-hidden />
            <span className="font-display max-[399px]:sr-only">Steady</span>
          </Link>

          {/* Desktop / tablet */}
          <nav aria-label="Main" className="hidden items-center gap-1 text-sm sm:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={isActive(pathname, n.href) ? "page" : undefined} className={`${pill(isActive(pathname, n.href))} ${n.href === "/pricing" || n.href === "/community" ? "hidden lg:inline-flex" : ""}`}>
                {n.label}
              </Link>
            ))}
            <VibeSwitcher />
            <Link href={account.href} aria-label={signedIn ? "Account and settings" : "Sign in"} className={pill(pathname.startsWith("/settings") || pathname.startsWith("/login"))}>
              <CircleUser className="h-4 w-4" aria-hidden />
              <span className="hidden md:inline">{account.label}</span>
            </Link>
            <button onClick={() => setSupport(true)} aria-label="Support and resources" className="ml-1 inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-muted hover:text-fg">
              <LifeBuoy className="h-4 w-4" aria-hidden />
              <span>Support</span>
            </button>
          </nav>

          {/* Phones */}
          <nav aria-label="Main" className="flex items-center gap-0.5 text-sm sm:hidden">
            <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={pill(pathname === "/")}>
              <House className="h-4 w-4" aria-hidden />
              Home
            </Link>
            <Link href="/check-in" aria-current={pathname.startsWith("/check-in") ? "page" : undefined} className={pill(pathname.startsWith("/check-in"))}>
              <ClipboardCheck className="h-4 w-4" aria-hidden />
              Check-in
            </Link>
            <button onClick={() => setSupport(true)} aria-label="Support and resources" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-muted hover:text-fg">
              <LifeBuoy className="h-4 w-4" aria-hidden />
            </button>
            <button
              onClick={() => setMenu((m) => !m)}
              aria-expanded={menu}
              aria-controls="mobile-menu"
              aria-label={menu ? "Close menu" : "Open menu"}
              className="ml-0.5 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:text-fg"
            >
              {menu ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
            </button>
          </nav>
        </div>

        {menu && (
          <div id="mobile-menu" className="border-t border-line bg-surface px-3 pb-4 pt-2 sm:hidden">
            <ul className="divide-y divide-line text-sm">
              {[
                { href: "/method", label: "How it works" },
                { href: "/summary", label: "Coach / clinician summary" },
                { href: "/pricing", label: "Pricing" },
                ...(PEER ? [{ href: "/community", label: "Peer rooms" }] : []),
                account,
              ].map((n) => (
                <li key={n.href}>
                  <Link href={n.href} className="flex min-h-11 items-center justify-between py-2 text-fg" aria-current={pathname.startsWith(n.href) ? "page" : undefined}>
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm text-muted">Vibe</span>
              <VibeSwitcher />
            </div>
          </div>
        )}
      </header>
      <SupportDrawer open={support} onClose={() => setSupport(false)} />
    </>
  );
}
