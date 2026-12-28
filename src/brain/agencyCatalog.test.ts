import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENCY_AGENT_COUNT, AGENCY_DIVISIONS, AGENCY_SOURCE_COUNTS, searchAgencySpecialists } from './agencyCatalog';

test('agency catalogue exposes its full profile count and divisions', () => {
  assert.equal(AGENCY_AGENT_COUNT, AGENCY_SOURCE_COUNTS.agencyAgents + AGENCY_SOURCE_COUNTS.skillsClaudeCode);
  assert.equal(AGENCY_SOURCE_COUNTS.skillsClaudeCode, 422);
  assert.equal(AGENCY_AGENT_COUNT > 700, true);
  assert.equal(AGENCY_DIVISIONS.length > 5, true);
});

test('search is case-insensitive and returns bounded non-overlapping pages', () => {
  const first = searchAgencySpecialists({ page: 1, pageSize: 5 });
  const second = searchAgencySpecialists({ page: 2, pageSize: 5 });
  assert.equal(searchAgencySpecialists({ search: 'frontend' }).total, searchAgencySpecialists({ search: 'FRONTEND' }).total);
  assert.equal(first.total > 5, true);
  assert.equal(first.agents.length, 5);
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


test('combined directory can filter each source independently', () => {
  const agency = searchAgencySpecialists({ source: 'agency-agents', pageSize: 100 });
  const skills = searchAgencySpecialists({ source: 'skills-claude-code', pageSize: 100 });
  assert.equal(agency.total, AGENCY_SOURCE_COUNTS.agencyAgents);
  assert.equal(skills.total, 422);
  assert.equal(skills.agents.every((agent) => agent.id.startsWith('skills:')), true);
  assert.equal(agency.agents.every((agent) => agent.id.startsWith('agency:')), true);
});
