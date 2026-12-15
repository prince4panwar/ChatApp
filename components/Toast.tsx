"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { Icon } from "@/components/icons";

type ToastVariant = "success" | "error" | "info";

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue>({ toast: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, variant: ToastVariant = "info") => {
    const id = Date.now() + Math.random();

    setItems((previous) => [...previous.slice(-2), { id, message, variant }]);
  }, []);

  useEffect(() => {
    if (!items.length) return;

    const timer = window.setTimeout(() => {
      setItems((previous) => previous.slice(1));
    }, 4200);

    return () => window.clearTimeout(timer);
  }, [items]);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}

      <div
        className="pointer-events-none fixed inset-x-0 bottom-5 z-[100] flex flex-col items-center gap-2 px-4"
        role="status"
        aria-live="polite"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className="animate-pop pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[13px] font-medium text-ink shadow-panel"
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full ${
                item.variant === "error"
                  ? "bg-danger-soft text-danger"
                  : item.variant === "success"
                    ? "bg-success/10 text-success"
                    : "bg-accent-soft text-accent"
              }`}
            >
              <Icon
                name={
                  item.variant === "error"
                    ? "x"
                    : item.variant === "success"
                      ? "check"
                      : "info"
                }
                size={13}
              />
            </span>

            <span className="leading-snug">{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
