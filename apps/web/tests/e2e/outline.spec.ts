import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 90_000 });

async function newCourse(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: '＋ 新增課程' }).click();
  await page.getByLabel('課程名稱').fill('自製科判測試課程');
  await page.getByRole('button', { name: '儲存課程' }).click();
  await expect(page.getByRole('heading', { name: '自製科判測試課程' })).toBeVisible();
}

async function newNode(page: Page, title: string, parentPath?: string) {
  await page.getByRole('button', { name: '＋ 新增節點' }).click();
  if (parentPath) await page.getByRole('combobox', { name: '父節點', exact: true }).selectOption({ label: parentPath });
  await page.getByLabel('節點名稱').fill(title);
  await page.getByRole('button', { name: '儲存節點' }).click();
  await expect(page.getByText('節點已新增', { exact: true })).toBeVisible();
}

const rootPath = '自製科判測試課程';
const firstPath = rootPath + ' / 第一節';
const secondPath = rootPath + ' / 第二節';

test('科判大綱新增、改名、排序、收合、搜尋與移動皆可操作且持久化', async ({ page, browserName }) => {
  await newCourse(page);
  await newNode(page, '第一節');
  await expect(page.getByRole('button', { name: '選取節點 ' + firstPath })).toBeVisible();
  await newNode(page, '第二節');
  await expect(page.getByRole('button', { name: '選取節點 ' + secondPath })).toBeVisible();
  await page.getByRole('button', { name: '選取節點 ' + firstPath, exact: true }).click();
  await newNode(page, '自製子節點');
  const childPath = firstPath + ' / 自製子節點';
  await expect(page.getByRole('button', { name: '選取節點 ' + childPath })).toBeVisible();
  await page.getByRole('button', { name: '收合 第一節' }).click();
  await expect(page.getByRole('button', { name: '選取節點 ' + childPath })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: '展開 第一節' })).toBeVisible();
  await page.getByLabel('搜尋科判').fill('自製子節點');
  await expect(page.getByRole('button', { name: '選取節點 ' + childPath })).toBeVisible();
  await expect(page.getByRole('button', { name: '選取節點 ' + secondPath })).toHaveCount(0);
  await page.getByRole('button', { name: '選取節點 ' + childPath }).click();
  await expect(page.getByLabel('搜尋科判')).toHaveValue('');
  await page.getByRole('button', { name: '改名', exact: true }).click();
  await page.getByLabel('節點名稱').fill('修訂子節點');
  await page.getByRole('button', { name: '儲存節點' }).click();
  await expect(page.getByRole('button', { name: '選取節點 ' + firstPath + ' / 修訂子節點' })).toBeVisible();
  await page.getByRole('button', { name: '移動節點', exact: true }).click();
  await page.getByLabel('移至父節點').selectOption({ label: secondPath });
  await page.getByRole('button', { name: '儲存節點' }).click();
  await expect(page.getByRole('button', { name: '選取節點 ' + secondPath + ' / 修訂子節點' })).toBeVisible();
  await page.getByRole('button', { name: '選取節點 ' + firstPath, exact: true }).click();
  await page.getByRole('button', { name: '下移', exact: true }).click();
  const list = page.getByRole('list', { name: '科判節點' });
  await expect(list.locator('li').nth(1)).toHaveAttribute('aria-label', secondPath);
  if (browserName === 'chromium') {
    await page.getByRole('button', { name: '拖曳 第一節' }).dragTo(list.locator('li').filter({
      has: page.getByRole('button', { name: '選取節點 ' + secondPath, exact: true }),
    }));
    await expect(list.locator('li').nth(1)).toHaveAttribute('aria-label', firstPath);
  } else {
    await page.getByRole('button', { name: '上移', exact: true }).click();
    await expect(list.locator('li').nth(1)).toHaveAttribute('aria-label', firstPath);
  }
  await page.getByRole('button', { name: '加入書籤', exact: true }).click();
  await expect(page.getByRole('button', { name: '取消書籤' })).toBeVisible();
  await page.reload();
  await expect(list.locator('li').nth(1)).toHaveAttribute('aria-label', firstPath);
  await expect(page.locator('[aria-label="節點書籤"]')).toBeVisible();
});

test('無科判先記錄未歸類筆記，再歸位及移動節點，重載後筆記與目前節點仍在', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await newCourse(page);
  await page.getByRole('button', { name: '＋ 新增課次' }).click();
  await page.getByLabel('課次名稱').fill('自製課次');
  await page.getByLabel('課次日期').fill('2026-12-23');
  await page.getByRole('button', { name: '儲存課次' }).click();
  await expect(page.getByRole('heading', { name: '自製課次' })).toBeVisible();
  await expect(page.getByRole('button', { name: '＋ 新增節點' })).toHaveCount(0);
  await page.getByRole('button', { name: '＋ 新增未歸類筆記' }).click();
  await page.getByLabel('筆記文字').fill('自製原始速記線索');
  await page.getByRole('button', { name: '儲存筆記' }).click();
  await expect(page.getByText('筆記已儲存', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '編輯科判', exact: true }).click();
  await newNode(page, '第一節', rootPath);
  await expect(page.getByRole('button', { name: '選取節點 ' + firstPath, exact: true })).toBeVisible();
  await newNode(page, '第二節', rootPath);
  await expect(page.getByRole('button', { name: '選取節點 ' + secondPath, exact: true })).toBeVisible();
  await page.getByLabel('歸位至節點').selectOption({ label: firstPath });
  await page.getByRole('button', { name: '儲存歸位' }).click();
  await expect(page.getByText('筆記歸位已儲存', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: '未歸類筆記' }).getByText('0 筆筆記 · 0 份草稿')).toBeVisible();
  const assigned = page.getByRole('region', { name: '已歸類筆記' });
  await expect(assigned.getByText('自製原始速記線索', { exact: true })).toBeVisible();
  await expect(assigned.getByText('節點：' + firstPath)).toBeVisible();
  await page.getByRole('button', { name: '選取節點 ' + firstPath, exact: true }).click();
  await expect(page.getByText('目前節點：第一節')).toBeVisible();
  await page.getByRole('button', { name: '移動節點' }).click();
  await page.getByLabel('移至父節點').selectOption({ label: secondPath });
  await page.getByRole('button', { name: '儲存節點' }).click();
  const movedPath = secondPath + ' / 第一節';
  await expect(assigned.getByText('節點：' + movedPath)).toBeVisible();
  await page.reload();
  await expect(page.getByText('目前節點：第一節')).toBeVisible();
  await expect(assigned.getByText('節點：' + movedPath)).toBeVisible();
  await expect(assigned.getByText('自製原始速記線索', { exact: true })).toBeVisible();
  await expect(assigned.getByText('待查原文', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await assigned.getByLabel('歸位至節點').selectOption('');
  await assigned.getByRole('button', { name: '儲存歸位' }).click();
  await expect(page.getByRole('region', { name: '未歸類筆記' }).getByText('自製原始速記線索', { exact: true })).toBeVisible();
});
