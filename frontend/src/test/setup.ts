import '@testing-library/jest-dom';

// Mock ResizeObserver for Recharts ResponsiveContainer
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Mock window.URL.createObjectURL and revokeObjectURL for CSV exports
if (typeof window !== 'undefined') {
  window.URL.createObjectURL = () => 'blob:mock-url';
  window.URL.revokeObjectURL = () => {};
}
