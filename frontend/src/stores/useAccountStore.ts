import { create } from 'zustand';

interface AccountState {
  selectedAccountId: string | null;
  setSelectedAccountId: (id: string | null) => void;
  isCreateAccountModalOpen: boolean;
  setCreateAccountModalOpen: (open: boolean) => void;
  isAddTradeModalOpen: boolean;
  setAddTradeModalOpen: (open: boolean) => void;
  isCapitalEventsModalOpen: boolean;
  setCapitalEventsModalOpen: (open: boolean) => void;
  isQuickJumpOpen: boolean;
  setQuickJumpOpen: (open: boolean) => void;
}

const STORAGE_KEY = 'tradepulse_selected_account_id';

export const useAccountStore = create<AccountState>((set) => ({
  selectedAccountId: localStorage.getItem(STORAGE_KEY),
  setSelectedAccountId: (id: string | null) => {
    if (id) {
      localStorage.setItem(STORAGE_KEY, id);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
    set({ selectedAccountId: id });
  },
  isCreateAccountModalOpen: false,
  setCreateAccountModalOpen: (open: boolean) => set({ isCreateAccountModalOpen: open }),
  isAddTradeModalOpen: false,
  setAddTradeModalOpen: (open: boolean) => set({ isAddTradeModalOpen: open }),
  isCapitalEventsModalOpen: false,
  setCapitalEventsModalOpen: (open: boolean) => set({ isCapitalEventsModalOpen: open }),
  isQuickJumpOpen: false,
  setQuickJumpOpen: (open: boolean) => set({ isQuickJumpOpen: open }),
}));
