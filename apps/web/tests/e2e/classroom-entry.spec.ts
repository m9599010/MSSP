import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 90_000 });

async function classroom(page: Page, onRoot = false) {
  await page.goto('/');
  await page.getByRole('button', { name: '＋ 新增課程' }).click();
  await page.getByLabel('課程名稱').fill('自製速記測試課程');
  await page.getByRole('button', { name: '儲存課程' }).click();
  await page.getByRole('button', { name: '＋ 新增課次' }).click();
  await page.getByLabel('課次名稱').fill('自製速記課次');
  await page.getByLabel('課次日期').fill('2026-12-23');
  if (onRoot) await page.getByRole('combobox', { name: '目前節點' }).selectOption({ label: '課程根節點：自製速記測試課程' });
  await page.getByRole('button', { name: '儲存課次' }).click();
  await expect(page.getByRole('heading', { name: '自製速記課次' })).toBeVisible();
}

test('簡記解析、詳細模式欄位及草稿重載保留，近期及可編輯常用典籍持久化', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await classroom(page, true);
  await page.getByRole('button', { name: '＋ 引文', exact: true }).click();
  await expect(page.getByLabel('筆記文字')).toBeFocused();
  const input = '@自製典籍｜前文示例｜後文示例';
  await page.getByLabel('筆記文字').fill(input);
  await expect(page.getByRole('heading', { name: '原始簡記解析預覽' })).toBeVisible();
  await page.getByRole('button', { name: '詳細模式' }).click();
  await expect(page.getByLabel('典籍名（選填）')).toHaveValue('自製典籍');
  await expect(page.getByLabel('前文（選填）')).toHaveValue('前文示例');
  await expect(page.getByLabel('後文（選填）')).toHaveValue('後文示例');
  await page.getByLabel('任意片段／重點').fill('自製詳細重點');
  await page.getByLabel('關鍵字（用頓號或逗號分隔）').fill('示例、測試');
  await page.getByRole('button', { name: '簡記模式' }).click();
  await expect(page.getByLabel('筆記文字')).toHaveValue(input);
  await page.getByRole('button', { name: '詳細模式' }).click();
  await expect(page.getByLabel('任意片段／重點')).toHaveValue('自製詳細重點');
  await expect(page.getByText('草稿已儲存', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '繼續編輯草稿' }).click();
  await expect(page.getByRole('button', { name: '詳細模式' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('前文（選填）')).toHaveValue('前文示例');
  await expect(page.getByLabel('後文（選填）')).toHaveValue('後文示例');
  await expect(page.getByLabel('任意片段／重點')).toHaveValue('自製詳細重點');
  await expect(page.getByLabel('關鍵字（用頓號或逗號分隔）')).toHaveValue('示例、測試');
  await page.getByRole('button', { name: '儲存筆記' }).click();
  await expect(page.getByText('筆記已儲存', { exact: true })).toBeVisible();
  const assigned = page.getByRole('region', { name: '已歸類筆記' });
  await expect(assigned.getByText('節點：自製速記測試課程')).toBeVisible();
  await expect(assigned.getByText('待查原文', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '＋ 引文', exact: true }).click();
  await expect(page.getByLabel('典籍名（選填）')).toHaveValue('');
  await page.getByRole('button', { name: '近期 自製典籍', exact: true }).click();
  await expect(page.getByLabel('典籍名（選填）')).toHaveValue('自製典籍');
  await page.getByText('典籍捷徑設定', { exact: true }).click();
  await page.getByLabel('新增常用典籍').fill('自製常用典籍');
  await page.getByRole('button', { name: '加入常用', exact: true }).click();
  await expect(page.getByRole('button', { name: '常用 自製常用典籍', exact: true })).toBeVisible();
  await page.getByLabel('下一筆引文沿用近期典籍').click();
  await expect(page.getByLabel('下一筆引文沿用近期典籍')).toBeChecked();
  await page.getByRole('button', { name: '常用 自製常用典籍', exact: true }).click();
  await page.getByLabel('筆記文字').fill('自製第二筆');
  await page.getByRole('button', { name: '儲存筆記' }).click();
  await expect(assigned.getByText('自製第二筆', { exact: false })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '＋ 引文', exact: true }).click();
  await expect(page.getByLabel('典籍名（選填）')).toHaveValue('自製常用典籍');
  await expect(page.getByRole('button', { name: '常用 自製常用典籍', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('各類型快速記錄、筆記修訂及原始版本、軟刪及還原可由介面操作', async ({ page }) => {
  await classroom(page);
  for (const [button, text] of [
    ['＋ 開示', '自製開示'], ['＋ 疑問', '自製疑問'], ['＋ 心得', '自製心得'], ['＋ 一般筆記', '自製一般筆記'],
  ] as const) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await expect(page.getByLabel('典籍名（選填）')).toHaveCount(0);
    await page.getByLabel('筆記文字').fill(text);
    await page.getByRole('button', { name: '儲存筆記' }).click();
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  }
  const inbox = page.getByRole('region', { name: '未歸類筆記' });
  const original = inbox.locator('article').filter({ has: page.getByText('自製開示', { exact: true }) });
  await original.getByRole('button', { name: '編輯筆記' }).click();
  await expect(page.getByLabel('筆記文字')).toHaveValue('自製開示');
  await page.getByLabel('筆記文字').fill('修訂自製開示');
  await expect(page.getByText('草稿已儲存', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '繼續編輯草稿' }).click();
  await expect(page.getByLabel('筆記文字')).toHaveValue('修訂自製開示');
  await page.getByRole('button', { name: '儲存筆記' }).click();
  const edited = inbox.locator('article').filter({ has: page.getByText('修訂自製開示', { exact: true }) });
  await edited.getByRole('button', { name: '查看版本' }).click();
  const history = edited.getByRole('region', { name: '筆記版本' });
  await expect(history.getByText('初始原始紀錄')).toBeVisible();
  await expect(history.getByText('自製開示', { exact: true })).toBeVisible();
  await expect(history.getByText('修訂自製開示', { exact: true })).toBeVisible();
  await edited.getByRole('button', { name: '收起版本' }).click();
  page.once('dialog', (dialog) => void dialog.accept());
  await edited.getByRole('button', { name: '移除筆記' }).click();
  await expect(page.getByText('筆記垃圾桶（1）', { exact: true })).toBeVisible();
  await page.getByText('筆記垃圾桶（1）', { exact: true }).click();
  await page.getByRole('button', { name: '還原筆記' }).click();
  await expect(inbox.getByText('修訂自製開示', { exact: true })).toBeVisible();
  await edited.getByRole('button', { name: '查看版本' }).click();
  await expect(history.getByText('初始原始紀錄')).toBeVisible();
  await expect(history.getByText('版本 4 · 還原')).toBeVisible();
});

test('草稿保存錯誤提供完整原文複製 fallback，重試後可正式保存', async ({ page }) => {
  await classroom(page);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value: unknown, key?: IDBValidKey) {
      if (this.name === 'drafts') {
        IDBObjectStore.prototype.put = original;
        throw new DOMException('fixture quota error', 'QuotaExceededError');
      }
      return original.call(this, value, key);
    };
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: () => Promise.reject(new Error('fixture clipboard denied')),
    } });
  });
  await page.getByRole('button', { name: '＋ 引文', exact: true }).click();
  const input = '@自製來源｜自製前文｜自製後文';
  await page.getByLabel('筆記文字').fill(input);
  await expect(page.getByRole('alert')).toContainText('儲存空間不足');
  await page.getByRole('button', { name: '複製尚未保存文字' }).click();
  await expect(page.getByLabel('待複製原文')).toHaveValue(/@自製來源｜自製前文｜自製後文/);
  await expect(page.getByLabel('筆記文字')).toHaveValue(input);
  await page.getByRole('button', { name: '重試保存草稿' }).click();
  await expect(page.getByText('草稿已儲存', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '儲存筆記' }).click();
  await expect(page.getByText('筆記已儲存', { exact: true })).toBeVisible();
});
