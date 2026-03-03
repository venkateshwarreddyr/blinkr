import { LruCache } from '../../src/cache/lru-cache';

describe('LruCache', () => {
  let cache: LruCache<string>;

  beforeEach(() => {
    cache = new LruCache<string>(3, 60000); // max 3 items, 60s TTL
  });

  it('stores and retrieves values', () => {
    cache.set('a', 'value-a');
    expect(cache.get('a')).toBe('value-a');
  });

  it('returns undefined for missing keys', () => {
    expect(cache.get('missing')).toBeUndefined();
  });

  it('evicts oldest entry when at capacity', () => {
    cache.set('a', '1');
    cache.set('b', '2');
    cache.set('c', '3');
    cache.set('d', '4'); // Should evict 'a'

    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe('2');
    expect(cache.get('d')).toBe('4');
    expect(cache.size).toBe(3);
  });

  it('promotes accessed items (LRU behavior)', () => {
    cache.set('a', '1');
    cache.set('b', '2');
    cache.set('c', '3');

    cache.get('a'); // Promote 'a' to most recent

    cache.set('d', '4'); // Should evict 'b' (now oldest)

    expect(cache.get('a')).toBe('1');
    expect(cache.get('b')).toBeUndefined();
  });

  it('evicts expired entries on get', () => {
    const shortTtlCache = new LruCache<string>(10, 1); // 1ms TTL
    shortTtlCache.set('a', 'value');

    // Wait for expiry
    const start = Date.now();
    while (Date.now() - start < 5) {
      // busy wait 5ms
    }

    expect(shortTtlCache.get('a')).toBeUndefined();
  });

  it('updates existing keys in place', () => {
    cache.set('a', 'old');
    cache.set('a', 'new');
    expect(cache.get('a')).toBe('new');
    expect(cache.size).toBe(1);
  });

  it('deletes entries', () => {
    cache.set('a', 'value');
    cache.delete('a');
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('clears all entries', () => {
    cache.set('a', '1');
    cache.set('b', '2');
    cache.clear();
    expect(cache.size).toBe(0);
  });
});
