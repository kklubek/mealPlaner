"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  ArrowRightLeft,
  BookOpen,
  Copy,
  MoreHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface EntryActionsMenuProps {
  mealTitle: string;
  onMove: () => void;
  onSwapFromDb: () => void;
  onRegenerateAi: () => void;
  onCopy: () => void;
  onDelete: () => void;
}

interface MenuCoords {
  top: number;
  left: number;
  openUpward: boolean;
}

const MENU_WIDTH = 224;
const ESTIMATED_MENU_HEIGHT = 248;

export function EntryActionsMenu({
  mealTitle,
  onMove,
  onSwapFromDb,
  onRegenerateAi,
  onCopy,
  onDelete,
}: EntryActionsMenuProps) {
  const [open, setOpen] = React.useState(false);
  const [coords, setCoords] = React.useState<MenuCoords | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const menuRef = React.useRef<HTMLDivElement | null>(null);
  const menuId = React.useId();

  const updatePosition = React.useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward =
      spaceBelow < ESTIMATED_MENU_HEIGHT && rect.top > ESTIMATED_MENU_HEIGHT;

    const clampedLeft = Math.max(
      8,
      Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8),
    );
    const top = openUpward
      ? Math.max(8, rect.top - 6)
      : Math.min(window.innerHeight - 8, rect.bottom + 6);

    setCoords({ top, left: clampedLeft, openUpward });
  }, []);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    updatePosition();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleCloseOnViewportChange = () => {
      setOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown, {
      passive: true,
    });
    window.addEventListener("resize", handleCloseOnViewportChange);
    window.addEventListener("scroll", handleCloseOnViewportChange, true);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      window.removeEventListener("resize", handleCloseOnViewportChange);
      window.removeEventListener("scroll", handleCloseOnViewportChange, true);
    };
  }, [open, updatePosition]);

  function runAction(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Więcej akcji dla: ${mealTitle}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title="Więcej akcji"
        onClick={(event) => {
          event.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={cn(
          "flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--secondary)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
          open && "bg-[var(--secondary)] text-[var(--foreground)]",
        )}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && coords && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label={`Akcje dla posiłku ${mealTitle}`}
              style={{
                position: "fixed",
                top: coords.top,
                left: coords.left,
                width: MENU_WIDTH,
                transform: coords.openUpward ? "translateY(-100%)" : undefined,
              }}
              className="z-50 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] p-1.5 shadow-xl animate-[dialog-fade-in_120ms_ease-out]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => runAction(onMove)}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)] focus-visible:bg-[var(--secondary)] focus-visible:outline-none"
              >
                <ArrowRightLeft
                  className="h-3.5 w-3.5 shrink-0 text-[var(--muted-foreground)]"
                  aria-hidden="true"
                />
                Przenieś na inny dzień
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => runAction(onSwapFromDb)}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)] focus-visible:bg-[var(--secondary)] focus-visible:outline-none"
              >
                <BookOpen
                  className="h-3.5 w-3.5 shrink-0 text-[var(--muted-foreground)]"
                  aria-hidden="true"
                />
                Zamień z bazy potraw
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => runAction(onRegenerateAi)}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-50 focus-visible:bg-emerald-50 focus-visible:outline-none"
              >
                <Sparkles
                  className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]"
                  aria-hidden="true"
                />
                Wygeneruj ponownie z AI
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => runAction(onCopy)}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)] focus-visible:bg-[var(--secondary)] focus-visible:outline-none"
              >
                <Copy
                  className="h-3.5 w-3.5 shrink-0 text-[var(--muted-foreground)]"
                  aria-hidden="true"
                />
                Kopiuj na kolejny dzień
              </button>

              <div className="my-1 h-px bg-[var(--border)]" role="separator" />

              <button
                type="button"
                role="menuitem"
                onClick={() => runAction(onDelete)}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--destructive)] transition-colors hover:bg-red-50 focus-visible:bg-red-50 focus-visible:outline-none"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Usuń z kalendarza
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
