import { io, type Socket } from "socket.io-client";

import { API_BASE } from "@/lib/api-client";

let socket: Socket | null = null;

/**
 * Returns a shared Socket.io client connected to the API.
 * @returns Socket instance
 */
export function getSocket(): Socket {
  if (!socket) {
    socket = io(API_BASE, {
      transports: ["websocket", "polling"],
      autoConnect: true,
    });
  }
  return socket;
}

/**
 * Subscribes the socket to a project room.
 * @param projectId - Project id
 */
export function subscribeProject(projectId: string): void {
  getSocket().emit("subscribe:project", { projectId });
}
