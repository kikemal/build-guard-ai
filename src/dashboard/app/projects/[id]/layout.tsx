"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";

const links = [
  { href: "", label: "Overview" },
  { href: "/schedule", label: "Schedule" },
  { href: "/cameras", label: "Cameras" },
  { href: "/violations", label: "Violations" },
  { href: "/settings", label: "Settings" },
];

export default function ProjectLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const base = `/projects/${params.id}`;

  return (
    <div className="min-h-screen md:grid md:grid-cols-[220px_1fr]">
      <aside className="border-b border-[var(--bg-border)] bg-[var(--bg-surface)] md:border-b-0 md:border-r">
        <div className="px-4 py-5">
          <Link href="/projects" className="text-xs uppercase tracking-widest text-[var(--text-muted)]">
            Build Guard
          </Link>
          <div className="mt-2 font-mono text-[10px] text-[var(--accent)]">
            {params.id}
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-3 md:flex-col">
          {links.map((link) => {
            const href = `${base}${link.href}`;
            const active =
              link.href === ""
                ? pathname === base
                : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`rounded px-3 py-2 text-sm ${
                  active
                    ? "bg-[#1f2430] text-[var(--accent)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="px-4 py-6 md:px-8">{children}</div>
    </div>
  );
}
