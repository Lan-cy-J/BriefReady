import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/shared/utils";
export const buttonVariants = cva("btn", {
  variants: {
    variant: {
      default: "primary",
      outline: "outline-btn",
      ghost: "ghost",
      destructive: "danger",
    },
    size: { default: "", sm: "small", icon: "icon" },
  },
  defaultVariants: { variant: "default", size: "default" },
});
export function Button({
  variant,
  size,
  asChild,
  className,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : "button";
  return (
    <Component
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
