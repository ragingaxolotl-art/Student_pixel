import { test, expect, Page } from "@playwright/test";
import { openEditor, clickTool, undo, redo } from "./editor-helpers";

async function seed(page: Page) {
  await openEditor(page);
  await page.evaluate(() => {
    const s = window.pskl,
      f = new s.model.Frame(32, 32);
    for (let y = 10; y < 18; y++)
      for (let x = 10; x < 18; x++)
        f.setPixel(x, y, y < 14 ? "#ff6633" : "#33ff99");
    f.setPixel(7, 12, "#707070");
    const layer = s.model.Layer.fromFrames("Cat", [f, f.clone()]);
    s.app.piskelController.setPiskel(
      s.model.Piskel.fromLayers([layer], 12, {
        name: "Animation test",
        description: ""
      })
    );
  });
  await page.waitForTimeout(220);
}
const pixels = (page: Page) =>
  page.evaluate(
    () =>
      Array.from(
        window.pskl.app.piskelController.getCurrentFrame().pixels
      ) as number[]
  );
async function drag(
  page: Page,
  x: number,
  y: number,
  u: number,
  v: number,
  release = true
) {
  const [a, b] = await page.evaluate(
    ([x, y, u, v]) => {
      const d = window.pskl.app.drawingController;
      return [d.getScreenCoordinates(x, y), d.getScreenCoordinates(u, v)];
    },
    [x, y, u, v]
  );
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
  if (release) await page.mouse.up();
}

test("Student has no animation tool or controls", async ({ page }) => {
  await page.goto("./?editor=normal");
  const root = page.frameLocator("#normal-piskel-editor");
  await expect(root.locator('[data-tool-id="tool-pen"]')).toBeVisible();
  await expect(
    root.locator(".icon-tool-animation,#animation-options")
  ).toHaveCount(0);
});

test("brush adds and subtracts parts before a selective smear, with cancel and history", async ({
  page
}) => {
  await seed(page);
  const before = await pixels(page);
  await clickTool(page, "tool-animation");
  const bar = page.locator("#animation-options");
  await expect(bar).toBeVisible();
  await bar.locator("[data-brush]").selectOption("1");
  await drag(page, 10, 10, 10, 17);
  await bar.locator("[data-action=subtract]").click();
  await drag(page, 10, 13, 10, 14);
  expect(
    await page.evaluate(
      () => window.pskl.app.selectionManager.currentSelection.pixels.length
    )
  ).toBe(6);
  await bar.locator("[data-effect=smear]").click();
  await bar.locator("[data-variation]").fill("0");
  await drag(page, 10, 10, 3, 10, false);
  expect(await pixels(page)).toEqual(before);
  expect(
    await page.evaluate(
      () =>
        window.pskl.app.drawingController.currentToolBehavior.drag.preview
          .pixels[10 * 32 + 4]
    )
  ).toBe(before[10 * 32 + 10]);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await pixels(page)).toEqual(before);
  await drag(page, 10, 10, 3, 10);
  const after = await pixels(page);
  for (let i = 0; i < before.length; i++) {
    const x = i % 32,
      y = Math.floor(i / 32);
    expect(after[i]).toBe(
      x >= 3 && x < 10 && [10, 11, 12, 15, 16, 17].includes(y) && !before[i]
        ? before[y * 32 + 10]
        : before[i]
    );
  }
  await undo(page);
  await expect.poll(() => pixels(page)).toEqual(before);
  await redo(page);
  await expect.poll(() => pixels(page)).toEqual(after);
});

for (const effect of ["squish", "stretch", "afterimage"])
  test(
    effect + " accepts the existing selection and changes only this frame",
    async ({ page }) => {
      await seed(page);
      const before = await pixels(page);
      await clickTool(page, "tool-rectangle-select");
      await drag(page, 10, 10, 17, 17);
      await clickTool(page, "tool-animation");
      const bar = page.locator("#animation-options");
      await bar.locator("[data-effect=" + effect + "]").click();
      if (effect === "afterimage") {
        await bar.locator("[data-count]").selectOption("2");
        await bar.locator("[data-distance]").fill("5");
        const inks = bar.locator("input[type=color]:visible");
        await expect(inks).toHaveCount(2);
        await inks.nth(0).fill("#0000ff");
        await inks.nth(1).fill("#00ff00");
      }
      if (effect === "squish") await drag(page, 12, 12, 12, 16);
      else await drag(page, 12, 12, 19, 12);
      const after = await pixels(page);
      expect(after).not.toEqual(before);
      expect(after[12 * 32 + 7]).toBe(before[12 * 32 + 7]);
      if (effect === "afterimage") {
        expect(after[12 * 32 + 18]).toBe(0xaaff0000);
        expect(after[12 * 32 + 24]).toBe(0x5500ff00);
      } else if (effect === "squish") {
        expect(after[10 * 32 + 12]).toBe(0);
        expect(after[17 * 32 + 9]).not.toBe(0);
      } else expect(after[12 * 32 + 20]).not.toBe(0);
      expect(
        await page.evaluate(() =>
          Array.from(
            window.pskl.app.piskelController.getCurrentLayer().frames[1].pixels
          )
        )
      ).toEqual(before);
      await undo(page);
      await expect.poll(() => pixels(page)).toEqual(before);
    }
  );

test("the tool and top bar remain reachable at classroom screen sizes", async ({
  page
}, testInfo) => {
  await seed(page);
  await clickTool(page, "tool-animation");
  await drag(page, 10, 10, 17, 17);
  await page.locator("#animation-options [data-effect=afterimage]").click();
  await page.locator("#animation-options [data-count]").selectOption("5");
  for (const width of [1280, 1024, 800]) {
    await page.setViewportSize({ width, height: 720 });
    await page.waitForTimeout(150);
    await expect(page.locator(".icon-tool-animation")).toBeInViewport();
    await page.screenshot({
      path: testInfo.outputPath("tools-" + width + ".png")
    });
    const last = page.locator("#animation-options [data-inks] input").last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();
  }
});

test("smear refuses a drag outside the mask and respects layer locks", async ({
  page
}) => {
  await seed(page);
  const before = await pixels(page);
  await clickTool(page, "tool-rectangle-select");
  await drag(page, 10, 10, 12, 14);
  await clickTool(page, "tool-animation");
  await page.locator("#animation-options [data-effect=smear]").click();
  await drag(page, 15, 15, 25, 15);
  expect(await pixels(page)).toEqual(before);
  await page.evaluate(
    () =>
      (window.pskl.app.piskelController.getCurrentLayer().rowState.locked = true)
  );
  await drag(page, 10, 10, 3, 10);
  expect(await pixels(page)).toEqual(before);
});

test("separate parts on the same row can both smear in their own colors", async ({
  page
}) => {
  await seed(page);
  await clickTool(page, "tool-animation");
  const bar = page.locator("#animation-options");
  await bar.locator("[data-brush]").selectOption("1");
  await drag(page, 7, 12, 7, 12);
  await drag(page, 10, 12, 10, 12);
  await bar.locator("[data-effect=smear]").click();
  await bar.locator("[data-variation]").fill("0");
  const before = await pixels(page);
  await drag(page, 10, 12, 5, 12);
  const after = await pixels(page);
  expect(after[12 * 32 + 9]).toBe(before[12 * 32 + 10]);
  expect(after[12 * 32 + 6]).toBe(before[12 * 32 + 7]);
  await bar.locator("[data-action=clear]").click();
  expect(await pixels(page)).toEqual(after);
  expect(
    await page.evaluate(() => window.pskl.app.selectionManager.currentSelection)
  ).toBeNull();
});
