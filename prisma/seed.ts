import "dotenv/config";

import { addDays, startOfDay, subDays } from "date-fns";

import { prisma } from "../src/lib/prisma.js";
import { computeHotZones } from "../src/scheduler/hot-zone-engine.js";

/**
 * Seeds a realistic Addis Tower demo project.
 */
async function main(): Promise<void> {
  await prisma.report.deleteMany();
  await prisma.device.deleteMany();
  await prisma.violation.deleteMany();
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
      name: "Addis Tower — Block C",
      siteAddress: "Bole Road, Addis Ababa, Ethiopia",
      startDate: subDays(today, 14),
      endDate: addDays(today, 60),
    },
  });

  const [zoneEast, zoneWest, zoneCore] = await Promise.all([
    prisma.zone.create({
      data: {
        projectId: project.id,
        name: "Ground Floor East",
        x: 50,
        y: 0,
        width: 50,
        height: 50,
        floor: 1,
      },
    }),
    prisma.zone.create({
      data: {
        projectId: project.id,
        name: "Ground Floor West",
        x: 0,
        y: 0,
        width: 50,
        height: 50,
        floor: 1,
      },
    }),
    prisma.zone.create({
      data: {
        projectId: project.id,
        name: "Level 1 Core",
        x: 25,
        y: 25,
        width: 50,
        height: 50,
        floor: 2,
      },
    }),
  ]);

  const taskDefs = [
    {
      externalId: "T001",
      name: "Site Clearance",
      tradeType: "CIVIL",
      start: subDays(today, 14),
      end: subDays(today, 10),
      status: "COMPLETED" as const,
      zoneId: zoneWest.id,
      preds: [] as string[],
    },
    {
      externalId: "T002",
      name: "Foundation Excavation",
      tradeType: "CIVIL",
      start: subDays(today, 10),
      end: subDays(today, 6),
      status: "COMPLETED" as const,
      zoneId: zoneWest.id,
      preds: ["T001"],
    },
    {
      externalId: "T003",
      name: "Rebar Installation",
      tradeType: "CONCRETE",
      start: subDays(today, 6),
      end: subDays(today, 3),
      status: "COMPLETED" as const,
      zoneId: zoneEast.id,
      preds: ["T002"],
    },
    {
      externalId: "T004",
      name: "Foundation Pour",
      tradeType: "CONCRETE",
      start: subDays(today, 3),
      end: subDays(today, 1),
      status: "COMPLETED" as const,
      zoneId: zoneEast.id,
      preds: ["T003"],
    },
    {
      externalId: "T005",
      name: "Ground Floor Slab",
      tradeType: "CONCRETE",
      start: subDays(today, 1),
      end: addDays(today, 2),
      status: "IN_PROGRESS" as const,
      zoneId: zoneEast.id,
      preds: ["T004"],
    },
    {
      externalId: "T006",
      name: "Electrical Conduit — GF",
      tradeType: "ELECTRICAL",
      start: addDays(today, 2),
      end: addDays(today, 6),
      status: "PENDING" as const,
      zoneId: zoneEast.id,
      preds: ["T005"],
    },
    {
      externalId: "T007",
      name: "Plumbing Rough-In — GF",
      tradeType: "PLUMBING",
      start: addDays(today, 2),
      end: addDays(today, 6),
      status: "PENDING" as const,
      zoneId: zoneWest.id,
      preds: ["T005"],
    },
    {
      externalId: "T008",
      name: "Wall Framing",
      tradeType: "CARPENTRY",
      start: addDays(today, 6),
      end: addDays(today, 12),
      status: "PENDING" as const,
      zoneId: zoneCore.id,
      preds: ["T006", "T007"],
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
        data: { predecessorId, successorId },
      });
    }
  }

  await prisma.camera.createMany({
    data: [
      {
        projectId: project.id,
        zoneId: zoneEast.id,
        rtspUrl: "rtsp://192.168.1.10:554/stream1",
        label: "GF-East Cam 1",
      },
      {
        projectId: project.id,
        zoneId: zoneEast.id,
        rtspUrl: "rtsp://192.168.1.11:554/stream1",
        label: "GF-East Cam 2",
      },
    ],
  });

  await prisma.projectUser.create({
    data: {
      projectId: project.id,
      clerkId: "user_foreman_seed",
      role: "FOREMAN",
    },
  });

  const hot = await computeHotZones(project.id, today, prisma);

  console.log(`Seeded project ${project.id}`);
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
