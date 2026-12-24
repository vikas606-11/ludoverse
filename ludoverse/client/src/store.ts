import { create } from 'zustand';
import { createGame, reduce } from '../../shared/engine';
import type { Action, GameState, PlayerSetup } from '../../shared/types';

/** Lightweight Zustand store for local / vs-computer games. The engine stays React-free. */
interface LocalStore {
  state: GameState | null; error?: string;
  init: (setups: PlayerSetup[]) => void;
  dispatch: (a: Action) => void;
}
export const useLocalStore = create<LocalStore>((set, get) => ({
  state: null,
  init: (setups) => set({ state: createGame(setups), error: undefined }),
  dispatch: (a) => {
    const s = get().state;
    if (!s) return;
    const r = reduce(s, a);
    if (r.error) set({ error: r.error }); else set({ state: r.state, error: undefined });
  },
}));
