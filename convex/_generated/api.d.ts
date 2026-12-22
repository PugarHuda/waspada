/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as alerts from "../alerts.js";
import type * as callView from "../callView.js";
import type * as caller from "../caller.js";
import type * as calls from "../calls.js";
import type * as coach from "../coach.js";
import type * as crons from "../crons.js";
import type * as demo from "../demo.js";
import type * as engine from "../engine.js";
import type * as limits from "../limits.js";
import type * as model from "../model.js";
import type * as presence from "../presence.js";
import type * as rooms from "../rooms.js";
import type * as scenarios from "../scenarios.js";
import type * as scoring from "../scoring.js";
import type * as speech from "../speech.js";
import type * as stories from "../stories.js";
import type * as voice from "../voice.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  alerts: typeof alerts;
  callView: typeof callView;
  caller: typeof caller;
  calls: typeof calls;
  coach: typeof coach;
  crons: typeof crons;
  demo: typeof demo;
  engine: typeof engine;
  limits: typeof limits;
  model: typeof model;
  presence: typeof presence;
  rooms: typeof rooms;
  scenarios: typeof scenarios;
  scoring: typeof scoring;
  speech: typeof speech;
  stories: typeof stories;
  voice: typeof voice;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
  presence: import("@convex-dev/presence/_generated/component.js").ComponentApi<"presence">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
