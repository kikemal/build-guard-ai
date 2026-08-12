import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: "#0d0f12" },
          headerTintColor: "#fbbf24",
          contentStyle: { backgroundColor: "#0d0f12" },
        }}
      />
    </>
  );
}
