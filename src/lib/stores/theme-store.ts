import { create } from "zustand";
import { persist } from "zustand/middleware";

type Theme = "dark" | "light" | "system";

interface ThemeStore {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

export const useThemeStore = create<ThemeStore>()(persist(
  (set) => ({ theme: "dark", setTheme: (theme) => set({ theme }) }),
  { name: "ai-engineer-os:appearance", skipHydration: true, partialize: ({ theme }) => ({ theme }) },
));
