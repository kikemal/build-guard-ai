"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { apiFetch, type Project } from "@/lib/api-client";

const nav = [
  { href: "", label: "Dashboard" },
  { href: "/schedule", label: "Schedule" },
  { href: "/inspect", label: "Inspections" },
  { href: "/violations", label: "Violations" },
  { href: "/cameras", label: "Cameras" },
  { href: "/settings", label: "Analytics" },
];

/**
 * Project Control Room chrome: sidebar + top header.
 */
export default function ProjectLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const base = `/projects/${params.id}`;
  const [open, setOpen] = useState(false);

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () =>
      apiFetch<{ items: Project[]; nextCursor: string | null }>("/projects"),
  });
  const { data: project } = useQuery({
    queryKey: ["project", params.id],
    queryFn: () => apiFetch<Project>(`/projects/${params.id}`),
    enabled: Boolean(params.id),
  });

  return (
    <div className="min-h-screen bg-[var(--bg-base)] md:grid md:grid-cols-[240px_1fr]">
      <aside
        className={`border-[var(--bg-border)] bg-[var(--bg-surface)] md:sticky md:top-0 md:flex md:h-screen md:flex-col md:border-r ${
          open ? "block border-b" : "hidden md:flex"
        }`}
      >
        <div className="px-5 py-5">
          <Link
            href="/projects"
            className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[var(--accent)]"
          >
            BuildGuard AI
          </Link>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            Construction Operations
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto px-3 pb-4 md:flex-1 md:flex-col md:overflow-visible">
          <Link
            href="/projects"
            className="rounded-md px-3 py-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            Projects
          </Link>
          {nav.map((link) => {
            const href = `${base}${link.href}`;
            const active =
              link.href === ""
                ? pathname === base
                : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`rounded-md px-3 py-2 text-sm ${
                  active
                    ? "bg-[#1f2430] font-medium text-[var(--accent)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto hidden border-t border-[var(--bg-border)] px-4 py-4 md:block">
          <Link
            href={`${base}/settings`}
            className="block rounded-md px-2 py-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            Settings
          </Link>
          <div className="mt-2 flex items-center gap-2 px-2">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2a3140] text-xs font-semibold"
              aria-hidden
            >
              PM
            </div>
            <div>
              <div className="text-xs text-slate-200">Project Manager</div>
              <div className="text-[10px] text-[var(--text-muted)]">Admin</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-[var(--bg-border)] bg-[rgba(11,13,17,0.92)] backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="rounded border border-[var(--bg-border)] px-2 py-1 text-xs md:hidden"
                onClick={() => setOpen((v) => !v)}
                aria-label="Toggle navigation"
              >
                Menu
              </button>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
                  BuildGuard AI
                </div>
                <label className="mt-1 block text-xs text-[var(--text-muted)]">
                  Project
                  <select
                    className="ml-2 rounded border border-[var(--bg-border)] bg-[var(--bg-surface)] px-2 py-1 text-sm text-slate-100"
                    value={params.id}
                    onChange={(e) => {
                      window.location.href = `/projects/${e.target.value}`;
                    }}
                    aria-label="Project selector"
                  >
                    {(projects?.items ?? [project].filter(Boolean) as Project[]).map(
                      (p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      )
                    )}
                  </select>
                </label>
                <div className="mt-1 text-xs text-[var(--text-muted)]">
                  {project?.siteAddress ?? "—"}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="rounded border border-[var(--bg-border)] px-2.5 py-1.5 text-xs text-[var(--text-muted)]"
                aria-label="Notifications"
              >
                Notifications
              </button>
              <div className="flex items-center gap-2">
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2a3140] text-xs font-semibold"
                  aria-hidden
                >
                  PM
                </div>
                <div className="hidden text-xs sm:block">
                  <div className="text-slate-200">Admin</div>
                  <div className="text-[var(--text-muted)]">Project Manager</div>
                </div>
              </div>
            </div>
          </div>
        </header>
        <div className="px-4 py-6 md:px-8">{children}</div>
      </div>
    </div>
  );
}
