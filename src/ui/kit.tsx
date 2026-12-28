"use client";

import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";
import { UserError } from "@/core/media";
import type { Clip } from "@/core/types";

const paths = {
  camera: "M6 6h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zM15 11l5-3q1-.5 1 .6v6.8q0 1.1-1 .6l-5-3",
  upload: "M12 15V4m-5 5 5-5 5 5M4 15v2a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-2",
  play: "M7 5.5v13q0 1.5 1.3.8l11-6.5q1-.8 0-1.6l-11-6.5Q7 4 7 5.5z",
  pause: "M7 4h2v16H7zM15 4h2v16h-2z",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  up: "M5 15l7-7 7 7",
  down: "M5 9l7 7 7-7",
  plus: "M4 12h16M12 4v16",
  check: "M3 12l6 6L21 6",
  close: "M5 5l14 14M19 5 5 19",
  download: "M12 4v11m-5-5 5 5 5-5M4 15v2a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-2",
  copy: "M12 9h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3zM15 6a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v6a3 3 0 0 0 3 3",
  share: "M12 15V3M8 7l4-4 4 4M7 11a3 3 0 0 0-3 3v4a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-4a3 3 0 0 0-3-3",
  film: "M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 4v16M16 4v16M4 12h16M4 8h4M4 16h4M16 8h4M16 16h4",
  text: "M5 7V5h14v2M12 5v14m-3 0h6",
  flip: "M3 10a9 9 0 0 1 16-4l2 3m0-6v6h-6M21 14a9 9 0 0 1-16 4l-2-3m0 6v-6h6",
  arrow: "M3 12h18m-7-7 7 7-7 7",
  back: "M21 12H3m7-7-7 7 7 7",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  next: "M9 5l7 7-7 7",
  mic: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  picture: "M6 4h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM3 16l5-5 5 5 3-3 5 5M15.5 9h.01",
  music: "M9 18V6l11-2v12M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  person: "M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21a8 8 0 0 1 16 0",
  chat: "M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 11h.01M12 11h.01M16 11h.01",
  globe: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM3 12h18M12 3q8 9 0 18-8-9 0-18",
  shorter: "M4 7h16M4 12h10M4 17h5",
  bolt: "M13 3 5 14h6l-1 7 8-11h-6l1-7z",
  plain: "M4 17 8 6l4 11M5.5 13h5M15 17v-6M15 14a3 3 0 1 1 6 0 3 3 0 0 1-6 0z",
  note: "M5 4h14v11l-5 5H5zM19 15h-5v5M8 9h8M8 13h4",
  book: "M12 6q-3-2-8-2v14q5 0 8 2 3-2 8-2V4q-5 0-8 2zM12 6v14",
  flag: "M5 21V4q4-2 7 0t7 0v10q-4 2-7 0t-7 0",
  swap: "M4 8h14m-4-4 4 4-4 4M20 16H6m4-4-4 4 4 4",
  phone: "M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 18h2",
  spark: "M12 3q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9z",
};
export type IconName = keyof typeof paths;
export function Icon({
  name,
  size = 18,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "more" ? 3.5 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

interface ButtonProps extends ComponentProps<"button"> {
  variant?: "primary" | "dark" | "record" | "secondary" | "quiet" | "danger";
  size?: "md" | "lg";
  busy?: boolean;
}
export function Button({
  variant = "secondary",
  size = "md",
  busy,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      aria-busy={busy}
      disabled={disabled || busy}
      className={`control ${variant} ${size} ${className}`}
    >
      {busy && <span className="spinner" />}
      {children}
    </button>
  );
}
export function IconButton({
  label,
  variant = "quiet",
  className = "",
  ...props
}: ButtonProps & { label: string }) {
  return (
    <Button
      aria-label={label}
      title={label}
      variant={variant}
      className={`icon-button ${className}`}
      {...props}
    />
  );
}
const guards: (() => void)[] = [];

/** Gives Back an entry to use up, so it cannot leave the app while something is open. */
function holdBack() {
  if (!guards.length || history.state?.guard) return;
  history.pushState({ ...history.state, guard: true }, "", location.href);
}

/** While mounted, the browser's Back button calls this instead of changing step. */
export function useBackGuard(onBack: () => void) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    const guard = () => latest.current();
    guards.push(guard);
    holdBack();
    return () => void guards.splice(guards.indexOf(guard), 1);
  }, []);
}
/** Runs the topmost guard. False when nothing is in the way. */
export function guardBack(): boolean {
  const top = guards.at(-1);
  top?.();
  // Still open, because the person chose to stay: hold the next Back too.
  if (top) setTimeout(holdBack, 50);
  return !!top;
}

const isMac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);
/** The keys that paste, shown only to people with a mouse, who are likely to have them. */
export function PasteHint({ lead }: { lead: "Paste" | "or paste" }) {
  return (
    <span className="hidden text-sm font-normal text-umber pointer-fine:block">
      {lead} it with {isMac() ? "⌘V" : "Ctrl+V"}
    </span>
  );
}

/** Takes files that are pasted anywhere on the page: a screenshot, or a picture or video copied in the Finder. */
export function usePastedFiles(onFiles: (files: File[]) => void, on = true) {
  const latest = useRef(onFiles);
  useEffect(() => {
    latest.current = onFiles;
  });
  useEffect(() => {
    if (!on) return;
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => /^(image|video)\//.test(f.type));
      // Text copied from a document can bring a picture of itself along; in a field, the text is what was meant.
      const typing = e.target instanceof Element && e.target.closest("input, textarea") && e.clipboardData?.getData("text/plain");
      if (!files.length || typing || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      // The clipboard calls every screenshot the same.
      latest.current(files.map((f) => (f.name === "image.png" ? new File([f], "Pasted screenshot.png", { type: f.type }) : f)));
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, [on]);
}

type ContentProps = { children?: ReactNode };

/** A step's name, and at most one small fact beside it. */
export function StepHead({ title, aside, children }: ContentProps & { title: string; aside?: ReactNode }) {
  return (
    <div className="mb-6">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="font-display text-[28px] leading-8 font-bold">{title}</h1>
        {aside && (
          <p role="status" className="text-sm text-soft tabular-nums">
            {aside}
          </p>
        )}
      </div>
      {children && <p className="mt-2 text-soft">{children}</p>}
    </div>
  );
}
export interface Tool {
  icon: IconName;
  /** One or two words: it is written under the icon. */
  label: string;
  act: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** For something that is open or on. */
  on?: boolean;
}
/** What can be done here, in sight: an icon and its name each. */
export function Tools({ label, tools, tight = false, className = "" }: { label: string; tools: readonly (Tool | false | null)[]; /** All on one row of a phone. */ tight?: boolean; className?: string }) {
  const shown = tools.filter((t): t is Tool => !!t);
  if (!shown.length) return null;
  return (
    <div role="group" aria-label={label} className={`grid gap-1.5 ${tight ? "auto-cols-fr grid-flow-col" : shown.length === 6 ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-[repeat(auto-fit,minmax(72px,1fr))]"} ${className}`}>
      {shown.map((t) => (
        <button
          key={t.label}
          type="button"
          disabled={t.disabled}
          aria-pressed={t.on}
          onClick={t.act}
          className={`tool ${tight ? "px-0! text-[11px]!" : ""} ${t.danger ? "text-rec" : ""}`}
        >
          <Icon name={t.icon} size={20} />
          {t.label}
        </button>
      ))}
    </div>
  );
}
/** One line of a list: opens something, or does it. */
export function Row({
  icon,
  label,
  detail,
  danger = false,
  ...props
}: ComponentProps<"button"> & { icon: IconName; label: string; detail?: string; danger?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`flex min-h-14 w-full items-center gap-4 text-left font-semibold ${danger ? "text-rec" : ""}`}
    >
      <Icon name={icon} size={22} className="shrink-0" />
      <span className="min-w-0 flex-1">
        {label}
        {detail && <span className="block truncate text-sm font-normal text-soft">{detail}</span>}
      </span>
      {detail && <Icon name="next" className="shrink-0 text-soft" />}
    </button>
  );
}
export function Notice({
  tone,
  children,
  action,
}: ContentProps & { tone: "info" | "error"; action?: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`my-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-sm ${tone === "error" ? "bg-blush text-[#8f1c17]" : "bg-mist"}`}
    >
      <div className="flex-1 basis-48">{children}</div>
      {action}
    </div>
  );
}
export function ActionBar({ children }: ContentProps) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const observer = new ResizeObserver(() =>
      el.parentElement?.style.setProperty("--bar-height", el.offsetHeight - 18 + "px"),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="h-[var(--bar-height,96px)] shrink-0 short:h-auto md:contents">
      <div ref={bar} className="action-bar">
        {children}
      </div>
    </div>
  );
}
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex rounded-full bg-mist p-1"
    >
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          aria-pressed={value === o.value}
          className="min-h-11 flex-1 rounded-full px-2 text-soft transition-colors aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:shadow-[0_1px_4px_#17150f1f]"
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="group flex min-h-11 w-full items-center justify-between gap-3"
    >
      {label}
      <span className="w-14 rounded-full bg-[#8d8778] p-1 transition-colors group-aria-checked:bg-ink">
        <span className="block size-6 rounded-full bg-white transition-transform group-aria-checked:translate-x-6" />
      </span>
    </button>
  );
}
export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <label className="block">
      {label}
      <span className="float-right text-sm leading-6 text-soft tabular-nums">{format?.(value) ?? value}</span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={format?.(value)}
        className="mt-1 block h-9 w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  );
}
export function Dialog({
  open,
  onClose,
  title,
  children,
}: ContentProps & { open: boolean; onClose: () => void; title: string }) {
  return open ? (
    <OpenDialog onClose={onClose} title={title}>
      {children}
    </OpenDialog>
  ) : null;
}
function OpenDialog({ onClose, title, children }: ContentProps & { onClose: () => void; title: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useBackGuard(onClose);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="mx-auto mt-auto mb-0 max-h-[90dvh] w-full max-w-lg animate-rise rounded-t-[32px] bg-white p-6 pb-[calc(24px+env(safe-area-inset-bottom))] text-ink md:my-auto md:rounded-[32px]"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={id} className="font-display text-xl font-bold">
          {title}
        </h2>
        <IconButton label="Close dialog" className="-mr-3" onClick={onClose}>
          <Icon name="close" />
        </IconButton>
      </div>
      {children}
    </dialog>
  );
}
export function Poster({ clip }: { clip: Clip }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!clip.poster || !ref.current) return;
    const el = ref.current;
    const url = URL.createObjectURL(clip.poster);
    el.style.backgroundImage = `url("${url}")`;
    return () => {
      el.style.backgroundImage = "";
      URL.revokeObjectURL(url);
    };
  }, [clip.poster]);
  return (
    <span ref={ref} aria-hidden="true" className="block size-full bg-stage bg-cover bg-center" />
  );
}
export function timecode(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return [Math.floor(s / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
}
function errorText(error: unknown): string {
  return error instanceof UserError ? error.message : "Something went wrong. Please try again.";
}
export function useErrorText() {
  return errorText;
}
