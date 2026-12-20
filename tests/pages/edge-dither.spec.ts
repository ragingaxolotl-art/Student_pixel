import { test, expect, type Page } from '@playwright/test';

async function open(page: Page) {
  page.setDefaultTimeout(5000);
  await page.goto('./?editor=custom');
  await expect(page.locator('.workspace-sized')).toBeVisible();
  await page.evaluate(() => {
    const s=window.pskl;
    const layers=['L - Artwork', 'Paint', 'Hidden', 'Locked'].map(name=>{
      const layer=s.model.Layer.fromFrames(name,[0,1].map(()=>{
        const frame=new s.model.Frame(48,32);
        for(let y=0;y<31;y++) for(let x=0;x<48;x++)
          frame.setPixel(x,y,x<24?0xff0000ff:0xffff0000);
        return frame;
      }));
      layer.rowState.hidden=name==='Hidden';
      layer.rowState.locked=name==='Locked';
      return layer;
    });
    s.app.piskelController.setPiskel(s.model.Piskel.fromLayers(layers,12,{name:'Swatches',description:''}));
  });
}
async function undo(page: Page) {
  const index=await page.evaluate(()=>window.pskl.app.historyService.currentIndex);
  await page.waitForFunction(()=> {
    const s=window.pskl;
    return Date.now()-s.app.historyService.lastLoadState>s.service.HistoryService.LOAD_STATE_INTERVAL;
  });
  await page.evaluate(()=>window.pskl.app.historyService.undo());
  await page.waitForFunction(i=>window.pskl.app.historyService.currentIndex===i-1,index);
}
const pixels = (page: Page) => page.evaluate(() =>
  Array.from(window.pskl.app.piskelController.getCurrentFrame().getPixels()));
const preview = (page: Page) => page.locator('.pixel-dialog canvas').evaluate((canvas:HTMLCanvasElement) =>
  Array.from(new Uint32Array(canvas.getContext('2d')!.getImageData(0,0,48,32).data.buffer)));

test('Testing previews the five preset patterns without editing, applies exactly the preview and undoes',async({page})=>{
  await open(page);
  const original=await pixels(page);
  await page.getByRole('button',{name:'Edge Dither',exact:true}).click();
  const d=page.getByRole('dialog',{name:'Edge Dither'});
  await expect(d).toBeVisible();
  const results=new Set<string>();
  for(const pattern of ['bayer','blue','noise','diffusion','halftone']) {
    await d.getByLabel('Pattern').selectOption(pattern);
    const result=await preview(page);
    expect(result).not.toEqual(original);
    expect(new Set(result)).toEqual(new Set(original));
    expect(result.slice(-48)).toEqual(Array(48).fill(0));
    results.add(JSON.stringify(result));
  }
  expect(results.size).toBe(5);
  await d.getByText('Original',{exact:true}).click();
  expect(await preview(page)).toEqual(original);
  await d.getByText('Edges',{exact:true}).click();
  expect((await preview(page)).slice(22,26)).toEqual([0xfff3f3f3,0xffffffff,0xffffffff,0xfff3f3f3]);
  await d.getByText('Cancel').click();
  expect(await pixels(page)).toEqual(original);
  await page.locator('[data-open-edge-dither]').click();
  await d.getByLabel('Matrix').selectOption('8');
  await d.getByLabel('Falloff').selectOption('smoother');
  const result=await preview(page);
  await d.getByRole('button',{name:'Apply',exact:true}).click();
  expect(await pixels(page)).toEqual(result);
  await undo(page);
  expect(await pixels(page)).toEqual(original);
});

test('batch skips hidden and locked layers and undoes as one action',async({page})=>{
  await open(page);
  const original=await pixels(page);
  await page.locator('[data-open-edge-dither]').click();
  const d=page.getByRole('dialog',{name:'Edge Dither'});
  await d.getByLabel('All frames').check();
  await d.getByLabel('All visible, unlocked layers').check();
  await expect(d.getByLabel('First color',{exact:true})).toBeHidden();
  const result=await preview(page);
  await d.getByText('Apply batch').click();
  const all=()=>page.evaluate(()=>window.pskl.app.piskelController.getLayers()
    .flatMap((l:any)=>l.getFrames().map((f:any)=>Array.from(f.getPixels()))));
  expect(await all()).toEqual([...Array(4).fill(result),...Array(4).fill(original)]);
  await undo(page);
  expect(await all()).toEqual(Array(8).fill(original));
  await page.locator('[data-quick-edge-dither]').click();
  expect(await pixels(page)).toEqual(result);
});

test('selection holes stay untouched and edge maps use an independent layer',async({page})=>{
  await open(page);
  const original=await pixels(page);
  const select=()=>page.evaluate(()=>{
    const s=window.pskl;
    s.app.selectionManager.currentSelection=new s.selection.ShapeSelection([
      {col:22,row:0},{col:23,row:0},{col:24,row:0},{col:25,row:2}
    ]);
  });
  await select();
  await page.locator('[data-quick-edge-dither]').click();
  const modified=await pixels(page);
  expect(modified).not.toEqual(original);
  expect(modified.every((v,i)=>v===original[i] || [22,23,24,121].includes(i))).toBe(true);
  await undo(page);
  await select();
  await page.locator('[data-open-edge-dither]').click();
  await page.getByText('Add edge layer',{exact:true}).click();
  await expect(page.locator('[data-test-id="layer-name"]').filter({hasText:'Edge Preview'})).toHaveCount(1);
  expect((await pixels(page)).filter(Boolean)).toHaveLength(4);
  await undo(page);
  expect(await page.evaluate(()=>window.pskl.app.piskelController.getCurrentLayerIndex())).toBe(0);
  expect(await pixels(page)).toEqual(original);
});

test('Student provides both dither controls in its own editor',async({page})=>{
  await page.goto('./?editor=normal');
  const editor=page.frameLocator('#normal-piskel-editor');
  await expect(editor.getByRole('group',{name:'Rotate',exact:true})).toBeVisible();
  await expect(editor.locator('.action-rail [data-open-edge-dither],.action-rail [data-quick-edge-dither]')).toHaveCount(2);
});

test('Testing keeps the Edge Dither launcher visible on a laptop and handles empty artwork',async({page})=>{
  await page.setViewportSize({width:1024,height:782});
  await page.goto('./?editor=custom');
  await expect(page.locator('.workspace-sized')).toBeVisible();
  await expect(page.locator('[data-open-edge-dither]')).toBeInViewport({ratio:1});
  await page.locator('[data-open-edge-dither]').click();
  const d=page.getByRole('dialog',{name:'Edge Dither'});
  await expect(d.getByText('Apply',{exact:true})).toBeDisabled();
  await expect(d.getByText('Add edge layer')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.locator('#dialog-container-wrapper')).not.toHaveClass(/show/);
});

test('Quick Dither uses a canvas-aligned 4 by 4 Bayer pattern and keeps transparency', async({page})=>{
  await open(page);
  await page.locator('[data-quick-edge-dither]').click();
  const result=await pixels(page);
  const actual=Array.from({length:4},(_,y)=>result.slice(y*48+16,y*48+32).map(c=>c===0xffff0000?'B':'R').join(''));
  const bayer=[[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];
  expect(actual).toEqual(bayer.map(row=>Array.from({length:16},(_,i)=>
    (i<8?1+i:i)>row[i%4]?'B':'R').join('')));
  expect(result.slice(-48)).toEqual(Array(48).fill(0));
});

test('Edge Dither offers swatches, non-destructive inverse highlight and both original-color droppers',async({page})=>{
  await open(page);
  const original=await pixels(page);
  await page.locator('[data-open-edge-dither]').click();
  const d=page.getByRole('dialog',{name:'Edge Dither'});
  const a=d.getByRole('combobox',{name:'First color'}),b=d.getByRole('combobox',{name:'Second color'});
  const glow=d.locator('.edge-glow');
  await a.click();
  const blue=d.getByRole('option',{name:/#0000FF/});
  await expect(blue.locator('i')).toHaveCSS('background-color','rgb(0, 0, 255)');
  await blue.hover();
  await expect(glow).toHaveCSS('animation-name','edge-pulse');
  await expect(glow).toHaveCSS('color','rgb(255, 255, 0)');
  const mask=await glow.evaluate(async el=>{
    const img=new Image();
    img.src=getComputedStyle(el).backgroundImage.slice(5,-2);
    await img.decode();
    const c=document.createElement('canvas');
    const ctx=c.getContext('2d')!;
    ctx.drawImage(img,0,0);
    return Array.from(new Uint32Array(ctx.getImageData(0,0,48,32).data.buffer));
  });
  expect(mask).toEqual(original.map(c=>c===0xffff0000?0xff00ffff:0));
  await page.keyboard.press('ArrowUp');
  await expect(glow).toHaveCSS('color','rgb(0, 255, 255)');
  await page.keyboard.press('Escape');
  await expect(glow).toBeHidden();
  await expect(d).toBeVisible();
  const canvas=d.locator('canvas');
  await d.getByRole('button',{name:'Pick first color'}).click();
  expect(await preview(page)).toEqual(original);
  const r=(await canvas.boundingBox())!;
  await canvas.click({position:{x:r.width*.85,y:r.height/2}});
  await expect(a).toContainText('#0000FF');
  await d.getByRole('button',{name:'Pick second color'}).click();
  await canvas.click({position:{x:r.width*.15,y:r.height/2}});
  await expect(b).toContainText('#FF0000');
  await expect(d.getByRole('combobox',{name:'Colors',exact:true})).toHaveValue('custom');
  await a.click();
  await d.getByRole('option',{name:/#FF0000/}).click();
  await expect(a).toContainText('#FF0000');
  await expect(glow).toBeHidden();
  expect(await pixels(page)).toEqual(original);
});

test('Custom gradient stops move, sample colors, reset and apply to the previewed edge only',async({page})=>{
  await open(page);
  const original=await pixels(page);
  await page.locator('[data-open-edge-dither]').click();
  const d=page.getByRole('dialog',{name:'Edge Dither'});
  await d.getByLabel('Pattern').selectOption('custom');
  await d.getByText('+ Stop',{exact:true}).click();
  const hex=d.getByLabel('Stop hex');
  await hex.fill('#00ff00');
  await hex.press('Enter');
  const middle=await preview(page);
  expect(middle[23]).toBe(0xff00ff00);
  expect(middle[24]).toBe(0xff00ff00);
  const ramp=(await d.locator('.edge-ramp').boundingBox())!;
  await d.getByLabel('Color stop 2').hover();
  await page.mouse.down();
  await page.mouse.move(ramp.x+ramp.width*.7,ramp.y+10,{steps:5});
  await page.mouse.up();
  await expect(d.getByLabel('Stop position')).toHaveValue('70');
  expect(await preview(page)).not.toEqual(middle);
  await d.getByLabel('Pick stop color').click();
  await d.locator('canvas').click({position:{x:10,y:10}});
  await expect(hex).toHaveValue('#FF0000');
  await d.getByText('Remove',{exact:true}).click();
  await expect(d.locator('[data-stop]')).toHaveCount(2);
  await d.locator('.edge-ramp').click({position:{x:ramp.width*.4,y:4}});
  await expect(d.getByLabel('Stop position')).toHaveValue('40');
  await d.getByText('Reset',{exact:true}).click();
  await expect(d.locator('[data-stop]')).toHaveCount(2);
  await d.getByLabel('Pattern').selectOption('noise');
  await d.getByText('+ Stop',{exact:true}).click();
  await expect(d.getByLabel('Pattern')).toHaveValue('custom');
  await hex.fill('#00ff00');
  await hex.press('Enter');
  const result=await preview(page);
  expect(result).toEqual(middle);
  expect(result.slice(0,16)).toEqual(original.slice(0,16));
  expect(result.slice(-48)).toEqual(original.slice(-48));
  await d.getByText('Apply',{exact:true}).click();
  expect(await pixels(page)).toEqual(result);
  await undo(page);
  expect(await pixels(page)).toEqual(original);
});
