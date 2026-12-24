import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

export type AchievementId =
  | 'first_victory'
  | 'perfect_six'
  | 'triple_capture'
  | 'comeback_champion'
  | 'strategic_master'
  | 'four_tokens_home'
  | 'winning_streak'
  | 'first_blood'
  | 'homecoming';

export interface PlayerState {
  name: string;
  level: number;
  xp: number;
  xpToNext: number;
  rank: string;
  totalMatches: number;
  wins: number;
  captures: number;
  achievements: AchievementId[];
  cosmetics: {
    tokenSkin: string;
    diceSkin: string;
    boardTheme: string;
    avatar: string;
  };
  isGuest: boolean;
  setName: (name: string) => void;
  addXP: (amount: number) => { leveledUp: boolean; newLevel: number };
  unlockAchievement: (id: AchievementId) => void;
  recordMatch: (won: boolean, xp: number, achievements: AchievementId[]) => void;
  reset: () => void;
}

const ACHIEVEMENT_NAMES: Record<AchievementId, string> = {
  first_victory: 'First Victory',
  perfect_six: 'Perfect Six',
  triple_capture: 'Triple Capture',
  comeback_champion: 'Comeback Champion',
  strategic_master: 'Strategic Master',
  four_tokens_home: 'Four Tokens Home',
  winning_streak: 'Winning Streak',
  first_blood: 'First Blood',
  homecoming: 'Homecoming',
};

export const usePlayerStore = create<PlayerState>()(
  persist(
    (set, get) => ({
      name: 'Player',
      level: 1,
      xp: 0,
      xpToNext: 100,
      rank: 'Novice',
      totalMatches: 0,
      wins: 0,
      captures: 0,
      achievements: [],
      cosmetics: {
        tokenSkin: 'Classic',
        diceSkin: 'Standard',
        boardTheme: 'Neon',
        avatar: '👤',
      },
      isGuest: true,

      setName: (name) => set({ name }),

      addXP: (amount) => {
        const { xp, level, xpToNext } = get();
        let newXP = xp + amount;
        let newLevel = level;
        let newXPToNext = xpToNext;
        let leveledUp = false;
        while (newXP >= newXPToNext) {
          newXP -= newXPToNext;
          newLevel += 1;
          newXPToNext = Math.floor(newXPToNext * 1.25);
          leveledUp = true;
        }
        set({ xp: newXP, level: newLevel, xpToNext: newXPToNext });
        return { leveledUp, newLevel };
      },

      unlockAchievement: (id) => {
        const { achievements } = get();
        if (!achievements.includes(id)) {
          set({ achievements: [...achievements, id] });
        }
      },

      recordMatch: (won, xp, achievements) => {
        const { totalMatches, wins, achievements: existing } = get();
        achievements.forEach((a) => {
          if (!existing.includes(a)) get().unlockAchievement(a);
        });
        const { leveledUp, newLevel } = get().addXP(xp);
        set({
          totalMatches: totalMatches + 1,
          wins: won ? wins + 1 : wins,
          rank: newLevel >= 20 ? 'Grandmaster' : newLevel >= 15 ? 'Master' : newLevel >= 10 ? 'Expert' : newLevel >= 5 ? 'Skilled' : 'Novice',
        });
        return { leveledUp, newLevel };
      },

      reset: () => set({
        name: 'Player',
        level: 1,
        xp: 0,
        xpToNext: 100,
        rank: 'Novice',
        totalMatches: 0,
        wins: 0,
        captures: 0,
        achievements: [],
        isGuest: true,
      }),
    }),
    {
      name: 'ludoverse-player',
      storage: createJSONStorage(() => localStorage),
    }
  )
);

export function achievementDisplayName(id: AchievementId): string {
  return ACHIEVEMENT_NAMES[id] ?? id;
}
