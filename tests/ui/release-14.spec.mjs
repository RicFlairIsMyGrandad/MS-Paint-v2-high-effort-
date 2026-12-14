import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
  await page.goto('/');
  await page.waitForFunction(()=>window.paintplus);
});

async function startText(page){
  await page.evaluate(()=>paintplus.editText(null,{x:40,y:40,width:440,height:160}));
  await page.keyboard.type('One');
}

test('font list never matches typed letters and reselecting a font restores the caret',async({page})=>{
  await startText(page);
  const field=page.locator('#text-font'),menu=page.locator('#font-options');
  await field.click();
  await page.keyboard.type('G');
  await expect(field).toHaveText(/Segoe UI/);
  await expect(menu).toBeHidden();
  await expect(page.locator('#text-content')).toHaveText('OneG');
  for(const letter of ['A','B']){
    await field.click();
    await menu.getByRole('option',{name:'PaintPlus Lora',exact:true}).click();
    await expect(page.locator('#text-content')).toBeFocused();
    await page.keyboard.type(letter);
  }
  expect(await page.evaluate(()=>paintplus.textEditor.object.textRuns.map(run=>[run.text,run.font])))
    .toEqual([['OneG','Segoe UI'],['AB','PaintPlus Lora']]);
  await field.click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(page.locator('#text-content')).toBeFocused();
});

test('open font list takes wheel input over tabs, canvas and Layers even at the ends',async({page})=>{
  await startText(page);
  const menu=page.locator('#font-options');
  await page.locator('#text-font').click();
  const scroll=()=>menu.evaluate(e=>e.scrollTop);
  const max=await menu.evaluate(e=>e.scrollHeight-e.clientHeight);
  expect(max).toBeGreaterThan(0);
  await page.locator('[data-tab=text]').hover();
  await page.mouse.wheel(0,-2000);
  await expect.poll(scroll).toBe(0);
  await page.mouse.wheel(0,-120);
  await page.locator('#layers-panel header').first().hover();
  await page.mouse.wheel(0,100);
  await expect.poll(scroll).toBe(100);
  await page.mouse.move(900,600);
  await page.mouse.wheel(0,2000);
  await expect.poll(scroll).toBe(max);
  await expect(page.locator('#text-ribbon')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('[data-tab=text]').hover();
  await page.mouse.wheel(0,-100);
  await expect(page.locator('#home-ribbon')).toBeVisible();
});

test('text steppers line up in two columns with offset below outline',async({page})=>{
  await startText(page);
  const boxes=await page.locator('.speech-options .steps').evaluateAll(nodes=>nodes.map(node=>{
    const {x,y,width,height}=node.getBoundingClientRect();return {x,y,width,height};
  }));
  const [horizontal,vertical,outline,gap,offset]=boxes;
  expect(boxes).toHaveLength(5);
  expect(horizontal.x).toBe(outline.x);
  expect(outline.x).toBe(offset.x);
  expect(vertical.x).toBe(gap.x);
  expect(horizontal.y).toBe(vertical.y);
  expect(outline.y).toBe(gap.y);
  expect(offset.y-outline.y).toBeGreaterThan(outline.height);
  expect(vertical.x-horizontal.x-horizontal.width).toBeGreaterThan(65);
  await expect(page.locator('#text-shadow-offset')).toBeDisabled();
});

test('half-width Layers fits a 3 by 2 toolbar and ten scrollable shortcuts in the same height',async({page})=>{
  const panel=page.locator('#layers-panel'),divider=page.locator('#layers-width-splitter');
  const width=async()=>panel.evaluate(e=>e.offsetWidth);
  const dimensions=()=>page.locator('.shortcuts-panel').evaluate(e=>{
    const table=e.querySelector('#shortcut-table');
    return [e.offsetHeight,table.clientHeight,table.scrollHeight];
  });
  const initial=await width(),[height,visible,total]=await dimensions();
  expect(visible).toBe(total);
  const start=await divider.boundingBox();
  await page.mouse.move(start.x+3,start.y+40);
  await page.mouse.down();
  await page.mouse.move(start.x+3+initial/2,start.y+40,{steps:5});
  await page.mouse.up();
  await expect.poll(width).toBe(initial/2);
  expect(await dimensions()).toEqual([height,visible,visible*2]);
  const grid=await panel.locator('.layer-actions button').evaluateAll(buttons=>
    ['offsetLeft','offsetTop'].map(key=>new Set(buttons.map(b=>b[key])).size));
  expect(grid).toEqual([3,2]);
  const table=page.locator('#shortcut-table');
  await expect(table.locator('.shortcut-cell')).toHaveCount(10);
  await table.hover();
  await page.mouse.wheel(0,250);
  await expect.poll(()=>table.evaluate(e=>e.scrollTop)).toBe(visible);
  await expect(table.locator('b').last()).toBeInViewport();
  await page.keyboard.down('Shift');
  await expect(table.locator('b').last()).toHaveText('⇧9');
  await page.keyboard.up('Shift');
  await page.reload();
  await page.waitForFunction(()=>window.paintplus);
  expect(await width()).toBe(initial/2);
  await divider.press('Home');
  expect(await width()).toBe(115);
  expect(await panel.evaluate(e=>e.scrollWidth===e.clientWidth)).toBe(true);
  await panel.locator('[data-action=new-layer]').click();
  await expect(page.locator('.layer-row')).toHaveCount(2);
  await divider.dblclick();
  expect(await width()).toBe(initial);
  expect(await dimensions()).toEqual([height,visible,total]);
});
