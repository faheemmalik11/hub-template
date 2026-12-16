import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { cn } from "@/kit/lib/class-names";
import { Popover, PopoverAnchor, PopoverArrow, PopoverContent } from "@/kit/ui/popover";

import { findOnboardingTarget } from "./find-onboarding-target";
import { OnboardingLearningCard } from "./onboarding-learning-card";
import {
  englishOnboardingHighlightLabels,
  type OnboardingHighlightLabels,
} from "./onboarding-highlight-labels";
import { resolvedStepPath } from "@/kit/onboarding/resolve-practice-task";
import type { OnboardingTaskRunner } from "./use-onboarding-task-runner";
import { useOnboardingTargetTracking } from "./use-onboarding-target-tracking";
import {
  SPOTLIGHT_CARD_GAP,
  SPOTLIGHT_CARD_HEIGHT_FALLBACK,
  SPOTLIGHT_MOVE_DURATION,
  SPOTLIGHT_SCREEN_EDGE,
  makeRoomForSpotlightCard,
  pickSpotlightPlacement,
  spotlightBox,
  spotlightDockedCardStyle,
  spotlightObstructionInside,
  spotlightScreenBand,
  stickyBarBottomAboveSpotlight,
  type SpotlightRect,
} from "./spotlight";

const CLICK_BLOCKED_TOAST_ID = "onboarding-click-blocked";

// Everywhere outside the spotlighted target (or the whole screen, when there is no target to
// click) is blocked while a practice task is active -- otherwise a stray click on the sidebar
// navigates clean away from the exercise with no warning, since the dim behind the spotlight is
// a visual-only box-shadow, never a real pointer-events barrier. The cutout is left uncovered by
// four rectangles around it rather than one element with a hole cut out, so the real target
// underneath keeps receiving its own clicks exactly as it would with no guard at all.
function OnboardingClickGuard({
  cutout,
  zIndexClass,
  hint,
}: {
  cutout: SpotlightRect | null;
  zIndexClass: string;
  hint: string;
}) {
  const onBlock = () => toast.info(hint, { id: CLICK_BLOCKED_TOAST_ID });
  if (!cutout) {
    return (
      <div
        className={cn(
          "pointer-events-auto fixed inset-0 bg-[var(--onboarding-dim,rgb(0_0_0/0.5))]",
          zIndexClass,
        )}
        role="presentation"
        onClick={onBlock}
      />
    );
  }
  const rects: Array<[string, Record<string, number>]> = [
    ["top", { top: 0, left: 0, right: 0, height: cutout.top }],
    ["bottom", { top: cutout.top + cutout.height, left: 0, right: 0, bottom: 0 }],
    ["left", { top: cutout.top, left: 0, width: cutout.left, height: cutout.height }],
    [
      "right",
      { top: cutout.top, left: cutout.left + cutout.width, right: 0, height: cutout.height },
    ],
  ];
  return (
    <>
      {rects.map(([side, style]) => (
        <div
          key={side}
          className={cn("pointer-events-auto fixed", zIndexClass)}
          role="presentation"
          style={style}
          onClick={onBlock}
        />
      ))}
    </>
  );
}

export interface OnboardingHighlightProps {
  runner: OnboardingTaskRunner;
  pathname: string;
  labels?: OnboardingHighlightLabels;
}

export function OnboardingHighlight({
  runner,
  pathname,
  labels = englishOnboardingHighlightLabels,
}: OnboardingHighlightProps) {
  const {
    currentStep,
    currentStepIndex,
    task,
    isFinished,
    completeInfoStep,
    goNext,
    goBack,
    canGoBack,
    canGoNext,
  } = runner;
  const target = isFinished ? null : currentStep.target;
  const clickTarget = isFinished ? null : (currentStep.clickTarget ?? currentStep.target);
  const stepPath = isFinished ? null : resolvedStepPath(currentStep.path);
  const { rect, visibleArea, onWrongPage, targetOffScreen, targetInDialog, matchedTarget } =
    useOnboardingTargetTracking(target, stepPath, pathname);
  const { rect: clickRect } = useOnboardingTargetTracking(clickTarget, stepPath, pathname);
  const instruction =
    (matchedTarget && currentStep.targetInstructions?.[matchedTarget]) || currentStep.instruction;
  const [topObstruction, setTopObstruction] = useState(0);
  const [cardElement, setCardElement] = useState<HTMLDivElement | null>(null);
  const [cardHeight, setCardHeight] = useState(0);
  const overlayRoot = useRef<HTMLDivElement>(null);
  const showSpotlight = Boolean(target && rect && !onWrongPage && !targetOffScreen);

  useEffect(() => {
    if (isFinished || currentStep.type !== "info") return;
    if (!target || onWrongPage || !targetOffScreen) return;
    // A fresh target reads as off-screen for one frame while it is still scrolling into view (or
    // while makeRoomForSpotlightCard is shifting the layout to dock the card) -- advancing on that
    // transient reading chains through several info steps in one tick. Only advance once it has
    // stayed off-screen past that settle window.
    const timer = window.setTimeout(completeInfoStep, 600);
    return () => window.clearTimeout(timer);
  }, [isFinished, currentStep.type, target, onWrongPage, targetOffScreen, completeInfoStep]);

  useEffect(() => {
    if (!cardElement) {
      setCardHeight(0);
      return;
    }
    const observer = new ResizeObserver(() => {
      const height = cardElement.offsetHeight;
      setCardHeight((current) => (current === height ? current : height));
    });
    observer.observe(cardElement);
    return () => observer.disconnect();
  }, [cardElement]);

  const roomMadeFor = useRef<string | null>(null);
  useEffect(() => {
    if (!showSpotlight || !target) {
      roomMadeFor.current = null;
      return;
    }
    const neededRoom = (cardHeight || SPOTLIGHT_CARD_HEIGHT_FALLBACK) + SPOTLIGHT_CARD_GAP * 2;
    const key = `${target}:${neededRoom}:${topObstruction}`;
    if (roomMadeFor.current === key) return;
    const element = findOnboardingTarget(target);
    if (!element) return;
    roomMadeFor.current = key;
    makeRoomForSpotlightCard(element, neededRoom, topObstruction);
  }, [showSpotlight, target, cardHeight, topObstruction]);

  useEffect(() => {
    if (!showSpotlight) return;
    const frame = requestAnimationFrame(() => {
      setTopObstruction(stickyBarBottomAboveSpotlight(overlayRoot.current));
    });
    return () => cancelAnimationFrame(frame);
  }, [showSpotlight]);

  const attachCard = useCallback(
    (node: HTMLDivElement | null) => {
      setCardElement(node);
      const wrapper = node?.closest<HTMLElement>("[data-radix-popper-content-wrapper]");
      if (wrapper) {
        wrapper.style.zIndex = targetInDialog ? "68" : "60";
        wrapper.style.transition = `transform ${SPOTLIGHT_MOVE_DURATION} ease`;
      }
    },
    [targetInDialog],
  );

  if (onWrongPage) {
    if (isFinished) return null;
    return (
      <div ref={overlayRoot} role="presentation">
        <OnboardingClickGuard
          cutout={null}
          zIndexClass={targetInDialog ? "z-[68]" : "z-[55]"}
          hint={labels.clickBlockedHint(currentStep.instruction)}
        />
      </div>
    );
  }

  if (isFinished) return null;

  const card = (
    <OnboardingLearningCard
      step={currentStep}
      instruction={instruction}
      stepIndex={currentStepIndex}
      stepCount={task.steps.length}
      labels={labels}
      showHelp={runner.showHelp}
      onCompleteInfoStep={completeInfoStep}
      onNext={goNext}
      onBack={goBack}
      canGoBack={canGoBack}
      canGoNext={canGoNext}
      pathname={pathname}
    />
  );

  if (!target || !rect) {
    return (
      <div
        ref={overlayRoot}
        className={cn("pointer-events-none fixed inset-0", targetInDialog ? "z-[68]" : "z-[55]")}
        role="presentation"
      >
        <OnboardingClickGuard
          cutout={null}
          zIndexClass={targetInDialog ? "z-[68]" : "z-[55]"}
          hint={labels.clickBlockedHint(currentStep.instruction)}
        />
        <div
          className="pointer-events-none absolute flex justify-center"
          style={{
            top: visibleArea.top,
            left: visibleArea.left,
            width: visibleArea.width,
            height: visibleArea.height,
            alignItems: "flex-end",
            paddingBottom: SPOTLIGHT_SCREEN_EDGE,
          }}
        >
          <div
            ref={attachCard}
            data-onboarding-card=""
            className={cn(
              "pointer-events-auto rounded-2xl bg-popover px-4 pt-4 pb-2.5 text-popover-foreground shadow-xl sm:px-5 sm:pt-5 sm:pb-3.5",
              targetInDialog ? "z-[69]" : "z-[56]",
            )}
            style={spotlightDockedCardStyle(visibleArea, topObstruction)}
          >
            {card}
          </div>
        </div>
      </div>
    );
  }

  if (!showSpotlight) {
    return (
      <div ref={overlayRoot} role="presentation">
        <OnboardingClickGuard
          cutout={null}
          zIndexClass={targetInDialog ? "z-[68]" : "z-[55]"}
          hint={labels.clickBlockedHint(currentStep.instruction)}
        />
      </div>
    );
  }

  const measuredCardHeight = cardHeight || SPOTLIGHT_CARD_HEIGHT_FALLBACK;
  const placement = pickSpotlightPlacement(
    currentStep.placement,
    rect,
    visibleArea,
    measuredCardHeight,
    topObstruction,
  );
  const spotlight = spotlightBox(rect, spotlightScreenBand(visibleArea, topObstruction));
  const clickCutout = clickRect
    ? spotlightBox(clickRect, spotlightScreenBand(visibleArea, topObstruction))
    : spotlight;

  return (
    <div
      ref={overlayRoot}
      className={cn("pointer-events-none fixed inset-0", targetInDialog ? "z-[68]" : "z-[55]")}
      role="presentation"
    >
      <div
        className="pointer-events-none absolute"
        style={{
          top: spotlight.top,
          left: spotlight.left,
          width: spotlight.width,
          height: spotlight.height,
          borderRadius: "var(--onboarding-spotlight-radius, calc(var(--radius) + 4px))",
          transition: `top ${SPOTLIGHT_MOVE_DURATION} ease, left ${SPOTLIGHT_MOVE_DURATION} ease, width ${SPOTLIGHT_MOVE_DURATION} ease, height ${SPOTLIGHT_MOVE_DURATION} ease`,
          boxShadow: [
            "0 0 0 3px var(--onboarding-ring-gap, var(--background))",
            "0 0 0 5px var(--onboarding-accent, var(--primary))",
            "0 0 0 9999px var(--onboarding-dim, rgb(0 0 0 / 0.5))",
          ].join(", "),
        }}
      />
      <div
        className="pointer-events-none absolute rounded-[var(--onboarding-spotlight-radius,calc(var(--radius)+4px))] border-[3px] border-amber-400"
        style={{
          top: spotlight.top,
          left: spotlight.left,
          width: spotlight.width,
          height: spotlight.height,
          transition: `top ${SPOTLIGHT_MOVE_DURATION} ease, left ${SPOTLIGHT_MOVE_DURATION} ease, width ${SPOTLIGHT_MOVE_DURATION} ease, height ${SPOTLIGHT_MOVE_DURATION} ease`,
        }}
      />
      <OnboardingClickGuard
        cutout={clickCutout}
        zIndexClass={targetInDialog ? "z-[68]" : "z-[55]"}
        hint={labels.clickBlockedHint(currentStep.instruction)}
      />
      {placement === "dockTop" || placement === "dockBottom" ? (
        <div
          className="pointer-events-none absolute flex justify-center"
          style={{
            top: visibleArea.top,
            left: visibleArea.left,
            width: visibleArea.width,
            height: visibleArea.height,
            alignItems: placement === "dockTop" ? "flex-start" : "flex-end",
            paddingTop:
              spotlightObstructionInside(visibleArea, topObstruction) + SPOTLIGHT_SCREEN_EDGE,
            paddingBottom: SPOTLIGHT_SCREEN_EDGE,
          }}
        >
          <div
            ref={attachCard}
            data-onboarding-card=""
            className={cn(
              "pointer-events-auto rounded-2xl bg-popover px-4 pt-4 pb-2.5 text-popover-foreground shadow-xl sm:px-5 sm:pt-5 sm:pb-3.5",
              targetInDialog ? "z-[69]" : "z-[56]",
            )}
            style={spotlightDockedCardStyle(visibleArea, topObstruction)}
          >
            {card}
          </div>
        </div>
      ) : (
        <Popover open>
          <PopoverAnchor asChild>
            <div
              className="pointer-events-none absolute"
              style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
            />
          </PopoverAnchor>
          <PopoverContent
            ref={attachCard}
            data-onboarding-card=""
            side={placement}
            align="center"
            sideOffset={SPOTLIGHT_CARD_GAP}
            arrowPadding={16}
            collisionPadding={{
              top: Math.max(SPOTLIGHT_SCREEN_EDGE, topObstruction + SPOTLIGHT_CARD_GAP),
              right: SPOTLIGHT_SCREEN_EDGE,
              bottom: SPOTLIGHT_SCREEN_EDGE,
              left: SPOTLIGHT_SCREEN_EDGE,
            }}
            className={cn(
              "pointer-events-auto w-[min(var(--onboarding-card-width,22rem),calc(100vw-2rem))] rounded-2xl border-2 border-[var(--onboarding-accent,var(--primary))] px-4 pt-4 pb-2.5 shadow-2xl ring-4 ring-[var(--onboarding-accent,var(--primary))]/20 sm:px-5 sm:pt-5 sm:pb-3.5",
              targetInDialog ? "z-[69]" : "z-[60]",
            )}
            onOpenAutoFocus={(event) => event.preventDefault()}
            onEscapeKeyDown={(event) => event.preventDefault()}
          >
            {card}
            <PopoverArrow width={18} height={9} style={{ fill: "var(--popover)" }} />
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
