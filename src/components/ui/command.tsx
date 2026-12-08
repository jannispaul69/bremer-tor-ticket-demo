"use client";
import * as React from "react";
import { Command as C } from "cmdk";
import { SearchIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";

function Command({ className, ...props }: React.ComponentProps<typeof C>) {
  return <C className={cn("flex h-full w-full flex-col overflow-hidden rounded-xl bg-popover text-popover-foreground", className)} {...props} />;
}

function CommandDialog({ title = "Suchen", description = "Seite oder Aktion suchen", filter, children, ...props }: React.ComponentProps<typeof Dialog> & { title?: string; description?: string; filter?: React.ComponentProps<typeof C>["filter"] }) {
  return (
    <Dialog {...props}>
      <DialogContent className="overflow-hidden p-0 max-w-xl" showClose={false}>
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">{description}</DialogDescription>
        <Command filter={filter} className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground">
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  );
}

function CommandInput({ className, ...props }: React.ComponentProps<typeof C.Input>) {
  return (
    <div className="flex h-14 items-center gap-3 border-b px-4">
      <SearchIcon className="size-5 shrink-0 opacity-50" />
      <C.Input className={cn("ad-bare flex h-12 w-full bg-transparent text-base outline-hidden placeholder:text-muted-foreground", className)} {...props} />
    </div>
  );
}
const CommandList = ({ className, ...p }: React.ComponentProps<typeof C.List>) => <C.List className={cn("max-h-[60vh] scroll-py-1 overflow-x-hidden overflow-y-auto p-1.5", className)} {...p} />;
const CommandEmpty = (p: React.ComponentProps<typeof C.Empty>) => <C.Empty className="py-8 text-center text-sm text-muted-foreground" {...p} />;
const CommandGroup = ({ className, ...p }: React.ComponentProps<typeof C.Group>) => <C.Group className={cn("overflow-hidden", className)} {...p} />;
function CommandItem({ className, ...props }: React.ComponentProps<typeof C.Item>) {
  return (
    <C.Item
      className={cn("relative flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm outline-hidden select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg]:text-muted-foreground", className)}
      {...props}
    />
  );
}

export { Command, CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem };
