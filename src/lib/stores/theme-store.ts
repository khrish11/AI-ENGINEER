import { create } from "zustand";
import { persist } from "zustand/middleware";

type Theme = "dark" | "light" | "system";

interface ThemeStore {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

function initialTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  try {
    const saved = window.localStorage.getItem("ai-engineer-os:appearance");
    if (!saved) return "dark";
    const parsed = JSON.parse(saved) as { state?: { theme?: Theme } };
    if (parsed.state?.theme === "light" || parsed.state?.theme === "dark" || parsed.state?.theme === "system") {
      return parsed.state.theme;
    }
  } catch {
    // Keep the safe default if malformed storage is encountered.
  }
  return "dark";
}

export const useThemeStore = create<ThemeStore>()(persist(
  (set) => ({ theme: initialTheme(), setTheme: (theme) => set({ theme }) }),
  { name: "ai-engineer-os:appearance", skipHydration: true, partialize: ({ theme }) => ({ theme }) },
));
