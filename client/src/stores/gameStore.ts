import { create } from 'zustand';
import type { GameState, Action, PlayerSetup } from '@/shared/types';
import { createGame, reduce } from '@/shared/engine';
import { aiAction } from '@/shared/ai';
import { COLORS } from '@/shared/config';

interface GameStore {
  state: GameState | null;
  setups: PlayerSetup[];
  mode: 'classic' | 'power';
  vsAI: boolean;
  currentPlayerName: string;
  error: string | null;
  init: (setups: PlayerSetup[], mode: 'classic' | 'power', vsAI: boolean, playerName: string) => void;
  dispatch: (a: Action) => void;
  aiTurn: () => void;
  reset: () => void;
  setMode: (m: 'classic' | 'power') => void;
  setError: (e: string | null) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  state: null,
  setups: [],
  mode: 'power',
  vsAI: false,
  currentPlayerName: 'Player',
  error: null,

  init: (setups, mode, vsAI, playerName) => {
    const g = createGame(setups);
    set({ state: g, setups, mode, vsAI, currentPlayerName: playerName, error: null });
  },

  dispatch: (a) => {
    const { state } = get();
    if (!state) return;
    const res = reduce(state, a);
    if (res.error) {
      set({ error: res.error });
      return;
    }
    set({ state: res.state, error: null });
    // AI turn after human action
    const { vsAI } = get();
    if (vsAI && res.state.phase !== 'over') {
      const me = res.state.players[res.state.turn];
      if (me.isAI) {
        setTimeout(() => {
          const cur = get().state;
          if (!cur) return;
          const aiRes = reduce(cur, aiAction(cur));
          if (aiRes.error) return;
          set({ state: aiRes.state });
        }, 500);
      }
    }
  },

  aiTurn: () => {
    const { state } = get();
    if (!state) return;
    const res = reduce(state, aiAction(state));
    if (!res.error) set({ state: res.state });
  },

  reset: () => set({ state: null, error: null }),

  setMode: (m) => set({ mode: m }),

  setError: (e) => set({ error: e }),
}));
