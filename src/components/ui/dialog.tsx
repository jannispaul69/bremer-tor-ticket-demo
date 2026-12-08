"use client";
import * as React from "react";
import { Dialog as D } from "radix-ui";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const Dialog = D.Root;
const DialogTrigger = D.Trigger;
const DialogClose = D.Close;

function DialogContent({ className, children, showClose = true, ...props }: React.ComponentProps<typeof D.Content> & { showClose?: boolean }) {
  return (
    <D.Portal>
      <D.Overlay className="ad-ui fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
      <D.Content
        className={cn(
          "ad-ui fixed top-[12vh] left-1/2 z-50 grid w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 gap-4 rounded-xl border bg-background p-6 shadow-2xl duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
          className,
        )}
        {...props}
      >
        {children}
        {showClose && (
          <D.Close className="absolute top-4 right-4 rounded-sm opacity-70 transition-opacity hover:opacity-100 cursor-pointer">
            <XIcon className="size-4" /><span className="sr-only">Schließen</span>
          </D.Close>
        )}
      </D.Content>
    </D.Portal>
  );
}
const DialogTitle = (p: React.ComponentProps<typeof D.Title>) => <D.Title className={cn("text-lg font-semibold", p.className)} {...p} />;
const DialogDescription = (p: React.ComponentProps<typeof D.Description>) => <D.Description className={cn("text-sm text-muted-foreground", p.className)} {...p} />;

export { Dialog, DialogTrigger, DialogClose, DialogContent, DialogTitle, DialogDescription };
