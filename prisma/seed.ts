import "dotenv/config";

import { addDays, startOfDay, subDays } from "date-fns";

import { prisma } from "../src/lib/prisma.js";
import { computeHotZones } from "../src/scheduler/hot-zone-engine.js";

/**
 * Seeds Addis Tower Demo for the hackathon MVP workflow.
 */
async function main(): Promise<void> {
  await prisma.detection.deleteMany();
  await prisma.report.deleteMany();
  await prisma.device.deleteMany();
  await prisma.violation.deleteMany();
  await prisma.media.deleteMany();
  await prisma.capturedFrame.deleteMany();
  await prisma.camera.deleteMany();
  await prisma.hotZone.deleteMany();
  await prisma.taskDependency.deleteMany();
  await prisma.task.deleteMany();
  await prisma.zone.deleteMany();
  await prisma.projectUser.deleteMany();
  await prisma.project.deleteMany();
  await prisma.orgMember.deleteMany();
  await prisma.organisation.deleteMany();

  const today = startOfDay(new Date());

  const org = await prisma.organisation.create({
    data: {
      name: "Default Pilot Org",
      slug: "default-pilot",
      plan: "TRIAL",
    },
  });

  const project = await prisma.project.create({
    data: {
      orgId: org.id,
      name: "Addis Tower Demo",
      siteAddress: "Bole Road, Addis Ababa, Ethiopia",
      startDate: subDays(today, 14),
      endDate: addDays(today, 60),
      floorPlanUrl: "/demo/floor-plan.png",
    },
  });

  const [zoneA1, zoneB3, zoneC2, zoneD4] = await Promise.all([
    prisma.zone.create({
      data: {
        projectId: project.id,
        name: "A1",
        x: 0,
        y: 0,
        width: 33,
        height: 50,
        floor: 4,
      },
    }),
    prisma.zone.create({
      data: {
        projectId: project.id,
        name: "B3",
        x: 33,
        y: 0,
        width: 34,
        height: 50,
        floor: 4,
      },
    }),
    prisma.zone.create({
      data: {
        projectId: project.id,
        name: "C2",
        x: 67,
        y: 0,
        width: 33,
        height: 50,
        floor: 4,
      },
    }),
    prisma.zone.create({
      data: {
        projectId: project.id,
        name: "D4",
        x: 0,
        y: 50,
        width: 50,
        height: 50,
        floor: 4,
      },
    }),
  ]);

  const taskDefs = [
    {
      externalId: "T001",
      name: "Electrical Rough-In",
      tradeType: "ELECTRICAL",
      start: subDays(today, 10),
      end: subDays(today, 3),
      status: "COMPLETED" as const,
      zoneId: zoneB3.id,
      preds: [] as string[],
    },
    {
      externalId: "T002",
      name: "Plumbing Rough-In",
      tradeType: "PLUMBING",
      start: subDays(today, 8),
      end: subDays(today, 2),
      status: "COMPLETED" as const,
      zoneId: zoneB3.id,
      preds: [] as string[],
    },
    {
      externalId: "T003",
      name: "Electrical Inspection",
      tradeType: "ELECTRICAL",
      start: subDays(today, 1),
      end: addDays(today, 1),
      status: "READY" as const,
      zoneId: zoneB3.id,
      preds: ["T001"],
    },
    {
      externalId: "T004",
      name: "Drywall Installation",
      tradeType: "DRYWALL",
      start: addDays(today, 1),
      end: addDays(today, 5),
      status: "BLOCKED" as const,
      zoneId: zoneB3.id,
      preds: ["T003"],
    },
    {
      externalId: "T005",
      name: "Painting",
      tradeType: "PAINTING",
      start: addDays(today, 5),
      end: addDays(today, 8),
      status: "BLOCKED" as const,
      zoneId: zoneB3.id,
      preds: ["T004"],
    },
    {
      externalId: "T006",
      name: "Plumbing Rough-In C2",
      tradeType: "PLUMBING",
      start: subDays(today, 1),
      end: addDays(today, 2),
      status: "IN_PROGRESS" as const,
      zoneId: zoneC2.id,
      preds: [] as string[],
    },
  ];

  const idByExternal = new Map<string, string>();
  for (const def of taskDefs) {
    const task = await prisma.task.create({
      data: {
        projectId: project.id,
        externalId: def.externalId,
        name: def.name,
        tradeType: def.tradeType,
        scheduledStart: def.start,
        scheduledEnd: def.end,
        status: def.status,
        zoneId: def.zoneId,
      },
    });
    idByExternal.set(def.externalId, task.id);
  }

  for (const def of taskDefs) {
    for (const pred of def.preds) {
      const predecessorId = idByExternal.get(pred);
      const successorId = idByExternal.get(def.externalId);
      if (!predecessorId || !successorId) continue;
      await prisma.taskDependency.create({
        data: {
          predecessorId,
          successorId,
          dependencyType: "FINISH_TO_START",
        },
      });
    }
  }

  await prisma.camera.createMany({
    data: [
      {
        projectId: project.id,
        zoneId: zoneB3.id,
        rtspUrl: "demo://fixtures/demo/violation-drywall.jpg",
        label: "Camera 01",
        location: "Floor 4 — Hot Zone B3",
        floor: 4,
        streamPath: "cam-b3",
        sourceType: "DEMO",
        status: "ONLINE",
        isActive: true,
        lastSeenAt: new Date(),
      },
      {
        projectId: project.id,
        zoneId: zoneC2.id,
        rtspUrl: "demo://fixtures/demo/electrical-early.jpg",
        label: "Camera 02",
        location: "Floor 4 — Zone C2",
        floor: 4,
        streamPath: "cam-c2",
        sourceType: "DEMO",
        status: "ONLINE",
        isActive: true,
        lastSeenAt: new Date(),
      },
    ],
  });

  await prisma.projectUser.create({
    data: {
      projectId: project.id,
      clerkId: "user_foreman_seed",
      role: "FOREMAN",
      phone: process.env.FOREMAN_PHONE ?? null,
      fcmToken: process.env.FOREMAN_FCM_TOKEN ?? null,
    },
  });

  const hot = await computeHotZones(project.id, today, prisma);

  console.log(`Seeded project ${project.id} (Addis Tower Demo)`);
  console.log(`Zones: A1=${zoneA1.id} B3=${zoneB3.id} C2=${zoneC2.id} D4=${zoneD4.id}`);
  console.log(
    `Hot zones today: ${hot.zones.filter((z) => z.isHot).map((z) => z.zoneName).join(", ") || "(none)"}`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
