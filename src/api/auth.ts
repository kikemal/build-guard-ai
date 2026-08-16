import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

/**
 * Registers JWT auth that skips health/metrics/device sync routes and AUTH_DISABLED.
 * @param app - Fastify instance
 */
export function registerAuthHook(app: FastifyInstance): void {
  app.addHook("onRequest", async (request: FastifyRequest, reply: FastifyReply) => {
    const url = request.url.split("?")[0] ?? request.url;
    if (url === "/" || url === "/health" || url === "/metrics") {
      return;
    }
    if (url.startsWith("/media/")) {
      return;
    }
    if (url.startsWith("/streams/")) {
      return;
    }
    if (url === "/demo/run" || url === "/demo/reset") {
      return;
    }
    if (/^\/projects\/[^/]+\/demo\/(run|reset)$/.test(url)) {
      return;
    }
    if (/^\/projects\/[^/]+\/violations\/[^/]+\/evidence$/.test(url)) {
      return;
    }
    if (/^\/projects\/[^/]+\/dashboard$/.test(url)) {
      return;
    }
    if (/^\/projects\/[^/]+\/hot-zone$/.test(url)) {
      return;
    }
    if (/^\/devices\/[^/]+\/(config|sync)$/.test(url)) {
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
