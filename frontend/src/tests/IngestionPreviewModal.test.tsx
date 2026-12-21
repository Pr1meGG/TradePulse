import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { IngestionPreviewModal } from '../components/imports/IngestionPreviewModal';
import type { ImportPreviewResponse } from '../types/import';

const mockPreview: ImportPreviewResponse = {
  batch_id: 'batch-123',
  filename: 'synthetic-trades.xlsx',
  parser_type: 'MT4/MT5 Excel Parser',
  total_rows: 135,
  valid_rows: 135,
  duplicate_rows: 0,
  invalid_rows: 0,
  preview_trades: [
    {
      row_number: 2,
      ticket: '42095368',
      symbol: 'XAUUSD',
      trade_type: 'BUY',
      quantity: 0.1,
      open_time: '2025-05-14T10:00:00Z',
      close_time: '2025-05-14T11:30:00Z',
      net_pnl: 30.0,
      is_valid: true,
      validation_errors: [],
    },
  ],
  warnings: [],
  sample_errors: [],
};

describe('IngestionPreviewModal Component', () => {
  it('renders preview statistics and sample trades', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <IngestionPreviewModal
        preview={mockPreview}
        isOpen={true}
        isCommitting={false}
        currency="USD"
        onConfirm={onConfirm}
        onClose={onClose}
      />
    );

    expect(screen.getByRole('dialog', { name: 'Ingestion Preview: synthetic-trades.xlsx' })).toBeInTheDocument();
    expect(screen.getAllByText('135').length).toBeGreaterThan(0);
    expect(screen.getByText('Confirm & Ingest 135 Trades')).toBeInTheDocument();
    expect(screen.getByText('XAUUSD')).toBeInTheDocument();
    expect(screen.getByText('42095368')).toBeInTheDocument();
    expect(screen.getByText('+₹30.00')).toBeInTheDocument();
  });

  it('triggers onConfirm when confirm button is clicked', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <IngestionPreviewModal
        preview={mockPreview}
        isOpen={true}
        isCommitting={false}
        currency="USD"
        onConfirm={onConfirm}
        onClose={onClose}
      />
    );

    const confirmBtn = screen.getByText('Confirm & Ingest 135 Trades');
    fireEvent.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalled();
  });

  it('shows duplicate warning when all rows are duplicates', () => {
    const duplicatePreview: ImportPreviewResponse = {
      ...mockPreview,
      valid_rows: 0,
      duplicate_rows: 135,
    };

    render(
      <IngestionPreviewModal
        preview={duplicatePreview}
        isOpen={true}
        isCommitting={false}
        currency="USD"
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('All trades already imported')).toBeInTheDocument();
    expect(screen.getByText(/All 135 trade tickets in this file are already saved/i)).toBeInTheDocument();
  });

  it('shows all four row counts and a sample invalid row reason', () => {
    const mixed: ImportPreviewResponse = {
      ...mockPreview,
      total_rows: 5,
      valid_rows: 2,
      duplicate_rows: 1,
      invalid_rows: 2,
      sample_errors: [{ row: 7, error: 'Missing close time' }],
    };
    render(<IngestionPreviewModal preview={mixed} isOpen isCommitting={false} currency="USD" onConfirm={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText('Valid trades')).toBeInTheDocument();
    expect(screen.getByText('Duplicate rows')).toBeInTheDocument();
    expect(screen.getByText('Invalid rows')).toBeInTheDocument();
    expect(screen.getByText('Total rows')).toBeInTheDocument();
    expect(screen.getByText(/Row 7/i)).toBeInTheDocument();
    expect(screen.getByText(/Missing close time/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm & Ingest 2 Trades' })).toBeEnabled();
  });

  it.each([3, 0])('disables commit with zero valid trades and %i total rows', (totalRows) => {
    const onConfirm = vi.fn();
    const preview = { ...mockPreview, preview_trades: [], total_rows: totalRows, valid_rows: 0, invalid_rows: totalRows };
    render(<IngestionPreviewModal preview={preview} isOpen isCommitting={false} onConfirm={onConfirm} onClose={vi.fn()} />);
    const confirm = screen.getByRole('button', { name: 'Commit Import' });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('blocks dismissal and repeated confirmation while importing', () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(<IngestionPreviewModal preview={mockPreview} isOpen isCommitting onConfirm={onConfirm} onClose={onClose} />);
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Close modal' })).toBeDisabled();
    const confirm = screen.getByRole('button', { name: 'Importing trades…' });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
