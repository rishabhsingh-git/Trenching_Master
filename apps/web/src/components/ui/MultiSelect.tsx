import { useState, useRef, useEffect } from "react";

interface MultiSelectProps {
  label: string;
  options: Array<{ value: string; label: string }>;
  selectedValues: string[];
  onChange: (values: string[]) => void;
  disabled?: boolean;
  error?: string;
  placeholder?: string;
  showSelectAll?: boolean;
  selectAllLabel?: string;
}

export function MultiSelect({
  label,
  options,
  selectedValues,
  onChange,
  disabled = false,
  error,
  placeholder = "Select options...",
  showSelectAll = false,
  selectAllLabel = "Select all"
}: MultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const toggleOption = (value: string) => {
    if (disabled) return;
    
    if (selectedValues.includes(value)) {
      onChange(selectedValues.filter(v => v !== value));
    } else {
      onChange([...selectedValues, value]);
    }
  };

  const allSelected = options.length > 0 && selectedValues.length === options.length;

  const selectedLabels = options
    .filter(opt => selectedValues.includes(opt.value))
    .map(opt => opt.label);

  return (
    <div className="space-y-1" ref={containerRef}>
      <label className="text-sm font-medium text-black dark:text-white">{label}</label>
      <div className="relative">
        <button
          type="button"
          onClick={() => !disabled && setIsOpen(!isOpen)}
          disabled={disabled}
          className={`w-full rounded-xl border border-black bg-white px-3 py-2 text-sm text-black outline-none transition focus:ring-2 focus:ring-black disabled:cursor-not-allowed disabled:bg-neutral-100 dark:border-white dark:bg-black dark:text-white dark:focus:ring-white dark:disabled:bg-neutral-900 ${
            error ? "border-rose-500 dark:border-rose-500" : ""
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={selectedLabels.length === 0 ? "text-neutral-500" : ""}>
              {selectedLabels.length === 0
                ? placeholder
                : selectedLabels.length === 1
                ? selectedLabels[0]
                : `${selectedLabels.length} selected`}
            </span>
            <span className="text-xs text-neutral-500">▼</span>
          </div>
        </button>
        {isOpen && (
          <div className="absolute z-50 mt-1 w-full rounded-xl border border-black bg-white shadow-lg dark:border-white dark:bg-black">
            <div className="max-h-60 overflow-y-auto p-2">
              {options.length === 0 ? (
                <div className="px-3 py-2 text-sm text-neutral-500">No options available</div>
              ) : (
                <>
                  {showSelectAll && options.length > 0 && (
                    <label
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
                    >
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={() => {
                          if (disabled) return;
                          if (allSelected) {
                            onChange([]);
                          } else {
                            onChange(options.map(o => o.value));
                          }
                        }}
                        className="h-4 w-4 rounded border-2 border-neutral-300 text-blue-600 focus:ring-2 focus:ring-blue-500 dark:border-neutral-600"
                      />
                      <span>{selectAllLabel}</span>
                    </label>
                  )}
                  {options.map((option) => {
                    const isSelected = selectedValues.includes(option.value);
                    return (
                      <label
                        key={option.value}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleOption(option.value)}
                          className="h-4 w-4 rounded border-2 border-neutral-300 text-blue-600 focus:ring-2 focus:ring-blue-500 dark:border-neutral-600"
                        />
                        <span className="text-sm">{option.label}</span>
                      </label>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        )}
      </div>
      {error ? <p className="text-xs text-rose-500">{error}</p> : null}
    </div>
  );
}

