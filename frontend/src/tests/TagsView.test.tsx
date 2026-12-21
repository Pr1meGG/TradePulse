import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TagsView } from '../views/TagsView';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { tagsApi } from '../api/tagsApi';
import { useAccountStore } from '../stores/useAccountStore';
import { useToastStore } from '../stores/useToastStore';
import type { Tag } from '../types/trade';

vi.mock('../api/tagsApi', () => ({
  tagsApi: {
    getTags: vi.fn(),
    createTag: vi.fn(),
    updateTag: vi.fn(),
    deleteTag: vi.fn(),
  },
}));

const mockTags: Tag[] = [
  {
    id: 'tag-1',
    account_id: 'acc-1',
    name: 'Breakout Setup',
    color: '#3B82F6',
  },
  {
    id: 'tag-2',
    account_id: 'acc-1',
    name: 'Scalp Entry',
    color: '#10B981',
  },
];

describe('TagsView - P3 Strategy Tag Management & Editing', () => {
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

    vi.mocked(tagsApi.getTags).mockResolvedValue(mockTags);
  });

  const renderView = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <TagsView />
      </QueryClientProvider>
    );

  it('1. Edit Tag action renders on each tag card', async () => {
    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
      expect(screen.getByText('Scalp Entry')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /Edit tag Breakout Setup/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit tag Scalp Entry/i })).toBeInTheDocument();
  });

  it('2. Clicking Edit Tag opens the edit modal with current tag details populated', async () => {
    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Edit tag Breakout Setup/i }));

    expect(screen.getByRole('dialog', { name: /Edit Strategy Tag/i })).toBeInTheDocument();
    const input = screen.getByLabelText(/Tag Name/i) as HTMLInputElement;
    expect(input.value).toBe('Breakout Setup');
  });

  it('3. Successfully updates tag name via API call', async () => {
    vi.mocked(tagsApi.updateTag).mockResolvedValue({
      id: 'tag-1',
      account_id: 'acc-1',
      name: 'Range Breakout Setup',
      color: '#3B82F6',
    });

    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Edit tag Breakout Setup/i }));

    const input = screen.getByLabelText(/Tag Name/i);
    fireEvent.change(input, { target: { value: 'Range Breakout Setup' } });

    const saveBtn = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(tagsApi.updateTag).toHaveBeenCalledWith(
        'tag-1',
        { name: 'Range Breakout Setup', color: '#3B82F6' },
        'acc-1'
      );
    });
  });

  it('4. Successfully updates tag color via color picker selection', async () => {
    vi.mocked(tagsApi.updateTag).mockResolvedValue({
      id: 'tag-1',
      account_id: 'acc-1',
      name: 'Breakout Setup',
      color: '#F59E0B',
    });

    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Edit tag Breakout Setup/i }));

    const amberButton = screen.getByRole('button', { name: /Select color #F59E0B/i });
    fireEvent.click(amberButton);

    const saveBtn = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(tagsApi.updateTag).toHaveBeenCalledWith(
        'tag-1',
        { name: 'Breakout Setup', color: '#F59E0B' },
        'acc-1'
      );
    });
  });

  it('5. Disables save button and prevents submission when tag name is empty or whitespace', async () => {
    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Edit tag Breakout Setup/i }));

    const input = screen.getByLabelText(/Tag Name/i);
    fireEvent.change(input, { target: { value: '   ' } });

    const saveBtn = screen.getByRole('button', { name: /Save Changes/i });
    expect(saveBtn).toBeDisabled();
    expect(tagsApi.updateTag).not.toHaveBeenCalled();
  });

  it('6. Displays error toast when tag update API fails', async () => {
    vi.mocked(tagsApi.updateTag).mockRejectedValue(new Error('Tag name collision'));

    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Edit tag Breakout Setup/i }));

    const saveBtn = screen.getByRole('button', { name: /Save Changes/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(tagsApi.updateTag).toHaveBeenCalled();
      const toasts = useToastStore.getState().toasts;
      expect(toasts.some((t) => t.title === 'Update Failed')).toBe(true);
    });
  });

  it('7. Displays success toast and closes modal on successful update', async () => {
    vi.mocked(tagsApi.updateTag).mockResolvedValue({
      id: 'tag-1',
      account_id: 'acc-1',
      name: 'Breakout Setup Pro',
      color: '#3B82F6',
    });

    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Edit tag Breakout Setup/i }));

    const input = screen.getByLabelText(/Tag Name/i);
    fireEvent.change(input, { target: { value: 'Breakout Setup Pro' } });

    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Edit Strategy Tag/i })).not.toBeInTheDocument();
      const toasts = useToastStore.getState().toasts;
      expect(toasts.some((t) => t.title === 'Tag Updated')).toBe(true);
    });
  });

  it('8. Delete button opens confirmation modal detailing trade unlinking safety', async () => {
    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Delete tag Breakout Setup/i }));

    expect(screen.getByRole('dialog', { name: /Delete Strategy Tag/i })).toBeInTheDocument();
    expect(screen.getByText(/Remove Tag Association/i)).toBeInTheDocument();
    expect(screen.getByText(/This tag will be unlinked from all tagged trades/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirm Delete/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cancel/i })).toBeInTheDocument();
  });

  it('9. Cancelling tag deletion closes confirmation modal without invoking delete API', async () => {
    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Delete tag Breakout Setup/i }));
    expect(screen.getByRole('dialog', { name: /Delete Strategy Tag/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    expect(screen.queryByRole('dialog', { name: /Delete Strategy Tag/i })).not.toBeInTheDocument();
    expect(tagsApi.deleteTag).not.toHaveBeenCalled();
  });

  it('10. Confirming tag delete calls API with tag ID and account ID', async () => {
    vi.mocked(tagsApi.deleteTag).mockResolvedValue();

    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Delete tag Breakout Setup/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(tagsApi.deleteTag).toHaveBeenCalledWith('tag-1', 'acc-1');
      expect(screen.queryByRole('dialog', { name: /Delete Strategy Tag/i })).not.toBeInTheDocument();
    });
  });

  it('11. Delete failure renders error toast feedback', async () => {
    vi.mocked(tagsApi.deleteTag).mockRejectedValue(new Error('Tag in locked state'));

    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Delete tag Breakout Setup/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Delete/i }));

    await waitFor(() => {
      expect(tagsApi.deleteTag).toHaveBeenCalledWith('tag-1', 'acc-1');
      const toasts = useToastStore.getState().toasts;
      expect(toasts.some((t) => t.title === 'Deletion Failed')).toBe(true);
    });
  });

  it('12. Invalidation is fired for tags, trades, and analytics query keys on mutation', async () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    vi.mocked(tagsApi.updateTag).mockResolvedValue({
      id: 'tag-1',
      account_id: 'acc-1',
      name: 'Updated Name',
      color: '#3B82F6',
    });

    renderView();

    await waitFor(() => {
      expect(screen.getByText('Breakout Setup')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Edit tag Breakout Setup/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['tags', 'acc-1'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['trades'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['analytics'] });
    });
  });
});
