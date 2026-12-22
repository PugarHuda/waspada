import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

// The per-room limits are passed the room id, so one family can't use up everyone's share.
export const limits = new RateLimiter(components.rateLimiter, {
  createRoom: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 120 },
  aiLinePerRoom: { kind: "token bucket", rate: 40, period: HOUR, capacity: 40 },
  aiLine: { kind: "fixed window", rate: 1200, period: HOUR },
  // The free plan allows 50 text-to-speech requests a minute. Repeated lines come from the cache.
  speechPerRoom: { kind: "token bucket", rate: 60, period: HOUR, capacity: 60 },
  speech: { kind: "token bucket", rate: 40, period: MINUTE, capacity: 40 },
  voicePerRoom: { kind: "token bucket", rate: 8, period: HOUR, capacity: 8 },
  voice: { kind: "fixed window", rate: 400, period: HOUR },
});
