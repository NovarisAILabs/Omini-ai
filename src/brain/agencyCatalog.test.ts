import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENCY_AGENT_COUNT, AGENCY_DIVISIONS, searchAgencySpecialists } from './agencyCatalog';

test('agency catalogue exposes its full profile count and divisions', () => {
  assert.equal(AGENCY_AGENT_COUNT > 100, true);
  assert.equal(AGENCY_DIVISIONS.length > 5, true);
});

test('search is case-insensitive and returns bounded non-overlapping pages', () => {
  const first = searchAgencySpecialists({ search: 'frontend', page: 1, pageSize: 5 });
  const second = searchAgencySpecialists({ search: 'FRONTEND', page: 2, pageSize: 5 });
  assert.equal(first.total > 0, true);
  assert.equal(first.agents.length <= 5, true);
  assert.equal(first.page, 1);
  assert.equal(first.agents.some((agent) => second.agents.some((other) => other.id === agent.id)), false);
});

test('division filters and page bounds are applied safely', () => {
  const division = AGENCY_DIVISIONS[0];
  const result = searchAgencySpecialists({ division, page: 999, pageSize: 2 });
  assert.equal(result.agents.every((agent) => agent.division === division), true);
  assert.equal(result.page, result.pages);
  assert.equal(result.agents.length <= 2, true);
});
