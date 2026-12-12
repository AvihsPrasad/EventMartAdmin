/** "EM" monogram (rose ring on burgundy, same as the app icon). */
export function Monogram({ size = 44 }: { size?: number }) {
  return (
    <div
      className="brand-fixed flex shrink-0 items-center justify-center rounded-full border-2 border-brand-secondary bg-brand font-semibold text-brand-secondary shadow-[0_8px_24px_-8px_rgba(164,36,59,0.8)]"
      style={{ width: size, height: size, fontSize: size * 0.34 }}
      aria-hidden
    >
      EM
    </div>
  );
}

export function Logo({ subtitle }: { subtitle?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <Monogram size={40} />
      <div className="leading-tight">
        <div className="text-lg font-semibold text-white">
          Event<span className="text-brand-secondary">Mart</span>
        </div>
        {subtitle ? <div className="text-xs text-muted">{subtitle}</div> : null}
      </div>
    </div>
  );
}

/** Brand wedding-rings loader. */
export function RingsLoader({ size = 48, label = "Loading" }: { size?: number; label?: string }) {
  return (
    <svg width={size} height={size * 0.62} viewBox="0 0 52 32" role="img" aria-label={label}>
      <circle className="ring-a" cx="19" cy="17" r="11" fill="none" stroke="#E5628A" strokeWidth="3.5" />
      <circle className="ring-b" cx="33" cy="17" r="11" fill="none" stroke="#EFB8C8" strokeWidth="3.5" />
      <path className="ring-b" d="M30 4.5 l3 -3 l3 3 l-3 2.5z" fill="#EFB8C8" />
    </svg>
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-sm text-muted">
      <RingsLoader size={56} />
      <span>{label}</span>
    </div>
  );
}
