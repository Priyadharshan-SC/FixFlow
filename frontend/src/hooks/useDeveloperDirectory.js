import { useEffect, useState } from 'react';
import { listDevelopersApi } from '../api/users.api.js';

export function useDeveloperDirectory(enabled) {
  const [developers, setDevelopers] = useState([]);
  const [state, setState] = useState('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      const entries = new Map();
      for (let page = 1; ; page += 1) {
        const result = await listDevelopersApi({ page, limit: 100 }, { signal });
        if (signal.aborted) return;
        for (const developer of result.developers) entries.set(developer.id, developer);
        if (!result.pagination?.hasNextPage) break;
      }
      setDevelopers([...entries.values()]);
      setState('ready');
    }
    load().catch(() => {
      if (!signal.aborted) setState('error');
    });
    return () => controller.abort();
  }, [enabled, attempt]);

  function retry() {
    setState('loading');
    setAttempt(value => value + 1);
  }

  return { developers: enabled ? developers : [], state, retry };
}
