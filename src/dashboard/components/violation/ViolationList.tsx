"use client";

import type { Violation } from "@/lib/api-client";
import { ViolationCard } from "@/components/violation/ViolationCard";

export function ViolationList({
  violations,
  onAck,
  onOpen,
}: {
  violations: Violation[];
  onAck?: (id: string) => void;
  onOpen?: (v: Violation) => void;
}) {
  if (violations.length === 0) {
    return (
      <p className="text-sm text-[var(--text-muted)]">No violations yet.</p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {violations.map((v) => (
        <ViolationCard
          key={v.id}
          violation={v}
          onAck={onAck ? () => onAck(v.id) : undefined}
          onOpen={onOpen ? () => onOpen(v) : undefined}
        />
      ))}
    </div>
  );
}
