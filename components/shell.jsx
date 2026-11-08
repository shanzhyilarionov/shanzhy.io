"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Chrome, { Brand, HomeTitle } from "./chrome";
import { hasSharedHeader } from "./chrome-transition";
import Navigation from "./navigation";
import RollingText from "./rolling-text";
import { HoverBoundary } from "./hover-boundary";
import { PageExitProvider, SceneAnimationPauseProvider } from "./shell-context";
import { useHistoryExit } from "./use-history-exit";
import { useEntryLoading } from "./entry-loading";
import { preloadProjectImage, warmRouteAssets } from "./preload-assets";
import { getProjectTransition, startProjectReturn, startWorksProjectTransition } from "../app/(site)/works/project-transition";
import { getWorksExitDelay } from "../app/(site)/works/exit-timing";
import { findProjectByPath } from "../app/(site)/works/projects";
import { motion } from "../styles/animations.mjs";
import styles from "./shell.module.css";

const { panel: PANEL_MS, content: CONTENT_MS, overlap: OVERLAP_MS } = motion;

const closeMs = (slide) =>
  CONTENT_MS + (slide ? PANEL_MS - OVERLAP_MS : CONTENT_MS);

export default function Shell({ children }) {
  const { pending: entryPending } = useEntryLoading();
  const router = useRouter();
  const pathname = usePathname();
  const isHome = pathname === "/";
  const isWorks = pathname === "/works";
  const isProject = Boolean(findProjectByPath(pathname));
  const isRevealPage = pathname === "/about" || pathname === "/contact";
  const hasPageExit = !isHome;
  const chromeEnterDelayMs = isWorks || isProject ? CONTENT_MS : 0;
  const menuEnterDelayMs = isWorks ? 0 : chromeEnterDelayMs;

  const [phase, setPhase] = useState("closed");
  const [target, setTarget] = useState(null);
  const [worksExitDelayMs, setWorksExitDelayMs] = useState(0);
  const [covered, setCovered] = useState(false);
  const [enterSlide, setEnterSlide] = useState(false);
  const [exitSlide, setExitSlide] = useState(false);
  const [homeRevealing, setHomeRevealing] = useState(false);
  const [homeEntranceWaiting, setHomeEntranceWaiting] = useState(false);
  const [homeEntrance, setHomeEntrance] = useState("unfold");
  const [homeChromeReady, setHomeChromeReady] = useState(false);
  const shellRef = useRef(null);
  const revealHomeChrome = useCallback((progress = 1, onLight = false) => {
    shellRef.current?.style.setProperty("--home-reveal-progress", String(progress));
    shellRef.current?.style.setProperty("--home-reveal-blend", onLight ? "difference" : "normal");
    setHomeChromeReady(true);
  }, []);
  const [viewPath, setViewPath] = useState(pathname);
  const [chromeEntering, setChromeEntering] = useState(true);
  const [chromeKey, setChromeKey] = useState(0);
  const [chromeContinuous, setChromeContinuous] = useState(false);
  const [menuEntry, setMenuEntry] = useState({ key: 0, animate: false });
  const [projectReturning, setProjectReturning] = useState(false);
  const scenePaused = covered || entryPending || homeEntranceWaiting;
  const homeAnimationPaused =
    covered || entryPending || (homeEntrance === "rise" && !homeChromeReady);
  const menuVisible = ["open", "closing", "leaving", "waiting"].includes(phase);
  const returningToWorks = isProject && !menuVisible && target === "/works";
  const worksToProject = isWorks && Boolean(findProjectByPath(target?.split(/[?#]/)[0]));
  const pageExitMs = CONTENT_MS + (isWorks ? worksExitDelayMs : 0);
  const routeExitMs = returningToWorks || worksToProject ? 0 :
    isHome && !menuVisible ? PANEL_MS : pageExitMs;
  const startProjectEntry = (to) => {
    if (!startWorksProjectTransition(pathname, to)) return false;
    const transition = getProjectTransition();
    preloadProjectImage(to).then((image) => transition.upgradeImage(image)).catch(() => {});
    return true;
  };
  const historyExit = useHistoryExit(pathname, (to) =>
    startProjectEntry(to) ? 0 :
      isProject && !menuVisible && to === "/works" ? 0 :
      isWorks ? CONTENT_MS + getWorksExitDelay() : routeExitMs,
  );
  const activePageExitMs = historyExit?.duration ?? pageExitMs;
  const exitSettleMs = isWorks ? Math.max(0, activePageExitMs - CONTENT_MS) : 0;
  const historyExiting = Boolean(historyExit);
  const destination = historyExit?.to ?? target?.split(/[?#]/)[0] ?? pathname;
  const pageExiting =
    hasPageExit && (historyExiting || Boolean(target));
  const leavingForHome = pageExiting && destination === "/";
  const leavingForProject = pageExiting && Boolean(findProjectByPath(destination)) && !isWorks;
  const currentChromeContinuous = historyExit
    ? hasSharedHeader(pathname, historyExit.to)
    : chromeContinuous;
  const leavingHome =
    isHome && !menuVisible && (historyExiting || Boolean(target));
  const projectReturnStarting = isProject && pageExiting && destination === "/works" && !menuVisible;
  if (projectReturnStarting && !projectReturning) setProjectReturning(true);

  useLayoutEffect(() => {
    if (!projectReturnStarting) return;
    const media = document.querySelector("[data-project-media]");
    if (!media) return;
    const transition = startProjectReturn(media.closest("main"), media, pathname.split("/").at(-1));
    transition.onComplete = () => setProjectReturning(false);
  }, [projectReturnStarting, pathname]);

  if (viewPath !== pathname) {
    const continuous = hasSharedHeader(viewPath, pathname);
    setChromeContinuous(continuous);
    if (!continuous) {
      setChromeKey(chromeKey + 1);
      setChromeEntering(!menuVisible &&
        (isProject || viewPath === "/" || Boolean(findProjectByPath(viewPath))));
    }
    setViewPath(pathname);
    setMenuEntry({
      key: menuEntry.key + (menuVisible ? 1 : 0),
      animate: menuVisible,
    });
    setPhase("closed");
    setTarget(null);
    setWorksExitDelayMs(0);
    setCovered(false);
    setHomeRevealing(isHome);
    setHomeEntranceWaiting(isHome);
    setHomeEntrance(isHome ? "rise" : "unfold");
    setHomeChromeReady(false);
  }

  useEffect(() => {
    const after = (ms, next) => {
      const timer = window.setTimeout(next, ms);
      return () => window.clearTimeout(timer);
    };

    if (homeRevealing) {
      if (!homeChromeReady) return undefined;
      return after(PANEL_MS - OVERLAP_MS, () =>
        setHomeEntranceWaiting(false),
      );
    }

    if (historyExiting) return undefined;

    if (phase === "open") {
      return after(enterSlide ? PANEL_MS : CONTENT_MS, () => setCovered(true));
    }

    if (phase === "leaving" || phase === "departing") {
      return after(routeExitMs, () => {
        setPhase(phase === "leaving" ? "waiting" : "routing");
        router.push(target);
      });
    }

    if (phase === "closing") {
      return after(closeMs(exitSlide), () => setPhase("closed"));
    }

    return undefined;
  }, [
    phase,
    target,
    enterSlide,
    exitSlide,
    routeExitMs,
    historyExiting,
    homeRevealing,
    homeChromeReady,
    router,
  ]);

  const departTo = (href, nextPhase) => {
    startProjectEntry(href);
    router.prefetch(href);
    warmRouteAssets(href);
    setChromeContinuous(hasSharedHeader(pathname, href));
    setWorksExitDelayMs(isWorks ? getWorksExitDelay() : 0);
    setTarget(href);
    setPhase(nextPhase);
  };

  const leaveNavigation = (href = null) => {
    if (phase !== "open" || historyExiting) {
      return;
    }

    const next = href && href !== pathname ? href : null;
    const home = next ? next.split(/[?#]/)[0] === "/" : isHome;

    setCovered(false);
    setExitSlide(home);

    if (!next) {
      setPhase("closing");
      return;
    }

    departTo(next, "leaving");
  };

  const toggleNavigation = () => {
    if (historyExiting || homeRevealing) return;

    if (phase === "closed") {
      setEnterSlide(isHome);
      setPhase("open");
    } else if (phase === "open") {
      leaveNavigation();
    }
  };

  const followPageLink = (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
    ) {
      return;
    }

    const link = event.target.closest("a[href]");
    if (
      !link ||
      link.hasAttribute("download") ||
      (link.target && link.target !== "_self")
    ) {
      return;
    }
    const url = new URL(link.href, window.location.href);
    if (
      url.origin !== window.location.origin ||
      url.pathname === pathname ||
      (!isHome && url.pathname !== "/" &&
        !(isProject && url.pathname === "/works") && !findProjectByPath(url.pathname))
    ) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (historyExiting || homeRevealing) return;

    const href = `${url.pathname}${url.search}${url.hash}`;
    if (phase === "open") {
      leaveNavigation(href);
    } else if (phase === "closed") {
      departTo(href, "departing");
    }
  };

  const navigationPhase = menuVisible
    ? historyExiting ? "leaving" : phase
    : "closed";
  const navigationLeaving =
    navigationPhase === "leaving" || navigationPhase === "waiting";
  const chromeBack = isProject && !menuVisible;
  const chromeLabel =
    isHome
      ? "Click here to explore"
      : chromeBack
        ? "Back"
        : navigationPhase === "open" || navigationLeaving
          ? "Close"
          : "Menu";

  return (
    <SceneAnimationPauseProvider
      paused={scenePaused}
      onChromeReady={revealHomeChrome}
      entrance={homeEntrance}
    >
      <HoverBoundary
        ref={shellRef}
        viewKey={`${pathname}:${phase}`}
        blocked={projectReturning}
        className={styles.shell}
        style={{
          "--chrome-enter-delay": `${chromeEnterDelayMs}ms`,
          "--menu-enter-delay": `${menuEnterDelayMs}ms`,
          "--chrome-exit-duration": `${navigationLeaving ? CONTENT_MS : activePageExitMs}ms`,
          "--home-animation-play-state": homeAnimationPaused ? "paused" : "running",
        }}
        onClickCapture={followPageLink}
      >
        <Chrome
          key={isHome ? "home" : chromeKey}
          inert={leavingHome || leavingForProject || (isHome && !homeChromeReady)}
          className={[
            isHome ? styles.chromeOnDark : styles.chromeAbovePanel,
            isHome
              ? homeChromeReady
                ? homeEntrance === "rise" ? styles.homeChromeReturning : styles.homeChromeEntering
                : styles.homeChromeWaiting
              : chromeEntering ? styles.chromeEntering : "",
            leavingForHome ? styles.chromeLeavingHome : "",
            leavingForProject && !currentChromeContinuous ? styles.chromeLeavingForProject : "",
            isProject ? styles.chromeOnProject : "",
          ]
            .filter(Boolean)
            .join(" ")}
          left={isHome ? <HomeTitle key={pathname} /> : <Brand />}
          right={
            <span
              key={isHome ? "home" : menuEntry.key}
              className={
                isHome
                  ? undefined
                  : navigationLeaving && !leavingForHome && !leavingForProject
                    ? styles.menuLeaving
                    : menuEntry.animate
                      ? styles.menuEntering
                      : undefined
              }
            >
              <RollingText
                animateLabelChange={!leavingForProject && !navigationLeaving}
                as={chromeBack ? "a" : "button"}
                href={chromeBack ? "/works" : undefined}
                type={chromeBack ? undefined : "button"}
                label={chromeLabel}
                aria-label={
                  chromeBack
                    ? "Back to works"
                    : chromeLabel === "Close"
                      ? "Close navigation"
                      : "Open navigation"
                }
                onClick={chromeBack ? undefined : toggleNavigation}
              />
            </span>
          }
        />

        <div
          className={[
            styles.content,
            leavingForProject ? styles.contentLeavingForProject : "",
            isHome ||
            isWorks ||
            isProject ||
            isRevealPage
              ? ""
              : styles.contentEntering,
          ]
            .filter(Boolean)
            .join(" ")}
          key={pathname}
          inert={
            homeRevealing ||
            leavingHome ||
            (hasPageExit && (phase !== "closed" || historyExiting))
          }
        >
          <PageExitProvider exiting={pageExiting} settleMs={exitSettleMs}>
            {children}
          </PageExitProvider>
        </div>

        <Navigation
          phase={navigationPhase}
          enterSlide={enterSlide}
          exitSlide={exitSlide}
          chrome={isHome}
          onToggle={toggleNavigation}
          onLeave={leaveNavigation}
        />

        {leavingHome && <div className={styles.homeCover} aria-hidden="true" />}
        {homeRevealing && (
          <div
            className={styles.homeReveal}
            aria-hidden="true"
            onAnimationEnd={() => {
              setHomeRevealing(false);
              setHomeEntranceWaiting(false);
            }}
          />
        )}
      </HoverBoundary>
    </SceneAnimationPauseProvider>
  );
}
