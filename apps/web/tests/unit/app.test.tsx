import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from '../../src/app/App';

function renderRoute(path: string) {
  return renderToStaticMarkup(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
}

describe('初始導覽', () => {
  it('顯示課程與真實初始化狀態', () => {
    expect(renderRoute('/')).toContain('目前尚未提供課堂筆記功能');
  });

  it('使用說明如實標示離線尚未啟用', () => {
    expect(renderRoute('/guide')).toContain('離線功能尚未啟用');
  });

  it('未知路由可返回課程', () => {
    expect(renderRoute('/unknown')).toContain('找不到頁面');
  });
});
