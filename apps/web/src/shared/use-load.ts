import { useCallback, useEffect, useState } from 'react';
import { DataError } from '../domain/data-errors';

export function errorMessage(error: unknown): string {
  return error instanceof DataError ? error.message : '本機資料操作失敗，請重試。';
}

export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [request, setRequest] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void load().then((result) => {
      if (!cancelled) {
        setData(result);
        setError('');
      }
    }, (failure: unknown) => {
      if (!cancelled) setError(errorMessage(failure));
    });
    return () => { cancelled = true; };
  }, [load, request]);

  const reload = useCallback(() => setRequest((value) => value + 1), []);
  return { data, error, reload };
}
