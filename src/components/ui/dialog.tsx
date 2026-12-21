"use client";
import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { Button } from "./button";
export const Dialog = D.Root,
  DialogTrigger = D.Trigger,
  DialogTitle = D.Title,
  DialogDescription = D.Description,
  DialogClose = D.Close;
export function DialogContent({
  children,
  className = "",
}: React.ComponentProps<"div">) {
  return (
    <D.Portal>
      <D.Overlay className="shade" />
      <D.Content className={"modal " + className}>
        {children}
        <D.Close asChild>
          <Button
            variant="ghost"
            size="icon"
            className="dismiss"
            aria-label="Close"
          >
            <X />
          </Button>
        </D.Close>
      </D.Content>
    </D.Portal>
  );
}
