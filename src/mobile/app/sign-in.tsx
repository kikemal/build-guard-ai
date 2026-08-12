import { Link } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

export default function SignInScreen() {
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Foreman sign-in</Text>
      <Text style={styles.body}>
        Local mode skips Clerk. Continue to projects to monitor Hot Zones.
      </Text>
      <Link href="/projects" style={styles.link}>
        Continue
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 24, justifyContent: "center" },
  title: { color: "#f1f5f9", fontSize: 24, fontWeight: "700" },
  body: { color: "#64748b", marginTop: 8, marginBottom: 20 },
  link: {
    backgroundColor: "#f59e0b",
    color: "#000",
    textAlign: "center",
    padding: 12,
    borderRadius: 8,
    overflow: "hidden",
    fontWeight: "600",
  },
});
