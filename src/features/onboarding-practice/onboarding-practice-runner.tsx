import { ChevronDown, ChevronUp } from "lucide-react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { sb } from "@/data/client";
import { TABLE } from "@/config/tables";

import {
  OnboardingCompletionModal,
  OnboardingHighlight,
  OnboardingPracticeModeBanner,
  OnboardingSessionExpiredModal,
  OnboardingTaskPanel,
  findOnboardingTarget,
  useOnboardingEvents,
} from "@/kit/components/onboarding";
import {
  PRACTICE_MODE_ACTIVE_QUERY_KEY,
  PRACTICE_MODE_HEARTBEAT_MS,
  extendPracticeModeIfActive,
  readPracticeModeActive,
  setPracticeMode,
} from "@/kit/onboarding/practice-mode-session";
import { useOnboardingPractice } from "@/kit/onboarding/practice-context";
import {
  clearPracticeProgress,
  markPracticeCompleted,
  readPracticeProgress,
  stepIndexAfterReload,
  validatePracticeProgress,
  writePracticeProgress,
} from "@/kit/onboarding/practice-progress";
import {
  isOnStepPath,
  practiceUserRoles,
  primaryStepPath,
  resolvePracticeTask,
  resolvedStepPath,
} from "@/kit/onboarding/resolve-practice-task";
import { useOnboardingTaskRunner } from "@/kit/components/onboarding/use-onboarding-task-runner";
import type { OnboardingTask } from "@/kit/onboarding";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";
import { usePaymentRight } from "@/lib/payment-right";
import { PERMISSIONS } from "@/config/permissions";
import { useFeature } from "@/data/use-feature";
import { useTranslation } from "@/lib/i18n";

import { COMMISSION_DEAL_PRACTICE_TASK_ID } from "./commission-deal-practice-task";
import { PAYMENT_FILE_PRACTICE_TASK_ID } from "./payment-file-practice-task";
import { discardPracticeDocuments } from "./find-live-practice-documents";
import { demoCompanyAndPropertyCodes } from "./practice-placeholder-values";
import {
  approveEvent,
  approvalSkippedFinalApprove,
  approvalSkippedTheReviewStep,
  sendForReviewEvent,
} from "./practice-step-skip";
import { findPracticeTask } from "./practice-tasks";
import { seededRecordValues, taskSeedsItsOwnRecords } from "./practice-seeded-records";
import { seedCommissionDealPracticeData } from "./seed-commission-deal-practice-data";
import { seedPaymentFilePracticeData } from "./seed-payment-file-practice-data";
import { seedStopCasesPracticeData } from "./seed-stop-cases-practice-data";
import { advancePracticeDocumentAsStandIn } from "./practice-approval.functions";
import { STAND_IN_STEPS } from "./practice-stand-in-steps";

const STEP_IDS_WITH_COLLAPSED_PANEL = new Set(["match-bank-payment"]);

const PANEL_OVERLAP_CHECK_MS = 500;

function isPhoneWidth(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches;
}

function rectanglesOverlap(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function ActivePracticeTask({ task }: { task: OnboardingTask }) {
  const { t } = useTranslation();
  const { appUserId, can, role } = useAuth();
  const { mayPay } = usePaymentRight();
  const paymentsHandledExternally = useFeature(PERMISSIONS.lexofficeDocumentSync);
  const userRoles = practiceUserRoles({
    mayApprove: can(PERMISSIONS.invoicesApprove),
    mayApproveFinal: can(PERMISSIONS.invoicesApproveFinal),
    mayPay,
    mayViewCommission: can(PERMISSIONS.dealsCommissionRead),
  });
  const roleLabels = {
    approver: t("onboarding.practice.roleApprove"),
    finalApprover: t("onboarding.practice.roleFinalApprove"),
    payer: t("onboarding.practice.rolePay"),
    commissionViewer: t("onboarding.practice.roleCommissionViewer"),
  };
  const panelLabels = {
    nextButton: t("onboarding.practice.panelNext"),
    resetButton: t("onboarding.practice.panelReset"),
    finishedTitle: t("onboarding.practice.panelFinished"),
    sampleFileButton: t("onboarding.practice.panelSampleFile"),
  };
  const highlightLabels = {
    stepCounter: (current: number, total: number) =>
      t("onboarding.practice.stepCounter", { current, total }),
    waiting: t("onboarding.practice.waiting"),
    outcomeTitle: t("onboarding.practice.outcomeTitle"),
    nextButton: t("onboarding.practice.panelNext"),
    backButton: t("onboarding.practice.panelBack"),
    goToPage: (page: string) => t("onboarding.practice.goToPage", { page }),
    goToPageButton: t("onboarding.practice.goToPageButton"),
    scrollToTarget: t("onboarding.practice.scrollToTarget"),
    scrollToTargetButton: t("onboarding.practice.scrollToTargetButton"),
    sampleFileButton: t("onboarding.practice.panelSampleFile"),
    clickBlockedHint: (stepInstruction: string) =>
      t("onboarding.practice.clickBlockedHint", { instruction: stepInstruction }),
  };
  const { stopTask, setAllowedPath, setExpectedChoice, setCurrentStepTab, setCurrentStepId } =
    useOnboardingPractice();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const dealIdFromPath = pathname.match(/^\/commission-deals\/([^/]+)$/)?.[1] ?? null;
  const navigate = useNavigate();
  const navigateToOnboardingStepPath = (path: string) => {
    void navigate({ to: path } as never);
  };

  const validatedProgress = useMemo(
    () =>
      validatePracticeProgress(readPracticeProgress(task.id, appUserId), task.steps.length, null),
    [task.id, task.steps.length, appUserId],
  );
  const storedProgress = useMemo(
    () =>
      validatedProgress && {
        ...validatedProgress,
        stepIndex: stepIndexAfterReload(task.steps, validatedProgress.stepIndex),
      },
    [validatedProgress, task.steps],
  );
  const resumedAtEarlierStep =
    validatedProgress !== null &&
    storedProgress !== null &&
    storedProgress.stepIndex < validatedProgress.stepIndex;

  const [seededRecordIds, setSeededRecordIds] = useState(() =>
    seededRecordValues(task.id, storedProgress?.uploadedIds ?? []),
  );

  const events = useOnboardingEvents();
  const uploadedDocumentIds = useRef<string[]>(storedProgress?.uploadedIds ?? []);
  const [lastUploadedId, setLastUploadedId] = useState<string | null>(
    storedProgress?.uploadedIds.at(-1) ?? null,
  );
  const [lastCreatedDealId, setLastCreatedDealId] = useState<string | null>(
    task.id === COMMISSION_DEAL_PRACTICE_TASK_ID
      ? (storedProgress?.uploadedIds.at(-1) ?? null)
      : null,
  );
  useEffect(() => {
    if (!events) return;
    return events.subscribe((event) => {
      if (event.type === "document_uploaded") {
        uploadedDocumentIds.current.push(event.recordId);
        setLastUploadedId(event.recordId);
      }
      if (event.type === "commission_deal_created") {
        uploadedDocumentIds.current = [event.recordId];
        setLastCreatedDealId(event.recordId);
      }
    });
  }, [events]);

  const [panelCollapsed, setPanelCollapsed] = useState(isPhoneWidth);
  const panelRef = useRef<HTMLDivElement>(null);
  const coveringStepIndex = useRef<number | null>(null);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [restarting, setRestarting] = useState(false);

  const [modalOpen, setModalOpen] = useState(
    () => typeof document !== "undefined" && document.body.hasAttribute("data-scroll-locked"),
  );
  useEffect(() => {
    const observer = new MutationObserver(() =>
      setModalOpen(document.body.hasAttribute("data-scroll-locked")),
    );
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-scroll-locked"] });
    return () => observer.disconnect();
  }, []);
  const queryClient = useQueryClient();
  const stopTaskRef = useRef(stopTask);
  stopTaskRef.current = stopTask;
  const [sessionExpired, setSessionExpired] = useState(false);
  const [resumingSession, setResumingSession] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void readPracticeModeActive().then((active) => {
      if (cancelled || active) return;
      setSessionExpired(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const resolvedTask = useMemo<OnboardingTask>(
    () =>
      resolvePracticeTask(
        task,
        {
          lastUploadedId,
          values: {
            ...demoCompanyAndPropertyCodes(appUserId),
            ...seededRecordIds,
            ...((lastCreatedDealId ?? dealIdFromPath)
              ? { dealId: (lastCreatedDealId ?? dealIdFromPath) as string }
              : {}),
          },
        },
        {
          userRoles,
          standInInstructions: {
            "send-for-review": t("onboarding.practice.standInReview"),
            approve: t("onboarding.practice.standInApprove"),
            "final-approve": t("onboarding.practice.standInFinalApprove"),
            "commission-view-calculation-content": t("onboarding.practice.standInViewCalculation"),
            // This tenant's own Hub already matches the payment automatically once sync is on,
            // so there is nothing left to click even for a learner who holds the payer role.
            "match-bank-payment": paymentsHandledExternally
              ? t("onboarding.practice.standInPaySynced")
              : userRoles.includes("payer")
                ? t("onboarding.practice.standInPayNoBankData")
                : t("onboarding.practice.standInPay"),
          },
          forcedStandInStepIds: new Set(["match-bank-payment"]),
          // A learner who can give final approval too has the Hub itself skip "approved_first"
          // and land the real click straight on "approved_final" (src/lib/data/format.ts's
          // nextLegalActions) — the step's click target has to follow that same circle.
          clickTargetOverrides: userRoles.includes("finalApprover")
            ? { approve: "workflow-step-approved_final" }
            : undefined,
          instructionOverrides:
            userRoles.includes("approver") && userRoles.includes("finalApprover")
              ? { approve: t("onboarding.practice.approveBothLevelsInstruction") }
              : undefined,
          // Still requires opening the tab, so "Next step" can't skip past seeing the result.
          standInCompletionOverrides: paymentsHandledExternally
            ? {
                "match-bank-payment": {
                  eventType: "document_tab_opened",
                  recordId: "{lastUploadedId}",
                  data: { tab: "zahlung" },
                },
              }
            : undefined,
        },
      ),
    [
      task,
      lastUploadedId,
      lastCreatedDealId,
      dealIdFromPath,
      seededRecordIds,
      appUserId,
      userRoles.join(","),
      paymentsHandledExternally,
      t,
    ],
  );
  const runner = useOnboardingTaskRunner(resolvedTask, {
    initialStepIndex: storedProgress?.stepIndex ?? 0,
  });

  useEffect(() => {
    if (runner.isFinished) setCompletionModalOpen(true);
  }, [runner.isFinished]);

  useEffect(() => {
    if (!resumedAtEarlierStep || task.id !== PAYMENT_FILE_PRACTICE_TASK_ID) return;
    void seedPaymentFilePracticeData()
      .then(() => queryClient.invalidateQueries())
      .catch((error) => console.error("seedPaymentFilePracticeData failed:", error));
  }, [resumedAtEarlierStep, task.id, queryClient]);

  const replayApproveForRecord = useRef<{ recordId: string; nextStatus?: string } | null>(null);
  const currentStepId = runner.currentStep.id;
  useEffect(() => {
    if (!events || runner.isFinished) return;
    return events.subscribe((event) => {
      if (!approvalSkippedTheReviewStep(currentStepId, event)) return;
      if (event.recordId !== lastUploadedId) return;
      replayApproveForRecord.current = {
        recordId: event.recordId,
        nextStatus: typeof event.data?.nextStatus === "string" ? event.data.nextStatus : undefined,
      };
      events.emit(sendForReviewEvent(event.recordId));
    });
  }, [events, currentStepId, lastUploadedId, runner.isFinished]);
  useEffect(() => {
    const pending = replayApproveForRecord.current;
    if (!events || !pending || currentStepId !== "approve") return;
    replayApproveForRecord.current = null;
    events.emit(approveEvent(pending.recordId, pending.nextStatus));
  }, [events, currentStepId]);

  const replayFinalApproveForRecord = useRef<string | null>(null);
  useEffect(() => {
    if (!events || runner.isFinished) return;
    return events.subscribe((event) => {
      if (!approvalSkippedFinalApprove(currentStepId, event)) return;
      if (event.recordId !== lastUploadedId) return;
      replayFinalApproveForRecord.current = event.recordId;
    });
  }, [events, currentStepId, lastUploadedId, runner.isFinished]);
  useEffect(() => {
    const recordId = replayFinalApproveForRecord.current;
    if (!events || !recordId || currentStepId !== "final-approve") return;
    replayFinalApproveForRecord.current = null;
    events.emit({ type: "document_status_changed", recordId, data: { actionId: "final_approve" } });
  }, [events, currentStepId]);

  const standInDoneFor = useRef<Set<string>>(new Set());
  const userRolesKey = userRoles.join(",");
  useEffect(() => {
    if (!lastUploadedId || runner.isFinished) return;
    const standIn = STAND_IN_STEPS[runner.currentStep.id];
    if (!standIn) return;
    // Sync being on stands this step in regardless of role, same as lacking the role outright.
    const standInForced = runner.currentStep.id === "match-bank-payment";
    if (userRoles.includes(standIn.role) && !standInForced) return;
    const doneKey = `${lastUploadedId}:${standIn.step}`;
    if (standInDoneFor.current.has(doneKey)) return;
    standInDoneFor.current.add(doneKey);
    const documentId = lastUploadedId;
    void (async () => {
      try {
        // Narrates the real (invisible) Lexoffice round trip instead of jumping straight to "confirmed".
        if (standInForced && paymentsHandledExternally) {
          toast(t("onboarding.practice.lexofficePushToast"));
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        await advancePracticeDocumentAsStandIn({ data: { documentId, step: standIn.step } });
        if (standInForced && paymentsHandledExternally) {
          toast(t("onboarding.practice.lexofficeConfirmedToast"));
        }
        queryClient.invalidateQueries();
      } catch (error) {
        // Un-marks it so the next render retries, instead of the card claiming this is done forever.
        standInDoneFor.current.delete(doneKey);
        console.error("advancePracticeDocumentAsStandIn failed:", error);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    lastUploadedId,
    runner.isFinished,
    runner.currentStep.id,
    userRolesKey,
    paymentsHandledExternally,
    queryClient,
  ]);

  useEffect(() => {
    if (uploadedDocumentIds.current.length === 0) return;
    writePracticeProgress(task.id, appUserId, {
      stepIndex: runner.currentStepIndex,
      uploadedIds: uploadedDocumentIds.current,
    });
  }, [task.id, appUserId, runner.currentStepIndex, lastUploadedId, lastCreatedDealId]);

  const discardUploadedDocuments = async () => {
    clearPracticeProgress(task.id, appUserId);
    const ids = uploadedDocumentIds.current;
    uploadedDocumentIds.current = [];
    setLastUploadedId(null);
    if (ids.length === 0) return;
    await discardPracticeDocuments(ids);
    await queryClient.invalidateQueries();
  };

  const restartTask = async () => {
    setRestarting(true);
    try {
      if (task.id === COMMISSION_DEAL_PRACTICE_TASK_ID) {
        await seedCommissionDealPracticeData();
        clearPracticeProgress(task.id, appUserId);
        uploadedDocumentIds.current = [];
        setLastCreatedDealId(null);
        await queryClient.invalidateQueries();
        return;
      }
      if (task.id === PAYMENT_FILE_PRACTICE_TASK_ID) {
        await seedPaymentFilePracticeData();
        await queryClient.invalidateQueries();
        return;
      }
      if (!taskSeedsItsOwnRecords(task.id)) {
        await discardUploadedDocuments();
        return;
      }
      const rebuiltIds = await seedStopCasesPracticeData(true);
      uploadedDocumentIds.current = rebuiltIds;
      setSeededRecordIds(seededRecordValues(task.id, rebuiltIds));
      writePracticeProgress(task.id, appUserId, { stepIndex: 0, uploadedIds: rebuiltIds });
      await queryClient.invalidateQueries();
    } finally {
      setRestarting(false);
    }
  };

  const resumeSession = async () => {
    setResumingSession(true);
    try {
      await setPracticeMode(true);
      setSessionExpired(false);
      await queryClient.invalidateQueries();
    } finally {
      setResumingSession(false);
    }
  };

  useEffect(() => {
    if (task.id !== COMMISSION_DEAL_PRACTICE_TASK_ID || !lastCreatedDealId) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await sb
        .from(TABLE.deals)
        .select("id")
        .eq("id", lastCreatedDealId)
        .is("deleted_at", null)
        .maybeSingle();
      if (cancelled || error || data) return;
      await restartTask();
      runner.restart();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task.id, lastCreatedDealId]);

  const restartAfterExpiry = async () => {
    await setPracticeMode(true);
    setSessionExpired(false);
    await restartTask();
    runner.restart();
    events?.reset();
  };

  const leavingRef = useRef(false);
  const finishTutorial = () => {
    leavingRef.current = true;
    void navigate({ to: "/incoming-invoices" } as never);
    stopTask();
    void (async () => {
      markPracticeCompleted(task.id, appUserId);
      try {
        await discardUploadedDocuments();
      } catch {
        void 0;
      }
      try {
        await setPracticeMode(false);
      } catch {
        void 0;
      }
      await queryClient.invalidateQueries();
    })();
  };

  const pauseTutorial = () => {
    leavingRef.current = true;
    void navigate({ to: "/incoming-invoices" } as never);
    stopTask();
    void (async () => {
      try {
        await setPracticeMode(false);
      } catch {
        void 0;
      }
      await queryClient.invalidateQueries();
    })();
  };

  const leaveTutorial = runner.isFinished ? finishTutorial : pauseTutorial;
  const leaveLabel = runner.isFinished
    ? t("onboarding.practice.panelClose")
    : t("onboarding.practice.panelPause");
  const panelLabelsWithLeave = { ...panelLabels, closeButton: leaveLabel };

  const currentStepPath = runner.isFinished ? null : resolvedStepPath(runner.currentStep.path);
  useEffect(() => {
    setAllowedPath(currentStepPath);
    return () => setAllowedPath(null);
  }, [currentStepPath, setAllowedPath]);

  const expectedChoiceLabel = runner.isFinished
    ? undefined
    : runner.currentStep.expectedChoiceLabel;
  const expectedChoiceTarget = runner.isFinished ? undefined : runner.currentStep.clickTarget;
  useEffect(() => {
    setExpectedChoice(
      expectedChoiceLabel && expectedChoiceTarget
        ? { target: expectedChoiceTarget, label: expectedChoiceLabel }
        : null,
    );
    return () => setExpectedChoice(null);
  }, [expectedChoiceLabel, expectedChoiceTarget, setExpectedChoice]);

  const currentStepTab = runner.isFinished ? null : (runner.currentStep.tab ?? null);
  useEffect(() => {
    setCurrentStepTab(currentStepTab);
    return () => setCurrentStepTab(null);
  }, [currentStepTab, setCurrentStepTab]);

  const activeStepId = runner.isFinished ? null : currentStepId;
  useEffect(() => {
    setCurrentStepId(activeStepId);
    return () => setCurrentStepId(null);
  }, [activeStepId, setCurrentStepId]);

  const navigatedForStep = useRef<number | null>(null);
  useEffect(() => {
    if (!currentStepPath) return;
    if (navigatedForStep.current === runner.currentStepIndex) return;
    const firstArrival = navigatedForStep.current === null;
    navigatedForStep.current = runner.currentStepIndex;
    if (firstArrival && !pathname.startsWith("/onboarding-tour")) return;
    // Navigating here with no `search` would strip `?tab=…` and reset the page's active tab.
    if (isOnStepPath(pathname, currentStepPath)) return;
    void navigate({ to: primaryStepPath(currentStepPath) } as never);
  }, [runner.currentStepIndex, currentStepPath, navigate, pathname]);

  useEffect(() => {
    const stepId = task.steps[runner.currentStepIndex]?.id;
    if (stepId !== undefined && STEP_IDS_WITH_COLLAPSED_PANEL.has(stepId)) {
      setPanelCollapsed(true);
    }
  }, [runner.currentStepIndex, task.steps]);

  const currentStepTarget = runner.isFinished ? "" : runner.currentStep.target;
  useEffect(() => {
    if (coveringStepIndex.current !== null) {
      if (coveringStepIndex.current === runner.currentStepIndex) return;
      coveringStepIndex.current = null;
      setPanelCollapsed(false);
    }
    if (!currentStepTarget) return;
    const timer = window.setInterval(() => {
      const panel = panelRef.current?.getBoundingClientRect();
      const target = findOnboardingTarget(currentStepTarget)?.getBoundingClientRect();
      const card = document.querySelector("[data-onboarding-card]")?.getBoundingClientRect();
      const targetCovered =
        target !== undefined && panel !== undefined && rectanglesOverlap(panel, target);
      const cardCovered =
        card !== undefined && panel !== undefined && rectanglesOverlap(panel, card);
      if (!targetCovered && !cardCovered) return;
      window.clearInterval(timer);
      coveringStepIndex.current = runner.currentStepIndex;
      setPanelCollapsed(true);
    }, PANEL_OVERLAP_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [runner.currentStepIndex, currentStepTarget]);

  const onStepPath = isOnStepPath(pathname, currentStepPath);
  useEffect(() => {
    if (!onStepPath) return;
    let cancelled = false;
    const keepAlive = () =>
      void extendPracticeModeIfActive(() => !cancelled && !leavingRef.current).then((wasActive) => {
        if (wasActive || cancelled) return;
        setSessionExpired(true);
      });
    const heartbeat = setInterval(keepAlive, PRACTICE_MODE_HEARTBEAT_MS);
    const keepAliveWhenTabReturns = () => {
      if (document.visibilityState === "visible") keepAlive();
    };
    document.addEventListener("visibilitychange", keepAliveWhenTabReturns);
    return () => {
      cancelled = true;
      clearInterval(heartbeat);
      document.removeEventListener("visibilitychange", keepAliveWhenTabReturns);
    };
  }, [onStepPath]);

  return (
    <>
      <OnboardingPracticeModeBanner
        label={t("onboarding.practice.bannerLabel")}
        onClose={leaveTutorial}
        closeLabel={leaveLabel}
      />
      {createPortal(
        <OnboardingHighlight runner={runner} pathname={pathname} labels={highlightLabels} />,
        document.body,
      )}
      <OnboardingCompletionModal
        open={completionModalOpen}
        onOpenChange={setCompletionModalOpen}
        labels={{
          title: t("onboarding.practice.completionTitle"),
          message: t("onboarding.practice.completionMessage"),
          exitButton: t("onboarding.practice.completionExit"),
          restartButton: t("onboarding.practice.completionRestart"),
        }}
        onExit={() => {
          setCompletionModalOpen(false);
          leaveTutorial();
        }}
        onRestart={() => {
          setCompletionModalOpen(false);
          void restartTask();
          runner.restart();
          events?.reset();
        }}
      />
      <OnboardingSessionExpiredModal
        open={sessionExpired}
        continuePending={resumingSession}
        labels={{
          title: t("onboarding.practice.sessionExpiredTitle"),
          message: t("onboarding.practice.sessionExpiredMessage"),
          continueButton: t("onboarding.practice.resumeButton"),
          restartButton: t("onboarding.practice.restartButton"),
        }}
        onContinue={() => void resumeSession()}
        onRestart={() => void restartAfterExpiry()}
      />
      <div
        ref={panelRef}
        className={cn(
          "fixed right-4 top-16 z-[100] flex flex-col items-end gap-2 sm:bottom-4 sm:top-auto",
          modalOpen && "hidden",
        )}
      >
        {panelCollapsed ? (
          <Button
            className="gap-2 rounded-full bg-[var(--onboarding-accent,var(--primary))] text-primary-foreground shadow-lg hover:bg-[var(--onboarding-accent,var(--primary))]/90"
            onClick={() => setPanelCollapsed(false)}
          >
            <ChevronUp className="size-4" aria-hidden />
            {t("onboarding.practice.panelExpand")}
            <span className="tabular-nums text-primary-foreground/80">
              {Math.min(runner.currentStepIndex + 1, task.steps.length)}/{task.steps.length}
            </span>
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              className="gap-1.5 rounded-full bg-[var(--onboarding-accent,var(--primary))] text-primary-foreground shadow hover:bg-[var(--onboarding-accent,var(--primary))]/90"
              onClick={() => setPanelCollapsed(true)}
            >
              <ChevronDown className="size-4" aria-hidden />
              {t("onboarding.practice.panelCollapse")}
            </Button>
            <OnboardingTaskPanel
              runner={runner}
              labels={panelLabelsWithLeave}
              highlightLabels={highlightLabels}
              roleLabels={roleLabels}
              currentRoleLabel={
                role
                  ? t("onboarding.practice.yourRole", { role: t(`team.role.${role}`) })
                  : undefined
              }
              pathname={pathname}
              onNavigate={navigateToOnboardingStepPath}
              onClose={leaveTutorial}
              onRestart={() => {
                void restartTask();
                runner.restart();
                events?.reset();
              }}
              restartPending={restarting}
              className="max-h-[calc(100vh-14rem)]"
            />
          </>
        )}
      </div>
    </>
  );
}

function OrphanedPracticeModeBanner() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [ending, setEnding] = useState(false);

  const { data: active } = useQuery({
    queryKey: PRACTICE_MODE_ACTIVE_QUERY_KEY,
    queryFn: readPracticeModeActive,
    staleTime: 0,
    refetchInterval: PRACTICE_MODE_HEARTBEAT_MS,
    refetchOnWindowFocus: true,
  });

  if (!active) return null;

  const endPracticeMode = async () => {
    setEnding(true);
    try {
      await setPracticeMode(false);
      await queryClient.invalidateQueries();
    } finally {
      setEnding(false);
    }
  };

  return (
    <div className="fixed inset-x-0 top-0 z-[70] flex justify-center px-4">
      <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 py-2 pl-4 pr-3 text-sm text-amber-900 shadow-lg">
        {t("onboarding.practice.staleNotice")}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={ending}
          onClick={() => void endPracticeMode()}
        >
          {t("onboarding.practice.endModeButton")}
        </Button>
      </div>
    </div>
  );
}

export function OnboardingPracticeRunner() {
  const onStartPage = useRouterState({
    select: (state) => state.location.pathname.startsWith("/onboarding-tour"),
  });
  const { activeTaskId, stopTask } = useOnboardingPractice();
  const { t } = useTranslation();
  const { can } = useAuth();
  const task = useMemo(
    () => (activeTaskId ? findPracticeTask(activeTaskId, t, can) : null),
    [activeTaskId, t, can],
  );
  const { data: active } = useQuery({
    queryKey: PRACTICE_MODE_ACTIVE_QUERY_KEY,
    queryFn: readPracticeModeActive,
    staleTime: 0,
    refetchInterval: PRACTICE_MODE_HEARTBEAT_MS,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (activeTaskId && active === false) stopTask();
  }, [activeTaskId, active, stopTask]);

  if (!active) return null;
  if (!activeTaskId || !task) return onStartPage ? null : <OrphanedPracticeModeBanner />;
  return <ActivePracticeTask key={task.id} task={task} />;
}
