import * as Sentry from "@sentry/react";

/**
 * Tells us when the page breaks, and nothing about who it broke for. A room's code is in its address, and clicks
 * and requests could show what was said, so neither is ever sent.
 */
Sentry.init({
  // Public by design: it can only be used to send reports.
  dsn: "https://14cb14acaf87db754f0ce9d00cf26c65@o4511980924043264.ingest.de.sentry.io/4512649683206224",
  enabled: import.meta.env.PROD,
  dataCollection: { userInfo: false },
  maxBreadcrumbs: 0,
  beforeSend: ({ request: _address, user: _user, breadcrumbs: _clicks, ...event }) => event,
});

const report = Sentry.reactErrorHandler();
export const onFault = { onUncaughtError: report, onCaughtError: report, onRecoverableError: report };
