import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AgentMemoryStore } from './agentMemoryStore';

test('persists and retrieves role memory across store instances', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'omini-agent-memory-'));
  const file = path.join(dir, 'memory.json');
  try {
    const first = new AgentMemoryStore(file);
    await first.append({ role: 'UX Designer', projectType: 'dashboard', appName: 'Northstar', decisions: ['Use a responsive navigation rail.'], lessons: ['Keep filters keyboard accessible.'], updatedAt: new Date().toISOString() });
    const restarted = new AgentMemoryStore(file);
    const entries = await restarted.read('UX Designer', 'dashboard');
    assert.equal(entries.length, 1);
    assert.equal(entries[0].decisions[0], 'Use a responsive navigation rail.');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('bounds entries and replaces matching project-role memory', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'omini-agent-memory-'));
  try {
    const store = new AgentMemoryStore(path.join(dir, 'memory.json'), 2);
    for (let i = 0; i < 4; i++) await store.append({ role: 'Builder', projectType: 'web', appName: 'App ' + i, decisions: ['Decision ' + i], lessons: [], updatedAt: new Date().toISOString() });
    assert.equal((await store.read('Builder', 'web')).length, 2);
    await store.append({ role: 'Builder', projectType: 'web', appName: 'App 3', decisions: ['Updated decision'], lessons: [], updatedAt: new Date().toISOString() });
    const entries = await store.read('Builder', 'web');
    assert.equal(entries[entries.length - 1]?.decisions[0], 'Updated decision');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('serializes concurrent specialist memory writes without losing entries', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'omini-agent-memory-'));
  try {
    const store = new AgentMemoryStore(path.join(dir, 'memory.json'), 10);
    await Promise.all(Array.from({ length: 8 }, (_, index) => store.append({
      role: 'Specialist ' + index, projectType: 'web', appName: 'Shared app',
      decisions: ['Decision ' + index], lessons: [], updatedAt: new Date().toISOString(),
    })));
    const all = await Promise.all(Array.from({ length: 8 }, (_, index) => store.read('Specialist ' + index, 'web')));
    assert.equal(all.flat().length, 8);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a failed disk write does not permanently poison the memory write queue', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'omini-agent-memory-'));
  const file = path.join(dir, 'memory.json');
  try {
    const store = new AgentMemoryStore(file);
    await (await import('node:fs/promises')).mkdir(file);
    await assert.rejects(() => store.append({
      role: 'Builder', projectType: 'web', appName: 'Broken write',
      decisions: ['First attempt'], lessons: [], updatedAt: new Date().toISOString(),
    }));
    await rm(file, { recursive: true, force: true });
    await store.append({
      role: 'Builder', projectType: 'web', appName: 'Recovered write',
      decisions: ['Second attempt'], lessons: [], updatedAt: new Date().toISOString(),
    });
    const entries = await store.read('Builder', 'web');
    assert.equal(entries.length, 1);
    assert.equal(entries[0].appName, 'Recovered write');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
