/** The Byterush mark, three download lanes that make one arrow (branding/mark.svg), on its orange tile. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span className="logo" style={{ width: size, height: size, borderRadius: size * 0.27 }}>
      <Mark size={size * 0.65} />
    </span>
  );
}

export function Mark({ size }: { size: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path d="M12 17H23.3V53.3L4 34H12ZM26.3 6H37.7V56.3L32 62L26.3 56.3ZM40.7 17H52V34H60L40.7 53.3Z" />
    </svg>
  );
}
