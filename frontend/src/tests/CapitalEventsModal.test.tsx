import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CapitalEventsModal } from '../components/account/CapitalEventsModal';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { accountsApi } from '../api/accountsApi';
import { useAccountStore } from '../stores/useAccountStore';
import type { CapitalEvent } from '../types/trade';

vi.mock('../api/accountsApi', () => ({
  accountsApi: {
    getCapitalEvents: vi.fn(),
    createCapitalEvent: vi.fn(),
    deleteCapitalEvent: vi.fn(),
  },
}));

const mockEvents: CapitalEvent[] = [
  {
    id: 'cap-1',
    account_id: 'acc-test-123',
    event_type: 'DEPOSIT',
    amount: 10000.0,
    event_date: '2026-09-01T00:00:00Z',
    notes: 'Initial funding',
    created_at: '2026-09-01T00:00:00Z',
  },
  {
    id: 'cap-2',
    account_id: 'acc-test-123',
    event_type: 'WITHDRAWAL',
    amount: 2000.0,
    event_date: '2026-09-15T00:00:00Z',
    notes: 'Partial profit payout',
    created_at: '2026-09-15T00:00:00Z',
  },
];

describe('CapitalEventsModal Component', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    useAccountStore.setState({
      selectedAccountId: 'acc-test-123',
      isCapitalEventsModalOpen: true,
    });

    (accountsApi.getCapitalEvents as any).mockResolvedValue(mockEvents);
  });

  const renderComponent = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <CapitalEventsModal />
      </QueryClientProvider>
    );

  it('renders capital summary metrics and historical ledger correctly', async () => {
    renderComponent();

    expect(screen.getByText(/Manage Capital Added/i)).toBeInTheDocument();

    await waitFor(() => {
      // Total Deposits = +₹10,000.00
      const depositsCard = screen.getByText('Total Deposits').parentElement!;
      expect(within(depositsCard).getByText('+₹10,000.00')).toBeInTheDocument();
      // Total Withdrawals = -₹2,000.00
      const withdrawalsCard = screen.getByText('Total Withdrawals').parentElement!;
      expect(within(withdrawalsCard).getByText('-₹2,000.00')).toBeInTheDocument();
      // Net Capital Added = +₹8,000.00
      const netCapitalCard = screen.getByText('Net Capital Added').parentElement!;
      expect(within(netCapitalCard).getByText('+₹8,000.00')).toBeInTheDocument();
    });

    // Verify ledger records
    const depositRow = screen.getByText('Initial funding').closest('tr')!;
    expect(within(depositRow).getByText('+₹10,000.00')).toBeInTheDocument();
    const withdrawalRow = screen.getByText('Partial profit payout').closest('tr')!;
    expect(within(withdrawalRow).getByText('-₹2,000.00')).toBeInTheDocument();
  });

  it('submits a new deposit capital event', async () => {
    (accountsApi.createCapitalEvent as any).mockResolvedValue({
      id: 'cap-3',
      account_id: 'acc-test-123',
      event_type: 'DEPOSIT',
      amount: 5000.0,
      event_date: '2026-09-27T10:00:00Z',
      notes: 'Added funds',
    });

    renderComponent();

    const amountInput = screen.getByPlaceholderText('5000.00');
    fireEvent.change(amountInput, { target: { value: '5000' } });

    const notesInput = screen.getByPlaceholderText(/Payout to bank/i);
    fireEvent.change(notesInput, { target: { value: 'Added funds' } });

    const submitBtn = screen.getByRole('button', { name: /Add Event/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(accountsApi.createCapitalEvent).toHaveBeenCalledWith(
        'acc-test-123',
        expect.objectContaining({
          event_type: 'DEPOSIT',
          amount: 5000,
          notes: 'Added funds',
        })
      );
    });
  });

  it('deletes a capital event from the ledger log', async () => {
    (accountsApi.deleteCapitalEvent as any).mockResolvedValue({ success: true });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Initial funding')).toBeInTheDocument();
    });

    const deleteButtons = screen.getAllByTitle('Delete record');
    expect(deleteButtons.length).toBe(2);

    fireEvent.click(deleteButtons[0]);

    await waitFor(() => {
      expect(accountsApi.deleteCapitalEvent).toHaveBeenCalledWith('cap-1', 'acc-test-123');
    });
  });
});
