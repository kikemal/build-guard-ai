import { useEffect, useMemo, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { HotZoneMap, type MobileZone } from "@/components/HotZoneMap";
import { useAlerts } from "@/hooks/useAlerts";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { mobileFetch } from "@/services/api";

export default function HotZoneTab() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [zones, setZones] = useState<MobileZone[]>([]);
  const [hotIds, setHotIds] = useState<string[]>([]);
  const [banner, setBanner] = useState("Loading Hot Zone…");
  const [tasks, setTasks] = useState<Array<{ name: string; tradeType: string }>>(
    []
  );
  const { items: alerts } = useAlerts(id);
  usePushNotifications(id, "user_foreman_mobile");

  useEffect(() => {
    if (!id) return;
    void (async () => {
      const project = await mobileFetch<{
        zones?: MobileZone[];
        tasks?: Array<{
          name: string;
          tradeType: string;
          zoneId?: string | null;
          status: string;
        }>;
      }>(`/projects/${id}`);
      const hot = await mobileFetch<{
        items: Array<{ zoneId: string; isActive: boolean; zone: { name: string } }>;
      }>(`/projects/${id}/hot-zones`);
      setZones(project.zones ?? []);
      const active = hot.items.filter((h) => h.isActive);
      setHotIds(active.map((h) => h.zoneId));
      const hotName = active[0]?.zone.name ?? "None";
      const trade =
        (project.tasks ?? []).find(
          (t) => t.zoneId === active[0]?.zoneId && t.status !== "COMPLETED"
        )?.tradeType ?? "GENERAL";
      setBanner(`TODAY'S HOT ZONE: ${hotName} — ${trade}`);
      setTasks(
        (project.tasks ?? [])
          .filter((t) => t.zoneId && hotIds.includes(t.zoneId) || active.some((a) => a.zoneId === t.zoneId))
          .map((t) => ({ name: t.name, tradeType: t.tradeType }))
      );
    })();
  }, [id]);

  const openCount = useMemo(
    () => alerts.filter((a) => a.status === "OPEN").length,
    [alerts]
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.banner}>
        <Text style={styles.bannerText}>{banner}</Text>
        {openCount > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{openCount}</Text>
          </View>
        ) : null}
      </View>
      <HotZoneMap zones={zones} hotZoneIds={hotIds} />
      <Text style={styles.section}>Approved tasks today</Text>
      {tasks.map((task) => (
        <View key={task.name} style={styles.task}>
          <Text style={styles.check}>☐</Text>
          <Text style={styles.taskText}>
            {task.name} · {task.tradeType}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 16 },
  banner: {
    backgroundColor: "#78350f",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  bannerText: { color: "#fde68a", fontWeight: "700", flex: 1, marginRight: 8 },
  badge: {
    backgroundColor: "#ef4444",
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  badgeText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  section: {
    color: "#64748b",
    marginTop: 16,
    marginBottom: 8,
    textTransform: "uppercase",
    fontSize: 11,
    letterSpacing: 1,
  },
  task: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  check: { color: "#fbbf24", marginRight: 8 },
  taskText: { color: "#f1f5f9" },
});
