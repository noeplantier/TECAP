import { create } from 'zustand';
import type { EditableField } from '../lib/profileFields';

/**
 * Text typed in a profile field and not saved yet. Kept outside the screen (and never written to
 * disk) so a failed save or a trip to another screen does not lose what was typed.
 */
type DraftState = {
  drafts: Partial<Record<EditableField, string>>;
  setDraft: (field: EditableField, value: string) => void;
  clearDraft: (field: EditableField) => void;
  clearAll: () => void;
};

export const useProfileDrafts = create<DraftState>()((set) => ({
  drafts: {},
  setDraft: (field, value) => set((state) => ({ drafts: { ...state.drafts, [field]: value } })),
  clearDraft: (field) =>
    set((state) => {
      const rest = { ...state.drafts };
      delete rest[field];
      return { drafts: rest };
    }),
  clearAll: () => set({ drafts: {} }),
}));
