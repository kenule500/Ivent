/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as analytics from "../analytics.js";
import type * as analyticsFilters from "../analyticsFilters.js";
import type * as announcementAudience from "../announcementAudience.js";
import type * as announcements from "../announcements.js";
import type * as announcementsNode from "../announcementsNode.js";
import type * as audit from "../audit.js";
import type * as commandCenter from "../commandCenter.js";
import type * as crons from "../crons.js";
import type * as dashboard from "../dashboard.js";
import type * as emailLog from "../emailLog.js";
import type * as emailService from "../emailService.js";
import type * as emails from "../emails.js";
import type * as eventAccess from "../eventAccess.js";
import type * as eventEditing from "../eventEditing.js";
import type * as eventFields from "../eventFields.js";
import type * as eventTeam from "../eventTeam.js";
import type * as eventTeamNode from "../eventTeamNode.js";
import type * as events from "../events.js";
import type * as explore from "../explore.js";
import type * as exports from "../exports.js";
import type * as feedback from "../feedback.js";
import type * as health from "../health.js";
import type * as helpers from "../helpers.js";
import type * as lifecycleEmails from "../lifecycleEmails.js";
import type * as lifecycleSweeps from "../lifecycleSweeps.js";
import type * as lifecycleTemplates from "../lifecycleTemplates.js";
import type * as mailtrap from "../mailtrap.js";
import type * as mailtrapNode from "../mailtrapNode.js";
import type * as organizerProfiles from "../organizerProfiles.js";
import type * as organizerVerification from "../organizerVerification.js";
import type * as platform from "../platform.js";
import type * as platformData from "../platformData.js";
import type * as rateLimiter from "../rateLimiter.js";
import type * as registrationQuestions from "../registrationQuestions.js";
import type * as registrations from "../registrations.js";
import type * as reports from "../reports.js";
import type * as search from "../search.js";
import type * as seed from "../seed.js";
import type * as settings from "../settings.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  analytics: typeof analytics;
  analyticsFilters: typeof analyticsFilters;
  announcementAudience: typeof announcementAudience;
  announcements: typeof announcements;
  announcementsNode: typeof announcementsNode;
  audit: typeof audit;
  commandCenter: typeof commandCenter;
  crons: typeof crons;
  dashboard: typeof dashboard;
  emailLog: typeof emailLog;
  emailService: typeof emailService;
  emails: typeof emails;
  eventAccess: typeof eventAccess;
  eventEditing: typeof eventEditing;
  eventFields: typeof eventFields;
  eventTeam: typeof eventTeam;
  eventTeamNode: typeof eventTeamNode;
  events: typeof events;
  explore: typeof explore;
  exports: typeof exports;
  feedback: typeof feedback;
  health: typeof health;
  helpers: typeof helpers;
  lifecycleEmails: typeof lifecycleEmails;
  lifecycleSweeps: typeof lifecycleSweeps;
  lifecycleTemplates: typeof lifecycleTemplates;
  mailtrap: typeof mailtrap;
  mailtrapNode: typeof mailtrapNode;
  organizerProfiles: typeof organizerProfiles;
  organizerVerification: typeof organizerVerification;
  platform: typeof platform;
  platformData: typeof platformData;
  rateLimiter: typeof rateLimiter;
  registrationQuestions: typeof registrationQuestions;
  registrations: typeof registrations;
  reports: typeof reports;
  search: typeof search;
  seed: typeof seed;
  settings: typeof settings;
  users: typeof users;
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
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
