"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      // Scrim, not a blackout. bg-black/80 rendered a white page behind the modal as #333, so the
      // app stopped being visible at all and a dialog read as a page change rather than as
      // something sitting on top of what you were doing. Half strength plus a 2px blur keeps the
      // context readable and still pushes it back.
      // z-[65], above the onboarding practice spotlight's z-[60] card, so a dialog opened
      // mid-walkthrough sits on top of it rather than looking dimmed underneath.
      "fixed inset-0 z-[65] bg-black/50 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

// The onboarding highlight card floats outside this dialog's DOM, so clicking it reads as an outside click otherwise.
function keepOpenForOnboardingCard(event: Event) {
  if (event.target instanceof Element && event.target.closest("[data-onboarding-card]")) {
    event.preventDefault();
  }
}

type DialogLayout = "sections" | "plain";

function flattenFragments(children: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(children).flatMap((child) =>
    React.isValidElement<{ children?: React.ReactNode }>(child) && child.type === React.Fragment
      ? flattenFragments(child.props.children)
      : [child],
  );
}

function splitSections(children: React.ReactNode) {
  const header: React.ReactNode[] = [];
  const body: React.ReactNode[] = [];
  const footer: React.ReactNode[] = [];
  for (const child of flattenFragments(children)) {
    if (React.isValidElement(child) && child.type === DialogHeader) header.push(child);
    else if (React.isValidElement(child) && child.type === DialogFooter) footer.push(child);
    else body.push(child);
  }
  return { header, body, footer };
}

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & { layout?: DialogLayout }
>(({ className, children, layout = "sections", onPointerDownOutside, ...props }, ref) => {
  const sections = layout === "sections" ? splitSections(children) : null;
  const hasBody = !!sections && sections.body.length > 0;
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={ref}
        onPointerDownOutside={(event) => {
          keepOpenForOnboardingCard(event);
          onPointerDownOutside?.(event);
        }}
        className={cn(
          "fixed left-[50%] top-[50%] z-[65] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] rounded-lg border bg-background shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
          sections
            ? "flex flex-col overflow-hidden p-0"
            : "grid grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto p-6",
          className,
        )}
        {...props}
      >
        {sections ? (
          <>
            {sections.header.length > 0 && (
              <div
                className={cn(
                  "shrink-0 px-4 pb-4 pr-12 pt-5 sm:px-6 sm:pt-6",
                  (hasBody || sections.footer.length === 0) && "border-b",
                )}
              >
                {sections.header}
              </div>
            )}
            {hasBody && (
              <div
                className={cn(
                  "grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-4 overflow-y-auto px-4 sm:px-6",
                  sections.header.length > 0 ? "pt-4" : "pt-5 sm:pt-6",
                  sections.footer.length > 0 ? "pb-4" : "pb-5 sm:pb-6",
                )}
              >
                {sections.body}
              </div>
            )}
            {sections.footer.length > 0 && (
              <div className="shrink-0 border-t px-4 py-3 sm:px-6 sm:py-4">{sections.footer}</div>
            )}
          </>
        ) : (
          children
        )}
        <DialogPrimitive.Close className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background cursor-pointer transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground">
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col space-y-1.5 text-center sm:text-left", className)} {...props} />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end [&>button]:w-full sm:[&>button]:w-auto",
      className,
    )}
    {...props}
  />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold leading-none tracking-tight", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
