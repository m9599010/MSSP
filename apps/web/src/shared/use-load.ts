import { useCallback, useEffect, useRef, useState } from 'react';
import { DataError } from '../domain/data-errors';

export function errorMessage(error: unknown): string {
  return error instanceof DataError ? error.message : '本機資料操作失敗，請重試。';
}

export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [request, setRequest] = useState(0);
  const generation = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const current = ++generation.current;
    void load().then((result) => {
      if (!cancelled && current === generation.current) {
        setData(result);
        setError('');
      }
    }, (failure: unknown) => {
      if (!cancelled && current === generation.current) setError(errorMessage(failure));
    });
    return () => { cancelled = true; };
  }, [load, request]);

  const reload = useCallback(() => {
    generation.current += 1;
    setRequest((value) => value + 1);
  }, []);
  const applyCommitted = useCallback((update: (current: T | undefined) => T | undefined) => {
    generation.current += 1;
    setData(update);
    setError('');
    setRequest((value) => value + 1);
  }, []);
  return { data, error, reload, applyCommitted };
}
