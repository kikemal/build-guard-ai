export type SequenceDecision = "VALID" | "WARNING" | "VIOLATION";

export interface SequenceEngineInput {
  zoneName: string;
  allowedWork: string[];
  blockedWork: string[];
  currentTaskName: string | null;
  detections: Array<{ class_name: string; confidence: number }>;
}

export interface SequenceEngineResult {
  decision: SequenceDecision;
  expected: string[];
  detected: string[];
  reason: string;
  confidence: number;
  violationType: "OUT_OF_SEQUENCE" | "BLOCKED_TASK" | "UNAUTHORIZED_WORK" | "UNKNOWN_ACTIVITY";
}

const CLASS_TO_TRADE: Record<string, string> = {
  drywall: "DRYWALL",
  electrical: "ELECTRICAL",
  electrical_conduit: "ELECTRICAL",
  pipe: "PLUMBING",
  plumbing_pipe: "PLUMBING",
  concrete: "CONCRETE",
  concrete_pour: "CONCRETE",
  rebar: "STRUCTURAL",
  steel: "STRUCTURAL",
  brick: "MASONRY",
  masonry_block: "MASONRY",
  hvac: "HVAC",
  duct: "HVAC",
  worker: "GENERAL",
  person: "GENERAL",
  machinery: "GENERAL",
};

/**
 * Maps a detection class to a construction trade.
 * @param className - Detection class
 * @returns Trade string or null
 */
export function tradeForClass(className: string): string | null {
  return CLASS_TO_TRADE[className.toLowerCase()] ?? null;
}

/**
 * Core SequenceEngine: compares AI detections against allowed scheduled work.
 * @param input - Zone schedule + detections
 * @returns Transparent sequence decision
 */
export function evaluateSequence(input: SequenceEngineInput): SequenceEngineResult {
  const detectedTrades = [
    ...new Set(
      input.detections
        .map((d) => tradeForClass(d.class_name))
        .filter((t): t is string => !!t && t !== "GENERAL")
    ),
  ];
  const confidence =
    input.detections.reduce((max, d) => Math.max(max, d.confidence), 0) || 0;

  const expected = input.allowedWork.map((t) => t.toUpperCase());
  const blocked = input.blockedWork.map((t) => t.toUpperCase());

  if (detectedTrades.length === 0) {
    return {
      decision: "WARNING",
      expected,
      detected: [],
      reason: "No construction trade detected with sufficient confidence.",
      confidence,
      violationType: "UNKNOWN_ACTIVITY",
    };
  }

  const conflicting = detectedTrades.filter(
    (t) => !expected.includes(t) || blocked.includes(t)
  );

  if (conflicting.length === 0) {
    return {
      decision: "VALID",
      expected,
      detected: detectedTrades,
      reason: `AI detected ${detectedTrades.join(", ")} which matches allowed work.`,
      confidence,
      violationType: "OUT_OF_SEQUENCE",
    };
  }

  const primary = conflicting[0] ?? detectedTrades[0] ?? "UNKNOWN";
  const current = input.currentTaskName ?? expected[0] ?? "scheduled work";
  return {
    decision: "VIOLATION",
    expected,
    detected: detectedTrades,
    reason: `${primary} detected before ${current} was completed. Potential Sequence Violation in ${input.zoneName}.`,
    confidence,
    violationType: blocked.includes(primary)
      ? "BLOCKED_TASK"
      : "OUT_OF_SEQUENCE",
  };
}
