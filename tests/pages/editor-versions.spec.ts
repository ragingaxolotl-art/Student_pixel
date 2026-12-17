import {test, expect, type Page, type Frame} from '@playwright/test';
import fs from 'node:fs/promises';
import {parseGIF, decompressFrames} from 'gifuct-js';
import {openEditor} from './editor-helpers';

async function editor(page: Page, mode: string): Promise<Page | Frame> {
  await openEditor(page);
  if (mode === 'custom') return page;
  await page.getByRole('tab', {name: 'Student version', exact: true}).click();
  await expect(page.locator('#normal-piskel-editor')).toBeVisible();
  const frame = (await (await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())!;
  await expect(frame.locator('#drawing-canvas-container .drawing-canvas')).toBeVisible();
  await expect(frame.locator('#loading-mask')).toBeHidden();
  return frame;
}
async function seed(root: Page | Frame, name = 'New Piskel') {
  await root.evaluate((name) => {
    const s = window.pskl, c = s.app.piskelController;
    c.getPiskel().setDescriptor(new s.model.piskel.Descriptor(name, 'My sprite description'));
    c.getCurrentFrame().setPixel(3, 4, '#ff0000');
  }, name);
}
async function request(root: Page | Frame, extension: string) {
  await root.locator(`[data-setting="${extension === 'gif' ? 'export' : 'save'}"]`).click();
  if (extension === 'gif') {
    await root.locator('[data-tab-id="gif"]').click();
    await root.locator('.gif-download-button').click();
  } else await root.locator('[data-test-id="save-file-download-button"]').click();
  const dialog = root.locator('.download-name-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}
for (const mode of ['custom', 'normal']) {
  for (const extension of ['piskel', 'gif']) {
    test(`${mode}: unnamed ${extension} requires a name and version, then downloads directly unless Shift is held`, async ({page}) => {
      const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
      const root = await editor(page, mode); await seed(root);
      const modal = await request(root, extension);
      await expect(modal.getByLabel('Name', {exact: true})).toBeFocused();
      await modal.getByLabel('Name', {exact: true}).fill('Knight');
      await modal.getByLabel('Version', {exact: true}).fill('2.1');
      await expect(modal.locator('output')).toHaveText(`Knight-v2.1.${extension}`);
      const waiting = page.waitForEvent('download');
      await modal.getByRole('button', {name: 'Download', exact: true}).click();
      const file = await waiting;
      expect(file.suggestedFilename()).toBe(`Knight-v2.1.${extension}`);
      const bytes = await fs.readFile((await file.path())!);
      if (extension === 'piskel') {
        const saved = JSON.parse(bytes.toString());
        expect(saved.piskel.name).toBe('Knight');
        expect(saved.piskel.description).toBe('My sprite description');
        expect(saved.piskel.layers).toHaveLength(1);
        expect(await root.evaluate(async (saved) => {
          const s = window.pskl;
          const p = await new Promise<any>((resolve, reject) => s.utils.serialization.Deserializer.deserialize(saved, resolve, reject));
          return p.getLayers()[0].getFrameAt(0).getPixel(3, 4);
        }, saved)).toBe(0xff0000ff);
      } else {
        const gif = parseGIF(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
        expect(gif.lsd.width).toBe(32); expect(gif.lsd.height).toBe(32);
        const frames = decompressFrames(gif, true);
        expect(frames).toHaveLength(1);
        expect(Array.from(frames[0].patch.slice((4 * 32 + 3) * 4, (4 * 32 + 3) * 4 + 4))).toEqual([255, 0, 0, 255]);
      }
      expect(await root.evaluate(() => window.pskl.app.piskelController.getPiskel().getDescriptor().name)).toBe('Knight');
      const download = root.locator(extension === 'gif' ? '.gif-download-button' : '[data-test-id="save-file-download-button"]');
      if (extension === 'piskel') await root.locator('[data-setting="save"]').click();
      const repeat = page.waitForEvent('download');
      await download.click();
      await expect(root.locator('.download-name-dialog')).toHaveCount(0);
      expect((await repeat).suggestedFilename()).toBe(`Knight-v2.1.${extension}`);

      if (extension === 'piskel') await root.locator('[data-setting="save"]').click();
      await download.click({modifiers: ['Shift']});
      const next = root.locator('.download-name-dialog');
      await expect(next.getByLabel('Name', {exact: true})).toBeHidden();
      await expect(next.getByLabel('Version', {exact: true})).toBeFocused();
      await expect(next.getByLabel('Version', {exact: true})).toHaveValue('2.1');
      await next.getByLabel('Version', {exact: true}).fill('v3');
      const second = page.waitForEvent('download');
      await next.getByRole('button', {name: 'Download', exact: true}).click();
      expect((await second).suggestedFilename()).toBe(`Knight-v3.${extension}`);
      expect(errors).toEqual([]);
    });
  }
  test(`${mode}: default filenames must be replaced; GIF and project share the chosen version`, async ({page}) => {
    const root = await editor(page, mode);
    await seed(root, 'New Piskel-20261209-110630.piskel');
    const dialog = await request(root, 'gif');
    const name = dialog.getByLabel('Name', {exact: true});
    await expect(name).toHaveValue('');
    for (const placeholder of ['  ', 'New Piskel', 'Untitled (1)', 'New Piskel-v2.gif']) {
      await name.fill(placeholder);
      await dialog.getByRole('button', {name: 'Download', exact: true}).click();
      await expect(dialog).toBeVisible();
    }
    await name.fill('Owl');
    await dialog.getByLabel('Version', {exact: true}).fill('3');
    const gif = page.waitForEvent('download');
    await dialog.getByRole('button', {name: 'Download', exact: true}).click();
    expect((await gif).suggestedFilename()).toBe('Owl-v3.gif');
    await root.locator('[data-setting="save"]').click();
    await expect(root.locator('#save-name')).toHaveValue('Owl');
    const project = page.waitForEvent('download');
    await root.locator('[data-test-id="save-file-download-button"]').click();
    expect((await project).suggestedFilename()).toBe('Owl-v3.piskel');
  });
  test(`${mode}: cancel and required fields leave artwork and name intact`, async ({page}) => {
    const root = await editor(page, mode); await seed(root);
    const before = await root.evaluate(() => window.pskl.utils.serialization.Serializer.serialize(window.pskl.app.piskelController.getPiskel()));
    let count = 0; page.on('download', () => count++);
    const modal = await request(root, 'piskel');
    await modal.getByRole('button', {name: 'Download', exact: true}).click();
    await expect(modal).toBeVisible();
    await modal.getByLabel('Name', {exact: true}).fill('Uncommitted name');
    await modal.getByLabel('Version', {exact: true}).fill(' ');
    await modal.getByRole('button', {name: 'Download', exact: true}).click();
    await expect(modal).toBeVisible();
    await modal.getByRole('button', {name: 'Cancel', exact: true}).click();
    await expect(modal).toHaveCount(0);
    expect(await root.evaluate(() => window.pskl.utils.serialization.Serializer.serialize(window.pskl.app.piskelController.getPiskel()))).toBe(before);
    await root.locator('[data-test-id="save-file-download-button"]').click();
    await page.keyboard.press('Escape');
    await expect(root.locator('.download-name-dialog')).toHaveCount(0);
    expect(count).toBe(0);
    await expect(root.locator('[data-test-id="save-file-download-button"]')).toBeEnabled();
    const gifModal = await request(root, 'gif');
    await gifModal.getByLabel('Name', {exact: true}).fill('Cancelled GIF');
    await gifModal.getByRole('button', {name: 'Cancel', exact: true}).click();
    expect(count).toBe(0);
    expect(await root.evaluate(() => window.pskl.utils.serialization.Serializer.serialize(window.pskl.app.piskelController.getPiskel()))).toBe(before);
  });
  test(`${mode}: unsafe filename characters and typed extensions are handled`, async ({page}) => {
    const root = await editor(page, mode); await seed(root);
    const modal = await request(root, 'piskel');
    await modal.getByLabel('Name', {exact: true}).fill('鸟 / 100% blue.gif');
    await modal.getByLabel('Version', {exact: true}).fill('2/3');
    await expect(modal.locator('output')).toHaveText('鸟 - 100% blue-v2-3.piskel');
    const pending = page.waitForEvent('download');
    await modal.getByRole('button', {name: 'Download', exact: true}).click();
    expect((await pending).suggestedFilename()).toBe('鸟 - 100% blue-v2-3.piskel');
  });
}
test('switching carries the same drawing and edits both ways without reloading either editor', async ({page}) => {
  await openEditor(page); await seed(page, 'Shared artwork');
  await page.evaluate(() => { window.pskl.app.piskelController.getPiskel().toolState.tabSwitchTest = {keep:true}; });
  await page.getByRole('tab', {name:'Student version',exact:true}).click();
  await expect(page.getByRole('tab',{name:'Student version',exact:true})).toHaveAttribute('aria-selected','true');
  const normal = (await (await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())!;
  expect(await normal.evaluate(() => window.pskl.app.piskelController.getCurrentFrame().getPixel(3,4))).toBe(0xff0000ff);
  expect(await normal.evaluate(() => window.pskl.app.piskelController.getPiskel().getDescriptor().name)).toBe('Shared artwork');
  await normal.evaluate(() => {const s=window.pskl;s.app.piskelController.getCurrentFrame().setPixel(5,6,'#00ff00');});
  await page.getByRole('tab',{name:'Student version',exact:true}).focus();await page.keyboard.press('e');
  await expect(normal.locator('[data-tool-id="tool-eraser"]')).toHaveClass(/selected/);
  await page.getByRole('tab',{name:'Testing version',exact:true}).click();
  await expect(page.getByRole('tab',{name:'Testing version',exact:true})).toHaveAttribute('aria-selected','true');
  expect(await page.evaluate(() => window.pskl.app.piskelController.getCurrentFrame().getPixel(5,6))).toBe(0xff00ff00);
  expect(await page.evaluate(() => window.pskl.app.piskelController.getPiskel().toolState.tabSwitchTest)).toEqual({keep:true});
  await page.evaluate(() => window.pskl.app.piskelController.getCurrentFrame().setPixel(7,8,'#0000ff'));
  await page.getByRole('tab',{name:'Student version',exact:true}).click();
  await expect(page.getByRole('tab',{name:'Student version',exact:true})).toHaveAttribute('aria-selected','true');
  expect(await normal.evaluate(() => window.pskl.app.piskelController.getCurrentFrame().getPixel(7,8))).toBe(0xffff0000);
});
test('tabs support keyboard navigation, saved preference and a direct normal link', async ({page}) => {
  await openEditor(page);
  await page.getByRole('tab', {name: 'Testing version', exact: true}).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('tab', {name: 'Student version', exact: true})).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#normal-piskel-editor')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('tab', {name: 'Student version', exact: true})).toHaveAttribute('aria-selected', 'true');
  await page.goto('./normal/index.html');
  await expect(page).toHaveURL(/\?editor=normal$/);
  await expect(page.getByRole('tab', {name: 'Student version', exact: true})).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', {name: 'Testing version', exact: true}).click();
  await page.screenshot({path: test.info().outputPath('our-version-tab.png')});
});
test('a normal-editor naming form stays visible until applied or cancelled', async ({page}) => {
  const root = await editor(page, 'normal');
  const modal = await request(root, 'piskel');
  await page.getByRole('tab', {name: 'Testing version', exact: true}).click();
  await expect(page.getByRole('tab', {name: 'Student version', exact: true})).toHaveAttribute('aria-selected', 'true');
  await expect(modal).toBeVisible();
  await modal.getByRole('button', {name: 'Cancel', exact: true}).click();
  await page.getByRole('tab', {name: 'Testing version', exact: true}).click();
  await expect(page.locator('.workspace-sized')).toBeVisible();
});
test('normal editor uses separate storage and downloads even when preferences cannot be saved', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('keep-existing-artwork', 'keep');
    Storage.prototype.setItem = function () { throw new DOMException('Storage full', 'QuotaExceededError'); };
  });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const root = await editor(page, 'normal'); await seed(root, 'Normal artwork');
  expect(await root.evaluate(() => window.pskl.database.PiskelDatabase.DB_NAME)).toBe('NormalPiskelDatabase');
  expect(await root.evaluate(() => window.pskl.database.BackupDatabase.DB_NAME)).toBe('NormalPiskelSessionsDatabase');
  await root.locator('[data-setting="save"]').click();
  const pending = page.waitForEvent('download');
  await root.locator('[data-test-id="save-file-download-button"]').click();
  await expect(root.locator('.download-name-dialog')).toHaveCount(0);
  expect((await pending).suggestedFilename()).toBe('Normal artwork-v1.piskel');
  expect(await page.evaluate(() => localStorage.getItem('keep-existing-artwork'))).toBe('keep');
  expect(errors).toEqual([]);
});

test('first visit defaults to Student version',async({page})=>{await page.goto('./?editor=custom');await page.evaluate(()=>localStorage.removeItem('STUDENT_PIXEL_EDITOR_MODE'));await page.goto('./');await expect(page.getByRole('tab',{name:'Student version',exact:true})).toHaveAttribute('aria-selected','true');});
