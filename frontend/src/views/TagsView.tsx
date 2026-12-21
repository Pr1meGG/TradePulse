import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAccountStore } from '../stores/useAccountStore';
import { tagsApi } from '../api/tagsApi';
import type { Tag } from '../types/trade';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { useToastStore } from '../stores/useToastStore';
import { Tag as TagIcon, Plus, Trash2, Edit2, AlertCircle, AlertTriangle, Check, ArrowLeft } from 'lucide-react';

interface TagsViewProps {
  onBackToSettings?: () => void;
}

export const TagsView: React.FC<TagsViewProps> = ({ onBackToSettings }) => {
  const { selectedAccountId, setCreateAccountModalOpen } = useAccountStore();
  const { addToast } = useToastStore();
  const queryClient = useQueryClient();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [tagName, setTagName] = useState('');
  const [tagColor, setTagColor] = useState('#3B82F6');

  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [editTagName, setEditTagName] = useState('');
  const [editTagColor, setEditTagColor] = useState('#3B82F6');

  const [tagToDelete, setTagToDelete] = useState<Tag | null>(null);

  const presetColors = [
    '#3B82F6', // Blue
    '#10B981', // Emerald
    '#F59E0B', // Amber
    '#EF4444', // Rose
    '#8B5CF6', // Purple
    '#EC4899', // Pink
    '#06B6D4', // Cyan
    '#64748B', // Slate
  ];

  const { data: tags = [], isLoading } = useQuery({
    queryKey: ['tags', selectedAccountId],
    queryFn: () => (selectedAccountId ? tagsApi.getTags(selectedAccountId) : []),
    enabled: !!selectedAccountId,
  });

  const createMutation = useMutation({
    mutationFn: (data: { name: string; color: string }) => {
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
      setTagName('');
      setTagColor('#3B82F6');
      addToast({
        title: 'Tag Created',
        description: 'New strategy tag added to this account.',
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Creation Failed',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ tagId, name, color }: { tagId: string; name: string; color: string }) => {
      if (!selectedAccountId) throw new Error('No account selected');
      return tagsApi.updateTag(tagId, { name, color }, selectedAccountId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tags', selectedAccountId] });
      queryClient.invalidateQueries({ queryKey: ['trades'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      // Refresh any open trade drawer so renamed/removed tags render correctly
      queryClient.invalidateQueries({ queryKey: ['trade'] });
      setEditingTag(null);
      addToast({
        title: 'Tag Updated',
        description: 'Strategy tag successfully updated.',
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Update Failed',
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
        title: 'Tag Deleted',
        description: 'Strategy tag removed from account.',
        type: 'success',
      });
    },
    onError: (err: any) => {
      addToast({
        title: 'Deletion Failed',
        description: err.response?.data?.error?.message || err.message,
        type: 'error',
      });
    },
  });

  if (!selectedAccountId) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center p-6 space-y-4">
        <div className="w-12 h-12 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h2 className="text-lg font-bold text-slate-100">No Account Selected</h2>
          <p className="text-xs text-slate-400">
            Select or create a trading book before managing strategy tags.
          </p>
        </div>
        <Button onClick={() => setCreateAccountModalOpen(true)}>
          <Plus className="w-4 h-4 mr-1.5" />
          <span>Create Account</span>
        </Button>
      </div>
    );
  }

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tagName.trim()) return;
    createMutation.mutate({ name: tagName.trim(), color: tagColor });
  };

  const handleOpenEdit = (tag: Tag) => {
    setEditingTag(tag);
    setEditTagName(tag.name);
    setEditTagColor(tag.color);
  };

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTag || !editTagName.trim()) return;
    updateMutation.mutate({
      tagId: editingTag.id,
      name: editTagName.trim(),
      color: editTagColor,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-[#1E2638]">
        <div>
          {onBackToSettings && (
            <button
              type="button"
              onClick={onBackToSettings}
              className="mb-1 inline-flex items-center gap-1 text-[11px] font-medium text-blue-400 hover:text-blue-300 transition"
            >
              <ArrowLeft className="w-3 h-3" aria-hidden="true" />
              <span>Back to Settings</span>
            </button>
          )}
          <h1 className="text-xl font-bold text-slate-100 font-sans tracking-tight">
            Strategy & Playbook Tags
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Organize trades by setups, market conditions, execution rules, or psychological factors
          </p>
        </div>

        <Button size="sm" onClick={() => setIsCreateModalOpen(true)}>
          <Plus className="w-3.5 h-3.5 mr-1.5" />
          <span>New Tag</span>
        </Button>
      </div>

      {/* Tags Grid */}
      <Card>
        <CardHeader
          title="Account Strategy Tags"
          subtitle={`${tags.length} active tags configured`}
          icon={<TagIcon className="w-4 h-4" />}
        />

        {isLoading ? (
          <div className="py-12 text-center text-xs text-slate-500">Loading tags...</div>
        ) : tags.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500 space-y-2">
            <div>No tags created yet for this account.</div>
            <Button variant="outline" size="sm" onClick={() => setIsCreateModalOpen(true)}>
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              <span>Create First Tag</span>
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 p-1">
            {tags.map((tag) => (
              <div
                key={tag.id}
                className="p-3 rounded-xl bg-[#0A0E17] border border-[#1E2638] flex items-center justify-between hover:border-slate-700 transition"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0"
                    style={{ backgroundColor: tag.color }}
                  />
                  <span className="font-semibold text-slate-200 text-xs font-sans">
                    {tag.name}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleOpenEdit(tag)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-blue-400 hover:bg-[#161D2E] transition"
                    title="Edit tag"
                    aria-label={`Edit tag ${tag.name}`}
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setTagToDelete(tag)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-[#161D2E] transition"
                    title="Delete tag"
                    aria-label={`Delete tag ${tag.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Create Tag Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Create Strategy Tag"
        size="sm"
      >
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <label htmlFor="create-tag-name" className="text-slate-400 block font-medium">Tag Name</label>
            <input
              id="create-tag-name"
              type="text"
              required
              placeholder="e.g., Breakout, Liquidity Sweep, Trend Continuation"
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              className="w-full bg-[#080B11] border border-[#1E2638] rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-slate-400 block font-medium">Tag Color</label>
            <div className="flex items-center gap-2 flex-wrap">
              {presetColors.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setTagColor(color)}
                  className="w-7 h-7 rounded-full flex items-center justify-center transition border border-transparent hover:scale-110"
                  style={{ backgroundColor: color }}
                  aria-label={`Select color ${color}`}
                >
                  {tagColor === color && <Check className="w-4 h-4 text-white" />}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#1E2638]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={createMutation.isPending || !tagName.trim()}>
              {createMutation.isPending ? 'Creating...' : 'Create Tag'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Tag Modal */}
      {editingTag && (
        <Modal
          isOpen={!!editingTag}
          onClose={() => !updateMutation.isPending && setEditingTag(null)}
          title="Edit Strategy Tag"
          size="sm"
        >
          <form onSubmit={handleUpdate} className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label htmlFor="edit-tag-name" className="text-slate-400 block font-medium">Tag Name</label>
              <input
                id="edit-tag-name"
                type="text"
                required
                placeholder="Tag name"
                value={editTagName}
                onChange={(e) => setEditTagName(e.target.value)}
                className="w-full bg-[#080B11] border border-[#1E2638] rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-400 block font-medium">Tag Color</label>
              <div className="flex items-center gap-2 flex-wrap">
                {presetColors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setEditTagColor(color)}
                    className="w-7 h-7 rounded-full flex items-center justify-center transition border border-transparent hover:scale-110"
                    style={{ backgroundColor: color }}
                    aria-label={`Select color ${color}`}
                  >
                    {editTagColor === color && <Check className="w-4 h-4 text-white" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#1E2638]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingTag(null)}
                disabled={updateMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={updateMutation.isPending || !editTagName.trim()}
                isLoading={updateMutation.isPending}
              >
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {tagToDelete && (
        <Modal
          isOpen={!!tagToDelete}
          onClose={() => !deleteMutation.isPending && setTagToDelete(null)}
          title="Delete Strategy Tag"
          size="sm"
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300">
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
              <div className="space-y-1">
                <span className="font-bold text-rose-200">Remove Tag Association</span>
                <p className="text-rose-300/90 leading-relaxed">
                  Are you sure you want to delete the tag{' '}
                  <strong className="text-white font-mono">{tagToDelete.name}</strong>?
                </p>
              </div>
            </div>

            <p className="text-slate-300 leading-relaxed">
              This tag will be unlinked from all tagged trades. Associated trades will <strong className="text-slate-100">NOT</strong> be deleted or modified.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#1E2638]">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTagToDelete(null)}
                disabled={deleteMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => tagToDelete && deleteMutation.mutate(tagToDelete)}
                disabled={deleteMutation.isPending}
                isLoading={deleteMutation.isPending}
              >
                Confirm Delete
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

