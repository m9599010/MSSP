import { useEffect, useState } from 'react';
import type { Notebook } from '../application/notebook';

export type OfflineCheck = { status: 'checking' | 'ready' | 'failed'; message: string; update: boolean };

function checkShell(worker: ServiceWorker): Promise<boolean> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => { channel.port1.close(); resolve(false); }, 5000);
    channel.port1.onmessage = (event: MessageEvent<{ ready?: boolean }>) => {
      window.clearTimeout(timer);
      channel.port1.close();
      resolve(event.data.ready === true);
    };
    worker.postMessage('CHECK_SHELL', [channel.port2]);
  });
}

export function useOfflineCheck(notebook: Notebook, attempt: number): OfflineCheck {
  const [check, setCheck] = useState<OfflineCheck>({ status: 'checking', message: '正在檢查離線資源與本機儲存', update: false });
  useEffect(() => {
    let cancelled = false;
    let registration: ServiceWorkerRegistration | undefined;
    let observed: ServiceWorker | null = null;
    const result = (status: OfflineCheck['status'], message: string) => {
      if (!cancelled) setCheck({ status, message, update: Boolean(registration?.waiting && navigator.serviceWorker.controller) });
    };
    const verify = async () => {
      try {
        const controller = navigator.serviceWorker.controller;
        if (!controller) {
          result('checking', '正在準備離線資源，請保持連網');
          return;
        }
        const [complete] = await Promise.all([checkShell(controller), notebook.checkStorage()]);
        result(complete ? 'ready' : 'failed', complete ? '離線就緒' : '離線資源不完整，請連網重新檢查');
      } catch {
        result('failed', '本機儲存檢查失敗，請重新檢查');
      }
    };
    const observe = () => {
      observed?.removeEventListener('statechange', verify);
      observed = registration?.installing ?? null;
      observed?.addEventListener('statechange', verify);
      void verify();
    };
    if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !window.isSecureContext) {
      result('failed', '離線安裝需要正式 HTTPS 網址');
      return;
    }
    navigator.serviceWorker.addEventListener('controllerchange', verify);
    void navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), { updateViaCache: 'none' }).then((value) => {
      if (cancelled) return;
      registration = value;
      registration.addEventListener('updatefound', observe);
      observe();
    }).catch(() => result('failed', '無法安裝離線資源，請連網重試'));
    return () => {
      cancelled = true;
      registration?.removeEventListener('updatefound', observe);
      observed?.removeEventListener('statechange', verify);
      navigator.serviceWorker.removeEventListener('controllerchange', verify);
    };
  }, [notebook, attempt]);
  return check;
}
