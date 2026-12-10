import {test, expect} from '@playwright/test';
import fs from 'node:fs/promises';

async function openLesson(page: any) {
  await page.goto('./?lesson=2.2&editor=custom');
  await page.waitForFunction(() => window.pskl?.lessonReady);
  await expect(page.locator('#loading-mask')).toBeHidden();
}

async function artwork(page: any) {
  return page.evaluate(() => window.pskl.utils.SharedProjectState.capture().project);
}

test('Lesson 2.2 opens only Normal Piskel and preserves the complete vase starter', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await openLesson(page);
  await expect(page).toHaveURL(/normal\/index.html\?lesson=2.2$/);
  await expect(page).toHaveTitle('Lesson 2.2 · Vase Lighting');
  await expect(page.getByText('Lesson 2.2', {exact:true})).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(0);
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(page.locator('#application-action-section')).toBeHidden();
  await expect(page.locator('.new-piskel-desktop')).toHaveCount(0);
  const expected = await page.evaluate(async () => {
    const s = window.pskl;
    const raw = await (await fetch('lessons/vase-lighting.piskel')).text();
    const p: any = await new Promise((resolve,reject) => s.utils.PiskelFileUtils.decodePiskelFile(raw,resolve,reject));
    return {width:p.getWidth(), height:p.getHeight(), fps:p.fps,
      layers:p.getLayers().map((l:any) => ({name:l.getName(), opacity:l.getOpacity(), frames:l.getFrames().map((f:any) => Array.from(f.getPixels()))}))};
  });
  const actual = await artwork(page);
  expect(actual).toMatchObject(expected);
  expect(actual.layers).toHaveLength(3);
  expect(actual.width).toBe(128);
  expect(actual.height).toBe(128);
  expect(await page.evaluate(() => [window.pskl.database.PiskelDatabase.DB_NAME, window.pskl.database.BackupDatabase.DB_NAME])).toEqual(['Lesson22PiskelDatabase','Lesson22PiskelSessionsDatabase']);
  await page.screenshot({path:test.info().outputPath('lesson-2-2.png')});
  await page.setViewportSize({width:768,height:800});
  await expect(page.getByRole('button',{name:'Save .piskel',exact:true})).toBeInViewport();
  await expect(page.getByRole('button',{name:'Reset project',exact:true})).toBeInViewport();
  expect(errors).toEqual([]);
});

test('students can draw, save all layers as .piskel, and use the save shortcut', async ({page}) => {
  await openLesson(page);
  const before = await artwork(page);
  await page.locator('[data-tool-id="tool-pen"]').click();
  const box = (await page.locator('#drawing-canvas-container .drawing-canvas').boundingBox())!;
  await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
  const edited = await artwork(page);
  expect(edited).not.toEqual(before);
  await page.getByRole('button',{name:'Save .piskel',exact:true}).click();
  await page.getByLabel('Version',{exact:true}).fill('2.2');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button',{name:'Download',exact:true}).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe('Vase Lighting-v2.2.piskel');
  const data = JSON.parse(await fs.readFile((await file.path())!,'utf8'));
  const decoded = await page.evaluate(async (data) => {
    const s = window.pskl;
    const p: any = await new Promise((resolve,reject) => s.utils.serialization.Deserializer.deserialize(data,resolve,reject));
    return {width:p.getWidth(),height:p.getHeight(),fps:p.fps, layers:p.getLayers().map((l:any) => ({name:l.getName(),opacity:l.getOpacity(), frames:l.getFrames().map((f:any) => Array.from(f.getPixels()))}))};
  },data);
  expect(edited).toMatchObject(decoded);
  await page.locator('#drawing-canvas-container').click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s');
  await expect(page.locator('.download-name-dialog')).toBeVisible();
  await expect(page.getByLabel('Version',{exact:true})).toHaveValue('2.2');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
});

test('reset cancellation keeps edits; confirmation restores every layer and clears old undo', async ({page}) => {
  await openLesson(page);
  const starter = await artwork(page);
  await page.evaluate(() => {
    const s=window.pskl;
    s.app.piskelController.getCurrentFrame().setPixel(3,4,'#ff0000');
    s.app.historyService.saveState({type:s.service.HistoryService.SNAPSHOT});
  });
  const edited = await artwork(page);
  page.once('dialog',d => d.dismiss());
  await page.getByRole('button',{name:'Reset project',exact:true}).click();
  expect(await artwork(page)).toEqual(edited);
  page.once('dialog',d => d.accept());
  await page.getByRole('button',{name:'Reset project',exact:true}).click();
  await expect(page.getByRole('button',{name:'Save .piskel',exact:true})).toBeEnabled();
  expect(await artwork(page)).toEqual(starter);
  expect(await page.evaluate(() => window.pskl.app.historyService.stateQueue.length)).toBe(1);
  await page.evaluate(() => window.pskl.app.historyService.undo());
  expect(await artwork(page)).toEqual(starter);
});

test('lesson blocks project replacement, can retry load failure, and leaves the normal site unchanged', async ({page}) => {
  await page.route('**/lessons/vase-lighting.piskel',route => route.fulfill({status:503,body:'Unavailable'}));
  await page.goto('./?lesson=2.2');
  await expect(page.getByRole('status')).toHaveText('Could not load the vase. Choose Reset project to retry.');
  await expect(page.getByRole('button',{name:'Save .piskel',exact:true})).toBeDisabled();
  await page.unroute('**/lessons/vase-lighting.piskel');
  await page.getByRole('button',{name:'Reset project',exact:true}).click();
  await page.waitForFunction(() => window.pskl?.lessonReady);
  const starter = await artwork(page);
  await page.evaluate(() => {
    const s=window.pskl;
    s.app.settingsController.loadSetting_('import');
    (window as any).$.publish((window as any).Events.DIALOG_SHOW,[{dialogId:'browse-local'}]);
    const transfer=new DataTransfer();
    transfer.files;
    transfer.items.add(new File(['bad project'],'other.piskel'));
    document.body.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
  });
  expect(await artwork(page)).toEqual(starter);
  await expect(page.locator('#dialog-container-wrapper')).not.toHaveClass(/\bshow\b/);
  await expect(page.locator('[data-pskl-controller="settings"]')).not.toHaveClass(/\bexpanded\b/);
  await page.goto('./?editor=custom');
  await expect(page.getByRole('tab',{name:'Our version',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(page.getByRole('button',{name:'Reset project',exact:true})).toHaveCount(0);
  await page.goto('./normal/index.html');
  await expect(page).toHaveURL(/\?editor=normal$/);
  await expect(page.getByRole('tab',{name:'Normal Piskel',exact:true})).toHaveAttribute('aria-selected','true');
});
