import staticHosting from "@convex-dev/static-hosting/convex.config";
import { defineApp } from "convex/server";
import presence from "@convex-dev/presence/convex.config.js";
import workflow from "@convex-dev/workflow/convex.config.js";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";

const app = defineApp({ httpPrefix: "/api" });
app.use(staticHosting, { httpPrefix: "/" });
app.use(presence);
app.use(rateLimiter);
app.use(workflow);
export default app;
