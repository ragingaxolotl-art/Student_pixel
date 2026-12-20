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

test('Layouts stacks seven guide types, toggles only its own layers and remembers settings',async({page})=>{
  await open(page);
  const original=await pixels(page);
  const d=page.getByRole('dialog',{name:'Layouts'});
  await page.locator('[data-open-layouts]').click();
  await d.getByLabel('Style').selectOption('Dashed');
  for(const name of ['Frame','Ellipse','Diagonals','Grid','Rule of Thirds','Golden Ratio']) {
    await d.getByRole('checkbox',{name,exact:true}).check();
  }
  await d.getByRole('slider',{name:'Count'}).fill('4');
  await d.getByRole('checkbox',{name:'Show circles'}).check();
  await d.getByText('Create layers').click();
  const state=()=>page.evaluate(()=>window.pskl.app.piskelController.getLayers().map((l:any)=>({
    name:l.getName(),hidden:!!l.rowState.hidden,
    ink:l.getFrames().map((f:any)=>f.getPixels().some(Boolean))
  })));
  const created=await state();
  expect(created).toHaveLength(13);
  expect(created.slice(4).every((l:any)=>l.ink[0]&&!l.ink[1])).toBe(true);
  expect(created.at(-1).name).toBe('L - Fibonacci Spiral');
  expect(await pixels(page)).toEqual(original);
  await page.locator('[data-toggle-layouts]').click();
  const toggled=await state();
  expect(toggled.slice(0,4)).toEqual(created.slice(0,4));
  expect(toggled.slice(4).every((l:any)=>l.hidden)).toBe(true);
  await undo(page);
  expect(await state()).toEqual(created);
  await undo(page);
  expect(await state()).toEqual(created.slice(0,4));
  await page.locator('[data-open-layouts]').click();
  await expect(d.getByLabel('Style')).toHaveValue('Dashed');
  await d.getByText('Reset defaults').click();
  await expect(d.getByLabel('Style')).toHaveValue('Solid');
  await d.getByText('Cancel').click();
  expect(await state()).toEqual(created.slice(0,4));
});

async function dragGuide(page:Page,x:number,y:number,toX:number,toY:number) {
  const r=(await page.locator('.layout-stage canvas').boundingBox())!;
  const move=(i:number,j:number)=>page.mouse.move(
    r.x+(i+.5)*r.width/48, r.y+(j+.5)*r.height/32,{steps:5});
  await move(x,y);
  await page.mouse.down();
  await move(toX,toY);
  await page.mouse.up();
}

test('Layouts moves individual preset lines before applying and supports local undo',async({page})=>{
  await open(page);
  const original=await pixels(page);
  await page.locator('[data-open-layouts]').click();
  const d=page.getByRole('dialog',{name:'Layouts'});
  await d.getByText('Guides',{exact:true}).click();
  await d.getByLabel('Preview zoom').selectOption('8');
  const centered=await preview(page);
  await dragGuide(page,23,4,11,8);
  const moved=await preview(page);
  expect(moved[23]).toBe(0);
  expect(moved[11]).not.toBe(0);
  expect(moved[15*48]).not.toBe(0);
  await d.getByText('Undo edit').click();
  expect(await preview(page)).toEqual(centered);
  await d.getByRole('checkbox',{name:'Crosshair'}).uncheck();
  await d.getByRole('checkbox',{name:'Rule of Thirds'}).check();
  await dragGuide(page,16,6,12,6);
  const thirds=await preview(page);
  expect(thirds[16]).toBe(0);
  expect(thirds[12]).not.toBe(0);
  expect(thirds[32]).not.toBe(0);
  await d.getByRole('checkbox',{name:'Rule of Thirds'}).uncheck();
  await d.getByRole('checkbox',{name:'Grid'}).check();
  await dragGuide(page,32,7,39,7);
  const grid=await preview(page);
  expect(grid[16]).not.toBe(0);
  expect(grid[32]).toBe(0);
  expect(grid[39]).not.toBe(0);
  await d.getByText('Cancel',{exact:true}).click();
  expect(await pixels(page)).toEqual(original);
  expect(await page.evaluate(()=>window.pskl.app.piskelController.getLayers().length)).toBe(4);
});

test('Layouts creates, reshapes, moves and deletes custom lines without touching existing pixels',async({page})=>{
  await open(page);
  const original=await pixels(page);
  await page.locator('[data-open-layouts]').click();
  const d=page.getByRole('dialog',{name:'Layouts'});
  await d.getByRole('checkbox',{name:'Crosshair'}).uncheck();
  await d.getByText('Guides',{exact:true}).click();
  await d.getByText('+ Horizontal').click();
  await dragGuide(page,5,15,5,26);
  await d.getByText('+ Vertical').click();
  await dragGuide(page,23,9,36,9);
  await page.keyboard.press('ArrowRight');
  const before=await preview(page);
  expect(before[37]).not.toBe(0);
  expect(before[26*48]).not.toBe(0);
  await d.getByText('Draw line').click();
  await dragGuide(page,3,2,14,13);
  await dragGuide(page,14,13,20,19);
  await dragGuide(page,8,7,10,7);
  const after=await preview(page);
  expect(after[19*48+22]).not.toBe(0);
  expect(after[2*48+5]).not.toBe(0);
  expect(after[2*48+3]).toBe(0);
  await d.getByText('Remove line').click();
  expect(await preview(page)).toEqual(before);
  await d.getByText('Undo edit').click();
  expect(await preview(page)).toEqual(after);
  await d.getByText('Create layers').click();
  const created=await page.evaluate(()=>window.pskl.app.piskelController.getLayers().slice(4)
    .map((l:any)=>Array.from(l.getFrameAt(0).getPixels())));
  expect(created).toHaveLength(3);
  expect(created[0].map((c:number,i:number)=>created[2][i]||created[1][i]||c)).toEqual(after);
  expect(await pixels(page)).toEqual(original);
  await undo(page);
  expect(await page.evaluate(()=>window.pskl.app.piskelController.getLayers().length)).toBe(4);
});

test('Golden Ratio initially adds only the rectangle and spiral and moves together',async({page})=>{
  await open(page);
  await page.locator('[data-open-layouts]').click();
  const d=page.getByRole('dialog',{name:'Layouts'});
  await d.getByRole('checkbox',{name:'Crosshair'}).uncheck();
  await d.getByRole('checkbox',{name:'Golden Ratio'}).check();
  await d.getByText('Guides',{exact:true}).click();
  await expect(d.getByLabel('Show circles')).not.toBeChecked();
  const before=await preview(page);
  expect(before).not.toContain(0xffffb400);
  await d.getByLabel('Show circles').check();
  expect(await preview(page)).toContain(0xffffb400);
  await d.getByLabel('Show circles').uncheck();
  await dragGuide(page,0,12,4,12);
  const moved=await preview(page);
  expect(moved[12*48]).toBe(0);
  expect(moved[12*48+4]).toBe(before[12*48]);
  await d.getByText('Create layers').click();
  expect(await page.evaluate(()=>window.pskl.app.piskelController.getLayers().slice(4).map((l:any)=>l.getName())))
    .toEqual(['L - Golden Rectangle','L - Fibonacci Spiral']);
});

test('Layouts makes independent single-stroke ellipses and frames and starts all guides at one pixel',async({page})=>{
  await open(page);
  await page.locator('[data-open-layouts]').click();
  const d=page.getByRole('dialog',{name:'Layouts'});
  const defaults=await page.evaluate(()=>window.pskl.utils.LayoutGuides.defaults());
  expect(defaults.flatMap((g:any)=>g.parts||[g]).every((g:any)=>g.thickness===1)).toBe(true);
  await d.getByRole('checkbox',{name:'Crosshair'}).uncheck();
  await d.getByRole('checkbox',{name:'Ellipse'}).check();
  await d.getByText('Guides',{exact:true}).click();
  const thin=await preview(page);
  expect(thin.slice(16*48,17*48).filter(Boolean)).toHaveLength(2);
  await d.getByRole('slider',{name:'Thickness'}).fill('3');
  const thick=await preview(page);
  expect(thick.slice(16*48,17*48).filter(Boolean)).toHaveLength(6);
  await d.getByRole('button',{name:'Add another Ellipse'}).click();
  await expect(d.getByRole('slider',{name:'Thickness'})).toHaveValue('1');
  await d.getByRole('slider',{name:'Size'}).fill('40');
  await dragGuide(page,15,16,12,16);
  await d.getByRole('checkbox',{name:'Frame'}).check();
  await d.getByRole('button',{name:'Add another Frame'}).click();
  await d.getByRole('button',{name:'Add another Frame'}).click();
  await expect(d.getByLabel('Extra guides').locator('option')).toHaveCount(4);
  await d.getByText('Remove',{exact:true}).click();
  await d.getByText('Create layers').click();
  const created=await page.evaluate(()=>window.pskl.app.piskelController.getLayers().slice(4).map((l:any)=>({
    name:l.getName(),pixels:Array.from(l.getFrameAt(0).getPixels())
  })));
  expect(created.map((l:any)=>l.name)).toEqual(['L - Frame','L - Ellipse','L - Ellipse 01','L - Frame 01']);
  expect(created[1].pixels).toEqual(thick);
  expect(created[2].pixels[16*48+12]).not.toBe(0);
  expect(created[2].pixels[16*48+15]).toBe(0);
  expect(created[0].pixels).not.toEqual(created[3].pixels);
  await page.locator('[data-open-layouts]').click();
  await d.getByRole('button',{name:'Ellipse',exact:true}).click();
  await expect(d.getByRole('slider',{name:'Thickness'})).toHaveValue('1');
});

test('Edge and corner grips resize in pixels, move, undo and commit only the guide',async({page})=>{
  await open(page);
  const original=await pixels(page);
  await page.keyboard.press('Shift+l');
  const d=page.getByRole('dialog',{name:'Layouts'});
  await d.getByRole('checkbox',{name:'Crosshair'}).uncheck();
  await d.getByRole('button',{name:'Frame',exact:true}).click();
  await d.getByText('Guides',{exact:true}).click();
  await d.getByLabel('Preview zoom').selectOption('8');
  await expect(d.locator('.layout-bounds span:visible')).toHaveCount(8);
  await dragGuide(page,5,15,1,15);
  const big=await preview(page);
  expect(big[15*48+1]).not.toBe(0);
  expect(big[15*48+42]).not.toBe(0);
  expect(big[15*48+5]).toBe(0);
  await dragGuide(page,42,27,31,20);
  await expect(d.locator('#layout-hint')).toContainText('31 × 18 px');
  await d.getByText('Undo edit').click();
  expect(await preview(page)).toEqual(big);
  await dragGuide(page,42,27,31,20);
  await dragGuide(page,16,12,20,16);
  const moved=await preview(page);
  expect(moved[7*48+5]).not.toBe(0);
  expect(moved[24*48+35]).not.toBe(0);
  expect(moved.filter(Boolean)).toHaveLength(2*(31+18)-4);
  await d.getByText('Original',{exact:true}).click();
  await expect(d.locator('.layout-bounds')).toBeHidden();
  await dragGuide(page,35,24,19,14);
  await d.getByText('Guides',{exact:true}).click();
  expect(await preview(page)).toEqual(moved);
  await d.getByText('Create layers').click();
  expect(await pixels(page)).toEqual(original);
  expect(await page.evaluate(()=>Array.from(window.pskl.app.piskelController.getLayers().at(-1).getFrameAt(0).getPixels()))).toEqual(moved);
});

test('Even ellipses remain symmetric, straight guides shorten and golden guides retain proportions',async({page})=>{
  await open(page);
  await page.locator('[data-open-layouts]').click();
  const d=page.getByRole('dialog',{name:'Layouts'});
  await d.getByRole('checkbox',{name:'Crosshair'}).uncheck();
  await d.getByText('Guides',{exact:true}).click();
  await d.getByRole('button',{name:'Ellipse',exact:true}).click();
  await dragGuide(page,43,28,34,23);
  const ellipse=await preview(page);
  const rows=Array.from({length:20},(_,j)=>ellipse.slice((j+4)*48+5,(j+4)*48+35));
  expect(rows[9].filter(Boolean)).toHaveLength(2);
  expect(rows.slice().reverse()).toEqual(rows);
  expect(rows.map(row=>row.slice().reverse())).toEqual(rows);
  await d.getByRole('checkbox',{name:'Ellipse'}).uncheck();
  await d.getByText('+ Horizontal').click();
  await dragGuide(page,47,15,29,15);
  expect((await preview(page)).filter(Boolean)).toHaveLength(30);
  await d.getByText('Remove line').click();
  await d.getByRole('checkbox',{name:'Golden Ratio'}).check();
  await dragGuide(page,47,16,32,16);
  await expect(d.locator('#layout-hint')).toContainText('33 × 21 px');
  await d.getByText('Cancel',{exact:true}).click();
});
