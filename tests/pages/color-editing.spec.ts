import {test,expect} from '@playwright/test';
import {openEditor} from './editor-helpers';
for (const mode of ['custom', 'normal']) {
 async function editor(page:any) {
  await openEditor(page);
  if(mode==='custom') return page;
  await page.getByRole('tab',{name:'Student version',exact:true}).click();
  const root=(await(await page.locator('#normal-piskel-editor').elementHandle()).contentFrame());
  await expect(root.locator('#loading-mask')).toBeHidden();
  return root;
 }
 test(`${mode}: the second palette swatch keeps its typed color`,async({page})=>{
  const root=await editor(page);
  await root.locator('.create-palette-button').click();
  await root.locator('.create-palette-new-color').click();
  const hex=root.locator('.colors-container input[data-model="hex"]');
  await hex.fill('');await hex.pressSequentially('#123456',{delay:20});await hex.press('Tab');
  await expect(hex).toHaveValue('#123456');
  await root.locator('.create-palette-color').first().click();
  await root.locator('.create-palette-color').nth(1).click();
  await expect(hex).toHaveValue('#123456');
 });
 for(const kind of ['primary','secondary'])for(const action of ['Enter','click outside']) {
  test(`${mode}: ${kind} color commits with ${action} and reopens unchanged`,async({page})=>{
   const root=await editor(page);
   const swatch=root.locator(`[data-test-id="${kind}-color-picker"]`).locator('..').locator('.sp-replacer');
   await swatch.click();
   const input=root.locator('.sp-container:not(.sp-hidden) .sp-input');
   await input.fill('');await input.pressSequentially('#123456',{delay:20});
   if(action==='Enter')await input.press('Enter');else await page.mouse.click(400,45);
   await expect.poll(()=>root.evaluate((kind:string)=>window.pskl.app.selectedColorsService[kind==='primary'?'getPrimaryColor':'getSecondaryColor'](),kind)).toBe('#123456');
   await expect(root.locator('.sp-container:not(.sp-hidden)')).toHaveCount(0);
   await swatch.click();await expect(root.locator('.sp-container:not(.sp-hidden) .sp-input')).toHaveValue('#123456');
  });
 }
 test(`${mode}: secondary text entry preserves partial opacity`,async({page})=>{
  const root=await editor(page);
  await root.locator('[data-test-id="secondary-color-picker"]').locator('..').locator('.sp-replacer').click();
  const input=root.locator('.sp-container:not(.sp-hidden) .sp-input');
  await input.fill('rgba(18, 52, 86, 0.5)');await input.press('Enter');
  await expect.poll(()=>root.evaluate(()=>window.pskl.app.selectedColorsService.getSecondaryColor())).toBe('rgba(18, 52, 86, 0.5)');
  await root.locator('[data-test-id="secondary-color-picker"]').locator('..').locator('.sp-replacer').click();
  await root.locator('.sp-container:not(.sp-hidden) .sp-alpha').click({position:{x:0,y:5}});
  await page.mouse.click(400,45);
  await expect.poll(()=>root.evaluate(()=>window.tinycolor(window.pskl.app.selectedColorsService.getSecondaryColor()).getAlpha())).toBe(0);
 });
 test(`${mode}: choosing a color with the mouse leaves the default transparent secondary swatch`,async({page})=>{
  const root=await editor(page);
  await root.locator('[data-test-id="secondary-color-picker"]').locator('..').locator('.sp-replacer').click();
  const area=root.locator('.sp-container:not(.sp-hidden) .sp-color');
  const box=await area.boundingBox();
  await area.click({position:{x:box.width*0.7,y:box.height*0.3}});
  await page.mouse.click(400,45);
  await expect.poll(()=>root.evaluate(()=>window.tinycolor(window.pskl.app.selectedColorsService.getSecondaryColor()).getAlpha())).toBe(1);
  await root.locator('[data-tool-id="tool-pen"]').click();
  const point=await root.evaluate(()=>window.pskl.app.drawingController.getScreenCoordinates(16,16));
  const offset=mode==='normal' ? await page.locator('#normal-piskel-editor').boundingBox() : {x:0,y:0};
  const expected=await root.evaluate(()=>{const c=window.tinycolor(window.pskl.app.selectedColorsService.getSecondaryColor()).toRgb();return ((255<<24)|(c.b<<16)|(c.g<<8)|c.r)>>>0;});
  await page.mouse.click(point.x+offset.x,point.y+offset.y,{button:'right'});
  await expect.poll(()=>root.evaluate(()=>window.pskl.app.piskelController.getCurrentFrame().getPixel(16,16))).toBe(expected);
 });

}
