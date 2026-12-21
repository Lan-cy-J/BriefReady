import { cn } from "@/shared/utils";
export function Textarea({
  className,
  ...props
}: React.ComponentProps<"textarea">) {
  return <textarea className={cn("field", className)} {...props} />;
}
