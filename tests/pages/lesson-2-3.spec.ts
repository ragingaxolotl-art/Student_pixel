import {test, expect, type Page} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {parseGIF, decompressFrames} from 'gifuct-js';

const artwork = (page: Page) => page.evaluate(() => window.pskl.utils.SharedProjectState.capture().project);
async function openLesson(page: Page) {
  await page.goto('./?lesson=2.3');
  await page.waitForFunction(() => window.pskl?.lessonReady);
  await expect(page.locator('#loading-mask')).toBeHidden();
}

test('Lesson 2.3 loads the supplied layers and keeps Student version dither controls', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await openLesson(page);
  await expect(page).toHaveTitle('Lesson 2.3 · Lights and Shadows');
  await expect(page.locator('.lesson-actions button')).toHaveText(['Reset project','Browser backups','Save as GIF']);
  await expect(page.locator('iframe, .new-piskel-desktop')).toHaveCount(0);
  const file = await page.request.get(new URL('lessons/shadows-and-light.piskel',page.url()).href);
  expect(createHash('sha256').update(await file.body()).digest('hex')).toBe('8d84ad80b08140cae7df999530065795b256fdfbc4ebb1c77f5d5526c60f3838');
  const hand = await page.request.get(new URL('lessons/lighting-hand.piskel',page.url()).href);
  expect(createHash('sha256').update(await hand.body()).digest('hex')).toBe('a37447c3230ac0d3b1a6c9f2ebf7b1bec88079b12ea6d32c61a7f57d20de89dd');
  const initial = await artwork(page);
  expect(initial).toMatchObject({width:128,height:128,layers:[{name:'Table'},{name:'Layer 1'}]});
  expect(await page.evaluate(() => window.pskl.app.piskelController.getCurrentLayer().getName())).toBe('Layer 1');
  await page.keyboard.press('t');
  await expect(page.locator('.dither-pattern-trigger')).toBeVisible();
  await page.screenshot({path:test.info().outputPath('lesson23.png')});
  await page.locator('.dither-pattern-trigger').click();
  await expect(page.locator('[data-dither-pattern]')).toHaveCount(273);
  await page.locator('.dither-browser-close').click();
  await page.locator('[data-dither-gradient]').click();
  await expect(page.locator('#dither-gradient-panel')).toBeVisible();
  await page.locator('.normal-dither-close').click();
  for (const width of [768, 375, 320]) {
    await page.setViewportSize({width,height:800});
    await page.locator('.dither-compact').click();
    await expect(page.locator('.dither-pattern-trigger')).toBeInViewport();
    await page.locator('.dither-compact').click();
    await expect(page.locator('[data-lesson-save]')).toBeInViewport();
    await page.screenshot({path:test.info().outputPath('width-'+width+'.png')});
  }
  expect(await artwork(page)).toEqual(initial);
  expect(errors).toEqual([]);
});

test('dither edits survive GIF export, manual backup, reset and recovery', async ({page}) => {
  await openLesson(page);
  await page.waitForFunction(() => window.pskl.app.backupService.backupDatabase.db);
  expect(await page.evaluate(() => window.pskl.app.backupService.backupDatabase.db.name)).toBe('Lesson23PiskelSessionsDatabase');
  const before = await artwork(page);
  await page.locator('[data-tool-id="tool-dithering"]').click();
  await page.getByLabel('Dither colors',{exact:true}).selectOption('both');
  await page.getByLabel('Dither pattern scale',{exact:true}).selectOption('1');
  await page.getByLabel('Dither brush size (pixels)').fill('8');
  await page.evaluate(() => {
    const { $, Events } = window as any;
    $.publish(Events.SELECT_PRIMARY_COLOR, ['#204070']);
    $.publish(Events.SELECT_SECONDARY_COLOR, ['#8ab2e7']);
  });
  const point = await page.evaluate(() => window.pskl.app.drawingController.getScreenCoordinates(64,64));
  await page.mouse.click(point.x,point.y);
  const edited = await artwork(page);
  expect(edited.layers[0]).toEqual(before.layers[0]);
  expect(edited.layers[1]).not.toEqual(before.layers[1]);
  const rgb = await page.evaluate(() => {
    const c=window.pskl.app.piskelController.renderFrameAt(0,true);
    return Array.from(c.getContext('2d').getImageData(63,64,2,1).data);
  });
  expect([rgb.slice(0,4),rgb.slice(4)].sort()).toEqual([[32,64,112,255],[138,178,231,255]].sort());
  await page.locator('[data-lesson-save]').click();
  await page.getByLabel('Name',{exact:true}).fill('Sphere');
  await page.getByLabel('Version',{exact:true}).fill('2.3');
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download',exact:true}).click();
  const file=await download;
  expect(file.suggestedFilename()).toBe('Sphere-v2.3.gif');
  const bytes=await readFile((await file.path())!);
  const gif=parseGIF(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  expect([gif.lsd.width,gif.lsd.height]).toEqual([128,128]);
  const offset=(64*128+63)*4;
  expect(Array.from(decompressFrames(gif,true)[0].patch.slice(offset,offset+8))).toEqual(rgb);
  const saved = await artwork(page);
  expect(saved.layers).toEqual(edited.layers);
  await page.locator('[data-lesson-backups]').click();
  await page.locator('[data-lesson-backup-now]').click();
  await expect(page.locator('.lesson-backup-actions [role=status]')).toContainText('backed up');
  await expect(page.locator('.session-item')).toHaveCount(1);
  const checkpointId = await page.evaluate(async () => {
    const app = window.pskl.app;
    const snapshots = await app.backupService.getSnapshotsBySessionId(app.sessionId);
    const current = window.pskl.utils.serialization.Serializer.serialize(app.piskelController.getPiskel());
    return snapshots.find(snapshot => snapshot.serialized === current).id;
  });
  await page.keyboard.press('Escape');
  page.once('dialog',d=>d.accept());
  await page.locator('[data-lesson-reset]').click();
  await expect(page.locator('[data-lesson-save]')).toBeEnabled();
  expect(await artwork(page)).toEqual(before);
  await page.reload();
  await page.waitForFunction(() => window.pskl?.lessonReady);
  await page.locator('[data-lesson-backups]').click();
  await page.getByRole('button',{name:'View',exact:true}).click();
  page.once('dialog',d=>d.accept());
  await page.locator(`.snapshot-item[data-snapshot-id="${checkpointId}"]`).getByRole('button',{name:'Load',exact:true}).click();
  await expect(page.locator('#dialog-container-wrapper')).not.toHaveClass(/\bshow\b/);
  expect(await artwork(page)).toEqual(saved);
});

async function pick(page: Page, id: string) {
  const button = page.locator(`.lesson-shapes [data-shape="${id}"]`);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.lesson-shapes [aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator('[data-lesson-save]')).toBeEnabled();
}

test('seven independent starters retain edits and undo, with a wider fish GIF and shape-only reset', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await openLesson(page);
  await expect(page.locator('.lesson-shapes button')).toHaveText(['Sphere','Egg','Cylinder','Cone','Fish','Pose','Hand']);
  const shapes = ['sphere','egg','cylinder','cone','pose','hand','fish'];
  const originals = new Map(), edits = new Map();
  await page.locator('[data-tool-id="tool-pen"]').click();
  for (const id of shapes) {
    await pick(page, id);
    const sizes = {fish:[192,128,64],pose:[240,336,100],hand:[240,288,127]};
    const [width,height,y] = sizes[id as keyof typeof sizes] ?? [128,128,64];
    const before = await artwork(page);
    expect(before.width).toBe(width);
    expect(before.height).toBe(height);
    expect(before.layers.map((layer:any)=>layer.name)).toEqual(['Table','Layer 1']);
    const top = before.layers.at(-1).frames[0];
    expect(top[width*y+width/2]).toBe(0xffffffff);
    if (id==='fish') {
      expect(top[width*64+32]).toBe(0xff000000);
      expect(top[width*64+159]).toBe(0xffffffff);
    }
    if (id==='hand') {
      // Side view with crossed fingers, an open gap above the thumb and the wrist on the left.
      expect(top[width*20+125]).toBe(0xffffffff);
      expect(top[width*87+146]).toBe(0xffffffff);
      expect(top[width*101+133]).toBe(0);
      expect(top[width*210+110]).toBe(0xffffffff);
      expect(top[width*210+140]).toBe(0);
    }
    expect(top[0]).toBe(0);
    originals.set(id, before);
    await page.screenshot({path:test.info().outputPath(id+'.png')});
    const point = await page.evaluate(([x,y]) => window.pskl.app.drawingController.getScreenCoordinates(x,y), [width/2,y]);
    await page.mouse.click(point.x,point.y);
    const after = await artwork(page);
    expect(after.layers).not.toEqual(before.layers);
    edits.set(id, after);
  }
  expect(new Set([...originals.values()].map(p=>JSON.stringify(p.layers))).size).toBe(shapes.length);
  for (const id of shapes) {
    await pick(page, id);
    expect(await artwork(page)).toEqual(edits.get(id));
  }
  await page.keyboard.press(process.platform==='darwin'?'Meta+z':'Control+z');
  await expect.poll(()=>artwork(page)).toEqual(originals.get('fish'));
  await pick(page,'egg');
  page.once('dialog', async d=>{expect(d.message()).toContain('egg');await d.accept()});
  await page.locator('[data-lesson-reset]').click();
  await expect(page.locator('[data-lesson-save]')).toBeEnabled();
  expect(await artwork(page)).toEqual(originals.get('egg'));
  await pick(page,'sphere');
  expect(await artwork(page)).toEqual(edits.get('sphere'));
  await pick(page,'fish');
  await page.locator('[data-lesson-save]').click();
  await page.getByLabel('Name',{exact:true}).fill('Fish');
  await page.getByLabel('Version',{exact:true}).fill('1');
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download',exact:true}).click();
  const bytes=await readFile((await (await download).path())!);
  const gif=parseGIF(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  expect([gif.lsd.width,gif.lsd.height]).toEqual([192,128]);
  expect(errors).toEqual([]);
});

test('fish browser backups are separate and recoverable after reopening the lesson', async ({page})=>{
  await openLesson(page);
  await page.waitForFunction(()=>window.pskl.app.backupService.backupDatabase.db);
  await pick(page,'fish');
  await page.keyboard.press('t');
  await expect(page.locator('.dither-pattern-trigger')).toBeVisible();
  await page.getByLabel('Dither brush size (pixels)').fill('8');
  const point=await page.evaluate(()=>window.pskl.app.drawingController.getScreenCoordinates(96,64));
  await page.mouse.click(point.x,point.y);
  const fish=await artwork(page);
  await pick(page,'sphere');
  await page.locator('[data-lesson-backups]').click();
  await expect(page.locator('.lesson-backup-actions')).toContainText('sphere');
  await expect(page.locator('.session-item')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.reload();
  await page.waitForFunction(()=>window.pskl?.lessonReady);
  await pick(page,'fish');
  expect((await artwork(page)).layers).not.toEqual(fish.layers);
  await page.locator('[data-lesson-backups]').click();
  await page.getByRole('button',{name:'View',exact:true}).click();
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'Load',exact:true}).click();
  await expect(page.locator('#dialog-container-wrapper')).not.toHaveClass(/\bshow\b/);
  expect(await artwork(page)).toEqual(fish);
  await pick(page,'egg');
  await pick(page,'fish');
  expect(await artwork(page)).toEqual(fish);
});

test('portrait starters export at full resolution and keep the table separate', async ({page})=>{
  await openLesson(page);
  for (const [id, height] of [['pose',336],['hand',288]] as const) {
    await pick(page,id);
    const before=await artwork(page);
    expect(before.layers[0].frames[0]).toHaveLength(240*height);
    await page.locator('[data-lesson-save]').click();
    await page.getByLabel('Name',{exact:true}).fill(id);
    await page.getByLabel('Version',{exact:true}).fill('1');
    const download=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download',exact:true}).click();
    const bytes=await readFile((await (await download).path())!);
    const gif=parseGIF(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
    expect([gif.lsd.width,gif.lsd.height]).toEqual([240,height]);
    expect((await artwork(page)).layers).toEqual(before.layers);
  }
});

test('seven shape buttons fit next to Reset on laptops and wrap on small screens', async ({page})=>{
  await openLesson(page);
  await page.keyboard.press('t');
  for (const width of [1440,1366,1280,1211,1101,1024,768,480,375,320]) {
    await page.setViewportSize({width,height:800});
    const boxes=await page.locator('.lesson-shapes button, [data-lesson-reset]').evaluateAll(buttons=>buttons.map(button=>{
      const b=button.getBoundingClientRect();
      return {x:b.x,y:b.y,right:b.right,bottom:b.bottom,clickable:button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};
    }));
    expect(boxes).toHaveLength(8);
    const top=(await page.locator('#main-wrapper').boundingBox())!.y;
    for(const b of boxes) {
      expect(b.clickable && b.x>=0 && b.right<=width && b.bottom<=top).toBeTruthy();
      if(width>1100)expect(b.y).toBeCloseTo(boxes[7].y,0);
    }
  }
});

test('Lesson 2.3 starts and resets with black size-one shading while switching keeps choices', async ({page})=>{
  await openLesson(page);
  const size = page.getByLabel('Dither brush size (pixels)',{exact:true});
  const scale = page.getByLabel('Dither pattern scale',{exact:true});
  const colors = page.getByLabel('Dither colors',{exact:true});
  const density = page.getByLabel('Dither density',{exact:true});
  const opacity = page.getByLabel('Dither paint opacity',{exact:true});
  const primary = ()=>page.evaluate(()=>window.pskl.app.selectedColorsService.getPrimaryColor());
  const check = async ()=>{
    await expect(page.locator('[data-tool-id="tool-dithering"]')).toHaveClass(/\bselected\b/);
    await expect(page.locator('[data-dither-paint="pen"]')).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('.dither-density-mode')).toHaveAttribute('aria-pressed','true');
    await expect(density).toHaveValue('52');
    await expect(scale).toHaveValue('1');
    await expect(colors).toHaveValue('primary');
    await expect(size).toHaveValue('1');
    await expect(opacity).toHaveValue('100');
    await expect(page.locator('[data-dither-gradient]')).toHaveText('Gradient off');
    await expect(page.locator('#dither-gradient-panel')).toBeHidden();
    expect(await primary()).toBe('#000000');
  };
  await check();
  await page.screenshot({path:test.info().outputPath('start.png')});
  const start=await artwork(page);
  for (const x of [64,65,66,67]) {
    const pos=await page.evaluate(x=>window.pskl.app.drawingController.getScreenCoordinates(x,64),x);
    await page.mouse.click(pos.x,pos.y);
  }
  const painted=await artwork(page);
  const row=painted.layers[1].frames[0].slice(128*64+64,128*64+68);
  expect(row).toEqual([0xff000000,0xffffffff,0xff000000,0xffffffff]);
  expect(painted.layers[1].frames[0].filter((p:number,i:number)=>p!==start.layers[1].frames[0][i])).toHaveLength(2);
  await size.fill('7');
  await scale.selectOption('2');
  await colors.selectOption('both');
  await density.fill('27');
  await opacity.fill('40');
  await page.evaluate(()=>{const { $,Events }=window as any;$.publish(Events.SELECT_PRIMARY_COLOR,['#ef9421']);});
  await pick(page,'hand');
  expect(await primary()).toBe('#ef9421');
  await expect(size).toHaveValue('7');
  await expect(scale).toHaveValue('2');
  await expect(density).toHaveValue('27');
  await page.locator('[data-dither-paint="line"]').click();
  await page.locator('[data-dither-gradient]').click();
  await expect(page.locator('#dither-gradient-panel')).toBeVisible();
  await page.locator('[data-tool-id="tool-pen"]').click();
  page.once('dialog',d=>d.accept());
  await page.locator('[data-lesson-reset]').click();
  await expect(page.locator('[data-lesson-save]')).toBeEnabled();
  await check();
  await pick(page,'sphere');
  expect(await artwork(page)).toEqual(painted);
  await scale.selectOption('4');
  await size.fill('9');
  await page.reload();
  await page.waitForFunction(()=>window.pskl?.lessonReady);
  await check();
});
