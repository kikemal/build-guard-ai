import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ViolationAlert } from "@/components/ViolationAlert";
import { useAlerts, type MobileViolation } from "@/hooks/useAlerts";
import { mobileFetch } from "@/services/api";

export default function AlertsTab() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, loading, refresh } = useAlerts(id);
  const [selected, setSelected] = useState<MobileViolation | null>(null);

  async function acknowledge() {
    if (!selected) return;
    await mobileFetch(`/projects/${id}/violations/${selected.id}/acknowledge`, {
      method: "POST",
      body: JSON.stringify({ notes: "Ack from mobile" }),
    });
    setSelected(null);
    await refresh();
  }

  return (
    <View style={styles.wrap}>
      <ScrollView
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={() => void refresh()} />
        }
      >
        {items.map((v) => (
          <ViolationAlert
            key={v.id}
            violation={v}
            onPress={() => setSelected(v)}
          />
        ))}
        {items.length === 0 && !loading ? (
          <Text style={styles.empty}>No open violations today.</Text>
        ) : null}
        {loading ? <ActivityIndicator color="#fbbf24" /> : null}
      </ScrollView>

      <Modal visible={Boolean(selected)} animationType="slide">
        <View style={styles.modal}>
          <Text style={styles.modalTitle}>Violation</Text>
          <Text style={styles.modalBody}>{selected?.description}</Text>
          <Pressable style={styles.ack} onPress={() => void acknowledge()}>
            <Text style={styles.ackText}>Acknowledge</Text>
          </Pressable>
          <Pressable onPress={() => setSelected(null)}>
            <Text style={styles.close}>Close</Text>
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 16 },
  empty: { color: "#64748b", textAlign: "center", marginTop: 40 },
  modal: {
    flex: 1,
    backgroundColor: "#0d0f12",
    padding: 24,
    justifyContent: "center",
  },
  modalTitle: { color: "#fbbf24", fontSize: 20, fontWeight: "700" },
  modalBody: { color: "#f1f5f9", marginVertical: 16 },
  ack: {
    backgroundColor: "#ef4444",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
  },
  ackText: { color: "#fff", fontWeight: "700" },
  close: {
    color: "#64748b",
    textAlign: "center",
    marginTop: 16,
  },
});
