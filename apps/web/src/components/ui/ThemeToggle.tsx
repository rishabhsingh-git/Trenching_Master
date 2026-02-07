import { useTheme } from "@/store/themeStore";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex h-7 w-12 items-center rounded-full border border-black bg-white/80 px-1 shadow-sm transition hover:bg-white dark:border-white/70 dark:bg-black/70"
    >
      <span
        className={`h-5 w-5 rounded-full bg-black transition-transform dark:bg-white ${
          theme === "dark" ? "translate-x-4" : "translate-x-0"
        }`}
      />
    </button>
  );
}

