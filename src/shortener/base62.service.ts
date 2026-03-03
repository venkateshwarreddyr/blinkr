import { Injectable } from '@nestjs/common';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const BASE = BigInt(ALPHABET.length);

@Injectable()
export class Base62Service {
  encode(id: bigint, minLength: number = 7): string {
    if (id < 0n) throw new Error('ID must be non-negative');
    if (id === 0n) return ALPHABET[0].padStart(minLength, ALPHABET[0]);

    const chars: string[] = [];
    let n = id;
    while (n > 0n) {
      chars.unshift(ALPHABET[Number(n % BASE)]);
      n = n / BASE;
    }
    return chars.join('').padStart(minLength, ALPHABET[0]);
  }

  decode(code: string): bigint {
    let result = 0n;
    for (const char of code) {
      const index = ALPHABET.indexOf(char);
      if (index === -1) throw new Error(`Invalid Base62 character: ${char}`);
      result = result * BASE + BigInt(index);
    }
    return result;
  }

  isValid(code: string, length: number = 7): boolean {
    return code.length === length && /^[0-9a-zA-Z]+$/.test(code);
  }
}
