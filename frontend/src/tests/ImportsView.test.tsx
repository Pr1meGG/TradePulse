import { act, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ImportsView } from '../views/ImportsView';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { importsApi } from '../api/importsApi';
import { accountsApi } from '../api/accountsApi';
import { useAccountStore } from '../stores/useAccountStore';
import { useToastStore } from '../stores/useToastStore';
import type { ImportBatch, ImportPreviewResponse } from '../types/import';

vi.mock('../api/importsApi', () => ({
  importsApi: {
    previewImport: vi.fn(),
    commitImport: vi.fn(),
    getImportBatches: vi.fn(),
    getImportBatch: vi.fn(),
    deleteImportBatch: vi.fn(),
  },
}));

vi.mock('../api/accountsApi', () => ({
  accountsApi: {
    getAccount: vi.fn(),
  },
}));

const mockBatches: ImportBatch[] = [
  {
    id: 'batch-100',
    file_hash: 'a'.repeat(64),
    account_id: 'acc-1',
    filename: 'sanitized_mt_trades.xlsx',
    parser_type: 'MT4/MT5 Excel Parser',
    total_rows: 135,
    valid_rows: 135,
    duplicate_rows: 0,
    invalid_rows: 0,
    status: 'COMMITTED',
    created_at: '2026-09-28T10:00:00Z',
    committed_at: '2026-09-28T10:05:00Z',
  },
];

describe('ImportsView - P2 Import Rollback & Deletion', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    useAccountStore.setState({ selectedAccountId: 'acc-1' });
    useToastStore.setState({ toasts: [] });

    vi.mocked(accountsApi.getAccount).mockResolvedValue({
      id: 'acc-1',
      name: 'Main Trading Book',
      broker: null,
      account_number: null,
      currency: 'USD',
      initial_balance: 10000,
      source_timezone: 'UTC',
      is_active: true,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    });

    vi.mocked(importsApi.getImportBatches).mockResolvedValue(mockBatches);
  });

  const renderView = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <ImportsView />
      </QueryClientProvider>
    );

  it('discards a pending preview when the active account changes', async () => {
    let resolvePreview!: (preview: ImportPreviewResponse) => void;
    const pendingPreview = new Promise<ImportPreviewResponse>((resolve) => {
      resolvePreview = resolve;
    });
    vi.mocked(importsApi.previewImport).mockReturnValueOnce(pendingPreview);

    const { container } = renderView();
    const file = new File(['synthetic'], 'synthetic-trades.csv', { type: 'text/csv' });
    const input = container.querySelector('input[type="file"]');
    expect(input).toBeInTheDocument();
    fireEvent.change(input!, { target: { files: [file] } });
    await waitFor(() => expect(importsApi.previewImport).toHaveBeenCalledWith('acc-1', file));

    act(() => useAccountStore.setState({ selectedAccountId: 'acc-2' }));
    await act(async () => {
      resolvePreview({
        batch_id: 'previous-book-preview', filename: file.name, parser_type: 'MT4/MT5 CSV Parser',
        total_rows: 1, valid_rows: 1, duplicate_rows: 0, invalid_rows: 0,
        preview_trades: [], warnings: [], sample_errors: [],
      });
      await pendingPreview;
    });
    expect(screen.queryByRole('dialog', { name: /Ingestion Preview/ })).not.toBeInTheDocument();
  });

  it('1. Undo Import action button renders in the import history table for each batch', async () => {
    renderView();

    await waitFor(() => {
      expect(screen.getByText('sanitized_mt_trades.xlsx')).toBeInTheDocument();
    });

    const undoBtn = screen.getByRole('button', { name: /Undo import sanitized_mt_trades\.xlsx/i });
    expect(undoBtn).toBeInTheDocument();
    expect(undoBtn).toHaveTextContent('Undo Import');
  });

  it('2. Clicking Undo Import opens the confirmation modal with batch details and destructive warning', async () => {
    renderView();

    await waitFor(() => {
      expect(screen.getByText('sanitized_mt_trades.xlsx')).toBeInTheDocument();
    });

    const undoBtn = screen.getByRole('button', { name: /Undo import sanitized_mt_trades\.xlsx/i });
    fireEvent.click(undoBtn);

    // Verify modal is displayed with title and details
    expect(screen.getByRole('dialog', { name: /Undo Import Batch/i })).toBeInTheDocument();
    expect(screen.getByText(/Destructive Rollback Action/i)).toBeInTheDocument();
    expect(screen.getByText(/Rolling back this batch will permanently delete all/i)).toBeInTheDocument();
    expect(screen.getByText('batch-100')).toBeInTheDocument();
    expect(screen.getByText(/This action cannot be undone through the UI/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm Rollback/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cancel/i })).toBeInTheDocument();
  });

  it('3. Cancellation closes the modal without calling the delete API', async () => {
    renderView();

    await waitFor(() => {
      expect(screen.getByText('sanitized_mt_trades.xlsx')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Undo import sanitized_mt_trades\.xlsx/i }));
    expect(screen.getByRole('dialog', { name: /Undo Import Batch/i })).toBeInTheDocument();

    const cancelBtn = screen.getByRole('button', { name: /Cancel/i });
    fireEvent.click(cancelBtn);

    expect(screen.queryByRole('dialog', { name: /Undo Import Batch/i })).not.toBeInTheDocument();
    expect(importsApi.deleteImportBatch).not.toHaveBeenCalled();
  });

  it('4. Successful rollback calls API with batch ID and account ID, then closes modal', async () => {
    vi.mocked(importsApi.deleteImportBatch).mockResolvedValue({
      deleted: true,
      batch_id: 'batch-100',
      deleted_trades_count: 135,
    });

    renderView();

    await waitFor(() => {
      expect(screen.getByText('sanitized_mt_trades.xlsx')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Undo import sanitized_mt_trades\.xlsx/i }));

    const confirmBtn = screen.getByRole('button', { name: /Confirm Rollback/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(importsApi.deleteImportBatch).toHaveBeenCalledWith('batch-100', 'acc-1');
      expect(screen.queryByRole('dialog', { name: /Undo Import Batch/i })).not.toBeInTheDocument();
    });
  });

  it('5. Failed rollback displays error toast and leaves view stable', async () => {
    vi.mocked(importsApi.deleteImportBatch).mockRejectedValue(
      new Error('Database rollback lock error')
    );

    renderView();

    await waitFor(() => {
      expect(screen.getByText('sanitized_mt_trades.xlsx')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Undo import sanitized_mt_trades\.xlsx/i }));

    const confirmBtn = screen.getByRole('button', { name: /Confirm Rollback/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(importsApi.deleteImportBatch).toHaveBeenCalledWith('batch-100', 'acc-1');
      const toasts = useToastStore.getState().toasts;
      expect(toasts.some((t) => t.title === 'Rollback Failed')).toBe(true);
    });
  });

  it('6. Query cache invalidations are fired for all affected analytics and trade domains', async () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    vi.mocked(importsApi.deleteImportBatch).mockResolvedValue({
      deleted: true,
      batch_id: 'batch-100',
      deleted_trades_count: 135,
    });

    renderView();

    await waitFor(() => {
      expect(screen.getByText('sanitized_mt_trades.xlsx')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Undo import sanitized_mt_trades\.xlsx/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Rollback/i }));

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['imports', 'acc-1'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['trades'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['analytics'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['account', 'acc-1'] });
    });
  });

  it('7. Success toast feedback is rendered with trade count details upon successful rollback', async () => {
    vi.mocked(importsApi.deleteImportBatch).mockResolvedValue({
      deleted: true,
      batch_id: 'batch-100',
      deleted_trades_count: 135,
    });

    renderView();

    await waitFor(() => {
      expect(screen.getByText('sanitized_mt_trades.xlsx')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Undo import sanitized_mt_trades\.xlsx/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Rollback/i }));

    await waitFor(() => {
      const toasts = useToastStore.getState().toasts;
      const successToast = toasts.find((t) => t.title === 'Import Rolled Back');
      expect(successToast).toBeDefined();
      expect(successToast?.description).toContain('135 trades were permanently removed');
    });
  });
});
