import {test,expect,type Page,type Frame} from '@playwright/test';
type Root=Page|Frame;
async function open(page:Page,mode:string) {
  await page.goto('./?editor='+mode);
  const root:Root=mode==='normal'?(await(await page.locator('#normal-piskel-editor').elementHandle())!.contentFrame())!:page;
  await expect(root.locator('#loading-mask')).toBeHidden();
  await root.locator('[data-tool-id="tool-dithering"]').click();
  return root;
}
for(const mode of ['custom','normal']) {
 test(`${mode}: enlarged browser groups every pattern, searches families and stars without selecting`,async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  let root=await open(page,mode);
  await root.locator('.dither-pattern-trigger').click();
  const menu=root.getByRole('dialog',{name:'Choose dither pattern'});
  const bounds=(await menu.boundingBox())!;
  expect(bounds.width).toBeGreaterThan(800);expect(bounds.height).toBeGreaterThan(500);
  const preview=(await menu.locator('.dither-browser-preview canvas').boundingBox())!;
  expect(preview.width).toBeGreaterThanOrEqual(250);
  await expect(root.locator('[data-dither-pattern]')).toHaveCount(273);
  await expect(menu.locator('.dither-family-group')).toHaveCount(10);
  await expect(menu.locator('.dither-result-count')).toHaveText('273 patterns');
  const before=await root.evaluate(()=>JSON.stringify(window.pskl.app.piskelController.getCurrentFrame().pixels));
  await menu.getByLabel('Dither pattern family',{exact:true}).selectOption('Bricks');
  await expect(menu.locator('.dither-pattern-card:visible')).toHaveCount(6);
  const card=menu.locator('.dither-pattern-card').filter({has:root.locator('[data-dither-pattern="brick-solid"]')});
  await card.locator('.dither-pattern-choice').hover();
  await expect(menu.locator('.dither-preview-name')).toHaveText('Brick solid');
  await card.locator('.dither-card-favorite').click();
  await expect(menu).toBeVisible();
  await expect(card.locator('.dither-card-favorite')).toHaveAttribute('aria-pressed','true');
  await expect(root.locator('.dither-pattern-trigger')).toHaveAttribute('aria-label','Pattern: Checkerboard');
  await menu.getByLabel('Dither pattern family',{exact:true}).selectOption('Favorites');
  await expect(menu.locator('.dither-pattern-card:visible')).toHaveCount(1);
  await menu.getByLabel('Search dither patterns',{exact:true}).fill('no-such-pattern');
  await expect(menu.locator('.dither-no-results')).toBeVisible();
  await menu.getByLabel('Search dither patterns',{exact:true}).fill('');
  expect(await root.evaluate(()=>JSON.stringify(window.pskl.app.piskelController.getCurrentFrame().pixels))).toBe(before);
  await menu.getByRole('button',{name:'Close dither patterns',exact:true}).click();
  await page.reload();root=await open(page,mode);
  await root.locator('.dither-pattern-trigger').click();
  await root.getByLabel('Dither pattern family',{exact:true}).selectOption('Favorites');
  await expect(root.locator('.dither-pattern-card:visible')).toHaveCount(1);
  await root.locator('.dither-card-favorite:visible').click();
  await expect(root.locator('.dither-no-results')).toBeVisible();
  expect(errors).toEqual([]);
 });
 test(`${mode}: popup density keeps its large live preview open and matches the brush at 0, 25 and 100 percent`,async({page})=>{
  const root=await open(page,mode);
  await root.evaluate(()=>{
    const w=window as any;
    w.$.publish(w.Events.SELECT_PRIMARY_COLOR,['#ff0000']);
    w.$.publish(w.Events.SELECT_SECONDARY_COLOR,['#0000ff']);
  });
  await root.locator('.dither-pattern-trigger').click();
  const menu=root.getByRole('dialog',{name:'Choose dither pattern'});
  for(const density of [0,25,100]) {
    await menu.getByLabel('Dither density percent',{exact:true}).fill(String(density));
    await expect(menu).toBeVisible();
    await expect(menu.getByLabel('Picker dither density',{exact:true})).toHaveValue(String(density));
    await expect(root.locator('.dither-density-value')).toHaveText(density+'%');
    await expect(menu.locator('.dither-preview-name')).toHaveText('Ordered density · '+density+'%');
    const result=await root.evaluate(()=>{
      const s=window.pskl,settings=s.UserSettings.get(s.UserSettings.DITHER_SETTINGS),bits=s.utils.DitherPatterns.createMask(64,64,settings),canvas=document.querySelector<HTMLCanvasElement>('.dither-browser-preview canvas')!,data=canvas.getContext('2d')!.getImageData(0,0,64,64).data;
      return {count:Array.from(bits).filter(Boolean).length,mismatch:Array.from(bits).some((bit:any,i)=>data[i*4] !== (bit?255:0)||data[i*4+2] !== (bit?0:255)||data[i*4+3]!==255)};
    });
    expect(result).toEqual({count:4096*density/100,mismatch:false});
  }
  await menu.getByLabel('Dither density percent',{exact:true}).fill('25');
  await menu.getByLabel('Picker pattern scale',{exact:true}).selectOption('4');
  await expect(root.getByLabel('Dither pattern scale',{exact:true})).toHaveValue('4');
  await page.screenshot({path:test.info().outputPath(mode+'-enlarged-dither.png')});
  await menu.getByRole('button',{name:'Close dither patterns',exact:true}).click();
  await page.reload();
  const reopened=await open(page,mode);
  await expect(reopened.locator('.dither-density-value')).toHaveText('25%');
  await expect(reopened.getByLabel('Dither pattern scale',{exact:true})).toHaveValue('4');
 });
 for(const width of [320,600,900])test(`${mode}: pattern families, previews, density and stars fit ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:760});const root=await open(page,mode);
  await root.locator('.dither-compact').click();await root.locator('.dither-pattern-trigger').click();
  const menu=root.locator('.dither-pattern-menu');
  const box=(await menu.boundingBox())!;expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);expect(box.y+box.height).toBeLessThanOrEqual(760);
  await menu.getByLabel('Dither density percent',{exact:true}).fill('37');
  await expect(menu).toBeVisible();await expect(root.locator('.dither-density-value')).toHaveText('37%');
  await menu.getByLabel('Dither pattern family',{exact:true}).selectOption('Noise');
  await expect(menu.locator('.dither-pattern-card:visible')).not.toHaveCount(0);
  await menu.getByLabel('Search dither patterns',{exact:true}).fill('Blue noise');
  await expect(menu.locator('.dither-pattern-card:visible')).toHaveCount(7);
  await menu.getByRole('button',{name:'Close dither patterns',exact:true}).click();await expect(menu).toBeHidden();
 });
}
