"use client";

import { Stage, Layer, Rect, Text, Image as KonvaImage } from "react-konva";
import { useEffect, useMemo, useState } from "react";

import type { Task, Zone } from "@/lib/api-client";
import { useFloorPlanStore } from "@/hooks/useFloorPlanStore";

function useHtmlImage(url?: string | null) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!url) {
      setImage(null);
      return;
    }
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => setImage(img);
    img.src = url;
  }, [url]);
  return image;
}

export function FloorPlanCanvas({
  floorPlanUrl,
  zones,
  tasks,
  width = 900,
  height = 560,
}: {
  floorPlanUrl?: string | null;
  zones: Zone[];
  tasks: Task[];
  width?: number;
  height?: number;
}) {
  const image = useHtmlImage(floorPlanUrl);
  const hotZones = useFloorPlanStore((s) => s.hotZones);
  const violations = useFloorPlanStore((s) => s.violations);
  const activeZoneId = useFloorPlanStore((s) => s.activeZoneId);
  const setActiveZone = useFloorPlanStore((s) => s.setActiveZone);

  const hotIds = useMemo(
    () => new Set(hotZones.filter((h) => h.isActive).map((h) => h.zoneId)),
    [hotZones]
  );

  const violationZoneIds = useMemo(() => {
    // Map open violations to zones via description heuristics + active tasks
    return new Set(
      zones
        .filter((z) =>
          violations.some(
            (v) =>
              v.status === "OPEN" &&
              v.description.toLowerCase().includes(z.name.split(" ")[0]?.toLowerCase() ?? "")
          )
        )
        .map((z) => z.id)
    );
  }, [zones, violations]);

  const tradeByZone = useMemo(() => {
    const map = new Map<string, string>();
    for (const task of tasks) {
      if (!task.zoneId) continue;
      if (task.status === "COMPLETED") continue;
      map.set(task.zoneId, task.tradeType);
    }
    return map;
  }, [tasks]);

  return (
    <div className="overflow-hidden rounded-md border border-[var(--bg-border)] bg-[#0a0c0f]">
      <Stage width={width} height={height}>
        <Layer>
          {image ? (
            <KonvaImage image={image} width={width} height={height} />
          ) : (
            <Rect width={width} height={height} fill="#111318" />
          )}
          {zones.map((zone) => {
            const x = (zone.x / 100) * width;
            const y = (zone.y / 100) * height;
            const w = (zone.width / 100) * width;
            const h = (zone.height / 100) * height;
            const isHot = hotIds.has(zone.id);
            const isViolation = violationZoneIds.has(zone.id);
            const fill = isViolation
              ? "rgba(239,68,68,0.45)"
              : isHot
                ? "rgba(251,191,36,0.35)"
                : "rgba(100,100,100,0.2)";
            const stroke = isViolation
              ? "#ef4444"
              : isHot
                ? "#fbbf24"
                : "#64748b";
            return (
              <Rect
                key={zone.id}
                x={x}
                y={y}
                width={w}
                height={h}
                fill={fill}
                stroke={activeZoneId === zone.id ? "#f8fafc" : stroke}
                strokeWidth={activeZoneId === zone.id ? 3 : 2}
                onClick={() => setActiveZone(zone.id)}
                onTap={() => setActiveZone(zone.id)}
              />
            );
          })}
          {zones.map((zone) => {
            const x = (zone.x / 100) * width + 8;
            const y = (zone.y / 100) * height + 8;
            const trade = tradeByZone.get(zone.id) ?? "—";
            return (
              <Text
                key={`${zone.id}-label`}
                x={x}
                y={y}
                text={`${zone.name}\n${trade}`}
                fontSize={12}
                fontFamily="JetBrains Mono"
                fill="#f1f5f9"
              />
            );
          })}
        </Layer>
      </Stage>
    </div>
  );
}
