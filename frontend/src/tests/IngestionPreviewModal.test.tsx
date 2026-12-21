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

    expect(screen.getByText(/Ingestion Preview: synthetic-trades\.xlsx/i)).toBeInTheDocument();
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
});
