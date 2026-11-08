import { expect, type Page, type Locator } from "@playwright/test";
export async function drag(
  page: Page,
  source: Locator,
  target: Locator,
  touch: boolean,
  cancel = false,
) {
  await source.evaluate((element) =>
    element.scrollIntoView({ block: "center", inline: "nearest" }),
  );
  const a = (await source.boundingBox())!,
    b = (await target.boundingBox())!;
  const x = a.x + a.width / 2,
    y = a.y + a.height / 2,
    endY = b.y + b.height / 2;
  if (touch) {
    const client = await page.context().newCDPSession(page);
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: endY }],
    });
    await expect(page.locator(".fitness-sort-source")).toHaveCount(1);
    await client.send("Input.dispatchTouchEvent", {
      type: cancel ? "touchCancel" : "touchEnd",
      touchPoints: [],
    });
    await client.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, endY, { steps: 5 });
    await expect(page.locator(".fitness-sort-source")).toHaveCount(1);
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();
  }
  await expect(page.locator(".fitness-sort-source")).toHaveCount(0);
}
