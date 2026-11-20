import { expect, type Page } from "@playwright/test";

export async function openSection(page: Page, name: string) {
  const navigation = page.getByRole("navigation", {
    name: "Main navigation",
    exact: true,
  });
  await expect(navigation).toBeVisible();
  const link = navigation.getByRole("link", { name, exact: true });
  if (await link.isVisible()) await link.click();
  else {
    await navigation.getByRole("button", { name: "More", exact: true }).click();
    await page
      .getByRole("dialog", { name: "More", exact: true })
      .getByRole("link", { name, exact: true })
      .click();
  }
}
