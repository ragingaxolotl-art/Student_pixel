import {test,expect,type Page,type Frame} from '@playwright/test';
type Root=Page|Frame;
const mod=process.platform==='darwin'?'Meta':'Control';
async function open(page:Page,version:string) {
  await page.goto('./?editor='+version);
  let root:Root=page;
  if(version==='normal') {
    const iframe=page.locator('#normal-piskel-editor');await expect(iframe).toBeVisible();
    root=(await(await iframe.elementHandle())!.contentFrame())!;
  }
  await expect(root.locator('#loading-mask')).toBeHidden();
  await expect(root.locator('#drawing-canvas-container .drawing-canvas')).toBeVisible();
  return root;
}
async function seed(root:Root) {
  const before=await root.evaluate(()=>{
    const s=window.pskl,app=s.app,f=new s.model.Frame(16,16);
    for(let y=0;y<16;y++)for(let x=0;x<16;x++)f.setPixel(x,y,'#008800');
    app.piskelController.setPiskel(s.model.Piskel.fromLayers([s.model.Layer.fromFrames('Shapes',[f])],12,{name:'Dither shapes',description:''}));
    app.historyService.stateQueue=[];app.historyService.currentIndex=-1;
    app.historyService.saveState({type:s.service.HistoryService.SNAPSHOT});
    (window as any).$.publish((window as any).Events.SELECT_PRIMARY_COLOR,['#ff0000']);
    (window as any).$.publish((window as any).Events.SELECT_SECONDARY_COLOR,['#0000ff']);
    return Array.from(f.pixels);
  });
  await root.waitForTimeout(250);return before;
}
const pixels=(root:Root)=>root.evaluate(()=>Array.from(window.pskl.app.piskelController.getCurrentFrame().pixels));
async function draw(page:Page,root:Root,from:number[],to:number[],button:'left'|'right'='left',shift=false) {
  const points=await root.evaluate(({from,to})=>{
    const d=window.pskl.app.drawingController;
    return [d.getScreenCoordinates(from[0],from[1]),d.getScreenCoordinates(to[0],to[1])];
  },{from,to});
  const offset=root===page?{x:0,y:0}:(await page.locator('#normal-piskel-editor').boundingBox())!;
  await page.mouse.move(offset.x+points[0].x,offset.y+points[0].y);
  if(shift)await page.keyboard.down('Shift');
  await page.mouse.down({button});await page.mouse.move(offset.x+points[1].x,offset.y+points[1].y,{steps:8});
  const preview=await root.evaluate(()=>Array.from(window.pskl.app.drawingController.overlayFrame.pixels));
  await page.mouse.up({button});if(shift)await page.keyboard.up('Shift');return preview;
}
async function history(page:Page,root:Root,key:string) {
  await root.waitForFunction(()=>Date.now()-window.pskl.app.historyService.lastLoadState>50);
  await root.evaluate(()=>(document.activeElement as HTMLElement)?.blur());await page.keyboard.press(mod+'+'+key);
}
async function enable(root:Root,tool:string,area='both') {
  await root.locator('[data-tool-id="'+tool+'"]').click();
  const toggle=root.getByRole('button',{name:'Dither shapes',exact:true});
  if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
  if(tool!=='tool-stroke') {
    const compact=root.locator('.dither-compact');
    if(await compact.isVisible() && await compact.getAttribute('aria-expanded')!=='true')await compact.click();
    await root.getByLabel('Dither shape area',{exact:true}).selectOption(area);
  }
}

for(const version of ['normal','custom']) {
  for(const tool of ['tool-stroke','tool-rectangle','tool-circle']) {
    test(`${version}: ${tool} previews and commits a dither, preserves gaps, reverses colors and freezes Undo/Redo`,async({page})=>{
      const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
      const root=await open(page,version),before=await seed(root);
      await root.locator('[data-tool-id="'+tool+'"]').click();
      await expect(root.getByRole('button',{name:'Dither shapes',exact:true})).toHaveAttribute('aria-pressed','false');
      await expect(root.locator('#dither-options')).toBeHidden();
      await enable(root,tool);await expect(root.locator('#dither-options')).toBeVisible();
      await expect(root.getByRole('button',{name:'Dither bucket',exact:true})).toBeHidden();
      const size=root.getByLabel('Dither brush size (pixels)',{exact:true});await expect(size).toBeEnabled();await size.fill('3');
      const from=tool==='tool-stroke'?[2,7]:[2,2],to=tool==='tool-stroke'?[13,7]:[13,13];
      const preview=await draw(page,root,from,to),painted=await pixels(root);
      expect(painted.some(p=>p===0xff0000ff)).toBe(true);expect(painted.some(p=>p===0xffff0000)).toBe(true);
      for(let i=0;i<256;i++)if(preview[i])expect(painted[i]).toBe(preview[i]);else expect(painted[i]).toBe(before[i]);
      await history(page,root,'z');await expect.poll(()=>pixels(root)).toEqual(before);
      await root.evaluate(()=>{
        const s=window.pskl;(window as any).$.publish((window as any).Events.SELECT_PRIMARY_COLOR,['#ffffff']);
        s.UserSettings.set(s.UserSettings.DITHER_SETTINGS,{pattern:'ref80',scale:'4'});
        s.UserSettings.set(s.UserSettings.BRUSH_OPACITY,25);
      });
      await history(page,root,'y');await expect.poll(()=>pixels(root)).toEqual(painted);
      await seed(root);await root.evaluate(()=>{const s=window.pskl;s.UserSettings.set(s.UserSettings.DITHER_SETTINGS,{pattern:'checker',scale:'1',colors:'both'});s.UserSettings.set(s.UserSettings.BRUSH_OPACITY,100);});
      await draw(page,root,from,to,'right');const reversed=await pixels(root);
      for(let i=0;i<256;i++)expect(reversed[i]).toBe(painted[i]===0xff0000ff?0xffff0000:painted[i]===0xffff0000?0xff0000ff:before[i]);
      await seed(root);await root.getByLabel('Dither colors',{exact:true}).selectOption('primary');
      await draw(page,root,from,to);const primary=await pixels(root);
      for(let i=0;i<256;i++)expect(primary[i]).toBe(painted[i]===0xff0000ff?painted[i]:before[i]);
      expect(errors).toEqual([]);
    });
  }
  test(`${version}: all 273 patterns at scales 1, 2 and 4 stay aligned on line, rectangle and ellipse pixels`,async({page})=>{
    test.setTimeout(120000);const root=await open(page,version);await seed(root);
    const failures=await root.evaluate(async()=>{
      const s=window.pskl,u=s.utils,app=s.app,P=u.DitherPatterns,failures:string[]=[];
      const names=['Stroke','Rectangle','Circle'];
      s.UserSettings.set(s.UserSettings.SHAPE_DITHER,Object.fromEntries(['tool-stroke','tool-rectangle','tool-circle'].map(id=>[id,{enabled:true,target:'both'}])));
      app.mouseStateService.lastButtonPressed_=0;
      for(const scale of ['1','2','4'])for(const [index,entry] of P.list().entries()) {
        s.UserSettings.set(s.UserSettings.DITHER_SETTINGS,{pattern:entry.id,scale,colors:'both'});
        const settings=u.DitherPaintUtils.settings(s.UserSettings.get(s.UserSettings.DITHER_SETTINGS));
        const bits=P.createMask(16,8,settings);
        for(const name of names) {
          const t=new s.tools.drawing[name](),mask=new s.model.Frame(16,8),actual=new s.model.Frame(16,8);
          t.startCol=0;t.startRow=0;
          if(name==='Stroke') {
            t.draw_(15,7,'#ffffff',mask,3,false);
            t.draw_(15,7,'#ffffff',actual,3,false,u.DitherPaintUtils.shapePaint(t.toolId));
          } else {
            t.draw(15,7,'#ffffff',mask,2,{mode:'solid',fillColor:'#ffffff'});
            t.draw(15,7,'#ffffff',actual,2,t.getShapeStyle_());
          }
          if(Array.from(mask.pixels).some((p:any,i)=>actual.pixels[i] !== (p?(bits[i]?0xff0000ff:0xffff0000):0)))failures.push(name+': '+entry.id+' scale '+scale);
        }
        if(index%20===0)await new Promise(requestAnimationFrame);
      }
      app.mouseStateService.lastButtonPressed_=null;return failures;
    });expect(failures).toEqual([]);
  });
  test(`${version}: outline, fill and both affect the requested shape area and ordinary shapes remain available`,async({page})=>{
    const root=await open(page,version);await seed(root);
    for(const tool of ['tool-rectangle','tool-circle']) {
      await seed(root);await enable(root,tool,'outline');await draw(page,root,[2,2],[13,13]);
      let p=await pixels(root);expect(p[7*16+7]).toBe(0xff008800);expect(p[2*16+7]).toBe(0xff0000ff);
      await seed(root);await root.getByLabel('Dither shape area',{exact:true}).selectOption('fill');await draw(page,root,[2,2],[13,13]);
      p=await pixels(root);expect(p[7*16+7]).toBe(0xffff0000);expect(p[2*16+8]).toBe(0xff0000ff);
      const opacity=root.getByRole('slider',{name:'Dither paint opacity',exact:true});
      await opacity.evaluate((e:HTMLInputElement)=>{e.value='50';e.dispatchEvent(new Event('input',{bubbles:true}));});
      await draw(page,root,[2,2],[13,13]);p=await pixels(root);
      expect(p[7*16+7]).toBe(0x80ff0000);expect(p[2*16+8]).toBe(0x800000ff);
      await opacity.evaluate((e:HTMLInputElement)=>{e.value='100';e.dispatchEvent(new Event('input',{bubbles:true}));});

      await root.getByRole('button',{name:'Dither shapes',exact:true}).click();await expect(root.locator('#dither-options')).toBeHidden();
      await seed(root);await draw(page,root,[2,2],[13,13]);p=await pixels(root);
      expect(p[7*16+7]).toBe(0xff008800);expect(p[2*16+7]).toBe(0xff0000ff);
      if(version==='normal') {
        await root.evaluate(()=>(window as any).$.publish((window as any).Events.SELECT_PRIMARY_COLOR,['rgba(0,0,0,0)']));
        await draw(page,root,[2,2],[13,13]);p=await pixels(root);
        expect(p[2*16+7]).toBe(0);expect(p[7*16+7]).toBe(0xff008800);
      }
    }
  });
  test(`${version}: shaped gradients retain direction, stop alpha and paint opacity with an editable width`,async({page})=>{
    const root=await open(page,version);await seed(root);
    for(const tool of ['tool-stroke','tool-rectangle','tool-circle']) {
      await seed(root);await enable(root,tool);
      const panel=root.locator('#dither-gradient-panel');
      if(!await panel.isVisible())await root.getByRole('button',{name:'Dither gradient settings',exact:true}).click();
      await expect(panel).toBeVisible();
      await root.getByLabel('Gradient direction',{exact:true}).selectOption('0');
      await root.getByLabel('Gradient stop 1 color',{exact:true}).fill('#ff0000');
      await root.getByLabel('Gradient stop 2 color',{exact:true}).fill('#0000ff');
      await root.getByLabel('Gradient stop 2 opacity',{exact:true}).fill('50');
      await panel.locator('[data-gradient-action="close"]').last().click();
      await root.getByLabel('Dither brush size (pixels)',{exact:true}).fill(tool==='tool-stroke'?'3':'1');
      await root.getByRole('slider',{name:'Dither paint opacity',exact:true}).evaluate((e:HTMLInputElement)=>{e.value='50';e.dispatchEvent(new Event('input',{bubbles:true}));});
      const preview=await draw(page,root,tool==='tool-stroke'?[2,7]:[2,2],tool==='tool-stroke'?[13,7]:[13,13]);
      const p=await pixels(root);expect(p[7*16+(tool==='tool-stroke'?1:2)]).toBe(0x800000ff);expect(p[7*16+(tool==='tool-stroke'?14:13)]).toBe(0x40ff0000);
      for(let i=0;i<256;i++)if(preview[i])expect(p[i]).toBe(preview[i]);
    }
  });
  test(`${version}: each shape remembers its own toggle and area across reloads`,async({page})=>{
    let root=await open(page,version);await enable(root,'tool-rectangle','fill');
    await root.locator('[data-tool-id="tool-circle"]').click();await expect(root.getByRole('button',{name:'Dither shapes',exact:true})).toHaveAttribute('aria-pressed','false');
    await enable(root,'tool-stroke');root=await open(page,version);
    await root.locator('[data-tool-id="tool-rectangle"]').click();await expect(root.getByRole('button',{name:'Dither shapes',exact:true})).toHaveAttribute('aria-pressed','true');await expect(root.getByLabel('Dither shape area',{exact:true})).toHaveValue('fill');
    await root.locator('[data-tool-id="tool-stroke"]').click();await expect(root.getByRole('button',{name:'Dither shapes',exact:true})).toHaveAttribute('aria-pressed','true');
    await expect(root.getByLabel('Dither shape area',{exact:true})).toBeHidden();
    await root.locator('[data-tool-id="tool-pen"]').click();await expect(root.locator('#shape-dither-options')).toBeHidden();await expect(root.locator('#dither-options')).toBeHidden();
  });
  for(const width of [320,900,1280])test(`${version}: dither shape controls fit a ${width}px window without growing the header`,async({page})=>{
    await page.setViewportSize({width,height:800});const root=await open(page,version);await enable(root,'tool-circle');
    if(width<=1100 && await root.locator('.dither-compact').getAttribute('aria-expanded')!=='true')await root.locator('.dither-compact').click();
    const control=(await root.locator('.dither-controls').boundingBox())!,header=(await root.locator('.fake-piskelapp-header').boundingBox())!;
    expect(header.height).toBe(40);expect(control.x).toBeGreaterThanOrEqual(0);expect(control.x+control.width).toBeLessThanOrEqual(width);
    const toggle=(await root.locator('.shape-dither-toggle').boundingBox())!;expect(toggle.x+toggle.width).toBeLessThanOrEqual(width);
    await expect(root.getByLabel('Dither shape area',{exact:true})).toBeVisible();await expect(root.getByRole('slider',{name:'Dither paint opacity',exact:true})).toBeVisible();
    await root.getByLabel('Dither pattern scale',{exact:true}).selectOption('4');
    await root.getByLabel('Dither shape area',{exact:true}).selectOption('fill');
  });
}

for (const editor of ['lesson', 'normal', 'custom']) {
  test(`${editor}: draw outlines and lines directly inside Dither`, async ({page}) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    let root: Root = page;
    if (editor === 'lesson') {
      await page.goto('./?lesson=2.3');
      await page.waitForFunction(() => window.pskl?.lessonReady);
      await expect(page.locator('#loading-mask')).toBeHidden();
    } else {
      root = await open(page, editor);
    }
    // Keep the existing shape tools' fill settings independent.
    await enable(root,'tool-circle','both');
    await enable(root,'tool-rectangle','fill');
    const original = await seed(root);
    await root.locator('[data-tool-id="tool-dithering"]').click();
    await root.getByLabel('Dither colors',{exact:true}).selectOption('both');
    const mode = (paint: string) => root.locator(`[data-dither-paint="${paint}"]`);
    const sizeName = editor === 'custom' ? 'Brush size (pixels)' : 'Dither brush size (pixels)';
    await root.getByLabel(sizeName, {exact:true}).fill('2');
    for (const name of ['circle', 'rectangle', 'line']) {
      await mode(name).click();
      await expect(mode(name)).toHaveAttribute('aria-pressed','true');
      await expect(root.locator('.shape-dither-target')).toBeHidden();
      const line = name === 'line';
      const preview = await draw(page,root,line?[2,7]:[2,2],line?[13,7]:[14,13],'left',true);
      const painted = await pixels(root);
      expect(painted).toContain(0xff0000ff);
      expect(painted).toContain(0xffff0000);
      expect(painted).toEqual(preview.map((p,i)=>p || original[i]));
      if (!line) {
        for (let y=6;y<=9;y++) for(let x=6;x<=9;x++) {
          expect(painted[16*y+x]).toBe(original[16*y+x]);
        }
        expect(painted[7*16+14]).toBe(original[7*16+14]);
      }
      await history(page,root,'z');
      await expect.poll(()=>pixels(root)).toEqual(original);
      await mode('pen').click();
      await history(page,root,'y');
      await expect.poll(()=>pixels(root)).toEqual(painted);
      await history(page,root,'z');
      await expect.poll(()=>pixels(root)).toEqual(original);
    }
    await mode('circle').click();
    await root.locator('[data-dither-gradient]').click();
    await expect(mode('circle')).toHaveAttribute('aria-pressed','true');
    await root.locator('[data-tool-id="tool-rectangle"]').click();
    await expect(root.getByLabel('Dither shape area',{exact:true})).toHaveValue('fill');
    expect(errors).toEqual([]);
  });
}

for (const editor of ['lesson', 'normal', 'custom']) {
  test(`${editor}: gradient off restores the pattern and previous tool without losing stops`, async ({page}) => {
    let root: Root = page;
    if (editor === 'lesson') {
      await page.goto('./?lesson=2.3');
      await page.waitForFunction(() => window.pskl?.lessonReady);
      await expect(page.locator('#loading-mask')).toBeHidden();
    } else {
      root = await open(page,editor);
    }
    await seed(root);
    await root.locator('[data-tool-id="tool-dithering"]').click();
    await root.getByLabel('Dither colors',{exact:true}).selectOption('both');
    const toggle = root.locator('[data-dither-gradient]');
    const panel = root.locator('#dither-gradient-panel');
    const mode = (name:string) => root.locator(`[data-dither-paint="${name}"]`);
    await mode('pen').click();
    await toggle.click();
    await expect(toggle).toHaveText('Gradient on');
    await expect(mode('bucket')).toHaveAttribute('aria-pressed','true');
    await root.getByLabel('Gradient direction',{exact:true}).selectOption('90');
    await root.getByLabel('Gradient stop 2 color',{exact:true}).fill('#23bb77');
    await panel.locator('[data-gradient-action="close"]').last().click();
    await expect(panel).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-pressed','true');
    await root.locator('.dither-gradient-expand').click();
    await expect(panel).toBeVisible();
    await panel.getByRole('button',{name:'Turn off gradient',exact:true}).click();
    await expect(panel).toBeHidden();
    await expect(toggle).toHaveText('Gradient off');
    await expect(mode('pen')).toHaveAttribute('aria-pressed','true');
    await mode('line').click();
    await toggle.click();
    await expect(root.getByLabel('Gradient direction',{exact:true})).toHaveValue('90');
    await expect(root.getByLabel('Gradient stop 2 color',{exact:true})).toHaveValue('#23bb77');
    await toggle.click();
    await expect(panel).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-pressed','false');
    await expect(mode('line')).toHaveAttribute('aria-pressed','true');
    await draw(page,root,[3,7],[12,7]);
    const line = (await pixels(root)).slice(7*16+3,7*16+13);
    expect(new Set(line)).toEqual(new Set([0xff0000ff,0xffff0000]));
    await mode('bucket').click();
    await toggle.click();
    await toggle.click();
    await expect(mode('bucket')).toHaveAttribute('aria-pressed','true');
  });
}
