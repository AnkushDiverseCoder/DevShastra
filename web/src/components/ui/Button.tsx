import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";

import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "dark";
type Size = "md" | "sm";

const variantClass = (v: Variant) => `btn-${v}`;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; icon?: ReactNode };

/** A button. Variants: primary (violet), dark (black pill CTA), secondary (outlined), ghost, danger. */
export function Button({ variant = "secondary", size = "md", icon, className, children, type = "button", ...rest }: ButtonProps) {
  return (
    <button type={type} className={cn(variantClass(variant), size === "sm" && "btn-sm", className)} {...rest}>
      {icon}
      {children}
    </button>
  );
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size; icon?: ReactNode };

/** A link that looks like a button. */
export function ButtonLink({ variant = "secondary", size = "md", icon, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={cn(variantClass(variant), size === "sm" && "btn-sm", className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}
