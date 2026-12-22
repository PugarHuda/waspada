import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

// No sign-in, so these caps are deployment-wide. They bound cost, not one person's use.
export const limits = new RateLimiter(components.rateLimiter, {
  createRoom: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 120 },
  aiLine: { kind: "fixed window", rate: 600, period: HOUR },
  voiceToken: { kind: "fixed window", rate: 120, period: HOUR },
});
