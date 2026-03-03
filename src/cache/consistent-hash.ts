import { createHash } from 'crypto';

export class ConsistentHashRing {
  private readonly ring: Array<{ hash: number; node: string }> = [];
  private readonly nodes = new Set<string>();

  constructor(private readonly replicas: number = 150) {}

  addNode(node: string): void {
    if (this.nodes.has(node)) return;
    this.nodes.add(node);
    for (let i = 0; i < this.replicas; i++) {
      const hash = this.hashKey(`${node}:${i}`);
      this.ring.push({ hash, node });
    }
    this.ring.sort((a, b) => a.hash - b.hash);
  }

  removeNode(node: string): void {
    if (!this.nodes.has(node)) return;
    this.nodes.delete(node);
    for (let i = this.ring.length - 1; i >= 0; i--) {
      if (this.ring[i].node === node) {
        this.ring.splice(i, 1);
      }
    }
  }

  getNode(key: string): string | null {
    if (this.ring.length === 0) return null;
    const hash = this.hashKey(key);

    let lo = 0;
    let hi = this.ring.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.ring[mid].hash < hash) lo = mid + 1;
      else hi = mid;
    }

    const index = lo < this.ring.length ? lo : 0;
    return this.ring[index].node;
  }

  getNodes(): string[] {
    return Array.from(this.nodes);
  }

  private hashKey(key: string): number {
    const hash = createHash('md5').update(key).digest();
    return hash.readUInt32BE(0);
  }
}
