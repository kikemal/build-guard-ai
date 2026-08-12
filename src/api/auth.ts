import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

/**
 * Registers JWT auth that skips /health and AUTH_DISABLED mode.
 * @param app - Fastify instance
 */
export function registerAuthHook(app: FastifyInstance): void {
  app.addHook("onRequest", async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.url === "/health" || request.url.startsWith("/health?")) {
      return;
    }

    if (process.env.AUTH_DISABLED === "true") {
      return;
    }

    try {
      await request.jwtVerify();
    } catch {
      return reply.status(401).send({
        code: "unauthorized",
        message: "Valid JWT required",
      });
    }
  });
}
