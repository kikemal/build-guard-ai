import { useEffect, useState } from "react";
import { Link } from "expo-router";
import { FlatList, StyleSheet, Text, View } from "react-native";

import { mobileFetch } from "@/services/api";

interface Project {
  id: string;
  name: string;
  siteAddress: string;
}

export default function ProjectsScreen() {
  const [items, setItems] = useState<Project[]>([]);

  useEffect(() => {
    void mobileFetch<{ items: Project[] }>("/projects").then((page) => {
      setItems(page.items);
    });
  }, []);

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Projects</Text>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Link href={`/projects/${item.id}`} style={styles.card}>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.addr}>{item.siteAddress}</Text>
          </Link>
        )}
        ListEmptyComponent={
          <Text style={styles.addr}>No projects. Start the API and seed data.</Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: 16 },
  title: { color: "#f1f5f9", fontSize: 22, fontWeight: "700", marginBottom: 12 },
  card: {
    backgroundColor: "#161920",
    borderColor: "#252830",
    borderWidth: 1,
    borderRadius: 8,
    padding: 14,
    marginBottom: 10,
  },
  name: { color: "#f1f5f9", fontSize: 16, fontWeight: "600" },
  addr: { color: "#64748b", marginTop: 4, fontSize: 12 },
});
