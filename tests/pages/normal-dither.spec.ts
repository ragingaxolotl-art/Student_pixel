import {test,expect,type Page,type Frame,type Locator} from '@playwright/test';
const modifier=process.platform==='darwin'?'Meta':'Control';
async function openNormal(page:Page) {
  await page.goto('./?editor=normal');
  const iframe=page.locator('#normal-piskel-editor');
  await expect(iframe).toBeVisible();
  const root=(await(await iframe.elementHandle())!.contentFrame())!;
  await expect(root.locator('#drawing-canvas-container .drawing-canvas')).toBeVisible();
  await expect(root.locator('#loading-mask')).toBeHidden();
  return root;
}
async function colors(root:Frame,primary='#ff0000',secondary='#0000ff') {
  for(const [kind,value] of [['primary',primary],['secondary',secondary]]) {
    const selector=`[data-test-id="${kind}-color-picker"]`;
    await root.locator(selector).locator('..').locator('.sp-replacer').click();
    const input=root.locator('.sp-container:not(.sp-hidden) .sp-input');
    await input.fill(value);await input.press('Enter');
    await root.evaluate(selector=>{(window as any).$(selector).spectrum('hide');(document.activeElement as HTMLElement)?.blur();},selector);
  }
}
const pixels=(root:Frame)=>root.evaluate(()=>Array.from(window.pskl.app.piskelController.getCurrentFrame().pixels));
async function seed(root:Frame) {
  return root.evaluate(()=>{
    const s=window.pskl,f=new s.model.Frame(16,16);
    for(let y=0;y<16;y++)for(let x=0;x<16;x++)if(x<3||x>12||y<3||y>12)f.setPixel(x,y,'#444444');
    s.app.piskelController.setPiskel(s.model.Piskel.fromLayers([s.model.Layer.fromFrames('Dither test',[f])],12,{name:'Normal dither test',description:''}));
    s.app.historyService.stateQueue=[];s.app.historyService.currentIndex=-1;
    s.app.historyService.saveState({type:s.service.HistoryService.SNAPSHOT});
    return Array.from(f.pixels);
  });
}
async function clickPixel(page:Page,root:Frame,x:number,y:number,button:'left'|'right'='left') {
  const at=await root.evaluate(({x,y})=>window.pskl.app.drawingController.getScreenCoordinates(x,y),{x,y});
  const offset=(await page.locator('#normal-piskel-editor').boundingBox())!;
  await page.mouse.click(offset.x+at.x,offset.y+at.y,{button});
}
async function range(input:Locator,value:number) {
  await input.evaluate((input,value)=>{(input as HTMLInputElement).value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));},value);
}
async function history(page:Page,root:Frame,key:string) {
  await root.waitForFunction(()=>Date.now()-window.pskl.app.historyService.lastLoadState>50);
  await root.evaluate(()=>(document.activeElement as HTMLElement)?.blur());
  await page.keyboard.press(modifier+'+'+key);
}
async function dither(root:Frame) {await root.locator('[data-tool-id="tool-dithering"]').click();}

test('Normal: every one of the 273 patterns paints its preview correctly at all three scales',async({page})=>{
  test.setTimeout(120000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const root=await openNormal(page);await dither(root);await colors(root);
  await expect(root.locator('[data-dither-pattern]')).toHaveCount(273);
  await expect(root.locator('[data-tool-id="tool-dithering"]')).toHaveCount(1);
  const failures=await root.evaluate(async()=>{
    const s=window.pskl,app=s.app,tool=app.toolController.currentSelectedTool,P=s.utils.DitherPatterns;
    const choices=[...document.querySelectorAll<HTMLButtonElement>('[data-dither-pattern]')];
    const failures:string[]=[];app.mouseStateService.lastButtonPressed_=0;
    const red=s.utils.colorToInt('#ff0000'),blue=s.utils.colorToInt('#0000ff');
    for(const scale of ['1','2','4']) {
      const select=document.querySelector<HTMLSelectElement>('[data-dither-setting="scale"]')!;
      select.value=scale;select.dispatchEvent(new Event('change',{bubbles:true}));
      for(let index=0;index<choices.length;index++) {
        const button=choices[index],id=button.dataset.ditherPattern!;button.click();
        const settings=s.UserSettings.get(s.UserSettings.DITHER_SETTINGS);
        const f=new s.model.Frame(16,8),overlay=new s.model.Frame(16,8),bits=P.createMask(16,8,settings);
        tool.pixels=[];
        for(let y=0;y<8;y++)for(let x=0;x<16;x++)tool.applyToolAt(x,y,f,overlay,{});
        tool.setPixelsToFrame_(f,tool.pixels);tool.resetUsedPixels_();
        if(settings.pattern!==id||Array.from(bits).some((bit:any,i)=>f.pixels[i] !== (bit?red:blue)))failures.push(id+': paint at scale '+scale);
        const preview=button.querySelector('canvas')!.getContext('2d')!.getImageData(0,0,16,8).data;
        if(Array.from(bits).some((bit:any,i)=>preview[i*4] !== (bit?255:0)||preview[i*4+2] !== (bit?0:255)||preview[i*4+3]!==255))failures.push(id+': preview at scale '+scale);
        if(index%15===0)await new Promise(requestAnimationFrame);
      }
    }
    app.mouseStateService.lastButtonPressed_=null;
    return failures;
  });
  expect(failures).toEqual([]);expect(errors).toEqual([]);
});

test('Normal: T opens inline options, picker keys and favorites work, density paints, and preferences stay independent',async({page})=>{
  let root=await openNormal(page);
  await root.locator('[data-tool-id="tool-colorpicker"]').click();await page.keyboard.press('t');
  await expect(root.locator('#dither-options')).toBeVisible();await colors(root);
  const header=(await root.locator('.fake-piskelapp-header').boundingBox())!,trigger=root.locator('.dither-pattern-trigger');
  const field=(await trigger.boundingBox())!;expect(header.height).toBe(40);expect(field.y+field.height).toBeLessThanOrEqual(header.y+40);
  await trigger.click();const menu=root.locator('.dither-pattern-menu');
  const results=root.locator(".dither-pattern-results");await results.hover();await page.mouse.wheel(0,400);await expect.poll(()=>results.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
  await root.locator('[data-dither-pattern="tone-dots-25"]').click();await expect(menu).toBeHidden();
  await trigger.press('ArrowDown');await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');
  await expect(trigger).toHaveAttribute('aria-label','Pattern: Dot density 37.5%');
  await root.getByRole('button',{name:'Add current pattern to favorites',exact:true}).click();
  const density=root.getByRole('slider',{name:'Dither density',exact:true});await density.press('Home');
  for(let n=0;n<25;n++)await density.press('ArrowRight');
  await expect(trigger).toHaveAttribute('aria-label','Density: 25%');
  const sampled=await root.evaluate(()=>{
    const s=window.pskl,app=s.app,settings=s.UserSettings.get(s.UserSettings.DITHER_SETTINGS),tool=app.toolController.currentSelectedTool;
    const f=new s.model.Frame(16,8),overlay=new s.model.Frame(16,8);tool.pixels=[];app.mouseStateService.lastButtonPressed_=0;
    for(let y=0;y<8;y++)for(let x=0;x<16;x++)tool.applyToolAt(x,y,f,overlay,{});
    tool.setPixelsToFrame_(f,tool.pixels);tool.resetUsedPixels_();app.mouseStateService.lastButtonPressed_=null;
    return Array.from(f.pixels).filter(p=>p===s.utils.colorToInt('#ff0000')).length;
  });expect(sampled).toBe(32);
  await root.getByRole('combobox',{name:'Dither favorites',exact:true}).selectOption('tone-dots-37.5');
  await expect(trigger).toHaveAttribute('aria-label','Pattern: Dot density 37.5%');
  await root.getByLabel('Dither pattern scale',{exact:true}).selectOption('2');
  await root.getByLabel('Dither colors',{exact:true}).selectOption('primary');
  root=await openNormal(page);await dither(root);
  await expect(root.locator('.dither-pattern-trigger')).toHaveAttribute('aria-label','Pattern: Dot density 37.5%');
  await expect(root.getByLabel('Dither pattern scale',{exact:true})).toHaveValue('2');
  await expect(root.getByLabel('Dither colors',{exact:true})).toHaveValue('primary');
  await expect(root.getByRole('combobox',{name:'Dither favorites',exact:true}).locator('option')).toHaveCount(2);
  await page.getByRole('tab',{name:'Testing version',exact:true}).click();
  expect(await page.evaluate(()=>window.pskl.UserSettings.get(window.pskl.UserSettings.DITHER_SETTINGS).pattern)).toBe('checker');
});

test('Normal: exact brush size and opacity paint correctly, and Undo/Redo retains the original pen colors',async({page})=>{
  const root=await openNormal(page);await dither(root);await colors(root);const before=await seed(root);
  const size=root.getByLabel('Dither brush size (pixels)',{exact:true});await size.fill('99');await expect(size).toHaveAttribute('aria-invalid','true');await size.blur();await expect(size).toHaveValue('1');await size.fill('3');
  await range(root.getByRole('slider',{name:'Dither paint opacity',exact:true}),50);
  await clickPixel(page,root,6,6);const painted=await pixels(root);
  expect(painted.filter((p,i)=>p!==before[i])).toHaveLength(9);
  expect(painted[6*16+6]).toBe(0x80ff0000);expect(painted[6*16+5]).toBe(0x800000ff);
  await history(page,root,'z');await expect.poll(()=>pixels(root)).toEqual(before);
  await colors(root,'#00ff00','#ffffff');await root.getByLabel('Dither pattern scale',{exact:true}).selectOption('4');
  await range(root.getByRole('slider',{name:'Dither paint opacity',exact:true}),100);
  await history(page,root,'y');await expect.poll(()=>pixels(root)).toEqual(painted);
});

test('Normal: bucket respects connected regions, primary-only gaps and right-click reversal',async({page})=>{
  const root=await openNormal(page);await dither(root);await colors(root);const before=await seed(root);
  await root.getByRole('button',{name:'Dither bucket',exact:true}).click();
  await expect(root.getByLabel('Dither brush size (pixels)',{exact:true})).toBeDisabled();
  await root.getByLabel('Dither colors',{exact:true}).selectOption('primary');await clickPixel(page,root,6,6);
  let actual=await pixels(root);
  for(let y=0;y<16;y++)for(let x=0;x<16;x++)expect(actual[y*16+x]).toBe(x>=3&&x<=12&&y>=3&&y<=12&&((x+y)%2)?0xff0000ff:before[y*16+x]);
  await seed(root);await root.getByLabel('Dither colors',{exact:true}).selectOption('both');
  await clickPixel(page,root,6,6,'right');actual=await pixels(root);
  for(let y=0;y<16;y++)for(let x=0;x<16;x++)expect(actual[y*16+x]).toBe(x>=3&&x<=12&&y>=3&&y<=12?((x+y)%2?0xffff0000:0xff0000ff):before[y*16+x]);
});

test('Normal: gradient stops, opacity, reversible fills and saved draggable/resizable settings work',async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  let root=await openNormal(page);await dither(root);await colors(root);const before=await seed(root);
  await root.getByRole('button',{name:'Dither gradient settings',exact:true}).click();
  let panel=root.locator('#dither-gradient-panel');await expect(panel).toBeVisible();
  const preview=()=>root.locator('.dither-gradient-preview').evaluate((c:HTMLCanvasElement)=>c.toDataURL());
  const horizontal=await preview();await root.getByLabel('Gradient direction',{exact:true}).selectOption('90');expect(await preview()).not.toBe(horizontal);
  await root.getByLabel('Gradient direction',{exact:true}).selectOption('0');
  await root.getByRole('button',{name:'Use current colors',exact:true}).click();
  await root.getByRole('button',{name:'+ Color stop',exact:true}).click();
  await root.getByLabel('Gradient stop 2 color',{exact:true}).fill('#00ff00');
  await root.getByLabel('Gradient stop 2 at',{exact:true}).fill('40');await root.getByLabel('Gradient stop 2 at',{exact:true}).blur();
  await root.getByLabel('Gradient stop 3 opacity',{exact:true}).fill('50');
  await root.getByLabel('Gradient dither matrix',{exact:true}).selectOption('8');
  await range(root.getByRole('slider',{name:'Dither paint opacity',exact:true}),50);
  const move=root.getByRole('button',{name:'Move Dither gradient settings',exact:true});
  const original=(await panel.boundingBox())!;expect(original.x+original.width).toBeLessThan((await root.locator('.right-column').boundingBox())!.x);await move.press('ArrowLeft');await move.press('Alt+ArrowDown');
  let box=(await panel.boundingBox())!;expect(box.x).toBe(original.x-10);expect(box.height).toBe(original.height+10);
  await page.mouse.move(box.x+box.width-3,box.y+box.height-3);await page.mouse.down();await page.mouse.move(box.x+box.width+37,box.y+box.height+57,{steps:8});await page.mouse.up();
  await expect.poll(async()=>(await panel.boundingBox())!.width).toBeGreaterThan(box.width+20);
  box=(await panel.boundingBox())!;
  const title=(await move.boundingBox())!;await page.mouse.move(title.x+25,title.y+12);await page.mouse.down();await page.mouse.move(title.x-35,title.y+62,{steps:5});await page.keyboard.press('Escape');await page.mouse.up();
  expect(await panel.boundingBox()).toEqual(box);
  await expect.poll(()=>root.evaluate(()=>window.pskl.utils.PreferenceStorage.read('normal-piskel.dither-gradient.window')?.width)).toBe(box.width);
  await clickPixel(page,root,6,6);const after=await pixels(root);expect(after).not.toEqual(before);
  expect(after[3*16+3]).toBe(0x800000ff);expect(after[3*16+12]).toBe(0x40ff0000);expect(after[2*16+6]).toBe(before[2*16+6]);
  await history(page,root,'z');await expect.poll(()=>pixels(root)).toEqual(before);
  await colors(root,'#ffffff','#000000');await range(root.getByRole('slider',{name:'Dither paint opacity',exact:true}),100);
  await history(page,root,'y');await expect.poll(()=>pixels(root)).toEqual(after);
  await page.getByRole('tab',{name:'Testing version',exact:true}).click();await page.getByRole('tab',{name:'Student version',exact:true}).click();await expect(panel).toBeVisible();expect(await panel.boundingBox()).toEqual(box);
  root=await openNormal(page);await dither(root);panel=root.locator('#dither-gradient-panel');await expect(panel).toBeVisible();
  expect(await panel.boundingBox()).toEqual(box);await expect(root.getByLabel('Gradient stop 3 opacity',{exact:true})).toHaveValue('50');
  await root.getByRole('button',{name:'Close Dither gradient settings',exact:true}).click();await expect(panel).toBeHidden();
  await expect(root.getByRole('button',{name:'Dither gradient settings',exact:true})).toBeFocused();
  expect(errors).toEqual([]);
});

for(const width of [320,600,900,1280])test(`Normal: dither controls and gradient window fit a ${width}px viewport`,async({page})=>{
  await page.setViewportSize({width,height:800});const root=await openNormal(page);await dither(root);
  if(width<=1100)await root.locator('.dither-compact').click();
  const controls=(await root.locator('.dither-controls').boundingBox())!;
  expect(controls.x).toBeGreaterThanOrEqual(0);expect(controls.x+controls.width).toBeLessThanOrEqual(width);
  await expect(root.getByRole('slider',{name:'Dither density',exact:true})).toBeVisible();
  await root.getByRole('button',{name:'Dither gradient settings',exact:true}).click();
  if(width<=1100)await expect(root.locator('.dither-compact')).toHaveAttribute('aria-expanded','false');
  const panel=root.locator('#dither-gradient-panel'),box=(await panel.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);expect(box.y+box.height).toBeLessThanOrEqual(800);
  await root.locator('.dither-compact').isVisible().then(async visible=>{if(visible && await root.locator('.dither-compact').getAttribute('aria-expanded')==='true')await root.locator('.dither-compact').click();});
  for(let n=0;n<6;n++)await root.getByRole('button',{name:'+ Color stop',exact:true}).click();
  await root.getByLabel('Gradient stop 8 opacity',{exact:true}).scrollIntoViewIfNeeded();
  await expect(root.locator('.dither-gradient-preview')).toBeInViewport();
  await root.getByRole('button',{name:'Close Dither gradient settings',exact:true}).click();
  if(width<=1100)await expect(root.locator('.dither-compact')).toBeFocused();
  await root.locator('[data-tool-id="tool-pen"]').click();await expect(root.locator('#dither-options')).toBeHidden();await expect(panel).toBeHidden();
});

test('Lesson 2.2 keeps its original dither brush and Palette Helper without a new header menu',async({page})=>{
  await page.goto('./?lesson=2.2');await page.waitForFunction(()=>window.pskl?.lessonReady);await expect(page.locator('#loading-mask')).toBeHidden();
  await expect(page.locator('.lesson-actions button')).toHaveText(['Reset project','Browser backups','Save as GIF']);
  await expect(page.locator('#dither-options')).toHaveCount(0);await expect(page.locator('#dither-gradient-panel')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Palette Helper',exact:true})).toBeVisible();
  const before=await page.evaluate(()=>{const s=window.pskl;s.UserSettings.set(s.UserSettings.DITHER_SETTINGS,{fill:'gradient',paint:'bucket'});(window as any).$.publish((window as any).Events.SELECT_PRIMARY_COLOR,['#ff0000']);return Array.from(s.app.piskelController.getCurrentFrame().pixels);});
  await page.locator('[data-tool-id="tool-dithering"]').click();const point=await page.evaluate(()=>window.pskl.app.drawingController.getScreenCoordinates(3,4));await page.mouse.click(point.x,point.y);
  const after=await page.evaluate(()=>Array.from(window.pskl.app.piskelController.getCurrentFrame().pixels));
  expect(after.filter((p,i)=>p!==before[i])).toHaveLength(1);expect(after[4*128+3]).toBe(0xff0000ff);
});

test('Normal: full local storage preserves existing data and restores dither settings from the fallback',async({page})=>{
  await page.addInitScript(()=>{const set=Storage.prototype.setItem;if(!localStorage.getItem('normal-dither-sentinel'))set.call(localStorage,'normal-dither-sentinel','keep');Storage.prototype.setItem=function(key,value){if(this===localStorage)throw new DOMException('Full','QuotaExceededError');return set.call(this,key,value);};});
  let root=await openNormal(page);await dither(root);await root.locator('.dither-pattern-trigger').click();await root.locator('[data-dither-pattern="ref80"]').click();
  await root.getByLabel('Dither pattern scale',{exact:true}).selectOption('2');await root.getByRole('button',{name:'Add current pattern to favorites',exact:true}).click();
  await expect.poll(()=>root.evaluate(()=>new Promise(resolve=>{
    const db=window.pskl.utils.PreferenceStorage.db_;if(!db){resolve(false);return;}const tx=db.transaction('values'),get=tx.objectStore('values').get('NORMAL_PISKEL_DITHER_SETTINGS');tx.oncomplete=()=>{const value=get.result?JSON.parse(get.result.value):null;resolve(value?.pattern==='ref80'&&value?.scale==='2');};
  }))).toBe(true);
  root=await openNormal(page);await dither(root);await expect(root.locator('.dither-pattern-trigger')).toHaveAttribute('aria-label','Pattern: Pattern 80');await expect(root.getByLabel('Dither pattern scale',{exact:true})).toHaveValue('2');
  await expect(root.getByRole('combobox',{name:'Dither favorites',exact:true}).locator('option[value="ref80"]')).toHaveText('Pattern 80');
  expect(await root.evaluate(()=>localStorage.getItem('normal-dither-sentinel'))).toBe('keep');
});
