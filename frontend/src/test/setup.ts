import '@testing-library/jest-dom/vitest';
import { TextDecoderStream } from 'node:stream/web';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { server } from '@/mocks/server';
import { resetMockState } from '@/mocks/handlers';
import { installMatchMedia, resetViewport } from './viewport';

// jsdom ships neither of these, and the SSE client depends on the first.
if (!('TextDecoderStream' in globalThis)) {
  Object.defineProperty(globalThis, 'TextDecoderStream', { value: TextDecoderStream });
}

// jsdom has no matchMedia; this one is driven by setViewport().
installMatchMedia();

if (!('ResizeObserver' in globalThis)) {
  Object.defineProperty(globalThis, 'ResizeObserver', {
    value: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
}

// jsdom has no layout engine, so these are missing; the app and Radix call them.
const elementProto = Element.prototype as unknown as Record<string, unknown>;
elementProto.scrollTo ??= function scrollTo() {};
elementProto.scrollIntoView ??= function scrollIntoView() {};

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  resetMockState();
  resetViewport();
  cleanup();
  vi.useRealTimers();
});
afterAll(() => server.close());
