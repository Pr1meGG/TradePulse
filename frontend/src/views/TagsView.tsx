import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { tagsApi, type TagCreate, type TagUpdate } from '../api/tagsApi';
import type { Tag } from '../types/trade';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { EmptyState, NoAccountState } from '../components/ui/EmptyState';
import { Field } from '../components/ui/Field';
import { Modal } from '../components/ui/Modal';
import { Notice } from '../components/ui/Notice';
import { useToastStore } from '../stores/useToastStore';
import { Check, Plus } from 'lucide-react';

const PRESET_COLORS = [
  '#3B82F6', // Blue
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#EF4444', // Rose
  '#8B5CF6', // Purple
  '#EC4899', // Pink
  '#06B6D4', // Cyan
  '#64748B', // Slate
];

const NOT_A_HABIT = { isHabit: false, words: '' };

interface TagFormProps {
  isHabit: boolean;
  words: string;
  onHabitChange: (isHabit: boolean) => void;
  onWordsChange: (words: string) => void;
  name: string;
  color: string;
  submitLabel: string;
  isPending: boolean;
  onNameChange: (name: string) => void;
  onColorChange: (color: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

const TagForm: React.FC<TagFormProps> = ({
  isHabit,
  words,
  onHabitChange,
  onWordsChange,
  name,
  color,
  submitLabel,
  isPending,
  onNameChange,
  onColorChange,
  onSubmit,
  onCancel,
}) => (
  <form onSubmit={onSubmit} className="space-y-5">
    <Field label="Tag Name">
      <input
        type="text"
        data-autofocus
        required
        placeholder="e.g. Breakout"
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        className="field"
      />
    </Field>
    <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm text-ink">
      <input
        type="checkbox"
        checked={isHabit}
        onChange={(e) => onHabitChange(e.target.checked)}
        className="size-5 accent-accent"
      />
      This is a habit. Show what it costs.
    </label>
    {isHabit && (
      <Field label="Words in your notes" hint="Separate them with commas. They find trades to check.">
        <input
          type="text"
          maxLength={200}
          placeholder="e.g. fomo, chased"
          value={words}
          onChange={(e) => onWordsChange(e.target.value)}
          className="field"
        />
      </Field>
    )}
    <div role="group" aria-labelledby="tag-color-label">
      <span id="tag-color-label" className="mb-1.5 block text-sm font-medium text-ink">
        Color
      </span>
      <div className="flex flex-wrap gap-2">
        {PRESET_COLORS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => onColorChange(preset)}
            className="flex size-8 items-center justify-center rounded-full"
            style={{ backgroundColor: preset }}
            aria-label={`Select color ${preset}`}
            aria-pressed={color === preset}
          >
            {color === preset && <Check className="size-5 text-black" strokeWidth={3} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </div>
    <div className="flex justify-end gap-2">
      <Button type="button" variant="ghost" onClick={onCancel} disabled={isPending}>
        Cancel
      </Button>
      <Button type="submit" variant="primary" isLoading={isPending} disabled={!name.trim()}>
        {submitLabel}
      </Button>
    </div>
  </form>
);

/** The tag manager. Settings shows it as one of its sections. */
export const TagsView: React.FC = () => {
  const selectedAccountId = useAccountStore((state) => state.selectedAccountId);
  const { addToast } = useToastStore();
  const queryClient = useQueryClient();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [tagName, setTagName] = useState('');
  const [tagColor, setTagColor] = useState('#3B82F6');
  const [habit, setHabit] = useState(NOT_A_HABIT);

  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [editTagName, setEditTagName] = useState('');
  const [editTagColor, setEditTagColor] = useState('#3B82F6');
  const [editHabit, setEditHabit] = useState(NOT_A_HABIT);

  const [tagToDelete, setTagToDelete] = useState<Tag | null>(null);

  const { data: tags = [], isLoading } = useQuery({
    queryKey: ['tags', selectedAccountId],
    queryFn: () => (selectedAccountId ? tagsApi.getTags(selectedAccountId) : []),
    enabled: !!selectedAccountId,
  });

  const createMutation = useMutation({
    mutationFn: (data: Omit<TagCreate, 'account_id'>) => {
      if (!selectedAccountId) throw new Error('No account selected');
      return tagsApi.createTag(selectedAccountId, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags', selectedAccountId] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      // Refresh any open trade drawer so renamed/removed tags render correctly
      queryClient.invalidateQueries({ queryKey: ['trade'] });
      setIsCreateModalOpen(false);
      setHabit(NOT_A_HABIT);
      setTagName('');
      setTagColor('#3B82F6');
      addToast({
        title: 'Tag added',
        description: 'You can now put it on trades in this book.',
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Not created',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ tagId, ...data }: { tagId: string } & TagUpdate) => {
      if (!selectedAccountId) throw new Error('No account selected');
      return tagsApi.updateTag(tagId, data, selectedAccountId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags', selectedAccountId] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      // Refresh any open trade drawer so renamed/removed tags render correctly
      queryClient.invalidateQueries({ queryKey: ['trade'] });
      setEditingTag(null);
      addToast({
        title: 'Tag saved',
        description: 'Trades with this tag show the change.',
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Not saved',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (tag: Tag) => {
      if (!selectedAccountId) throw new Error('No account selected');
      return tagsApi.deleteTag(tag.id, selectedAccountId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags', selectedAccountId] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      // Refresh any open trade drawer so renamed/removed tags render correctly
      queryClient.invalidateQueries({ queryKey: ['trade'] });
      setTagToDelete(null);
      addToast({
        title: 'Tag deleted',
        description: 'It is off every trade in this book.',
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Not deleted',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  if (!selectedAccountId) {
    return <NoAccountState description="Tags belong to a book. Create one to start tagging trades." />;
  }

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagName.trim()) return;
    createMutation.mutate({
      name: tagName.trim(),
      color: tagColor,
      ...(habit.isHabit && { kind: 'HABIT', words: habit.words.trim() || null }),
    });
  };

  const handleOpenEdit = (tag: Tag) => {
    setEditingTag(tag);
    setEditTagName(tag.name);
    setEditTagColor(tag.color);
    setEditHabit({ isHabit: tag.kind === 'HABIT', words: tag.words ?? '' });
  };

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTag || !editTagName.trim()) return;
    updateMutation.mutate({
      tagId: editingTag.id,
      name: editTagName.trim(),
      color: editTagColor,
      ...((editHabit.isHabit || editingTag.kind === 'HABIT') && {
        kind: editHabit.isHabit ? 'HABIT' : 'LABEL',
        words: editHabit.words.trim() || null,
      }),
    });
  };

  return (
    <Card className="panel panel-hug">
      <CardHeader
        title="Tags"
        subtitle="Mark trades by setup, market condition or habit, then filter the ledger by them."
        action={
          <Button
            variant="primary"
            onClick={() => setIsCreateModalOpen(true)}
            leftIcon={<Plus className="size-4" aria-hidden="true" />}
          >
            New Tag
          </Button>
        }
      />

      <div className="panel-body">
        {isLoading ? (
          <p role="status" className="py-8 text-sm text-muted">Loading tags...</p>
        ) : tags.length === 0 ? (
          <EmptyState title="No tags yet" description="Start with the setups you trade most, such as Breakout or Pullback.">
            <Button variant="outline" onClick={() => setIsCreateModalOpen(true)}>
              Create First Tag
            </Button>
          </EmptyState>
        ) : (
          <ul className="divide-y divide-rule border-t border-rule">
            {tags.map((tag) => (
              <li key={tag.id} className="flex items-center gap-3 py-1.5">
                <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: tag.color }} aria-hidden="true" />
                <span className="min-w-0 flex-1 break-words font-medium text-ink">
                  {tag.name}
                  {tag.kind === 'HABIT' && <span className="ml-2 text-xs font-medium text-warn">Habit</span>}
                </span>
                <Button variant="ghost" size="sm" onClick={() => handleOpenEdit(tag)} aria-label={`Edit tag ${tag.name}`}>
                  Edit
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setTagToDelete(tag)} aria-label={`Delete tag ${tag.name}`}>
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create Strategy Tag"
        size="sm"
      >
        <TagForm
          {...habit}
          onHabitChange={(isHabit) => setHabit((current) => ({ ...current, isHabit }))}
          onWordsChange={(words) => setHabit((current) => ({ ...current, words }))}
          name={tagName}
          color={tagColor}
          submitLabel={createMutation.isPending ? 'Creating...' : 'Create Tag'}
          isPending={createMutation.isPending}
          onNameChange={setTagName}
          onColorChange={setTagColor}
          onSubmit={handleCreate}
          onCancel={() => setIsCreateModalOpen(false)}
        />
      </Modal>

      <Modal
        isOpen={!!editingTag}
        onClose={() => setEditingTag(null)}
        dismissDisabled={updateMutation.isPending}
        title="Edit Strategy Tag"
        size="sm"
      >
        <TagForm
          {...editHabit}
          onHabitChange={(isHabit) => setEditHabit((current) => ({ ...current, isHabit }))}
          onWordsChange={(words) => setEditHabit((current) => ({ ...current, words }))}
          name={editTagName}
          color={editTagColor}
          submitLabel={updateMutation.isPending ? 'Saving...' : 'Save changes'}
          isPending={updateMutation.isPending}
          onNameChange={setEditTagName}
          onColorChange={setEditTagColor}
          onSubmit={handleUpdate}
          onCancel={() => setEditingTag(null)}
        />
      </Modal>

      <Modal
        isOpen={!!tagToDelete}
        onClose={() => setTagToDelete(null)}
        dismissDisabled={deleteMutation.isPending}
        title="Delete Strategy Tag"
        size="sm"
      >
        <Notice tone="loss" title="Remove Tag Association">
          <p>
            Delete the tag <strong>{tagToDelete?.name}</strong>?
          </p>
        </Notice>
        <p className="mt-3 text-sm text-ink-2">
          This tag will be unlinked from all tagged trades. The trades themselves are kept.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setTagToDelete(null)} disabled={deleteMutation.isPending}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => tagToDelete && deleteMutation.mutate(tagToDelete)}
            isLoading={deleteMutation.isPending}
          >
            Confirm Delete
          </Button>
        </div>
      </Modal>
    </Card>
  );
};
