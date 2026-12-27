/** Una hoja con la punta doblada, tallada como las demás piezas. */
export const Sheet = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 120 150" aria-hidden className={className}>
    <path d="M6 6H82L114 38V150H6z" fill="#fff" /><path d="M82 6L114 38H82z" fill="#0bd4f9" /><path d="M82 38H114L98 54z" fill="#dbeafc" />
    <path d="M22 34H64V46H22z" fill="#0a8fea" /><path d="M22 34H64L22 46z" fill="#14a5ef" />
    <path d="M22 64H98M22 80H98M22 96H78M22 118H98M22 134H90" stroke="#c9d9ec" strokeWidth="6" />
  </svg>
);
