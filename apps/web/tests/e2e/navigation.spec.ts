import { expect, test } from '@playwright/test';

test('正式建置可啟動，且路由僅使用本機資源', async ({ page, baseURL }) => {
  if (!baseURL) throw new Error('測試環境缺少 baseURL');
  const origin = new URL(baseURL).origin;
  const external: string[] = [];
  await page.route('**/*', async (route) => {
    if (new URL(route.request().url()).origin !== origin) {
      external.push(route.request().url());
      await route.abort();
      return;
    }
    await route.continue();
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: '課程', exact: true })).toBeVisible();
  await page.getByRole('link', { name: '使用說明' }).click();
  await expect(page.getByRole('heading', { name: '使用說明' })).toBeVisible();
  await expect(page.getByRole('button', { name: '重新檢查離線資源' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: '使用說明' })).toBeVisible();
  expect(external).toEqual([]);
});

test('窄版導覽可操作且沒有整頁水平溢出', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('link', { name: '使用說明' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
