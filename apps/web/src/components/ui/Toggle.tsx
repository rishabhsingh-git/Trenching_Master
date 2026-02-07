import { InputHTMLAttributes } from "react";
import { cn } from "@/utils/cn";

type ToggleProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
};

export function Toggle({ label, className, ...props }: ToggleProps) {
  return (
    <label className={cn("flex items-center gap-3 cursor-pointer", className)}>
      <div className="relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus-within:outline-none focus-within:ring-2 focus-within:ring-black focus-within:ring-offset-2 dark:focus-within:ring-white">
        <input
          type="checkbox"
          className="peer sr-only"
          {...props}
        />
        <div className="h-6 w-11 rounded-full bg-neutral-300 transition-colors peer-checked:bg-black peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-black peer-focus:ring-offset-2 dark:bg-neutral-700 dark:peer-checked:bg-white dark:peer-focus:ring-white" />
        <div className="absolute left-1 top-1 h-4 w-4 rounded-full bg-white transition-transform peer-checked:translate-x-5 dark:bg-black" />
      </div>
      {label && <span className="text-sm text-black dark:text-white">{label}</span>}
    </label>
  );
}

