import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QueryClient } from '@tanstack/react-query';

test('shared dashboard queries deduplicate and survive repeated tab returns', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 300_000 } } });
  let requests = 0;
  const options = { queryKey: ['assembly', 'member-a', ''], queryFn: async () => { requests++; await new Promise((resolve) => setTimeout(resolve, 10)); return [{ id: 1 }]; } };
  await Promise.all(Array.from({ length: 100 }, () => client.fetchQuery(options)));
  for (let i = 0; i < 50; i++) await client.fetchQuery(options);
  assert.equal(requests, 1);
  client.clear();
  await client.fetchQuery({ ...options, queryKey: ['assembly', 'member-b', ''] });
  assert.equal(requests, 2);
  assert.equal(client.getQueryData(['assembly', 'member-a', '']), undefined);
  client.clear();
});
