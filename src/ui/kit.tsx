"use client";

import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";
import { UserError } from "@/core/media";
import type { Clip } from "@/core/types";

const paths = {
  camera: "M3 5h12v14H3z M15 10l6-4v12l-6-4",
  upload: "M12 16V3m-6 6 6-6 6 6M3 15v6h18v-6",
  play: "M6 3v18l15-9z",
  pause: "M7 4h2v16H7zM15 4h2v16h-2z",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  up: "M5 15l7-7 7 7",
  down: "M5 9l7 7 7-7",
  plus: "M4 12h16M12 4v16",
  check: "M3 12l6 6L21 6",
  close: "M5 5l14 14M19 5 5 19",
  download: "M12 3v13m-6-6 6 6 6-6M3 16v5h18v-5",
  copy: "M9 9h12v12H9zM15 6V3H3v12h3",
  share: "M12 15V2M7 7l5-5 5 5M7 10H4v11h16V10h-3",
  flip: "M3 10a9 9 0 0 1 16-4l2 3m0-6v6h-6M21 14a9 9 0 0 1-16 4l-2-3m0 6v-6h6",
  reels: "M3 4h18v16H3zM3 9h18M11 4 8 9m10-5-3 5",
  menu: "M3 6h18M3 12h18M3 18h18",
  arrow: "M3 12h18m-7-7 7 7-7 7",
  back: "M21 12H3m7-7-7 7 7 7",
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
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

interface ButtonProps extends ComponentProps<"button"> {
  variant?: "primary" | "secondary" | "quiet" | "danger";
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
export function Tab({ n, active = false }: { n: number; active?: boolean }) {
  return (
    <span className={`line-tab ${active ? "current" : ""}`}>{String(n).padStart(2, "0")}</span>
  );
}
type ContentProps = { children?: ReactNode };
export function StepHead({ title, children }: ContentProps & { title: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-baseline gap-x-5 gap-y-2 md:mb-7">
      <h1 className="font-display text-[clamp(3rem,5vw,4rem)] leading-none font-bold tracking-tight">
        {title}
      </h1>
      {children && <div className="text-soft">{children}</div>}
    </div>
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
      className={`my-3 flex flex-wrap items-center justify-between gap-2 border-l-4 bg-white px-4 py-3 text-sm ${tone === "error" ? "border-rec text-rec" : "border-signal"}`}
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
      el.parentElement?.style.setProperty("--bar-height", el.offsetHeight + "px"),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="h-[var(--bar-height,88px)] md:contents">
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
      className="flex rounded-sm border border-rule bg-white p-0.5"
    >
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          aria-pressed={value === o.value}
          className="min-h-11 flex-1 rounded-[4px] px-2 text-sm font-semibold aria-pressed:bg-ink aria-pressed:text-white"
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
      className="group flex min-h-11 w-full items-center justify-between gap-3 text-sm font-semibold"
    >
      {label}
      <span className="w-11 rounded-full bg-soft p-1 group-aria-checked:bg-signal">
        <span className="block size-4 rounded-full bg-white transition-transform group-aria-checked:translate-x-5 group-aria-checked:bg-ink" />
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
    <label className="block text-sm font-semibold">
      {label}
      <span className="float-right font-mono font-normal">{format?.(value) ?? value}</span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={format?.(value)}
        className="block h-11 w-full accent-ink"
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
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[90dvh] w-[min(30rem,94vw)] rounded-sm bg-white p-5 text-ink"
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id={id} className="font-display text-3xl font-bold">
          {title}
        </h2>
        <IconButton label="Close dialog" onClick={onClose}>
          <Icon name="close" />
        </IconButton>
      </div>
      {open && children}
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
