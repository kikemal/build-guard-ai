import { z } from "zod";
import type { FastifyInstance } from "fastify";

import { AppError } from "@/lib/errors.js";
import { prisma } from "@/lib/prisma.js";

/**
 * Registers user profile routes (FCM token registration).
 * @param app - Fastify instance
 */
export async function registerUserRoutes(app: FastifyInstance): Promise<void> {
  app.patch("/users/me", async (request, reply) => {
    const body = z
      .object({
        clerkId: z.string().min(1).optional(),
        fcmToken: z.string().min(1).optional(),
        phone: z.string().min(1).optional(),
        projectId: z.string().min(1).optional(),
      })
      .parse(request.body);

    const auth = request.user as { sub?: string } | undefined;
    const clerkId = body.clerkId ?? auth?.sub;
    if (!clerkId) {
      throw new AppError(
        "clerk_id_required",
        "clerkId is required when JWT subject is missing",
        400
      );
    }

    if (!body.projectId) {
      throw new AppError("project_id_required", "projectId is required", 400);
    }

    const user = await prisma.projectUser.upsert({
      where: {
        projectId_clerkId: {
          projectId: body.projectId,
          clerkId,
        },
      },
      create: {
        projectId: body.projectId,
        clerkId,
        role: "FOREMAN",
        ...(body.fcmToken !== undefined ? { fcmToken: body.fcmToken } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
      },
      update: {
        ...(body.fcmToken !== undefined ? { fcmToken: body.fcmToken } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
      },
    });

    return reply.send(user);
  });
}
