import {test, expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {parseGIF, decompressFrames} from 'gifuct-js';

async function openLesson(page: any) {
  await page.goto('./?lesson=2.2&editor=custom');
  await page.waitForFunction(() => window.pskl?.lessonReady);
  await expect(page.locator('#loading-mask')).toBeHidden();
}

async function artwork(page: any) {
  return page.evaluate(() => window.pskl.utils.SharedProjectState.capture().project);
}

test('opening the lesson preserves legacy browser saves from the regular editor', async ({page}) => {
  const raw=await fs.readFile('lessons/vase-lighting.piskel','utf8');
  const keys=JSON.stringify([{name:'Legacy artwork',description:'Keep this drawing',date:1}]);
  await page.addInitScript(({raw,keys})=>{
    localStorage.setItem('normal-piskel.keys',keys);
    localStorage.setItem('normal-piskel.Legacy artwork',raw);
  },{raw,keys});
  await openLesson(page);
  await page.waitForFunction(()=>window.pskl.app.indexedDbStorageService.piskelDatabase.db);
  expect(await page.evaluate(()=>localStorage.getItem('normal-piskel.keys'))).toBe(keys);
  expect(await page.evaluate(()=>localStorage.getItem('normal-piskel.Legacy artwork'))).toBe(raw);
});

test('Lesson 2.2 opens only Student version and preserves the complete vase starter', async ({page}) => {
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
  await expect(page.getByRole('button',{name:'Save as GIF',exact:true})).toBeInViewport();
  await expect(page.getByRole('button',{name:'Reset project',exact:true})).toBeInViewport();
  expect(errors).toEqual([]);
});

test('browser backup keeps every editable layer across reload and restores through the backup browser', async ({page}) => {
  await openLesson(page);
  await page.waitForFunction(() => window.pskl.app.backupService.backupDatabase.db);
  expect(await page.evaluate(() => window.pskl.app.backupService.backupDatabase.db.name)).toBe('Lesson22PiskelSessionsDatabase');
  await page.evaluate(() => {
    const s=window.pskl;
    s.app.piskelController.getCurrentFrame().setPixel(3,4,'#ff0000');
    s.app.historyService.saveState({type:s.service.HistoryService.SNAPSHOT});
  });
  const saved=await artwork(page);
  await page.getByRole('button',{name:'Browser backups',exact:true}).click();
  await page.getByRole('button',{name:'Back up now',exact:true}).click();
  await expect(page.locator('.lesson-backup-actions [role=status]')).toHaveText('Editable project backed up in this browser.');
  await expect(page.locator('.session-item')).toHaveCount(1);
  const checkpointId=await page.evaluate(async () => {
    const s=window.pskl;
    return (await s.app.backupService.getSnapshotsBySessionId(s.app.sessionId))[0].id;
  });
  await page.keyboard.press('Escape');
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'Reset project',exact:true}).click();
  await expect(page.getByRole('button',{name:'Save as GIF',exact:true})).toBeEnabled();
  // Exercise the same automatic backup path that runs every minute after reset.
  await page.evaluate(()=>window.pskl.app.backupService.backup());
  await page.reload();
  await page.waitForFunction(() => window.pskl?.lessonReady);
  expect(await artwork(page)).not.toEqual(saved);
  await page.getByRole('button',{name:'Browser backups',exact:true}).click();
  await page.getByRole('button',{name:'View',exact:true}).click();
  page.once('dialog',d=>d.accept());
  await page.locator(`.snapshot-item[data-snapshot-id="${checkpointId}"]`).getByRole('button',{name:'Load',exact:true}).click();
  await expect(page.locator('#dialog-container-wrapper')).not.toHaveClass(/\bshow\b/);
  expect(await artwork(page)).toEqual(saved);
});

test('Palette Helper opens beside the eyedropper, supplies paint colors, and leaves the original dither brush available', async ({page}) => {
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await openLesson(page);
  await expect(page.locator('.lesson-actions button')).toHaveText(['Reset project','Browser backups','Save as GIF']);
  await expect(page.getByRole('button',{name:'Gradient',exact:true})).toHaveCount(0);
  await expect(page.locator('#dither-gradient-panel')).toHaveCount(0);
  const before=await artwork(page);
  const launcher=page.locator('[data-tool-id="tool-colorpicker"] + .palette-helper-entry button');
  await expect(launcher).toHaveAccessibleName('Palette Helper');
  await expect(launcher.locator('img')).toHaveAttribute('src','img/icons/palette-helper.svg');
  await launcher.click();
  const helper=page.getByRole('region',{name:'Palette Helper',exact:true});
  await expect(helper).toBeVisible();
  await helper.getByLabel('Base color',{exact:true}).fill('#e04040');
  await helper.getByLabel('Colors per ramp',{exact:true}).fill('5');
  await helper.locator('[data-ramp="shade"] .ph-strip button').nth(2).click();
  expect(await page.evaluate(()=>window.pskl.app.selectedColorsService.getPrimaryColor())).toBe('#e04040');
  expect(await artwork(page)).toEqual(before);
  await page.screenshot({path:test.info().outputPath('lesson-palette-helper.png')});
  await helper.getByRole('button',{name:'Close Palette Helper',exact:true}).click();
  await page.locator('[data-tool-id="tool-pen"]').click();
  const point=await page.evaluate(()=>window.pskl.app.drawingController.getScreenCoordinates(3,4));
  await page.mouse.click(point.x,point.y);
  expect(await page.evaluate(()=>window.pskl.app.piskelController.getCurrentFrame().getPixel(3,4))).toBe(0xff4040e0);
  const after=await artwork(page);
  await page.evaluate(()=>window.pskl.app.historyService.undo());
  expect((await artwork(page)).layers).toEqual(before.layers);
  await page.waitForFunction(()=>Date.now()-window.pskl.app.historyService.lastLoadState>50);
  await page.evaluate(()=>window.pskl.app.historyService.redo());
  expect((await artwork(page)).layers).toEqual(after.layers);
  await page.locator('[data-tool-id="tool-dithering"]').click();
  expect(await page.evaluate(()=>window.pskl.app.toolController.currentSelectedTool.toolId)).toBe('tool-dithering');
  await expect(page.locator('#dither-gradient-panel')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a failed browser backup reports failure and can be retried', async ({page}) => {
  await openLesson(page);
  await page.waitForFunction(() => window.pskl.app.backupService.backupDatabase.db);
  await page.evaluate(() => {
    const db=window.pskl.app.backupService.backupDatabase;
    db.originalCreate=db.createSnapshot;
    db.createSnapshot=()=>Promise.reject(new Error('Storage unavailable'));
  });
  await page.getByRole('button',{name:'Browser backups',exact:true}).click();
  await page.getByRole('button',{name:'Back up now',exact:true}).click();
  await expect(page.locator('.lesson-backup-actions [role=status]')).toContainText('Browser backup failed.');
  await page.evaluate(() => {
    const db=window.pskl.app.backupService.backupDatabase;
    db.createSnapshot=db.originalCreate;
  });
  await page.getByRole('button',{name:'Back up now',exact:true}).click();
  await expect(page.locator('.lesson-backup-actions [role=status]')).toHaveText('Editable project backed up in this browser.');
});

test('students can draw, save an exact composited GIF, and use the save shortcut', async ({page}) => {
  await openLesson(page);
  const before = await artwork(page);
  await page.locator('[data-tool-id="tool-pen"]').click();
  const box = (await page.locator('#drawing-canvas-container .drawing-canvas').boundingBox())!;
  await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
  expect(await artwork(page)).not.toEqual(before);
  const expected = await page.evaluate(() => {
    const canvas=window.pskl.app.piskelController.renderFrameAt(0,true);
    return Array.from(canvas.getContext('2d').getImageData(0,0,128,128).data);
  });
  await page.getByRole('button',{name:'Save as GIF',exact:true}).click();
  await expect(page.getByLabel('Name',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Name',{exact:true})).toHaveValue('');
  await page.getByRole('button',{name:'Download',exact:true}).click();
  await expect(page.locator('.download-name-dialog')).toBeVisible();
  await page.getByLabel('Name',{exact:true}).fill('Ava Brown Vase');
  await page.getByLabel('Version',{exact:true}).fill('2.2');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button',{name:'Download',exact:true}).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe('Ava Brown Vase-v2.2.gif');
  const bytes=await fs.readFile((await file.path())!);
  const gif=parseGIF(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  expect([gif.lsd.width,gif.lsd.height]).toEqual([128,128]);
  const frames=decompressFrames(gif,true);
  expect(frames).toHaveLength(1);
  const pixels=Array.from(frames[0].patch);
  // Transparent RGB values are immaterial; all visible pixels must match.
  for(let i=0;i<expected.length;i+=4) {
    if(!expected[i+3]) for(let channel=0;channel<3;channel++) {pixels[i+channel]=0;expected[i+channel]=0;}
  }
  expect(pixels).toEqual(expected);
  await page.locator('#drawing-canvas-container').click();
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s');
  await expect(page.locator('.download-name-dialog')).toBeVisible();
  await expect(page.getByLabel('Version',{exact:true})).toHaveValue('2.2');
  await expect(page.getByLabel('Name',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Name',{exact:true})).toHaveValue('');
  await page.getByLabel('Name',{exact:true}).fill('Ava Brown Final');
  const nextDownload=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download',exact:true}).click();
  expect((await nextDownload).suggestedFilename()).toBe('Ava Brown Final-v2.2.gif');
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
  await expect(page.getByRole('button',{name:'Save as GIF',exact:true})).toBeEnabled();
  expect(await artwork(page)).toEqual(starter);
  expect(await page.evaluate(() => window.pskl.app.historyService.stateQueue.length)).toBe(1);
  await page.evaluate(() => window.pskl.app.historyService.undo());
  expect(await artwork(page)).toEqual(starter);
});

test('lesson blocks project replacement, can retry load failure, and leaves the normal site unchanged', async ({page}) => {
  await page.route('**/lessons/vase-lighting.piskel',route => route.fulfill({status:503,body:'Unavailable'}));
  await page.goto('./?lesson=2.2');
  await expect(page.locator('.lesson-status')).toHaveText('Could not load the vase. Choose Reset project to retry.');
  await expect(page.getByRole('button',{name:'Save as GIF',exact:true})).toBeDisabled();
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
  await expect(page.getByRole('tab',{name:'Testing version',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(page.getByRole('button',{name:'Reset project',exact:true})).toHaveCount(0);
  await page.goto('./normal/index.html');
  await expect(page).toHaveURL(/\?editor=normal$/);
  await expect(page.getByRole('tab',{name:'Student version',exact:true})).toHaveAttribute('aria-selected','true');
});
