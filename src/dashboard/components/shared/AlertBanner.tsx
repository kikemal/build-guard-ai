"use client";

export function AlertBanner({ message }: { message: string }) {
  return (
    <div className="mb-4 rounded-md border border-[var(--violation)] bg-[#3f1212] px-4 py-3 text-sm text-[#fecaca]">
      {message}
    </div>
  );
}
