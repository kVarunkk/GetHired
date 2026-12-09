/**
 * Lets a script call code that uses Next's `unstable_cache`, which otherwise
 * throws outside the app. Nothing is cached. Import it first.
 */
import { AsyncLocalStorage } from "node:async_hooks";

Object.assign(globalThis, {
  AsyncLocalStorage,
  __incrementalCache: { generateCacheKey: async (key: string) => key, get: async () => null, set: async () => {} },
});
