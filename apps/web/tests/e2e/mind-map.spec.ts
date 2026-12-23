import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 90_000 });

const rootPath = '自製心智圖課程';
const firstPath = rootPath + ' / 甲節';
const secondPath = rootPath + ' / 乙節';
const childPath = firstPath + ' / 甲子節';

async function createNode(page: Page, title: string, parent: string) {
  await page.getByRole('button', { name: '＋ 新增節點' }).click();
  await page.getByRole('combobox', { name: '父節點', exact: true }).selectOption({ label: parent });
  await page.getByLabel('節點名稱').fill(title);
  await page.getByRole('button', { name: '儲存節點' }).click();
  await expect(page.getByRole('button', { name: '選取節點 ' + parent + ' / ' + title, exact: true })).toBeVisible();
}

async function prepareTree(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: '＋ 新增課程' }).click();
  await page.getByLabel('課程名稱').fill(rootPath);
  await page.getByRole('button', { name: '儲存課程' }).click();
  await expect(page.getByRole('heading', { name: rootPath })).toBeVisible();
  await createNode(page, '甲節', rootPath);
  await createNode(page, '乙節', rootPath);
  await createNode(page, '甲子節', firstPath);
}

async function prepareLesson(page: Page) {
  await prepareTree(page);
  await page.getByRole('button', { name: '＋ 新增課次' }).click();
  await page.getByLabel('課次名稱').fill('自製心智圖課次');
  await page.getByLabel('課次日期').fill('2026-12-23');
  await page.getByRole('button', { name: '儲存課次' }).click();
  await expect(page.getByRole('heading', { name: '自製心智圖課次' })).toBeVisible();
}

function mapNode(page: Page, path: string) {
  return page.getByRole('button', { name: '選取心智圖節點 ' + path, exact: true });
}
function outlineNode(page: Page, path: string) {
  return page.getByRole('button', { name: '選取節點 ' + path, exact: true });
}
function canvas(page: Page) {
  return page.locator('.mindmap-canvas');
}
async function transform(page: Page) {
  return canvas(page).locator('.react-flow__viewport').evaluate((element) => (element as HTMLElement).style.transform);
}
async function zoom(page: Page) {
  return Number.parseInt(await page.getByLabel('心智圖縮放比例').innerText(), 10);
}

test('切換心智圖及大綱保留選取，立即速記正確附掛選取節點，專注搜尋與重載仍一致', async ({ page, browserName }) => {
  await prepareLesson(page);
  await outlineNode(page, firstPath).click();
  await expect(page.getByText('目前節點：甲節')).toBeVisible();
  await page.getByRole('button', { name: '心智圖', exact: true }).click();
  await expect(mapNode(page, firstPath)).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas(page).locator('.react-flow__edge')).toHaveCount(3);
  await page.getByRole('button', { name: '置中全圖' }).click();
  if (browserName === 'webkit') {
    await mapNode(page, secondPath).tap();
  } else {
    await mapNode(page, secondPath).click();
  }
  // Do not wait for a separate reload before starting the note. The enabled entry must already use the committed selection.
  await page.getByRole('button', { name: '＋ 引文', exact: true }).click();
  await expect(page.getByRole('form', { name: '課堂速記' })).toContainText('節點：' + secondPath);
  await page.getByLabel('筆記文字').fill('自製心智圖測試筆記');
  await page.getByRole('button', { name: '大綱', exact: true }).click();
  await expect(outlineNode(page, secondPath)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('筆記文字')).toHaveValue('自製心智圖測試筆記');
  await page.getByRole('button', { name: '儲存筆記' }).click();
  const assigned = page.getByRole('region', { name: '已歸類筆記' });
  await expect(assigned.getByText('節點：' + secondPath)).toBeVisible();
  await expect(assigned.getByText('自製心智圖測試筆記', { exact: true })).toBeVisible();
  await outlineNode(page, firstPath).click();
  await expect(page.getByText('目前節點：甲節')).toBeVisible();
  await page.getByRole('button', { name: '心智圖', exact: true }).click();
  await expect(mapNode(page, firstPath)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '專注模式', exact: true }).click();
  await expect(page.getByText('專注分支：')).toBeVisible();
  await expect(mapNode(page, firstPath)).toBeVisible();
  await expect(mapNode(page, childPath)).toBeVisible();
  await expect(mapNode(page, secondPath)).toHaveCount(0);
  await expect(canvas(page).locator('.react-flow__edge')).toHaveCount(1);
  await page.getByRole('button', { name: '大綱', exact: true }).click();
  await expect(outlineNode(page, firstPath)).toHaveAttribute('aria-pressed', 'true');
  await expect(outlineNode(page, secondPath)).toHaveCount(0);
  await page.getByLabel('搜尋科判').fill('乙節');
  await expect(outlineNode(page, secondPath)).toBeVisible();
  await page.getByRole('button', { name: '心智圖', exact: true }).click();
  await expect(mapNode(page, secondPath)).toBeVisible();
  await mapNode(page, secondPath).click({ timeout: 10000 });
  await expect(page.getByText('目前節點：乙節')).toBeVisible();
  await expect(page.getByLabel('搜尋科判')).toHaveValue('');
  await page.getByRole('button', { name: '專注模式', exact: true }).click();
  await expect(mapNode(page, firstPath)).toBeVisible();
  await expect(mapNode(page, secondPath)).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(outlineNode(page, secondPath)).toHaveAttribute('aria-pressed', 'true');
  await expect(assigned.getByText('節點：' + secondPath)).toBeVisible();
  await expect(assigned.getByText('自製心智圖測試筆記', { exact: true })).toBeVisible();
});

test('心智圖縮放、畫布平移與定位可操作，直向無水平溢出', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await prepareTree(page);
  await page.getByRole('button', { name: '心智圖', exact: true }).click();
  await expect(mapNode(page, firstPath)).toBeVisible();
  await page.getByRole('button', { name: '置中全圖' }).click();
  await expect.poll(() => zoom(page)).toBeLessThan(100);
  const startZoom = await zoom(page);
  await page.getByRole('button', { name: '放大心智圖' }).click();
  await expect.poll(() => zoom(page)).toBeGreaterThan(startZoom);
  const enlarged = await zoom(page);
  await page.getByRole('button', { name: '縮小心智圖' }).click();
  await expect.poll(() => zoom(page)).toBeLessThan(enlarged);
  await page.getByRole('button', { name: '置中全圖' }).click();
  await expect.poll(() => zoom(page)).toBe(startZoom);
  const pane = canvas(page).locator('.react-flow__pane');
  await pane.scrollIntoViewIfNeeded();
  const box = await pane.boundingBox();
  if (!box) throw new Error('心智圖畫布無法定位');
  // Bottom-left empty canvas, away from the fixed-height tree nodes.
  const initial = await transform(page);
  await page.mouse.move(box.x + 18, box.y + box.height - 25);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + box.height - 75, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => transform(page)).not.toBe(initial);
  const moved = await transform(page);
  await page.getByRole('button', { name: '定位目前節點' }).click();
  await expect.poll(() => transform(page)).not.toBe(moved);
  await expect(mapNode(page, rootPath)).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('科判選取交易失敗不切換速記附掛目標，重試後才更新', async ({ page }) => {
  await prepareLesson(page);
  await outlineNode(page, firstPath).click();
  await expect(page.getByText('目前節點：甲節')).toBeVisible();
  await page.getByRole('button', { name: '心智圖', exact: true }).click();
  await page.getByRole('button', { name: '置中全圖' }).click();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'lessons') {
        IDBObjectStore.prototype.put = original;
        throw new DOMException('fixture quota error', 'QuotaExceededError');
      }
      return original.call(this, value, key);
    };
  });
  await mapNode(page, secondPath).click();
  await expect(page.getByRole('alert')).toContainText('儲存空間不足');
  await expect(mapNode(page, firstPath)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('目前記錄位置：' + firstPath)).toBeVisible();
  await mapNode(page, secondPath).click();
  await expect(page.getByText('目前記錄位置：' + secondPath)).toBeVisible();
  await expect(mapNode(page, secondPath)).toHaveAttribute('aria-pressed', 'true');
});

test('觸控模擬雙指捏合與畫布平移，保持節點選取', async ({ page, context, browserName }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  const cdp = browserName === 'chromium' ? await context.newCDPSession(page) : undefined;
  if (cdp) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  await prepareTree(page);
  await page.getByRole('button', { name: '心智圖', exact: true }).click();
  await expect(mapNode(page, rootPath)).toBeVisible();
  await page.getByRole('button', { name: '置中全圖' }).click();
  await expect.poll(() => zoom(page)).toBeLessThan(100);
  const pane = canvas(page).locator('.react-flow__pane');
  await pane.scrollIntoViewIfNeeded();
  const box = await pane.boundingBox();
  if (!box) throw new Error('缺少心智圖畫布');
  const x = box.x + 35;
  const y = box.y + box.height - 45;
  type Point = { id: number; x: number; y: number };
  async function gesture(start: Point[], move: Point[]) {
    if (cdp) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: start });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: move });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      return;
    }
    // WebKit's Playwright touch API only supplies tap; dispatch TouchEvents on the actual canvas.
    await pane.evaluate((element, points) => {
      const touches = (values: Point[]) => values.map((point) => ({
        identifier: point.id, target: element, clientX: point.x, clientY: point.y,
        pageX: point.x + window.scrollX, pageY: point.y + window.scrollY,
      }));
      const startTouches = touches(points.start);
      const moveTouches = touches(points.move);
      const dispatch = (type: string, active: ReturnType<typeof touches>, changed: ReturnType<typeof touches>) => {
        const event = new Event(type, { bubbles: true, cancelable: true });
        Object.defineProperties(event, {
          touches: { value: active }, targetTouches: { value: active }, changedTouches: { value: changed },
        });
        element.dispatchEvent(event);
      };
      dispatch('touchstart', startTouches, startTouches);
      dispatch('touchmove', moveTouches, moveTouches);
      dispatch('touchend', [], moveTouches);
    }, { start, move });
  }
  const initialZoom = await zoom(page);
  await gesture([{ id: 1, x, y }, { id: 2, x: x + 50, y }],
    [{ id: 1, x: x - 15, y }, { id: 2, x: x + 75, y }]);
  await expect.poll(() => zoom(page)).toBeGreaterThan(initialZoom);
  const initialTransform = await transform(page);
  await gesture([{ id: 1, x, y }], [{ id: 1, x: x + 65, y: y - 40 }]);
  await expect.poll(() => transform(page)).not.toBe(initialTransform);
  await expect(mapNode(page, rootPath)).toHaveAttribute('aria-pressed', 'true');
  await cdp?.detach();
});
