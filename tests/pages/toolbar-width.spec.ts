import {test,expect,type Page} from '@playwright/test';
import {openEditor} from './editor-helpers';

const grip=(page:Page,name='width')=>page.getByRole('separator',{name:`Resize tools ${name}`,exact:true});
const box=(page:Page)=>page.locator('#tool-section').boundingBox();
const sizes=(page:Page)=>page.evaluate(()=>window.pskl.UserSettings.get(window.pskl.UserSettings.WORKSPACE_LAYOUT));
const project=(page:Page)=>page.evaluate(()=>window.pskl.utils.SharedProjectState.capture().project);
async function dock(page:Page,name:string,side:string) {
  await page.getByRole('button',{name:`Move ${name} panel`,exact:true}).click();
  await page.getByRole('dialog',{name:`${name} placement`,exact:true}).getByRole('button',{name:`Dock ${side}`,exact:true}).click();
}
async function drag(page:Page,dx:number,dy=0,finish=true,name='width') {
  const handle=grip(page,name);await expect(handle).toBeVisible();
  const b=(await handle.boundingBox())!,x=b.x+b.width/2,y=b.y+b.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:8});
  if(finish)await page.mouse.up();
}
async function setup(page:Page,side='left') {
  await page.setViewportSize({width:1320,height:850});
  await page.addInitScript(()=>{if(!localStorage.getItem('WORKSPACE_LAYOUT'))localStorage.setItem('WORKSPACE_LAYOUT',JSON.stringify({sideWidth:210,toolsWidth:100,stackedToolsWidth:100,toolsHeight:600,frameHeight:94,layerHeight:155,layerWidth:680,sharedLayerWidth:374,previewHeight:200,transformHeight:143,paletteHeight:132,fxHeight:320}));});
  await openEditor(page);
  if(side==='right') {await dock(page,'Preview','left');await dock(page,'Tools','right');}
  // Deliberately share a column. A standalone Tools panel has its own width.
  if(side==='left') await dock(page,'Palettes',side);
  await page.evaluate(()=>window.pskl.app.piskelController.getCurrentFrame().setPixel(2,3,0xff123456));
}

for(const side of ['left','right'])test(`stacked Tools resizes horizontally both ways on the ${side}, keeps its height and saves the layout`,async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await setup(page,side);
  // This is the reported classroom layout: the 600px Tools panel is stacked
  // inside a side column, rather than being the old full-height toolbar.
  const before=(await box(page))!,savedBefore=await sizes(page),art=await project(page);
  expect(before.width).toBe(200);expect(before.height).toBe(600);
  await expect(grip(page)).toBeVisible();await expect(grip(page,'height')).toBeVisible();
  await expect(grip(page)).toHaveAttribute('aria-valuemin','170');await expect(grip(page)).toHaveAttribute('aria-valuemax','420');
  const sign=side==='left'?1:-1;
  await drag(page,40*sign);await expect.poll(async()=>(await box(page))!.width).toBe(before.width+40);
  await drag(page,-25*sign);await expect.poll(async()=>(await box(page))!.width).toBe(before.width+15);
  expect((await box(page))!.height).toBe(before.height);
  await expect(grip(page)).toHaveAttribute('aria-valuenow','225');
  const saved=await sizes(page);expect(saved).toEqual({...savedBefore,sideWidth:225});
  const layout=await page.evaluate(()=>window.pskl.utils.PreferenceStorage.read('student-pixel.workspace.v1'));
  expect(await project(page)).toEqual(art);
  // Cancel a real captured drag rather than changing settings directly.
  await drag(page,30*sign,0,false);await expect.poll(async()=>(await box(page))!.width).toBe(before.width+45);
  await page.keyboard.press('Escape');await page.mouse.up();
  await expect.poll(async()=>(await box(page))!.width).toBe(before.width+15);expect(await sizes(page)).toEqual(saved);
  await page.reload();await expect(page.locator('.workspace-sized')).toBeVisible();
  await expect.poll(async()=>(await box(page))!.width).toBe(before.width+15);
  expect((await box(page))!.height).toBe(before.height);
  expect(await page.evaluate(()=>window.pskl.utils.PreferenceStorage.read('student-pixel.workspace.v1'))).toEqual(layout);
  await grip(page).press(side==='left'?'ArrowRight':'ArrowLeft');await expect.poll(async()=>(await box(page))!.width).toBe(before.width+25);
  await grip(page).press(side==='left'?'Shift+ArrowLeft':'Shift+ArrowRight');await expect.poll(async()=>(await box(page))!.width).toBe(before.width+24);
  await grip(page).press('Home');await expect.poll(async()=>(await box(page))!.width).toBe(before.width);
  await grip(page,'height').press('ArrowUp');expect((await box(page))!.height).toBe(before.height-10);
  expect(errors).toEqual([]);
});

test('narrow stacked Tools retains a width grip and its saved tall-panel preference',async({page})=>{
  await setup(page);await page.setViewportSize({width:610,height:850});
  // ResizeObserver applies the compact height on the next browser layout.
  await expect.poll(async()=>(await box(page))!.height).toBeLessThan(600);
  const before=(await box(page))!,savedBefore=await sizes(page),art=await project(page);
  expect(before.height).toBeLessThan(600);await expect(grip(page)).toBeVisible();await expect(grip(page,'height')).toBeVisible();
  await drag(page,30);expect((await box(page))!.width).toBe(before.width+30);expect((await box(page))!.height).toBe(before.height);
  expect(await sizes(page)).toEqual({...savedBefore,sideWidth:240});expect(await project(page)).toEqual(art);
  await page.setViewportSize({width:1320,height:850});await expect.poll(async()=>(await box(page))!.height).toBe(600);
  expect((await box(page))!.width).toBe(before.width+30);
});

test('Student toolbar resizes without moving the right panels and remembers its width',async({page})=>{
  await page.setViewportSize({width:987,height:823});
  await page.goto('./?editor=normal');
  const student=page.frameLocator('#normal-piskel-editor');
  const handle=student.getByRole('separator',{name:'Resize tools width',exact:true});
  const tools=student.locator('#tool-section');
  await expect(student.locator('#loading-mask')).toBeHidden();
  await expect(handle).toHaveAttribute('aria-valuenow','100');
  const right=student.locator('.right-column');
  const initial=(await right.boundingBox())!;
  const b=(await handle.boundingBox())!;
  await page.mouse.move(b.x+4,b.y+b.height/2);
  await page.mouse.down();
  await page.mouse.move(b.x-42,b.y+b.height/2,{steps:8});
  await page.mouse.up();
  await expect(handle).toHaveAttribute('aria-valuenow','54');
  expect((await tools.boundingBox())!.width).toBe(54);
  await expect.poll(async()=>Math.abs((await right.boundingBox())!.x-initial.x)).toBeLessThan(1);
  await expect(student.getByRole('button',{name:'Palette Helper',exact:true})).toBeVisible();
  await page.reload();
  await expect(handle).toHaveAttribute('aria-valuenow','54');
  await handle.press('ArrowRight');
  await expect(handle).toHaveAttribute('aria-valuenow','64');
  await handle.press('Home');
  await expect(handle).toHaveAttribute('aria-valuenow','100');
});

test('stacked and full-height toolbars keep separate width preferences',async({page})=>{
  await setup(page);
  await drag(page,30);expect((await box(page))!.width).toBe(230);
  await page.getByRole('button',{name:'Move Tools panel',exact:true}).click();await page.getByRole('button',{name:'Use full-height Tools column',exact:true}).click();
  await expect(grip(page,'height')).toBeHidden();await expect(grip(page)).toHaveAttribute('aria-valuemin','54');
  expect((await box(page))!.width).toBe(100);await drag(page,20);expect((await box(page))!.width).toBe(120);
  await page.getByRole('button',{name:'Move Palettes panel',exact:true}).click();await page.getByRole('button',{name:'Dock below Tools',exact:true}).click();
  expect((await box(page))!.width).toBe(230);await expect(grip(page,'height')).toBeVisible();await drag(page,20);
  expect((await box(page))!.width).toBe(250);expect((await sizes(page)).toolsWidth).toBe(120);
  await page.getByRole('button',{name:'Move Tools panel',exact:true}).click();await page.getByRole('button',{name:'Use full-height Tools column',exact:true}).click();
  expect((await box(page))!.width).toBe(120);expect((await sizes(page)).sideWidth).toBe(260);
});

for(const side of ['top','bottom'])test(`horizontal ${side} toolbars keep their height grip without an ineffective width grip`,async({page})=>{
  await openEditor(page);await page.evaluate(()=>{const s=window.pskl;s.UserSettings.set(s.UserSettings.WORKSPACE_LAYOUT,{...s.UserSettings.get(s.UserSettings.WORKSPACE_LAYOUT),toolsHeight:118});});await dock(page,'Tools',side);
  await expect(grip(page)).toBeHidden();await expect(grip(page,'height')).toBeVisible();
  const before=(await box(page))!.height;await drag(page,0,side==='top'?10:-10,true,'height');
  expect((await box(page))!.height).toBe(before+10);
  await dock(page,'Tools','left');await expect(grip(page)).toBeVisible();await expect(grip(page,'height')).toBeHidden();
});
