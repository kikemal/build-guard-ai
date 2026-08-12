import type { FastifyRequest } from "fastify";

import { prisma } from "@/lib/prisma.js";

export const DEFAULT_ORG_SLUG = "default-pilot";

/**
 * Ensures the default pilot organisation exists and returns its id.
 * @returns Organisation id
 */
export async function ensureDefaultOrgId(): Promise<string> {
  const existing = await prisma.organisation.findUnique({
    where: { slug: DEFAULT_ORG_SLUG },
  });
  if (existing) return existing.id;

  const created = await prisma.organisation.create({
    data: {
      name: "Default Pilot Org",
      slug: DEFAULT_ORG_SLUG,
      plan: "TRIAL",
    },
  });
  return created.id;
}

/**
 * Resolves orgId from JWT claims or falls back to the default org.
 * @param request - Fastify request
 * @returns Organisation id
 */
export async function resolveOrgId(request: FastifyRequest): Promise<string> {
  const user = request.user as { orgId?: string; org_id?: string } | undefined;
  const claimed = user?.orgId ?? user?.org_id;
  if (claimed) return claimed;
  return ensureDefaultOrgId();
}

/**
 * Asserts a project belongs to the given organisation.
 * @param projectId - Project id
 * @param orgId - Organisation id
 * @returns true when owned
 */
export async function projectBelongsToOrg(
  projectId: string,
  orgId: string
): Promise<boolean> {
  const project = await prisma.project.findFirst({
    where: { id: projectId, orgId, deletedAt: null },
    select: { id: true },
  });
  return Boolean(project);
}
