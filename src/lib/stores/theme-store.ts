import { create } from "zustand";
import { persist } from "zustand/middleware";

type Theme = "dark" | "light" | "system";

interface ThemeStore {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

function initialTheme(): Theme {
  // Server rendering and the first client render must use the same snapshot.
  // The persisted preference is rehydrated after hydration by ThemeProvider.
  return "dark";
}

export const useThemeStore = create<ThemeStore>()(persist(
  (set) => ({ theme: initialTheme(), setTheme: (theme) => set({ theme }) }),
  { name: "ai-engineer-os:appearance", skipHydration: true, partialize: ({ theme }) => ({ theme }) },
));
