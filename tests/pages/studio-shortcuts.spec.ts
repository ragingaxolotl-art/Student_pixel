import {expect, test} from '@playwright/test';

test.beforeEach(async({page})=>{
  page.setDefaultTimeout(4500);
  await page.goto('./?editor=custom');
  await expect(page.locator('.workspace-sized')).toBeVisible();
});

test('Studio, helper and rotation shortcuts activate their button once and show hover instructions',async({page})=>{
  const buttons=page.locator('button[aria-keyshortcuts^="Shift+"]');
  await expect(buttons).toHaveCount(12);
  await page.evaluate(()=>{
    document.addEventListener('click',e=>{
      const button=(e.target as Element).closest<HTMLButtonElement>('button[aria-keyshortcuts]');
      if(!button)return;
      e.stopImmediatePropagation();
      button.dataset.presses=String(Number(button.dataset.presses||0)+1);
    },true);
  });
  for(const b of await buttons.all()){
    const combo=(await b.getAttribute('aria-keyshortcuts'))!;
    await b.hover();
    const tip=page.locator('.tooltip.in');
    await expect(tip.locator('.tooltip-shortcut')).toHaveText('('+combo.replace('Shift','shift')+')');
    await expect(tip.locator('.tooltip-descriptor').first()).toBeVisible();
    const key=combo.slice(-1).toLowerCase();
    await page.keyboard.down('Shift');
    await page.keyboard.down(key);
    await page.keyboard.down(key);
    await page.keyboard.up(key);
    await page.keyboard.up('Shift');
    await expect(b).toHaveAttribute('data-presses','1');
  }
});

test('Shortcuts follow remapping and ignore text entry and open dialogs',async({page})=>{
  const edge=page.locator('[data-open-edge-dither]');
  await edge.hover();
  await expect(page.locator('.tooltip.in')).toContainText('shift+E');
  await page.mouse.move(300,240);
  await page.keyboard.press('Shift+/');
  const entry=page.locator('.cheatsheet-studio-shortcuts [data-shortcut-id="open-edge-dither"]');
  await entry.click();
  await page.keyboard.press('Shift+KeyK');
  await expect(edge).toHaveAttribute('aria-keyshortcuts','Shift+K');
  await page.locator('#cheatsheetContainer .dialog-close').click();
  await expect(page.locator('#cheatsheetContainer')).toHaveCount(0);
  await page.evaluate(()=>document.body.appendChild(document.createElement('input')).focus());
  await page.keyboard.press('Shift+KeyK');
  await expect(page.locator('input:focus')).toHaveValue('K');
  await page.evaluate(()=>document.activeElement?.blur());
  await edge.hover();
  await expect(page.locator('.tooltip.in')).toContainText('shift+K');
  await page.keyboard.press('Shift+e');
  await expect(page.locator('.pixel-dialog')).toHaveCount(0);
  await page.keyboard.press('Shift+KeyK');
  await expect(page.getByRole('dialog',{name:'Edge Dither'})).toBeVisible();
  await page.keyboard.press('Shift+a');
  await expect(page.locator('#asset-library')).toBeHidden();
});

test('Palette Helper and Puppet Studio shortcuts work without interfering with normal drawing tools',async({page})=>{
  await page.keyboard.press('Shift+h');
  await expect(page.locator('#palette-helper')).toBeVisible();
  await page.getByRole('button',{name:'Close Palette Helper'}).click();
  await page.keyboard.press('e');
  expect(await page.evaluate(()=>window.pskl.app.toolController.currentSelectedTool.toolId)).toBe('tool-eraser');
  await page.keyboard.press('Shift+p');
  await expect(page.locator('#dialog-container.puppet-studio')).toBeVisible();
});

test('Local keys select and duplicate guides, add lines, and undo inside Layouts',async({page})=>{
  await page.keyboard.press('Shift+l');
  const d=page.getByRole('dialog',{name:'Layouts'});
  await d.getByRole('button',{name:'Add another Ellipse'}).hover();
  await expect(page.locator('.tooltip.in')).toContainText('Shift+E');
  await page.keyboard.press('e');
  await expect(d.getByRole('checkbox',{name:'Ellipse'})).toBeChecked();
  await page.keyboard.press('Shift+e');
  await expect(d.locator('.layout-options strong')).toContainText('Ellipse 2');
  await page.keyboard.press('v');
  await page.keyboard.press('h');
  await expect(d.getByLabel('Extra guides').locator('option')).toHaveCount(4);
  const mac=await page.evaluate(()=>window.pskl.utils.UserAgent.isMac);
  await page.keyboard.press(mac?'Meta+z':'Control+z');
  await expect(d.getByLabel('Extra guides').locator('option')).toHaveCount(3);
  await page.keyboard.press('o');
  await expect(d.locator('.layout-bounds')).toBeHidden();
  await page.keyboard.press('f');
  await expect(d.locator('.layout-bounds')).toBeVisible();
  await expect(d.getByRole('button',{name:'Frame',exact:true})).toHaveAttribute('aria-pressed','true');
});

test('Edge Dither keys switch views, open gradients and arm the droppers without applying edits',async({page})=>{
  await page.evaluate(()=>{
    const f=window.pskl.app.piskelController.getCurrentFrame();
    f.setPixel(0,0,0xff0000ff);
    f.setPixel(1,0,0xffff0000);
  });
  await page.keyboard.press('Shift+e');
  const d=page.getByRole('dialog',{name:'Edge Dither'});
  await d.getByRole('button',{name:'Custom gradient'}).hover();
  await expect(page.locator('.tooltip.in')).toContainText('(G)');
  await page.keyboard.press('o');
  await expect(d.locator('[data-view="original"]')).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('g');
  await expect(d.getByLabel('Pattern')).toHaveValue('custom');
  await page.keyboard.press('s');
  await expect(d.locator('[data-stop]')).toHaveCount(3);
  await page.keyboard.press('3');
  await expect(d.locator('[data-pick="stop"]')).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('Escape');
  await expect(d.locator('[data-pick="stop"]')).toHaveAttribute('aria-pressed','false');
  await page.keyboard.press('1');
  await expect(d.locator('[data-pick="a"]')).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('2');
  await expect(d.locator('[data-pick="b"]')).toHaveAttribute('aria-pressed','true');
  await expect(d).toBeVisible();
});
