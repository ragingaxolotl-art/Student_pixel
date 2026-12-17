import {test, expect, type Page, type Frame} from '@playwright/test';

type Root = Page | Frame;
async function setup(page: Page, mode: string): Promise<Root> {
  await page.goto('./?editor=' + mode);
  await expect(page.getByRole('tab', {name: mode === 'normal' ? 'Student version' : 'Testing version', exact:true})).toHaveAttribute('aria-selected', 'true');
  const root = mode === 'normal' ? (await (await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())! : page;
  await expect(root.locator('#loading-mask')).toBeHidden();
  return root;
}
async function fixtures(page: Page) {
  return await page.evaluate(() => {
    const s = window.pskl;
    return ['Knight', 'Knight', 'Bird'].map((name, index) => {
      const p = new s.model.Piskel(8 + index, 8, 5 + index, new s.model.piskel.Descriptor(name, 'Student description'));
      const layer = new s.model.Layer('Student layer');
      const frame = new s.model.Frame(8 + index, 8);
      frame.setPixel(1,1, ['#ff0000','#00ff00','#0000ff'][index]);
      layer.addFrame(frame);
      layer.addFrame(frame.clone());
      layer.rowState = {queueTest: index};
      p.addLayer(layer);
      p.toolState = {queueTest: {student:index}};
      return {name: ['New Piskel-20261209-110630 - Alice Smith.piskel','New Piskel-20261209-110630 - Bob Jones.piskel','Bird-v3-李 明.PISKEL'][index], raw:s.utils.serialization.Serializer.serialize(p)};
    });
  });
}
async function drop(root: Root, files: {name:string,raw:string}[]) {
  await root.evaluate(files => {
    const dataTransfer = new DataTransfer();
    files.forEach(file => dataTransfer.items.add(new File([file.raw], file.name)));
    document.body.dispatchEvent(new DragEvent('drop', {bubbles:true, cancelable:true, dataTransfer}));
  }, files);
}
const picker = (page: Page) => page.getByRole('combobox', {name:'Piskel file and student'});
const pixel = (root: Root, x=1, y=1) => root.evaluate(({x,y}) => window.pskl.app.piskelController.getCurrentFrame().getPixel(x,y),{x,y});
for (const mode of ['custom','normal']) {
  test(`${mode}: dropped files cycle as separate projects with student names and retain edits across both views`, async ({page}) => {
    const errors: string[]=[]; page.on('pageerror',error=>errors.push(error.message));
    let root = await setup(page,mode);
    const files = await fixtures(page);
    await drop(root,files);
    await expect(picker(page)).toBeEnabled();
    await expect(picker(page).locator('option')).toHaveText(['Alice Smith — New Piskel-20261209-110630','Bob Jones — New Piskel-20261209-110630','李 明 — Bird-v3']);
    expect(await pixel(root)).toBe(0xff0000ff);
    await root.evaluate(() => {
      const s=window.pskl;
      s.app.piskelController.getCurrentFrame().setPixel(2,2,'#ffff00');
      s.app.historyService.saveState({type:s.service.HistoryService.SNAPSHOT});
    });
    await page.getByRole('button',{name:'Next Piskel file',exact:true}).click();
    expect(await pixel(root)).toBe(0xff00ff00);
    expect(await pixel(root,2,2)).toBe(0);
    expect(await root.evaluate(()=>window.pskl.app.historyService.stateQueue.length)).toBe(1);
    await picker(page).selectOption('2');
    expect(await pixel(root)).toBe(0xffff0000);
    expect(await root.evaluate(()=>({width:window.pskl.app.piskelController.getWidth(), fps:window.pskl.app.piskelController.getFPS(), frames:window.pskl.app.piskelController.getFrameCount(), metadata:window.pskl.app.piskelController.getPiskel().toolState.queueTest}))).toEqual({width:10,fps:7,frames:2,metadata:{student:2}});
    await page.getByRole('button',{name:'Next Piskel file',exact:true}).click();
    expect(await pixel(root,2,2)).toBe(0xff00ffff);
    const otherMode = mode === 'custom' ? 'normal':'custom';
    await page.getByRole('tab',{name:otherMode === 'normal' ? 'Student version':'Testing version',exact:true}).click();
    await expect(page.getByRole('tab',{name:otherMode === 'normal' ? 'Student version':'Testing version',exact:true})).toHaveAttribute('aria-selected','true');
    root = otherMode === 'normal' ? (await (await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())! : page;
    expect(await pixel(root,2,2)).toBe(0xff00ffff);
    await page.getByRole('button',{name:'Previous Piskel file',exact:true}).click();
    expect(await pixel(root)).toBe(0xffff0000);
    await page.getByRole('tab',{name:mode === 'normal' ? 'Student version':'Testing version',exact:true}).click();
    root = mode === 'normal' ? (await (await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())! : page;
    expect(await root.evaluate(()=>window.pskl.app.historyService.stateQueue.length)).toBe(1);
    expect(errors).toEqual([]);
    await page.screenshot({path:test.info().outputPath(`${mode}-file-picker.png`)});
  });
  test(`${mode}: preserves the existing drawing, appends chooser files, skips invalid and mixed files, and blocks open dialogs`,async({page})=>{
    const root=await setup(page,mode), files=await fixtures(page);
    await root.evaluate(()=>window.pskl.app.piskelController.getCurrentFrame().setPixel(1,1,'#ffffff'));
    await drop(root,[files[0],{name:'broken.piskel',raw:'not json'},{name:'notes.txt',raw:'skip'}]);
    await expect(picker(page).locator('option')).toHaveCount(2);
    await picker(page).selectOption('0');
    expect(await pixel(root)).toBe(0xffffffff);
    await page.getByLabel('Add Piskel files',{exact:true}).setInputFiles({name:files[1].name,mimeType:'application/json',buffer:Buffer.from(files[1].raw)});
    await expect(picker(page).locator('option')).toHaveCount(3);
    await expect(picker(page)).toHaveValue('2');
    expect(await pixel(root)).toBe(0xff00ff00);
    await root.locator('[data-setting="save"]').click();
    await root.locator('[data-test-id="save-file-download-button"]').click({modifiers:['Shift']});
    await expect(root.locator('.download-name-dialog')).toBeVisible();
    if (mode === 'normal') await page.getByRole('button',{name:'Previous Piskel file',exact:true}).click();
    else await page.evaluate(()=>document.querySelector<HTMLButtonElement>('[data-project-files-previous]')!.click());
    await expect(picker(page)).toHaveValue('2');
    await expect(root.locator('.download-name-dialog')).toBeVisible();
    await root.getByRole('button',{name:'Cancel',exact:true}).click();
    // Keyboard selection should stay in the picker, with the active editor unchanged.
    await picker(page).focus();
    await page.keyboard.press('Home');
    await expect(page.getByRole('tab',{name:mode === 'normal'?'Student version':'Testing version',exact:true})).toHaveAttribute('aria-selected','true');
    await page.setViewportSize({width:650,height:800});
    const boxes=await page.locator('.project-file-picker, .editor-version-tabs [role=tab]').evaluateAll(nodes=>nodes.map(n=>({left:n.getBoundingClientRect().left,right:n.getBoundingClientRect().right})));
    expect(boxes.every(box=>box.left>=0 && box.right<=650)).toBe(true);
  });
}
