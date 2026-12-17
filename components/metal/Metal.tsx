import type { ButtonHTMLAttributes } from "react";

export type Tone = "deep" | "teal" | "silver" | "danger";

/** Поверхность металла. Кладётся первым ребёнком в элемент с классом metal. */
export function MetalSkin({ tone = "teal" }: { tone?: Tone }) {
  return <canvas className="metal-skin" data-tone={tone} aria-hidden width={1} height={1} />;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; size?: "md" | "lg" } & { [k: `data-${string}`]: string | undefined };

export function MetalButton({ tone = "teal", size = "md", className = "", children, ...rest }: BtnProps) {
  return (
    <button {...rest} className={`metal metal-${tone} btn ${size === "lg" ? "btn-lg" : ""} ${className}`}>
      <MetalSkin tone={tone} />
      <span>{children}</span>
    </button>
  );
}
