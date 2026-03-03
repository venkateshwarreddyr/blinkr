import { ConsistentHashRing } from '../../src/cache/consistent-hash';

describe('ConsistentHashRing', () => {
  let ring: ConsistentHashRing;

  beforeEach(() => {
    ring = new ConsistentHashRing(50);
  });

  it('returns null for empty ring', () => {
    expect(ring.getNode('any-key')).toBeNull();
  });

  it('returns the single node for any key when ring has one node', () => {
    ring.addNode('node1:6379');
    expect(ring.getNode('key1')).toBe('node1:6379');
    expect(ring.getNode('key2')).toBe('node1:6379');
  });

  it('is deterministic — same key always maps to same node', () => {
    ring.addNode('node1:6379');
    ring.addNode('node2:6379');
    const node = ring.getNode('abc1234');
    expect(ring.getNode('abc1234')).toBe(node);
    expect(ring.getNode('abc1234')).toBe(node);
  });

  it('distributes keys across multiple nodes', () => {
    ring.addNode('node1:6379');
    ring.addNode('node2:6379');
    ring.addNode('node3:6379');

    const nodeAssignments = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const node = ring.getNode(`key-${i}`);
      if (node) nodeAssignments.add(node);
    }
    expect(nodeAssignments.size).toBe(3);
  });

  it('remaps minimal keys when a node is removed', () => {
    ring.addNode('node1:6379');
    ring.addNode('node2:6379');
    ring.addNode('node3:6379');

    const keys = Array.from({ length: 1000 }, (_, i) => `key-${i}`);
    const before = new Map(keys.map((k) => [k, ring.getNode(k)]));

    ring.removeNode('node3:6379');

    let remapped = 0;
    for (const key of keys) {
      if (ring.getNode(key) !== before.get(key)) remapped++;
    }

    // Should remap ~1/3 of keys
    expect(remapped).toBeGreaterThan(200);
    expect(remapped).toBeLessThan(500);
  });

  it('addNode is idempotent', () => {
    ring.addNode('node1:6379');
    ring.addNode('node1:6379');
    expect(ring.getNodes()).toHaveLength(1);
  });

  it('removeNode on non-existent node is safe', () => {
    ring.removeNode('non-existent:6379');
    expect(ring.getNodes()).toHaveLength(0);
  });

  it('reports registered nodes', () => {
    ring.addNode('node1:6379');
    ring.addNode('node2:6379');
    expect(ring.getNodes()).toEqual(expect.arrayContaining(['node1:6379', 'node2:6379']));
    expect(ring.getNodes()).toHaveLength(2);
  });
});
