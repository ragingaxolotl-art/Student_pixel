import {test,expect,type Page,type Frame} from '@playwright/test';
async function editor(page:Page,mode:string):Promise<Page|Frame>{
 if(mode==='lesson'){
  await page.goto('./?lesson=2.2');await page.waitForFunction(()=>window.pskl?.lessonReady);await expect(page.locator('#loading-mask')).toBeHidden();return page;
 }
 await page.goto('./?editor='+mode);
 if(mode==='normal'){
  const iframe=page.locator('#normal-piskel-editor');await expect(iframe).toBeVisible();const root=(await(await iframe.elementHandle())!.contentFrame())!;
  await expect(root.locator('#drawing-canvas-container .drawing-canvas')).toBeVisible();await expect(root.locator('#loading-mask')).toBeHidden();return root;
 }
 await expect(page.locator('.workspace-sized')).toBeVisible();await expect(page.locator('#loading-mask')).toBeHidden();return page;
}
for(const mode of ['custom','normal','lesson']){
 test(`${mode}: helper sits next to the eyedropper, keeps the active tool and artwork, and picks usable paint colors`,async({page})=>{
  await page.setViewportSize({width:1440,height:1000});const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));const root=await editor(page,mode);
  const eye=root.locator('#tools-container [data-tool-id="tool-colorpicker"]');const entry=root.locator('#tools-container [data-tool-id="tool-colorpicker"] + .palette-helper-entry');const launch=entry.getByRole('button',{name:'Palette Helper',exact:true});
  await expect(launch).toBeVisible();await expect(launch.locator('img')).toHaveJSProperty('complete',true);expect(await launch.locator('img').evaluate(e=>(e as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);const eyeBox=(await eye.boundingBox())!,box=(await entry.boundingBox())!;expect(box.y).toBe(eyeBox.y);expect(box.x).toBeGreaterThan(eyeBox.x);expect(box.width).toBe(eyeBox.width);expect(box.height).toBe(eyeBox.height);
  await expect(root.locator('.palettes-list-container .palette-helper-launcher')).toHaveCount(0);
  const before=await root.evaluate(()=>({project:window.pskl.utils.SharedProjectState.capture().project,tool:window.pskl.app.toolController.currentSelectedTool.toolId,index:window.pskl.app.historyService.currentIndex}));
  await launch.click();const helper=root.getByRole('region',{name:'Palette Helper',exact:true});await expect(helper).toBeVisible();await helper.getByLabel('Base color',{exact:true}).fill('#d78052');await helper.getByLabel('Colors per ramp',{exact:true}).fill('5');
  const color=helper.locator('[data-ramp="shade"] .ph-strip button').nth(2);await color.click();expect(await root.evaluate(()=>window.pskl.app.selectedColorsService.getPrimaryColor())).toBe('#d78052');
  expect(await root.evaluate(()=>({project:window.pskl.utils.SharedProjectState.capture().project,tool:window.pskl.app.toolController.currentSelectedTool.toolId,index:window.pskl.app.historyService.currentIndex}))).toEqual(before);
  await color.click({button:'right'});expect(await root.evaluate(()=>window.pskl.app.selectedColorsService.getSecondaryColor())).toBe('#d78052');
  await helper.getByRole('button',{name:'Close Palette Helper',exact:true}).click();await expect(helper).toBeHidden();await expect(launch).toBeFocused();
  await root.locator('[data-tool-id="tool-pen"]').click();const point=await root.evaluate(()=>window.pskl.app.drawingController.getScreenCoordinates(3,3));const offset=mode==='normal'?(await page.locator('#normal-piskel-editor').boundingBox())!:{x:0,y:0};await page.mouse.click(point.x+offset.x,point.y+offset.y);expect(await root.evaluate(()=>window.pskl.app.piskelController.getCurrentFrame().getPixel(3,3))).toBe(0xff5280d7);
  expect(errors).toEqual([]);
 });
 test(`${mode}: keyboard-shortcut rebuilding keeps a single functional helper button`,async({page})=>{
  const root=await editor(page,mode);await root.getByRole('button',{name:'Palette Helper',exact:true}).click();
  await root.evaluate(()=>{(window as any).$.publish((window as any).Events.SHORTCUTS_CHANGED);});
  const button=root.locator('#tools-container [data-tool-id="tool-colorpicker"] + .palette-helper-entry button');await expect(button).toHaveCount(1);await expect(button).toHaveAttribute('aria-expanded','true');
  await root.getByRole('button',{name:'Close Palette Helper',exact:true}).click();await button.click();await expect(root.getByRole('region',{name:'Palette Helper',exact:true})).toBeVisible();
 });
}
for(const mode of ['normal','lesson']){
 test(`${mode}: generated palettes save, export and survive reloading without changing artwork`,async({page})=>{
  const root=await editor(page,mode);const before=await root.evaluate(()=>window.pskl.utils.SharedProjectState.capture().project);
  await root.getByRole('button',{name:'Palette Helper',exact:true}).click();const h=root.getByRole('region',{name:'Palette Helper',exact:true});
  const name=`${mode} helper colors`;await h.getByLabel('Generated palette name',{exact:true}).fill(name);await h.getByLabel('Colors per ramp',{exact:true}).fill('5');
  await h.getByRole('button',{name:'Create palette from ramps',exact:true}).click();await expect(h.getByRole('status')).toContainText('Palette saved');
  const palette=await root.evaluate(name=>window.pskl.app.paletteService.getPalettes().find((p:any)=>p.name===name),name);expect(palette.colors).toHaveLength(5);
  for(const format of ['PNG','GPL']){const pending=page.waitForEvent('download');await h.getByRole('button',{name:`Export ${format}`,exact:true}).click();expect((await pending).suggestedFilename()).toBe(`${name}.${format.toLowerCase()}`);}
  expect(await root.evaluate(()=>window.pskl.utils.SharedProjectState.capture().project)).toEqual(before);
  const reloaded=await editor(page,mode);await reloaded.getByRole('button',{name:'Palette Helper',exact:true}).click();
  await expect.poll(()=>reloaded.evaluate(name=>window.pskl.app.paletteService.getPalettes().find((p:any)=>p.name===name)?.colors,name)).toEqual(palette.colors);
 });
}
test('lesson helper fits below the lesson header on a small screen and does not hide lesson actions',async({page})=>{
 await page.setViewportSize({width:768,height:700});const root=await editor(page,'lesson');await root.getByRole('button',{name:'Palette Helper',exact:true}).click();
 const h=root.getByRole('region',{name:'Palette Helper',exact:true});const box=(await h.boundingBox())!;expect(box.y).toBeGreaterThanOrEqual((await page.locator('.lesson-header').boundingBox())!.y+(await page.locator('.lesson-header').boundingBox())!.height+8);expect(box.y+box.height).toBeLessThanOrEqual(700);expect(box.x+box.width).toBeLessThanOrEqual(768);
 await expect(page.getByRole('button',{name:'Save as GIF',exact:true})).toBeInViewport();page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'Reset project',exact:true}).click();await expect(h).toBeVisible();
});
