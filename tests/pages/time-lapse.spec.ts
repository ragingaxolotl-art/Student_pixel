import { test, expect, type Page, type Frame } from "@playwright/test";
import { openEditor } from "./editor-helpers";
import { parseGIF, decompressFrames } from "gifuct-js";
import fs from "node:fs/promises";
import AdmZip from "adm-zip";

async function select(page: Page, mode: string): Promise<Page | Frame> {
  const tab = page.locator('[data-editor-version="' + mode + '"]');
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
  const root =
    mode === "custom"
      ? page
      : (await (await page
          .locator("#normal-piskel-editor")
          .elementHandle())!.contentFrame())!;
  await expect(root.locator("#loading-mask")).toBeHidden();
  return root;
}
async function paint(root: Page | Frame, x: number) {
  await root.evaluate((x) => {
    const s = window.pskl;
    s.app.piskelController.getCurrentFrame().setPixel(x, 0, "#ed4123");
    s.app.historyService.saveState({ type: s.service.HistoryService.SNAPSHOT });
  }, x);
}
async function download(page: Page, button: string) {
  const next = page.waitForEvent("download", { timeout: 10000 });
  await page.locator(".lapse " + button).click();
  const file = await next;
  return {
    name: file.suggestedFilename(),
    bytes: await fs.readFile((await file.path())!)
  };
}
for (const mode of ["normal", "custom"]) {
  test(
    mode +
      " captures the visible cel, skips duplicates, plays and exports without changing the drawing",
    async ({ page }) => {
      await openEditor(page);
      const root = await select(page, mode);
      const before = await root.evaluate(() => {
        const s = window.pskl,
          c = s.app.piskelController;
        const p = new s.model.Piskel(
          16,
          12,
          5,
          new s.model.piskel.Descriptor("Robin", "")
        );
        for (let n = 0; n < 3; n++) {
          const layer = new s.model.Layer("Layer " + n);
          const f = new s.model.Frame(16, 12);
          f.setPixel(n, 0, ["#ff0000", "#00ff00", "#0000ff"][n]);
          if (n === 1) layer.setOpacity(0.5);
          if (n === 2) layer.rowState.hidden = true;
          layer.addFrame(new s.model.Frame(16, 12));
          layer.addFrame(f);
          p.addLayer(layer);
        }
        c.setPiskel(p);
        c.setCurrentFrameIndex(1);
        return s.app.historyService.getCurrentStateId();
      });
      const panel = page.locator(".lapse");
      await page.locator(".lapse-launch").click();
      await panel.locator("[data-snap]").click();
      await panel.locator("[data-snap]").click();
      await expect(panel.locator("output")).toHaveText("1 / 1");
      await expect(panel.locator("[role=status]")).toContainText("duplicate");
      expect(
        await panel
          .locator("canvas")
          .evaluate((c: HTMLCanvasElement) =>
            Array.from(c.getContext("2d")!.getImageData(0, 0, 3, 1).data)
          )
      ).toEqual([255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 0, 0]);
      expect(
        await root.evaluate(() =>
          window.pskl.app.historyService.getCurrentStateId()
        )
      ).toBe(before);
      await panel.locator("[data-toggle]").click();
      await paint(root, 3);
      await page.locator(".lapse-launch").click();
      await panel.locator("[data-toggle]").click();
      await expect(panel.locator("output")).toHaveText("2 / 2");
      await panel.locator("select").selectOption("4");
      await panel.locator("[data-play]").click();
      await expect(panel.locator("[data-play]")).toHaveText("Pause");
      await expect
        .poll(() => panel.locator("output").textContent(), { intervals: [50] })
        .toBe("1 / 2");
      await panel.locator("[data-play]").click();
      await page.screenshot({
        path: test.info().outputPath(mode + "-preview.png")
      });
      const zip = await download(page, "[data-zip]");
      expect(zip.name).toBe("Robin__record.zip");
      const files = new AdmZip(zip.bytes);
      expect(files.readAsText("Robin__record/_index.txt")).toBe("2");
      for (const i of [0, 1]) {
        const bytes = files.readFile("Robin__record/Robin_" + i + ".png")!;
        const pixels = await page.evaluate(async (data) => {
          const bitmap = await createImageBitmap(
            await (await fetch("data:image/png;base64," + data)).blob()
          );
          const ctx = document.createElement("canvas").getContext("2d")!;
          ctx.drawImage(bitmap, 0, 0);
          return Array.from(ctx.getImageData(0, 0, 4, 1).data);
        }, bytes.toString("base64"));
        expect(pixels[7]).toBe(128);
        expect(pixels[11]).toBe(0);
        expect(pixels[15]).toBe(i * 255);
      }
      const { name, bytes } = await download(page, "[data-gif]");
      expect(name).toBe("Robin-time-lapse.gif");
      const gif = parseGIF(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength
        )
      );
      const frames = decompressFrames(gif, true);
      expect(frames).toHaveLength(2);
      expect(frames[0].delay).toBe(250);
      expect(Array.from(frames[0].patch.slice(12, 16))).toEqual([
        255, 255, 255, 255
      ]);
      expect(Array.from(frames[1].patch.slice(12, 16))).toEqual([
        237, 65, 35, 255
      ]);
      expect(
        await root.evaluate(() =>
          window.pskl.app.piskelController.getFrameCount()
        )
      ).toBe(2);
    }
  );
}
test("interval spans editor switches, real strokes, pause and history", async ({
  page
}) => {
  await openEditor(page);
  const launcher = page.locator(".lapse-launch");
  await launcher.click();
  await page.getByLabel("Edits per snapshot").fill("2");
  await page.locator(".lapse [data-toggle]").click();
  await paint(page, 1);
  const student = await select(page, "normal");
  await expect(launcher).toHaveText("Recording");
  await student.locator('[data-tool-id="tool-pen"]').click();
  const point = await student.evaluate(() =>
    window.pskl.app.drawingController.getScreenCoordinates(12, 10)
  );
  const box = (await page.locator("#normal-piskel-editor").boundingBox())!;
  await page.mouse.click(point.x + box.x, point.y + box.y);
  await expect(launcher).toHaveText("Recording · 1");
  await select(page, "custom");
  await paint(page, 2);
  await expect(launcher).toHaveText("Recording · 1");
  await paint(page, 3);
  await expect(launcher).toHaveText("Recording · 2");
  await launcher.click();
  await page.getByLabel("Edits per snapshot").fill("1");
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.pskl.app.historyService.undo());
  await expect(launcher).toHaveText("Recording · 3");
  await launcher.click();
  await page.locator(".lapse [data-toggle]").click();
  await page.keyboard.press("Escape");
  await paint(page, 4);
  await expect(launcher).toHaveText("Time lapse · 3");
});
test("new project stops capture, keeps the previous recording until confirmed clear", async ({
  page
}) => {
  await openEditor(page);
  const launcher = page.locator(".lapse-launch");
  await launcher.click();
  await page.locator(".lapse [data-toggle]").click();
  await paint(page, 1);
  const raw = await page.evaluate(() =>
    window.pskl.utils.serialization.Serializer.serialize(
      window.pskl.app.piskelController.getPiskel()
    )
  );
  await page
    .locator("[data-project-files-input]")
    .setInputFiles({
      name: "Other.piskel",
      mimeType: "application/json",
      buffer: Buffer.from(raw)
    });
  await expect(launcher).toHaveText("Stopped · 1");
  await paint(page, 2);
  await launcher.click();
  await expect(page.locator(".lapse [data-toggle]")).toBeDisabled();
  await expect(page.locator(".lapse output")).toHaveText("1 / 1");
  page.once("dialog", (d) => d.dismiss());
  await page.locator(".lapse [data-clear]").click();
  await expect(page.locator(".lapse output")).toHaveText("1 / 1");
  page.once("dialog", (d) => d.accept());
  await page.locator(".lapse [data-clear]").click();
  await expect(page.locator(".lapse output")).toHaveText("0 / 0");
  await expect(page.locator(".lapse [data-toggle]")).toBeEnabled();
});
test("compact controls fit and lessons remain separate", async ({ page }) => {
  await openEditor(page);
  for (const width of [320, 390, 450, 600, 768, 1280]) {
    await page.setViewportSize({ width, height: 580 });
    const boxes = await page
      .locator(".editor-mode-tabs,.project-file-picker,.lapse-launch")
      .evaluateAll((nodes) =>
        nodes.map((n) => n.getBoundingClientRect().toJSON())
      );
    expect(boxes[1].right).toBeLessThanOrEqual(boxes[2].left + 1);
    expect(boxes[2].right).toBeLessThanOrEqual(width);
    await page.locator(".lapse-launch").click();
    expect(
      await page
        .locator(".lapse")
        .evaluate((el) => el.scrollWidth <= el.clientWidth)
    ).toBe(true);
    await page.keyboard.press("Escape");
  }
  await page.goto("./normal/index.html?lesson=2.3");
  await expect(page.locator(".lapse-launch")).toHaveCount(0);
});

test("replacing a drawing before the first capture allows restarting, resizing preserves the old sequence", async ({
  page
}) => {
  await openEditor(page);
  const launch = page.locator(".lapse-launch"),
    toggle = page.locator(".lapse [data-toggle]");
  await launch.click();
  await toggle.click();
  await page.evaluate(() => {
    const s = window.pskl,
      c = s.app.piskelController;
    const p = new s.model.Piskel(
      12,
      10,
      6,
      new s.model.piskel.Descriptor("New drawing", "")
    );
    const layer = new s.model.Layer("Base");
    layer.addFrame(new s.model.Frame(12, 10));
    p.addLayer(layer);
    c.setPiskel(p);
  });
  await launch.click();
  await expect(toggle).toHaveText("Start recording");
  await toggle.click();
  await paint(page, 2);
  await page.evaluate(() => {
    const s = window.pskl,
      c = s.app.piskelController;
    c.setPiskel(
      s.utils.ResizeUtils.resizePiskel(c.getPiskel(), {
        width: 20,
        height: 15,
        resizeContent: true
      }),
      { preserveState: true }
    );
  });
  await launch.click();
  await expect(page.locator(".lapse output")).toHaveText("1 / 1");
  await expect(page.locator(".lapse [role=status]")).toContainText(
    "size changed"
  );
  await expect(page.locator(".lapse [data-zip]")).toBeEnabled();
  await expect(toggle).toBeDisabled();
});
