/** Ollie’s portrait, cropped from the companion sheet. Waves when hovered or greeting. */
export function Ollie({ size = 64, greeting = false }: { size?: number; greeting?: boolean }) {
  return <span className={`ollie${greeting ? ' ollie-greeting' : ''}`} style={{ width: size, height: size * 208 / 192 }} aria-hidden="true" />;
}
