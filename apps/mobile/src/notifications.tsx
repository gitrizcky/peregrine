import { useEffect, useRef, useState } from "react";
import { Alert, AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";
import Constants from "expo-constants";
import { router } from "expo-router";
import { createApiClient } from "@peregrine/api-client";
import { idSchema } from "@peregrine/types/mobile";
import { API_URL, useAuth } from "./runtime";
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});
export async function registerPush(token: string, requestPermission: boolean) {
  if (!Device.isDevice)
    throw new Error("Push notifications require a physical device.");
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;
  if (!projectId)
    throw new Error("Notifications are not configured for this build.");
  if (Platform.OS === "android")
    await Notifications.setNotificationChannelAsync("tasks", {
      name: "Task updates",
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && requestPermission)
    permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) {
    await createApiClient(API_URL, () => token).unregisterDevice();
    return false;
  }
  const pushToken = await Notifications.getExpoPushTokenAsync({ projectId });
  await createApiClient(API_URL, () => token).registerDevice(pushToken.data);
  return true;
}
export function NotificationLinks() {
  const { session, online } = useAuth();
  const [pending, setPending] = useState<string | null>(null);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    function received(response: Notifications.NotificationResponse | null) {
      if (
        !response ||
        seen.current === response.notification.request.identifier
      )
        return;
      const id = idSchema.safeParse(
        response.notification.request.content.data?.taskId,
      );
      if (id.success) {
        seen.current = response.notification.request.identifier;
        setPending(id.data);
      }
    }
    void Notifications.getLastNotificationResponseAsync().then(received);
    const listener =
      Notifications.addNotificationResponseReceivedListener(received);
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!session || !online) return;
    const refresh = () => {
      void registerPush(session.token, false).catch(() => undefined);
    };
    refresh();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    const tokenListener = Notifications.addPushTokenListener(refresh);
    return () => {
      listener.remove();
      tokenListener.remove();
    };
  }, [session, online]);
  useEffect(() => {
    if (!session || !online || !pending) return;
    let active = true;
    createApiClient(API_URL, () => session.token)
      .task(pending)
      .then(() => {
        if (active)
          router.push({ pathname: "/tasks/[id]", params: { id: pending } });
      })
      .catch(() => {
        if (active)
          Alert.alert(
            "Task unavailable",
            "This task may have been removed, or you no longer have access.",
          );
      })
      .finally(() => {
        if (active) {
          setPending(null);
          void Notifications.clearLastNotificationResponseAsync();
        }
      });
    return () => {
      active = false;
    };
  }, [session, online, pending]);
  return null;
}
