import {test, expect} from '@playwright/test';
import {openEditor} from './editor-helpers';

test('new workspaces and Reset layout match the classroom setup without changing artwork', async ({page}) => {
  await page.setViewportSize({width:1454,height:782});
  await openEditor(page);
  const panel=(id:string)=>page.locator(`[data-workspace-panel="${id}"]`);
  const check=async()=>{
    const tools=(await panel('tools').boundingBox())!, frames=(await panel('frames').boundingBox())!, layers=(await panel('layers').boundingBox())!;
    expect(tools.width).toBe(100);expect(tools.height).toBe(498);
    expect(frames.y).toBe(layers.y);expect(frames.height).toBe(166);
    expect(layers.width).toBe(374);expect(layers.x).toBe(frames.x+frames.width+6);
    expect(frames.x).toBeGreaterThan(tools.x+tools.width);
    const preview=(await panel('preview').boundingBox())!, transform=(await panel('transform').boundingBox())!, palettes=(await panel('palettes').boundingBox())!, studios=(await page.locator('.studio-launchers').boundingBox())!;
    expect(preview.x).toBeGreaterThan(layers.x);expect(preview.y).toBeLessThan(transform.y);
    expect(transform.y).toBeLessThan(palettes.y);expect(studios.x).toBeGreaterThan(palettes.x+palettes.width);
  };
  await check();
  const project=await page.evaluate(()=>{
    window.pskl.app.piskelController.getCurrentFrame().setPixel(2,3,0xff123456);
    return window.pskl.utils.SharedProjectState.capture().project;
  });
  await page.getByRole('separator',{name:'Resize tools height',exact:true}).focus();
  await page.keyboard.press('ArrowUp');
  await page.getByRole('separator',{name:'Resize Frames and Layers split',exact:true}).focus();
  await page.keyboard.press('ArrowLeft');
  await page.getByRole('button',{name:'Move Layers panel',exact:true}).click();
  await page.getByRole('button',{name:'Dock top',exact:true}).click();
  await page.getByRole('button',{name:'Move Layers panel',exact:true}).click();
  await page.getByRole('button',{name:'Reset layout',exact:true}).click();
  await check();
  expect(await page.evaluate(()=>window.pskl.utils.SharedProjectState.capture().project)).toEqual(project);
  await page.reload();await expect(page.locator('.workspace-sized')).toBeVisible();await check();
});

test('an existing custom layout keeps its saved placement and sizes',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('student-pixel.workspace.v1',JSON.stringify({version:1,tools:'right',preview:'left',left:['palettes'],right:['transform','studios','options','gradient'],top:['layers'],bottom:['frames'],collapsed:[]}));
  });
  await openEditor(page);
  await expect(page.locator('[data-dock="top"] .layers-column')).toBeVisible();
  await expect(page.locator('.workspace-shared-row')).toHaveCount(0);
  await expect(page.locator('.workspace-stacked-tools')).toHaveCount(0);
  await expect(page.locator('[data-dock="left"] .palettes-list-container')).toBeVisible();
});
