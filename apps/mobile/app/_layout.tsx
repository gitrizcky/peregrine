import React from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Runtime, useAuth, Boot } from "../src/runtime";
import { useColors } from "../src/ui";
import { NotificationLinks } from "../src/notifications";
function Navigation() {
  const { session, ready } = useAuth();
  const c = useColors();
  if (!ready) return <Boot />;
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.card },
          headerTintColor: c.text,
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Protected guard={!session}>
          <Stack.Screen name="login" options={{ title: "Peregrine" }} />
        </Stack.Protected>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="tasks/new" options={{ title: "New task" }} />
          <Stack.Screen name="tasks/[id]" options={{ title: "Task" }} />
          <Stack.Screen name="projects/[id]" options={{ title: "Project" }} />
          <Stack.Screen name="cycles/index" options={{ title: "Sprints" }} />
          <Stack.Screen name="cycles/[id]" options={{ title: "Sprint" }} />
          <Stack.Screen name="search" options={{ title: "Search" }} />
        </Stack.Protected>
      </Stack>
      <NotificationLinks />
    </>
  );
}
export default function RootLayout() {
  return (
    <Runtime>
      <Navigation />
    </Runtime>
  );
}
