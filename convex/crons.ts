import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("refresh scam alerts", { hours: 24 }, internal.alerts.refresh, {});
crons.interval("delete old drills", { hours: 1 }, internal.rooms.cleanUp, {});
export default crons;
