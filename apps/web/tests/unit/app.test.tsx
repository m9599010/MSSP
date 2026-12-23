import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from '../../src/app/App';
import { createNotebook } from '../../src/app/create-notebook';

function renderRoute(path: string) {
  return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><App notebook={createNotebook('DharmaNote-SSR-test')} /></MemoryRouter>);
}

describe('初始導覽', () => {
  it('顯示課程與真實資料讀取狀態', () => {
    expect(renderRoute('/')).toContain('正在開啟本機資料庫');
  });

  it('使用說明在檢查完成前顯示準備狀態', () => {
    expect(renderRoute('/guide')).toContain('正在檢查離線資源與本機儲存');
  });

  it('未知路由可返回課程', () => {
    expect(renderRoute('/unknown')).toContain('找不到頁面');
  });
});
