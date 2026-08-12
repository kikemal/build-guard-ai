import { Image, StyleSheet, Text, View } from "react-native";

export function CameraThumb({
  label,
  uri,
}: {
  label: string;
  uri?: string | null;
}) {
  return (
    <View style={styles.card}>
      {uri ? (
        <Image source={{ uri }} style={styles.image} />
      ) : (
        <View style={[styles.image, styles.placeholder]}>
          <Text style={styles.muted}>No frame</Text>
        </View>
      )}
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "48%",
    marginBottom: 12,
  },
  image: {
    width: "100%",
    aspectRatio: 16 / 9,
    borderRadius: 8,
    backgroundColor: "#000",
  },
  placeholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  muted: {
    color: "#64748b",
    fontSize: 11,
  },
  label: {
    color: "#f1f5f9",
    marginTop: 6,
    fontSize: 12,
  },
});
