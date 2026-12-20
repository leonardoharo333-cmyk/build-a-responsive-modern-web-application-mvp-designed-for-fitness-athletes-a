"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CircleUser, LifeBuoy, Mountain } from "lucide-react";
import { useStore } from "@/lib/storage";
import { SupportDrawer } from "./SupportDrawer";
import { VibeSwitcher } from "./VibeSwitcher";

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/check-in", label: "Check-in" },
  { href: "/method", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
];

// On phones the logo is the Dashboard link, which frees room for the account icon.
const HIDE: Record<string, string> = { "/": "hidden sm:inline-block", "/method": "hidden sm:inline-block", "/pricing": "hidden lg:inline-block" };

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { auth } = useStore();
  const signedIn = auth === "signed-in";
  return (
    <>
      <header className="sticky top-0 z-40 border-b print:hidden border-line bg-ink/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <Mountain className="h-5 w-5 text-fg" aria-hidden />
            <span className="font-display">Steady</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            {NAV.map((n) => {
              const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 transition-colors sm:px-3 ${
                    active ? "bg-surface-2 text-fg" : "text-muted hover:text-fg"
                  } ${HIDE[n.href] ?? ""}`}
                >
                  {n.label}
                </Link>
              );
            })}
            <VibeSwitcher />
            <Link
              href={signedIn ? "/settings" : "/login"}
              aria-label={signedIn ? "Account and settings" : "Sign in"}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 ${
                pathname.startsWith("/settings") || pathname.startsWith("/login") ? "bg-surface-2 text-fg" : "text-muted hover:text-fg"
              }`}
            >
              <CircleUser className="h-4 w-4" aria-hidden />
              <span className="hidden md:inline">{signedIn ? "Account" : "Sign in"}</span>
            </Link>
            <button
              onClick={() => setOpen(true)}
              aria-label="Support and resources"
              className="ml-1 inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-muted hover:text-fg"
            >
              <LifeBuoy className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">Support</span>
            </button>
          </nav>
        </div>
      </header>
      <SupportDrawer open={open} onClose={() => setOpen(false)} />
    </>
  );
}
