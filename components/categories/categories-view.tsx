'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FormError, Input, Label } from '@/components/ui/field';
import { EmptyState } from '@/components/ui/empty-state';
import { RowAction } from '@/components/ui/row-action';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { deleteJSON, patchJSON, postJSON } from '@/lib/api-client';
import type { FrontendCategory } from '@/lib/services/categories';

export const CategoriesView = ({
  initialCategories,
}: {
  initialCategories: FrontendCategory[];
}): React.ReactElement => {
  const router = useRouter();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<FrontendCategory | null>(null);
  const [deletePending, setDeletePending] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPending, setEditPending] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const startEdit = (category: FrontendCategory): void => {
    setEditingId(category.id);
    setEditName(category.name);
    setEditError(null);
  };

  const cancelEdit = (): void => {
    setEditingId(null);
    setEditError(null);
  };

  const handleEditSave = async (id: string): Promise<void> => {
    setEditPending(true);
    setEditError(null);
    const res = await patchJSON(`/api/categories/${id}`, { name: editName });
    setEditPending(false);
    if (!res.ok) {
      setEditError('Could not rename that category.');
      return;
    }
    setEditingId(null);
    router.refresh();
  };

  const handleAdd = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setPending(true);
    setError(null);
    const res = await postJSON('/api/categories', { name });
    setPending(false);
    if (!res.ok) {
      setError('Could not add that category.');
      return;
    }
    setName('');
    router.refresh();
  };

  const handleDelete = async (id: string): Promise<void> => {
    setDeletePending(true);
    await deleteJSON(`/api/categories/${id}`);
    setDeletePending(false);
    setConfirmDelete(null);
    router.refresh();
  };

  return (
    <div className="mt-6">
      <form onSubmit={handleAdd} className="mb-4 max-w-xl">
        <Label htmlFor="new-category">New category</Label>
        <div className="flex gap-2">
          <Input
            id="new-category"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Groceries"
            required
          />
          <Button type="submit" icon={Plus} loading={pending}>
            Add
          </Button>
        </div>
      </form>
      {error && <FormError className="mb-4">{error}</FormError>}

      {initialCategories.length === 0 ? (
        <EmptyState
          title="No categories yet"
          description="Name the things you spend on, like Groceries or Rent. Budgets and charts are built from them."
        />
      ) : (
        <Card className="p-0">
          {initialCategories.map((category) =>
            editingId === category.id ? (
              <div key={category.id} className="ledger-row px-4 py-2.5 lg:px-6">
                <div className="flex items-center justify-between gap-2">
                  <Input
                    aria-label={`New name for ${category.name}`}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    autoFocus
                    required
                  />
                  <Button
                    type="button"
                    loading={editPending}
                    onClick={() => handleEditSave(category.id)}
                  >
                    Save
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={editPending}
                    onClick={cancelEdit}
                  >
                    Cancel
                  </Button>
                </div>
                {editError && <FormError className="mt-2">{editError}</FormError>}
              </div>
            ) : (
              <div
                key={category.id}
                className="ledger-row flex items-center justify-between px-4 py-1.5 lg:px-6"
              >
                <span className="text-ink text-sm">{category.name}</span>
                <span className="flex items-center gap-1">
                  <RowAction
                    icon={Pencil}
                    aria-label={`Edit ${category.name}`}
                    onClick={() => startEdit(category)}
                  >
                    Edit
                  </RowAction>
                  <RowAction
                    icon={Trash2}
                    danger
                    aria-label={`Delete ${category.name}`}
                    onClick={() => setConfirmDelete(category)}
                  >
                    Delete
                  </RowAction>
                </span>
              </div>
            ),
          )}
        </Card>
      )}
      <ConfirmDialog
        open={confirmDelete !== null}
        title={confirmDelete ? `Delete ${confirmDelete.name}` : 'Delete category'}
        description="Delete this category? Transactions using it become uncategorized."
        pending={deletePending}
        onConfirm={() => confirmDelete && handleDelete(confirmDelete.id)}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
};
