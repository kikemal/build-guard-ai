declare module "node-cron" {
  export interface ScheduledTask {
    start: () => void;
    stop: () => void;
  }

  export function schedule(
    expression: string,
    callback: () => void
  ): ScheduledTask;

  const cron: {
    schedule: typeof schedule;
  };

  export default cron;
}
