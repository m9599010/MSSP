import { expect, test, type Page } from '@playwright/test';

async function newCourse(page: Page, title: string) {
  await page.goto('/');
  await expect(page.getByText('尚無課程。新增課程即可開始建立課次。')).toBeVisible();
  await page.getByRole('button', { name: '＋ 新增課程' }).click();
  await page.getByLabel('課程名稱').fill(title);
  await page.getByLabel('課程說明（選填）').fill('自製測試資料');
  await page.getByRole('button', { name: '儲存課程' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

async function newLesson(page: Page, title: string) {
  await page.getByRole('button', { name: '＋ 新增課次' }).click();
  await page.getByLabel('課次名稱').fill(title);
  await page.getByLabel('課次日期').fill('2026-12-23');
  await page.getByRole('button', { name: '儲存課次' }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

test('課程新增、編輯、封存、垃圾桶與恢復均由正式畫面操作且重載可讀', async ({ page }) => {
  await newCourse(page, '自製測試課程');
  await page.getByRole('button', { name: '編輯課程' }).click();
  await page.getByLabel('課程名稱').fill('修訂測試課程');
  await page.getByRole('button', { name: '儲存課程' }).click();
  await expect(page.getByRole('heading', { name: '修訂測試課程' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: '修訂測試課程' })).toBeVisible();
  page.once('dialog', (dialog) => {
    expect(dialog.message()).toContain('0 筆筆記');
    void dialog.accept();
  });
  await page.getByRole('button', { name: '封存課程', exact: true }).click();
  await expect(page.getByRole('button', { name: '取消封存' })).toBeVisible();
  await page.getByRole('link', { name: '課程', exact: true }).first().click();
  await page.getByRole('button', { name: '已封存 (1)' }).click();
  await page.getByRole('link', { name: '開啟課程 修訂測試課程' }).click();
  await page.getByRole('button', { name: '取消封存' }).click();
  await expect(page.getByRole('button', { name: '＋ 新增課次' })).toBeVisible();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: '移至垃圾桶' }).click();
  await expect(page.getByRole('button', { name: '還原課程' })).toBeVisible();
  await page.getByRole('link', { name: '課程', exact: true }).first().click();
  await page.getByRole('button', { name: '垃圾桶 (1)' }).click();
  await page.getByRole('link', { name: '開啟課程 修訂測試課程' }).click();
  await page.getByRole('button', { name: '還原課程' }).click();
  await expect(page.getByRole('button', { name: '＋ 新增課次' })).toBeVisible();
});

test('未建立科判可立即速記，草稿重載復原、正式筆記和課次編輯持久化', async ({ page }) => {
  await newCourse(page, '自製課程');
  await newLesson(page, '第一課');
  await expect(page.getByText('目前節點：未歸類')).toBeVisible();
  await page.getByRole('button', { name: '＋ 新增未歸類筆記' }).click();
  await page.getByLabel('筆記文字').fill('自製引文測試線索');
  await expect(page.getByText('草稿已儲存', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '繼續編輯草稿' }).click();
  await expect(page.getByLabel('筆記文字')).toHaveValue('自製引文測試線索');
  await page.getByRole('button', { name: '儲存筆記' }).click();
  await expect(page.getByText('筆記已儲存', { exact: true })).toBeVisible();
  await expect(page.getByText('1 筆筆記 · 0 份草稿')).toBeVisible();
  await expect(page.getByText('待查原文', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '編輯課次' }).click();
  await page.getByLabel('課次名稱').fill('補登第一課');
  await page.getByLabel('課次日期').fill('2026-11-01');
  await page.getByLabel('目前節點').selectOption({ label: '課程根節點：自製課程' });
  await page.getByRole('button', { name: '儲存課次' }).click();
  await expect(page.getByRole('heading', { name: '補登第一課' })).toBeVisible();
  await expect(page.getByText('目前節點：自製課程')).toBeVisible();
  await page.reload();
  await expect(page.getByText('自製引文測試線索', { exact: true })).toBeVisible();
  await expect(page.getByText('2026-11-01')).toBeVisible();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: '封存課次' }).click();
  await expect(page.getByRole('button', { name: '＋ 新增未歸類筆記' })).toHaveCount(0);
  await expect(page.getByText('自製引文測試線索', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '取消封存' }).click();
  await expect(page.getByRole('button', { name: '＋ 新增未歸類筆記' })).toBeVisible();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: '移至垃圾桶' }).click();
  await expect(page.getByRole('button', { name: '還原課次' })).toBeVisible();
  await page.getByRole('button', { name: '還原課次' }).click();
  await expect(page.getByRole('button', { name: '＋ 新增未歸類筆記' })).toBeVisible();
  await expect(page.getByText('自製引文測試線索', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: '課程', exact: true }).first().click();
  await expect(page.getByRole('link', { name: '繼續最近課次' })).toBeVisible();
  await page.getByRole('link', { name: '繼續最近課次' }).click();
  await expect(page.getByRole('heading', { name: '補登第一課' })).toBeVisible();
});

test('示範課程於課程與課次標記，快速切換頁面前保存未提交草稿', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/');
  await page.getByRole('button', { name: '建立示範課程' }).click();
  await expect(page.getByText('示範資料', { exact: true })).toBeVisible();
  await newLesson(page, '自製課次');
  await expect(page.getByText('示範資料', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '＋ 新增未歸類筆記' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByLabel('筆記文字').fill('導覽前保存的自製草稿');
  await page.getByRole('link', { name: '課程', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: '課程', exact: true })).toBeVisible();
  await page.getByRole('link', { name: '繼續最近課次' }).click();
  await expect(page.getByText('導覽前保存的自製草稿', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '繼續編輯草稿' }).click();
  await expect(page.getByLabel('筆記文字')).toHaveValue('導覽前保存的自製草稿');
  await page.getByRole('button', { name: '保存草稿並返回' }).click();
  await expect(page.getByRole('button', { name: '繼續編輯草稿' })).toBeVisible();
});

test('瀏覽器草稿交易配額錯誤保留輸入並可重新儲存', async ({ page }) => {
  await newCourse(page, '自製錯誤測試課程');
  await newLesson(page, '自製錯誤測試課次');
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'drafts') {
        IDBObjectStore.prototype.put = original;
        throw new DOMException('fixture quota error', 'QuotaExceededError');
      }
      return original.call(this, value, key);
    };
  });
  await page.getByRole('button', { name: '＋ 新增未歸類筆記' }).click();
  await page.getByLabel('筆記文字').fill('自製未儲存文字');
  await expect(page.getByRole('alert')).toContainText('儲存空間不足');
  await expect(page.getByLabel('筆記文字')).toHaveValue('自製未儲存文字');
  await expect(page.getByText('尚未儲存', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '儲存筆記' }).click();
  await expect(page.getByText('筆記已儲存', { exact: true })).toBeVisible();
  await expect(page.getByText('自製未儲存文字', { exact: true })).toBeVisible();
});
