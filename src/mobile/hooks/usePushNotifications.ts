import * as Notifications from "expo-notifications";
import { useEffect } from "react";

import { mobileFetch } from "@/services/api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/**
 * Registers an Expo push token with the backend for the current foreman.
 * @param projectId - Project id
 * @param clerkId - Local/dev clerk id
 */
export function usePushNotifications(projectId: string, clerkId: string): void {
  useEffect(() => {
    if (!projectId) return;
    void (async () => {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== "granted") return;
      const token = (
        await Notifications.getExpoPushTokenAsync()
      ).data;
      await mobileFetch("/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          projectId,
          clerkId,
          fcmToken: token,
        }),
      });
    })();
  }, [projectId, clerkId]);
}
