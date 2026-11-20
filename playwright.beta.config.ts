import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
/** Public beta gate: actual core scope, including retained-preview restrictions. */
export default defineConfig({
  ...base,
  metadata: { releaseScope: "core" },
  testMatch:
    /(?:routines|workout-favourites|creator-consistency|empty-states|domain-ui|fitness-library-polish|fitness-workout-cards|fitness-notes|form-focus|fitness-creator-layout|tasks|calendar-repeat-editor|calendar-time-format|branding|account-lifecycle|release-scope|isolation|calendar-navigation|calendar-editor-polish|calendar-domain-scheduling|calendar-repeating|calendar-redo|calendar-context-menu|calendar-release-correctness|timezone-consistency|calendar-reliability|fitness-complete-journey|fitness-workout-recovery|fitness-secondary-actions|fitness-result-corrections|fitness-advanced-polish|fitness-history-foundation|fitness-history-recovery|fitness-summary-polish|fitness-context-navigation)\.spec\.ts$/,
  projects: base.projects?.map((project) =>
    project.name === "tablet"
      ? {
          ...project,
          testMatch:
            /(?:workout-favourites|creator-consistency|empty-states|domain-ui|release-scope|calendar-release-correctness)\.spec\.ts$/,
        }
      : project,
  ),
  webServer: (Array.isArray(base.webServer)
    ? base.webServer
    : [base.webServer!]
  ).map((server) => ({
    ...server,
    env: { ...server.env, RELEASE_SCOPE: "core" },
  })),
});
