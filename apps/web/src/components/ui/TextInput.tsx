import { InputHTMLAttributes, forwardRef } from "react";
import { cn } from "@/utils/cn";

type TextInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string;
};

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  ({ className, label, error, id, ...props }, ref) => {
    const inputId = id ?? props.name;
    return (
      <div className="space-y-1">
        {label ? (
          <label htmlFor={inputId} className="text-sm font-medium text-black dark:text-white">
            {label}
          </label>
        ) : null}
        <input
          id={inputId}
          ref={ref}
          className={cn(
            "w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black dark:border-white dark:bg-black dark:text-white dark:focus:ring-white",
            error && "border-rose-400 focus:ring-rose-200 dark:border-rose-400",
            className,
          )}
          {...props}
        />
        {error ? <p className="text-xs text-rose-500">{error}</p> : null}
      </div>
    );
  },
);

TextInput.displayName = "TextInput";

