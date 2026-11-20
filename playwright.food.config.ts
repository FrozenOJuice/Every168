import { defineConfig } from "@playwright/test";
import base from "./playwright.beta.config";
export default defineConfig({
  ...base,
  use: { ...base.use, actionTimeout: 10000 },
  testMatch:
    /(?:food-continuity|full-nutrition|meal-creation-flow|food-meal-cards|food-groceries|food-history|grocery-scheduling|calendar-domain-scheduling|day-panel-sizing|meal-scheduling|foods-library|meal-creator|domain-ui|food-ui-standards|everyday-food|food-day-panel|food-reliability|food-navigation|food-organisation|food-today-design|food-catalogue|workspace-navigation)\.spec\.ts$/,
  projects: base.projects?.filter((p) => p.name !== "tablet"),
});
