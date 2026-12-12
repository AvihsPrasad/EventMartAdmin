"use client";

// Twin of ../EventMartVendor/components/ThemeToggle.tsx: keep both in step.
import { useEffect, useRef, useState } from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { THEME_COOKIE, type ThemePref } from "@/lib/theme";

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

const systemTheme = () => (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark");

function apply(pref: ThemePref) {
  const root = document.documentElement;
  root.dataset.themePref = pref;
  root.dataset.theme = pref === "system" ? systemTheme() : pref;
  document.cookie = `${THEME_COOKIE}=${pref}; path=/; max-age=31536000; samesite=lax`;
}

/** Sun / moon button with a Light · Dark · System menu. The choice is remembered in a cookie. */
export function ThemeToggle({ initial, className = "", align = "right" }: { initial: ThemePref; className?: string; align?: "left" | "right" }) {
  const [pref, setPref] = useState<ThemePref>(initial);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // Follow the OS while on "system".
  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (p: ThemePref) => {
    apply(p);
    setPref(p);
    setOpen(false);
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Theme: ${OPTIONS.find((o) => o.value === pref)?.label}`}
        className={`relative flex items-center justify-center ${className}`}
      >
        {/* Icon follows the theme actually shown (CSS), so "system" is right without reading the DOM in render. */}
        <Sun size={19} aria-hidden className="theme-icon-light" />
        <Moon size={19} aria-hidden className="theme-icon-dark" />
      </button>
      {open ? (
        <div role="menu" aria-label="Theme" className={`absolute top-full z-50 mt-2 w-44 rounded-2xl border border-line bg-card p-1.5 shadow-2xl shadow-black/30 ${align === "right" ? "right-0" : "left-0"}`}>
          {OPTIONS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="menuitemradio"
              aria-checked={pref === value}
              onClick={() => choose(value)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-white/[0.06] ${pref === value ? "text-white" : "text-fg/80"}`}
            >
              <Icon size={16} aria-hidden /> <span className="flex-1">{label}</span>
              {pref === value ? <Check size={15} aria-hidden /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
