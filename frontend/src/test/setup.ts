import '@testing-library/jest-dom';

// jsdom has no ResizeObserver
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom has no IntersectionObserver
(globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver =
  class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };

// Mock window.URL.createObjectURL and revokeObjectURL for CSV exports
if (typeof window !== 'undefined') {
  window.URL.createObjectURL = () => 'blob:mock-url';
  window.URL.revokeObjectURL = () => {};
}

// jsdom has no scrollIntoView, which cmdk calls on the selected row
if (typeof Element !== 'undefined') Element.prototype.scrollIntoView = () => {};
