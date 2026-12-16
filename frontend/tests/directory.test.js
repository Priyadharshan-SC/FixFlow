import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { listDevelopersApi } from '../src/api/users.api.js';
import { useDeveloperDirectory } from '../src/hooks/useDeveloperDirectory.js';

vi.mock('../src/api/users.api.js', () => ({ listDevelopersApi: vi.fn() }));

it('skips restricted lookups, retries failures and includes later pages without duplicates', async () => {
  listDevelopersApi.mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ developers: [{ id: 'a' }], pagination: { hasNextPage: true } })
    .mockResolvedValueOnce({ developers: [{ id: 'a' }, { id: 'b' }], pagination: { hasNextPage: false } });
  const { result, rerender } = renderHook(enabled => useDeveloperDirectory(enabled), { initialProps: false });
  expect(listDevelopersApi).not.toHaveBeenCalled();
  rerender(true);
  await waitFor(() => expect(result.current.state).toBe('error'));
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.state).toBe('ready'));
  expect(listDevelopersApi).toHaveBeenLastCalledWith({ page: 2, limit: 100 }, expect.anything());
  expect(result.current.developers).toEqual([{ id: 'a' }, { id: 'b' }]);
});
