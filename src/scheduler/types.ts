export interface RawTask {
  externalId: string;
  name: string;
  tradeType: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  predecessorIds: string[];
}

export interface ParsedSchedule {
  tasks: RawTask[];
  projectName: string;
  startDate: Date;
  endDate: Date;
}

export interface HotZoneReason {
  zoneId: string;
  zoneName: string;
  isHot: boolean;
  reasoning: string;
  taskExternalIds: string[];
}

export interface HotZoneComputation {
  projectId: string;
  date: Date;
  zoneIds: string[];
  zones: HotZoneReason[];
}
