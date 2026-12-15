import { test, expect, type Page } from '@playwright/test';
import { openEditor } from './editor-helpers';
const panel = (p: Page, id: string) => p.locator(`[data-workspace-panel="${id}"]`);
async function menu(p: Page, name: string, action: string) {
  await p.getByRole('button', {name: `Move ${name} panel`, exact: true}).click();
  await p.getByRole('dialog', {name: `${name} placement`, exact: true}).getByRole('button', {name: action, exact: true}).click();
}
async function start(p: Page, name: string) {
  const h = p.getByRole('button', {name: `Move ${name} panel`, exact: true});
  await h.scrollIntoViewIfNeeded();
  const b = (await h.boundingBox())!;
  await p.mouse.move(b.x+b.width/2, b.y+b.height/2); await p.mouse.down();
  await p.mouse.move(b.x+b.width/2+9, b.y+b.height/2, {steps:3});
}
async function drop(p: Page, name: string) {
  const target=p.locator(`[data-drop-zone="${name}"]`); await expect(target).toBeVisible();
  const b=(await target.boundingBox())!;
  await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:10});
  await expect(target).toHaveClass(/workspace-drop-active/); await p.mouse.up();
}
for (const side of ['left','right']) {
  test(`drag directly below Tools on the ${side}, then restore after reload`,async({page})=>{
    await openEditor(page);
    if(side==='right'){await menu(page,'Preview','Dock left');await menu(page,'Tools','Dock right');}
    await start(page,'Layers');await drop(page,'below-tools');
    const tools=(await panel(page,'tools').boundingBox())!, layers=(await panel(page,'layers').boundingBox())!;
    expect(layers.x).toBeCloseTo(tools.x,0);expect(layers.y).toBeCloseTo(tools.y+tools.height,0);
    await expect(panel(page,'layers')).toHaveAttribute('data-dock-zone',side);
    await start(page,'Palettes');await drop(page,'below-tools');
    const palette=(await panel(page,'palettes').boundingBox())!;
    expect(palette.y).toBeGreaterThanOrEqual(tools.y+tools.height);
    expect(palette.y).toBeLessThanOrEqual(tools.y+tools.height+6);
    expect(palette.y).toBeLessThan((await panel(page,'layers').boundingBox())!.y);
    await page.reload();await expect(page.locator('.workspace-stacked-tools')).toBeVisible();
    await expect(panel(page,'palettes')).toHaveAttribute('data-dock-zone',side);
  });
}
test('share a center bar, resize the divider, retain artwork, and remember sizes',async({page})=>{
  await openEditor(page);
  const before=await page.evaluate(()=>{window.pskl.app.piskelController.getCurrentFrame().setPixel(3,4,0xff123456);return window.pskl.utils.SharedProjectState.capture().project;});
  await menu(page,'Layers','Place beside Frames');
  const f=(await panel(page,'frames').boundingBox())!,l=(await panel(page,'layers').boundingBox())!;
  expect(l.x).toBeCloseTo(f.x+f.width+6,0);expect(l.y).toBe(f.y);expect(l.height).toBe(f.height);
  const grip=page.getByRole('separator',{name:'Resize Frames and Layers split',exact:true});await expect(grip).toBeVisible();
  const b=(await grip.boundingBox())!;await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
  await page.mouse.move(b.x+b.width/2-50,b.y+b.height/2,{steps:8});await page.mouse.up();
  const resized=(await panel(page,'layers').boundingBox())!;expect(resized.width).toBeCloseTo(l.width+50,0);
  expect((await panel(page,'frames').boundingBox())!.width).toBeCloseTo(f.width-50,0);
  expect(await page.evaluate(()=>window.pskl.utils.SharedProjectState.capture().project)).toEqual(before);
  await page.reload();await expect(page.locator('.workspace-shared-row')).toBeVisible();
  expect((await panel(page,'layers').boundingBox())!.width).toBeCloseTo(resized.width,0);
  await page.getByRole('button',{name:'Collapse Frames panel',exact:true}).click();
  await expect(page.locator('.workspace-shared-row')).toHaveCount(0);
  await page.getByRole('button',{name:'Expand Frames panel',exact:true}).click();
  await expect(page.locator('.workspace-shared-row')).toBeVisible();
  await page.getByRole('button',{name:'Add layer',exact:true}).click();await expect(page.locator('.layer-item')).toHaveCount(2);
  await page.screenshot({path:test.info().outputPath('shared-bar.png')});
});
test('drop beside Frames, stack the panels, and move either one out again',async({page})=>{
  await openEditor(page);await menu(page,'Layers','Dock below Tools');
  await start(page,'Layers');await drop(page,'beside-panel');await expect(page.locator('.workspace-shared-row')).toBeVisible();
  await menu(page,'Layers','Stack Frames and Layers');await expect(page.locator('.workspace-shared-row')).toHaveCount(0);
  const f=(await panel(page,'frames').boundingBox())!;expect((await panel(page,'layers').boundingBox())!.y).toBeGreaterThanOrEqual(f.y+f.height);
  await menu(page,'Frames','Place beside Layers');await expect(page.locator('.workspace-shared-row')).toBeVisible();
  await menu(page,'Frames','Dock top');await expect(page.locator('.workspace-shared-row')).toHaveCount(0);
  await expect(panel(page,'frames')).toHaveAttribute('data-dock-zone','top');await expect(panel(page,'layers')).toHaveAttribute('data-dock-zone','bottom');
});
test('Escape cancels sharing; the split fits smaller windows',async({page})=>{
  await openEditor(page);await menu(page,'Layers','Stack Frames and Layers');await start(page,'Layers');
  const b=(await page.locator('[data-drop-zone="beside-panel"]').boundingBox())!;
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.keyboard.press('Escape');await page.mouse.up();
  await expect(page.locator('.workspace-shared-row')).toHaveCount(0);
  await menu(page,'Layers','Place beside Frames');await page.setViewportSize({width:750,height:650});
  await expect.poll(async()=>(await panel(page,'frames').boundingBox())!.width).toBeGreaterThan(70);
  const r=(await page.locator('.workspace-shared-row').boundingBox())!,l=(await panel(page,'layers').boundingBox())!,f=(await panel(page,'frames').boundingBox())!;
  expect(f.width).toBeGreaterThan(70);expect(l.width).toBeGreaterThan(70);expect(l.x+l.width).toBeLessThanOrEqual(r.x+r.width+1);expect(l.y).toBe(f.y);
});
