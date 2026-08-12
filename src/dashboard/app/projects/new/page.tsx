"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PageHeader } from "@/components/shared/PageHeader";
import { apiFetch } from "@/lib/api-client";

export default function NewProjectPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(formData: FormData) {
    setBusy(true);
    setError(null);
    try {
      const body = {
        name: String(formData.get("name") ?? ""),
        siteAddress: String(formData.get("siteAddress") ?? ""),
        startDate: String(formData.get("startDate") ?? ""),
        endDate: String(formData.get("endDate") ?? ""),
      };
      const project = await apiFetch<{ id: string }>("/projects", {
        method: "POST",
        body: JSON.stringify(body),
      });
      router.push(`/projects/${project.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl px-6 py-8">
      <PageHeader title="New project" subtitle="Create a site to monitor" />
      <form action={onSubmit} className="space-y-4">
        <label className="block text-sm">
          Name
          <input
            name="name"
            required
            className="mt-1 w-full rounded border border-[var(--bg-border)] bg-[var(--bg-surface)] px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Site address
          <input
            name="siteAddress"
            required
            className="mt-1 w-full rounded border border-[var(--bg-border)] bg-[var(--bg-surface)] px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          Start date
          <input
            type="date"
            name="startDate"
            required
            className="mt-1 w-full rounded border border-[var(--bg-border)] bg-[var(--bg-surface)] px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          End date
          <input
            type="date"
            name="endDate"
            required
            className="mt-1 w-full rounded border border-[var(--bg-border)] bg-[var(--bg-surface)] px-3 py-2"
          />
        </label>
        {error ? <p className="text-sm text-[var(--violation)]">{error}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-[var(--accent)] px-4 py-2 font-medium text-black disabled:opacity-50"
        >
          Create
        </button>
      </form>
    </main>
  );
}
