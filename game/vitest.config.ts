import { defineConfig } from 'vitest/config';
// Named *.check.ts on purpose: the repository root runs `node --test`, which would otherwise pick these up.
export default defineConfig({ test: { include: ['tests/**/*.check.ts'], testTimeout: 60000 } });
