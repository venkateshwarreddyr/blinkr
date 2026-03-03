import { Base62Service } from '../../src/shortener/base62.service';

describe('Base62Service', () => {
  let service: Base62Service;

  beforeEach(() => {
    service = new Base62Service();
  });

  describe('encode', () => {
    it('encodes 0 to minimum-length string', () => {
      expect(service.encode(0n, 7)).toBe('0000000');
    });

    it('encodes 1 to "0000001"', () => {
      expect(service.encode(1n, 7)).toBe('0000001');
    });

    it('encodes 62 to "0000010" (base62 carry)', () => {
      expect(service.encode(62n, 7)).toBe('0000010');
    });

    it('encodes large numbers without precision loss', () => {
      const maxId = 62n ** 7n - 1n;
      const encoded = service.encode(maxId, 7);
      expect(encoded).toHaveLength(7);
      expect(service.decode(encoded)).toBe(maxId);
    });

    it('is reversible (encode then decode)', () => {
      const ids = [0n, 1n, 61n, 62n, 3843n, 238327n, 3521614606207n];
      for (const id of ids) {
        expect(service.decode(service.encode(id, 7))).toBe(id);
      }
    });

    it('throws for negative input', () => {
      expect(() => service.encode(-1n, 7)).toThrow('non-negative');
    });

    it('pads short codes to minimum length', () => {
      expect(service.encode(1n, 10)).toHaveLength(10);
      expect(service.encode(1n, 10)).toBe('0000000001');
    });
  });

  describe('decode', () => {
    it('decodes "0000001" to 1', () => {
      expect(service.decode('0000001')).toBe(1n);
    });

    it('decodes "0000010" to 62', () => {
      expect(service.decode('0000010')).toBe(62n);
    });

    it('throws on invalid characters', () => {
      expect(() => service.decode('abc!@#d')).toThrow('Invalid Base62 character');
    });
  });

  describe('isValid', () => {
    it('accepts valid Base62 codes', () => {
      expect(service.isValid('abc1234', 7)).toBe(true);
      expect(service.isValid('ZZZZZZZ', 7)).toBe(true);
      expect(service.isValid('0000000', 7)).toBe(true);
    });

    it('rejects wrong length', () => {
      expect(service.isValid('abc', 7)).toBe(false);
      expect(service.isValid('abcdefgh', 7)).toBe(false);
    });

    it('rejects non-alphanumeric characters', () => {
      expect(service.isValid('abc!@#d', 7)).toBe(false);
      expect(service.isValid('abc-def', 7)).toBe(false);
    });
  });
});
