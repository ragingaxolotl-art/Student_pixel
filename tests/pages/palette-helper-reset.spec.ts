import {test, expect, type Page, type Frame} from '@playwright/test';

async function open(page:Page, mode:string):Promise<Page|Frame> {
  await page.goto(mode==='lesson' ? './?lesson=2.2' : './?editor='+mode);
  let root:Page|Frame=page;
  if(mode==='normal') {
    const iframe=page.locator('#normal-piskel-editor');
    await expect(iframe).toBeVisible();
    root=(await (await iframe.elementHandle())!.contentFrame())!;
  }
  if(mode==='lesson') await root.waitForFunction(()=>window.pskl?.lessonReady);
  await expect(root.locator('#drawing-canvas-container .drawing-canvas')).toBeVisible();
  await expect(root.locator('#loading-mask')).toBeHidden();
  await root.getByRole('button',{name:'Palette Helper',exact:true}).click();
  return root;
}
const helper=(root:Page|Frame)=>root.getByRole('region',{name:'Palette Helper',exact:true});
async function expectStartingPalette(root:Page|Frame) {
  const h=helper(root);
  for(const [label,color] of [['Shadow','#18243e'],['Base','#d78052'],['Highlight','#ffe6ac']]) {
    await expect(h.getByLabel(label+' color',{exact:true})).toHaveValue(color);
    await expect(h.getByLabel(label+' opacity',{exact:true})).toHaveValue('100');
  }
  await expect(h.getByLabel('Colors per ramp',{exact:true})).toHaveValue('6');
  await expect(h.getByLabel('Hue wheel colors',{exact:true})).toHaveValue('6');
  await expect(h.getByLabel('Interpolation',{exact:true})).toHaveValue('oklab');
  await expect(h.getByLabel('Curve',{exact:true})).toHaveValue('linear');
  await expect(h.getByLabel('Include shadow',{exact:true})).toBeChecked();
  await expect(h.getByLabel('Include highlight',{exact:true})).toBeChecked();
  await expect(h.getByLabel('Live ramp preview',{exact:true})).toHaveValue('shade');
  for(const row of ['Custom shade','Lightness','Value','Saturation','Soft hue','Hue wheel']) {
    const checkbox=h.getByLabel('Include '+row+' in palette',{exact:true});
    if(row==='Custom shade') await expect(checkbox).toBeChecked();
    else await expect(checkbox).not.toBeChecked();
  }
  const counts=await h.locator('[data-ramp]').evaluateAll(rows=>rows.map(row=>row.querySelectorAll('.ph-strip button').length));
  expect(counts).toEqual([6,6,6,6,6,6]);
  await expect(h.getByLabel('Selected ramp color',{exact:true})).toHaveValue('#d78052');
  await expect(h.getByLabel('Palette Helper preset',{exact:true})).toHaveValue('');
  await expect(h.getByLabel('Preset name',{exact:true})).toHaveValue('');
}
for(const mode of ['custom','normal','lesson']) {
  test(`${mode}: Reset palette restores starting colors and six-color ramps while keeping saved data and artwork`,async({page})=>{
    await page.setViewportSize({width:1440,height:1000});
    const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    let root=await open(page,mode),h=helper(root);
    await h.getByLabel('Shadow color',{exact:true}).fill('#112233');
    await h.getByLabel('Shadow opacity',{exact:true}).fill('40');
    await h.getByLabel('Base color',{exact:true}).fill('#c64f88');
    await h.getByLabel('Base opacity',{exact:true}).fill('55');
    await h.getByLabel('Highlight color',{exact:true}).fill('#00aaee');
    await h.getByLabel('Highlight opacity',{exact:true}).fill('75');
    await h.getByLabel('Colors per ramp',{exact:true}).fill('8');
    await h.getByLabel('Hue wheel colors',{exact:true}).fill('7');
    await h.getByLabel('Interpolation',{exact:true}).selectOption('hsl');
    await h.getByLabel('Curve',{exact:true}).selectOption('sineBoth');
    await h.getByLabel('Include shadow',{exact:true}).uncheck();
    await h.getByLabel('Include highlight',{exact:true}).uncheck();
    await h.getByLabel('Include Hue wheel in palette',{exact:true}).check();
    await h.getByLabel('Live ramp preview',{exact:true}).selectOption('hue');
    await h.getByText('Advanced shade controls',{exact:true}).click();
    await h.getByLabel('Color reach (%)',{exact:true}).fill('25');
    await h.getByLabel('Opacity reach (%)',{exact:true}).fill('50');
    await h.getByText('Presets',{exact:true}).click();
    await h.getByLabel('Preset name',{exact:true}).fill('Saved ramp settings');
    await h.getByRole('button',{name:'Save preset',exact:true}).click();
    await expect(h.getByRole('status')).toContainText('Preset saved');
    await h.getByLabel('Generated palette name',{exact:true}).fill('Keep this palette');
    await h.getByRole('button',{name:'Create palette from ramps',exact:true}).click();
    await expect(h.getByRole('status')).toContainText('Palette saved');
    const before=await root.evaluate(()=>{
      const app=window.pskl.app,c=app.paletteHelperController;
      return {project:window.pskl.utils.SharedProjectState.capture().project,
        history:app.historyService.currentIndex,
        primary:app.selectedColorsService.getPrimaryColor(),secondary:app.selectedColorsService.getSecondaryColor(),
        palettes:app.paletteService.getPalettes().map((p:any)=>({id:p.id,name:p.name,colors:p.colors})),
        presets:c.presets,target:c.target.value,name:c.name.value};
    });
    const geometry=await h.boundingBox();
    await expect(h.getByRole('button',{name:'Reset palette',exact:true})).toBeInViewport();
    await h.getByRole('button',{name:'Reset palette',exact:true}).click();
    await expectStartingPalette(root);
    await expect(h.getByLabel('Color reach (%)',{exact:true})).toHaveValue('100');
    await expect(h.getByLabel('Opacity reach (%)',{exact:true})).toHaveValue('100');
    await expect(h.getByRole('status')).toContainText('Palette reset');
    expect(await h.boundingBox()).toEqual(geometry);
    expect(await root.evaluate(()=>{
      const app=window.pskl.app,c=app.paletteHelperController;
      return {project:window.pskl.utils.SharedProjectState.capture().project,
        history:app.historyService.currentIndex,
        primary:app.selectedColorsService.getPrimaryColor(),secondary:app.selectedColorsService.getSecondaryColor(),
        palettes:app.paletteService.getPalettes().map((p:any)=>({id:p.id,name:p.name,colors:p.colors})),
        presets:c.presets,target:c.target.value,name:c.name.value};
    })).toEqual(before);
    root=await open(page,mode);h=helper(root);
    await expectStartingPalette(root);
    const saved=before.palettes.find((p:any)=>p.name==='Keep this palette');
    expect(await root.evaluate(id=>{
      const p=window.pskl.app.paletteService.getPaletteById(id);
      return {id:p.id,name:p.name,colors:p.colors};
    },saved.id)).toEqual(saved);
    await h.getByText('Presets',{exact:true}).click();
    await h.getByLabel('Palette Helper preset',{exact:true}).selectOption({label:'Saved ramp settings'});
    await expect(h.getByLabel('Base color',{exact:true})).toHaveValue('#c64f88');
    await expect(h.getByLabel('Base opacity',{exact:true})).toHaveValue('55');
    await expect(h.getByLabel('Colors per ramp',{exact:true})).toHaveValue('8');
    await expect(h.getByLabel('Hue wheel colors',{exact:true})).toHaveValue('7');
    expect(errors).toEqual([]);
  });
}
test('Reset palette stays visible while scrolling in a narrow helper and works from the keyboard',async({page})=>{
  await page.setViewportSize({width:320,height:700});
  const root=await open(page,'custom'),h=helper(root);
  await h.getByLabel('Base color',{exact:true}).fill('#123456');
  await h.getByRole('button',{name:'Export PNG',exact:true}).scrollIntoViewIfNeeded();
  const reset=h.getByRole('button',{name:'Reset palette',exact:true});
  await expect(reset).toBeInViewport();
  const box=(await h.boundingBox())!,button=(await reset.boundingBox())!;
  expect(button.x+button.width).toBeLessThanOrEqual(box.x+box.width);
  await reset.press('Enter');
  await expectStartingPalette(root);
  await h.getByRole('button',{name:'Collapse Palette Helper',exact:true}).click();
  await expect(reset).toBeHidden();
  await h.getByRole('button',{name:'Expand Palette Helper',exact:true}).click();
  await expect(reset).toBeInViewport();
});
