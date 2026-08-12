import { Pressable, StyleSheet, Text, View } from "react-native";

import type { MobileViolation } from "@/hooks/useAlerts";

export function ViolationAlert({
  violation,
  onPress,
}: {
  violation: MobileViolation;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.badge}>{violation.severity}</Text>
        <Text style={styles.time}>
          {new Date(violation.detectedAt).toLocaleTimeString()}
        </Text>
      </View>
      <Text style={styles.body}>{violation.description}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#3f1212",
    borderColor: "#ef4444",
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  badge: {
    color: "#fecaca",
    fontSize: 10,
    fontWeight: "700",
  },
  time: {
    color: "#94a3b8",
    fontSize: 10,
    fontFamily: "monospace",
  },
  body: {
    color: "#f1f5f9",
    fontSize: 13,
  },
});
