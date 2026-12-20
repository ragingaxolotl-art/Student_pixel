import { test, expect, type Frame, type Page } from '@playwright/test';

async function open(page: Page, mode: 'normal' | 'custom') {
  await page.goto('./?editor=' + mode);
  const name = mode === 'normal' ? 'Student version' : 'Testing version';
  await expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true');
  const editor = mode === 'normal'
    ? (await (await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())!
    : page;
  await expect(editor.locator('#loading-mask')).toBeHidden();
  await expect(editor.getByRole('group', {name: 'Rotate', exact: true})).toBeVisible();
  return editor;
}

async function seed(root: Frame | Page) {
  await root.evaluate(() => {
    const s = window.pskl;
    const layers = ['First', 'Second', 'Locked'].map(name => {
      const frames = [0, 1].map(() => {
        const f = new s.model.Frame(9, 9);
        f.setPixel(7, 4, '#ff0000');
        f.setPixel(0, 0, '#00ff00'); // Clips off the canvas during a diagonal turn.
        return f;
      });
      const layer = s.model.Layer.fromFrames(name, frames);
      layer.rowState.locked = name === 'Locked';
      return layer;
    });
    s.app.piskelController.setPiskel(s.model.Piskel.fromLayers(layers, 12, {name: 'Arrow', description: ''}));
  });
}

const marks = (root: Page | Frame) => root.evaluate(() =>
  window.pskl.app.piskelController.getLayers().flatMap((layer: any) =>
    layer.getFrames().map((f: any) => f.getPixels().indexOf(0xff0000ff))));
const pixels = (root: Page | Frame) => root.evaluate(() =>
  Array.from(window.pskl.app.piskelController.getCurrentFrame().getPixels()));

for (const mode of ['normal', 'custom'] as const) {
  test(mode + ' uses the intended diagonal sampler with the same two rotation buttons', async ({page}) => {
    const root = await open(page, mode);
    const controls = root.getByRole('group', {name: 'Rotate', exact: true});
    await expect(controls.getByRole('button')).toHaveCount(2);
    await root.evaluate(() => {
      const s = window.pskl;
      const frame = new s.model.Frame(7, 7);
      for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
        if (Math.abs(x - 3) + Math.abs(y - 3) === 2) frame.setPixel(x, y, 0x802244cc);
      }
      const layer = s.model.Layer.fromFrames('Outline', [frame]);
      s.app.piskelController.setPiskel(s.model.Piskel.fromLayers([layer], 12, {name: 'Diamond', description: ''}));
    });
    const original = await pixels(root);
    const diagonal = controls.getByRole('button', {name: 'Rotate 45° counterclockwise'});
    await diagonal.click();
    const expected = ['.......', '.......', '..###..', '..#.#..', '..###..', '.......', '.......'];
    expect(await pixels(root)).toEqual([...expected.join('')].map(p => p === '#' ? 0x802244cc : 0));
    await diagonal.click({modifiers: ['Alt']});
    expect(await pixels(root)).toEqual(original);
  });

  test(mode + ' combines both rotation angles, directions and scopes, skipping locked layers', async ({page}) => {
    const root = await open(page, mode);
    await seed(root);
    const original = await pixels(root);
    const diagonal = root.getByRole('button', {name: 'Rotate 45° counterclockwise'});
    const quarter = root.getByRole('button', {name: 'Rotate 90° counterclockwise'});
    const all = await root.evaluate(() => window.pskl.utils.UserAgent.isMac ? 'Meta' : 'Control');
    const east = 43, northeast = 24, southeast = 60, north = 13;
    await expect(diagonal).toBeInViewport();
    await expect(quarter).toBeInViewport();
    await diagonal.click();
    expect(await marks(root)).toEqual([northeast, east, east, east, east, east]);
    await diagonal.click({modifiers: ['Alt']});
    expect(await pixels(root)).toEqual(original);
    await diagonal.click({modifiers: ['Shift']});
    expect(await marks(root)).toEqual([northeast, northeast, east, east, east, east]);
    await diagonal.click({modifiers: [all]});
    expect(await marks(root)).toEqual([north, northeast, northeast, east, east, east]);
    await diagonal.click({modifiers: ['Alt', 'Shift', all]});
    expect(await marks(root)).toEqual([northeast, east, east, southeast, east, east]);
    await quarter.press('Alt+Enter');
    expect(await marks(root)).toEqual([southeast, east, east, southeast, east, east]);
    await quarter.press('Space');
    expect(await marks(root)).toEqual([northeast, east, east, southeast, east, east]);
    await root.evaluate(() => window.pskl.app.historyService.undo());
    await expect.poll(() => marks(root)).toEqual([southeast, east, east, southeast, east, east]);
    await root.waitForFunction(() => Date.now() - window.pskl.app.historyService.lastLoadState > 50);
    await root.evaluate(() => window.pskl.app.historyService.redo());
    await expect.poll(() => marks(root)).toEqual([northeast, east, east, southeast, east, east]);
  });
}

test('a reverse turn in the other tab restores the original edge pixels', async ({page}) => {
  const student = await open(page, 'normal');
  await seed(student);
  const before = await pixels(student);
  await student.locator('[data-tool-id=tool-rotate-45]').click();
  await page.getByRole('tab', {name: 'Testing version'}).click();
  await page.locator('[data-tool-id=tool-rotate-45]').click({modifiers: ['Alt']});
  expect(await pixels(page)).toEqual(before);
});

test('Student starts centered with margins and keeps manual zoom through tab switches', async ({page}) => {
  const student = await open(page, 'normal');
  const zoom = () => student.evaluate(() => window.pskl.app.drawingController.getRenderer().getZoom());
  const size = await student.evaluate(() => window.pskl.app.drawingController.getRenderer().getDisplaySize());
  const start = Math.min(16, Math.min(size.width, size.height) * 0.8 / 32);
  await expect.poll(zoom).toBeCloseTo(start);
  expect(await student.evaluate(() => window.pskl.app.drawingController.getOffset())).toEqual({x: 0, y: 0});
  await page.setViewportSize({width: 940, height: 800});
  await expect.poll(zoom).toBeLessThan(start);
  await page.setViewportSize({width: 1280, height: 800});
  await expect.poll(zoom).toBeCloseTo(start);
  await student.locator('[data-tool-id=tool-pen]').click();
  await page.keyboard.press('-');
  await expect.poll(zoom).toBeLessThan(start);
  const manual = await zoom();
  await page.getByRole('tab', {name: 'Testing version'}).click();
  await expect(page.locator('#normal-piskel-editor')).toBeHidden();
  // Wait beyond the classic editor's 200ms resize debounce in each tab.
  await page.waitForTimeout(300);
  await page.getByRole('tab', {name: 'Student version'}).click();
  await page.waitForTimeout(300);
  expect(await zoom()).toBeCloseTo(manual);
  await page.keyboard.press('0');
  await expect.poll(zoom).toBeCloseTo(start);
});
