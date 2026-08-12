import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { CameraThumb } from "@/components/CameraThumb";
import { API_BASE, mobileFetch } from "@/services/api";

interface Camera {
  id: string;
  label: string;
}

export default function CamerasTab() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [cameras, setCameras] = useState<Camera[]>([]);

  useEffect(() => {
    if (!id) return;
    void mobileFetch<{ items: Camera[] }>(`/projects/${id}/cameras`).then(
      (page) => setCameras(page.items)
    );
  }, [id]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Cameras</Text>
      <View style={styles.grid}>
        {cameras.map((camera) => (
          <CameraThumb
            key={camera.id}
            label={camera.label}
            uri={`${API_BASE}/projects/${id}/cameras/${camera.id}/latest-frame`}
          />
        ))}
      </View>
      {cameras.length === 0 ? (
        <Text style={styles.empty}>No cameras on this project.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 16 },
  title: { color: "#f1f5f9", fontSize: 18, fontWeight: "700", marginBottom: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  empty: { color: "#64748b", marginTop: 20 },
});
