"use client";

import React, { useEffect, useRef, useSyncExternalStore } from "react";
import gsap from "gsap";
import { useMotion } from "@/lib/motion/MotionProvider";

interface FlameSpec {
  id: string;
  d: string;
  svgOrigin: string;
  duration: number;
  delay: number;
  scaleYUp: number;
  scaleYDown: number;
  scaleXPeak: number;
  skewPeak: number;
  yLift: number;
}

const FLAME_BED_PATH =
  "M -12 164 L 102 166 L 178 150 L 254 166 C 296 176 340 198 382 222 C 448 254 522 272 600 272 C 678 272 752 254 818 222 C 860 198 904 176 946 166 L 1022 150 L 1098 166 L 1212 164 L 1212 324 L -12 324 Z";

const BACKGROUND_FLAMES: FlameSpec[] = [
  {
    id: "flame-l1",
    d: "M -12 134 L 0 116 C 14 78 44 48 52 10 C 48 56 84 102 102 158 C 106 164 108 172 112 182 L 112 212 L -12 212 Z",
    svgOrigin: "50 162",
    duration: 3.15,
    delay: 0,
    scaleYUp: 1.006,
    scaleYDown: 0.946,
    scaleXPeak: 1.004,
    skewPeak: -1.0,
    yLift: 0.4,
  },
  {
    id: "flame-l2",
    d: "M 92 174 C 98 164 100 160 102 158 C 118 134 142 114 156 82 C 154 112 164 132 178 142 C 182 146 184 154 188 174 L 188 212 L 92 212 Z",
    svgOrigin: "144 156",
    duration: 2.55,
    delay: 0.45,
    scaleYUp: 1.045,
    scaleYDown: 0.955,
    scaleXPeak: 1.008,
    skewPeak: 1.1,
    yLift: 0,
  },
  {
    id: "flame-l3",
    d: "M 170 166 C 174 152 176 145 178 142 C 204 108 202 64 184 24 C 222 48 256 96 254 158 C 258 164 260 170 264 180 L 264 212 L 170 212 Z",
    svgOrigin: "212 156",
    duration: 3.45,
    delay: 1.1,
    scaleYUp: 1.015,
    scaleYDown: 0.955,
    scaleXPeak: 1.006,
    skewPeak: -1.0,
    yLift: 0.4,
  },
  {
    id: "flame-l4",
    d: "M 244 176 C 248 166 252 161 254 158 C 272 138 296 126 308 104 C 310 142 332 186 382 222 C 398 232 414 240 430 247 L 430 274 L 244 274 Z",
    svgOrigin: "382 222",
    duration: 2.35,
    delay: 0.7,
    scaleYUp: 1.04,
    scaleYDown: 0.96,
    scaleXPeak: 1.0,
    skewPeak: 0.85,
    yLift: 0,
  },
  {
    id: "flame-r4",
    d: "M 770 247 C 786 240 802 232 818 222 C 868 186 890 142 892 104 C 904 126 928 138 946 158 C 948 161 952 166 956 176 L 956 274 L 770 274 Z",
    svgOrigin: "818 222",
    duration: 2.7,
    delay: 1.55,
    scaleYUp: 1.038,
    scaleYDown: 0.962,
    scaleXPeak: 1.0,
    skewPeak: -0.85,
    yLift: 0,
  },
  {
    id: "flame-r3",
    d: "M 936 180 C 940 170 942 164 946 158 C 944 96 978 48 1016 24 C 998 64 996 108 1022 142 C 1024 145 1026 152 1030 166 L 1030 212 L 936 212 Z",
    svgOrigin: "988 156",
    duration: 3.25,
    delay: 0.25,
    scaleYUp: 1.015,
    scaleYDown: 0.955,
    scaleXPeak: 1.006,
    skewPeak: 1.0,
    yLift: 0.4,
  },
  {
    id: "flame-r2",
    d: "M 1012 174 C 1016 154 1018 146 1022 142 C 1036 132 1046 112 1044 82 C 1058 114 1082 134 1098 158 C 1100 160 1102 164 1108 174 L 1108 212 L 1012 212 Z",
    svgOrigin: "1056 156",
    duration: 2.4,
    delay: 1.35,
    scaleYUp: 1.044,
    scaleYDown: 0.956,
    scaleXPeak: 1.008,
    skewPeak: -1.1,
    yLift: 0,
  },
  {
    id: "flame-r1",
    d: "M 1088 182 C 1092 172 1094 164 1098 158 C 1116 102 1152 56 1148 10 C 1156 48 1186 78 1200 116 L 1212 134 L 1212 212 L 1088 212 Z",
    svgOrigin: "1150 162",
    duration: 2.95,
    delay: 0.85,
    scaleYUp: 1.006,
    scaleYDown: 0.946,
    scaleXPeak: 1.004,
    skewPeak: 1.0,
    yLift: 0.4,
  },
];

function subscribeOsReducedMotion(callback: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getOsReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function FooterIllustration({
  bgColor,
  illustrationBgColor,
  illustrationHeight,
  illustrationMargin,
}: {
  bgColor: string;
  illustrationBgColor: string;
  illustrationHeight: number;
  illustrationMargin: string;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const { motion } = useMotion();
  const osReducedMotion = useSyncExternalStore(
    subscribeOsReducedMotion,
    getOsReducedMotionSnapshot,
    () => false,
  );
  const shouldAnimate = motion === "full" && !osReducedMotion;

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || !shouldAnimate) return;

    const timelines: gsap.core.Timeline[] = [];
    const ctx = gsap.context(() => {
      for (const spec of BACKGROUND_FLAMES) {
        const el = stageEl.querySelector(`[data-flame="${spec.id}"]`);
        if (!el) continue;
        const tl = gsap.timeline({
          repeat: -1,
          defaults: { ease: "sine.inOut" },
        });
        tl.to(el, {
          scaleY: spec.scaleYUp,
          scaleX: spec.scaleXPeak,
          skewX: spec.skewPeak,
          y: spec.yLift,
          svgOrigin: spec.svgOrigin,
          duration: spec.duration * 0.36,
        })
          .to(el, {
            scaleY: spec.scaleYDown,
            scaleX: 2 - spec.scaleXPeak,
            skewX: -spec.skewPeak * 0.75,
            y: Math.abs(spec.yLift) * 0.65,
            svgOrigin: spec.svgOrigin,
            duration: spec.duration * 0.34,
          })
          .to(el, {
            scaleY: 1,
            scaleX: 1,
            skewX: 0,
            y: 0,
            svgOrigin: spec.svgOrigin,
            duration: spec.duration * 0.3,
          });
        tl.seek(spec.delay);
        timelines.push(tl);
      }

      const centerHalo = stageEl.querySelector('[data-anim="center-halo"]');
      if (centerHalo) {
        const haloTl = gsap.timeline({
          repeat: -1,
          defaults: { ease: "sine.inOut" },
        });
        haloTl
          .to(centerHalo, {
            scaleY: 0.982,
            scaleX: 1.01,
            skewX: 1.05,
            y: 1.4,
            svgOrigin: "600 226",
            duration: 1.45,
          })
          .to(centerHalo, {
            scaleY: 0.996,
            scaleX: 0.994,
            skewX: -0.95,
            y: 0.4,
            svgOrigin: "600 226",
            duration: 1.35,
          })
          .to(centerHalo, {
            scaleY: 1,
            scaleX: 1,
            skewX: 0,
            y: 0,
            svgOrigin: "600 226",
            duration: 1.15,
          });
        timelines.push(haloTl);
      }

      const centerInner = stageEl.querySelector('[data-anim="center-inner"]');
      if (centerInner) {
        const innerTl = gsap.timeline({
          repeat: -1,
          defaults: { ease: "sine.inOut" },
        });
        innerTl
          .to(centerInner, {
            scaleY: 1.042,
            scaleX: 0.984,
            skewX: -1.3,
            y: -1.2,
            svgOrigin: "600 245",
            duration: 1.15,
          })
          .to(centerInner, {
            scaleY: 0.974,
            scaleX: 1.014,
            skewX: 1.1,
            y: 0.8,
            svgOrigin: "600 245",
            duration: 1.05,
          })
          .to(centerInner, {
            scaleY: 1,
            scaleX: 1,
            skewX: 0,
            y: 0,
            svgOrigin: "600 245",
            duration: 0.95,
          });
        innerTl.seek(0.55);
        timelines.push(innerTl);
      }

      const bookGroup = stageEl.querySelector('[data-anim="book"]');
      const leftUpperPage = stageEl.querySelector('[data-anim="page-upper-left"]');
      const rightUpperPage = stageEl.querySelector('[data-anim="page-upper-right"]');
      const leftLowerPage = stageEl.querySelector('[data-anim="page-lower-left"]');
      const rightLowerPage = stageEl.querySelector('[data-anim="page-lower-right"]');

      if (bookGroup) {
        const bookTl = gsap.timeline({
          repeat: -1,
          defaults: { ease: "sine.inOut" },
        });
        bookTl.to(bookGroup, { y: -2.2, duration: 2.6 }).to(bookGroup, { y: 0, duration: 2.6 });

        if (leftUpperPage) {
          bookTl.to(
            leftUpperPage,
            { rotation: -0.9, scaleY: 1.008, svgOrigin: "600 264", duration: 2.6 },
            0,
          );
          bookTl.to(
            leftUpperPage,
            { rotation: 0, scaleY: 1, svgOrigin: "600 264", duration: 2.6 },
            2.6,
          );
        }
        if (rightUpperPage) {
          bookTl.to(
            rightUpperPage,
            { rotation: 0.85, scaleY: 1.008, svgOrigin: "600 264", duration: 2.55 },
            0.2,
          );
          bookTl.to(
            rightUpperPage,
            { rotation: 0, scaleY: 1, svgOrigin: "600 264", duration: 2.45 },
            2.75,
          );
        }
        if (leftLowerPage) {
          bookTl.to(
            leftLowerPage,
            { rotation: -0.4, svgOrigin: "600 264", duration: 2.6 },
            0.12,
          );
          bookTl.to(
            leftLowerPage,
            { rotation: 0, svgOrigin: "600 264", duration: 2.48 },
            2.72,
          );
        }
        if (rightLowerPage) {
          bookTl.to(
            rightLowerPage,
            { rotation: 0.4, svgOrigin: "600 264", duration: 2.5 },
            0.3,
          );
          bookTl.to(
            rightLowerPage,
            { rotation: 0, svgOrigin: "600 264", duration: 2.4 },
            2.8,
          );
        }
        timelines.push(bookTl);
      }

      const capGroup = stageEl.querySelector('[data-anim="cap"]');
      const tasselGroup = stageEl.querySelector('[data-anim="tassel"]');
      if (capGroup) {
        const capTl = gsap.timeline({
          repeat: -1,
          defaults: { ease: "sine.inOut" },
        });
        capTl
          .to(capGroup, {
            y: -2.6,
            rotation: 0.55,
            svgOrigin: "600 115",
            duration: 2.9,
          })
          .to(capGroup, {
            y: 0,
            rotation: 0,
            svgOrigin: "600 115",
            duration: 2.9,
          });
        if (tasselGroup) {
          capTl
            .to(
              tasselGroup,
              { rotation: -1.6, svgOrigin: "662 104", duration: 2.75 },
              0.25,
            )
            .to(
              tasselGroup,
              { rotation: 0, svgOrigin: "662 104", duration: 2.8 },
              3.0,
            );
        }
        capTl.seek(0.65);
        timelines.push(capTl);
      }
    }, stageRef);

    let inViewport = true;
    const syncPlayback = () => {
      const visible =
        inViewport &&
        (typeof document === "undefined" || document.visibilityState === "visible");
      for (const tl of timelines) {
        if (visible) tl.resume();
        else tl.pause();
      }
    };

    const observeTarget = stageEl.closest("footer") ?? stageEl;
    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              inViewport = entry.isIntersecting;
              syncPlayback();
            },
            { threshold: 0, rootMargin: "120px 0px" },
          )
        : null;

    observer?.observe(observeTarget);
    document.addEventListener("visibilitychange", syncPlayback);

    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", syncPlayback);
      ctx.revert();
      const nodes = stageEl.querySelectorAll("[data-flame], [data-anim]");
      gsap.set(nodes, { clearProps: "all" });
      nodes.forEach((node) => node.removeAttribute("transform"));
    };
  }, [shouldAnimate]);

  return (
    <div
      ref={stageRef}
      className="aroush-footer-art-stage"
      data-footer-motion={shouldAnimate ? "active" : "reduced"}
    >
      <svg
        className="aroush-footer-flames"
        viewBox="0 0 1200 320"
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
        focusable="false"
        role="presentation"
      >
        <path data-flame-bed="true" fill={bgColor} d={FLAME_BED_PATH} />
        {BACKGROUND_FLAMES.map((flame) => (
          <path
            key={flame.id}
            data-flame={flame.id}
            fill={bgColor}
            d={flame.d}
          />
        ))}
      </svg>
      <svg
        className="aroush-footer-svg"
        viewBox="360 0 480 320"
        fill="none"
        aria-hidden="true"
        focusable="false"
        role="presentation"
        style={{
          height: illustrationHeight > 0 ? `${illustrationHeight}px` : "auto",
          margin: illustrationMargin,
        }}
      >
        <path
          fill={bgColor}
          d="M 380 232 C 446 254 524 272 600 272 C 676 272 754 254 820 232 L 820 320 L 380 320 Z"
        />

        <path
          data-anim="center-halo"
          fill={illustrationBgColor}
          stroke="#321B12"
          strokeWidth="7.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M 454 226 C 436 188 444 138 474 128 C 464 152 478 168 496 154 C 502 100 530 62 576 48 C 562 28 566 10 600 4 C 586 24 594 42 622 52 C 668 68 696 106 704 154 C 722 168 736 152 726 128 C 756 138 764 188 746 226 Z"
        />

        <path
          data-anim="center-inner"
          fill={illustrationBgColor}
          stroke="#321B12"
          strokeWidth="7"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M 600 264 C 594 214 548 188 550 144 C 552 122 574 114 600 114 C 626 114 648 122 650 144 C 652 188 606 214 600 264 Z"
        />

        <g data-anim="book">
          <path
            fill={bgColor}
            stroke="#321B12"
            strokeWidth="8"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M 390 266 C 454 252 536 260 600 286 C 664 260 746 252 810 266 L 792 276 C 734 266 660 274 600 298 C 540 274 466 266 408 276 Z"
          />
          <path
            data-anim="page-lower-left"
            fill="#DCCDBB"
            stroke="#321B12"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M 404 260 L 420 214 C 484 202 548 214 600 266 C 538 242 468 242 404 260 Z"
          />
          <path
            data-anim="page-lower-right"
            fill="#DCCDBB"
            stroke="#321B12"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M 796 260 L 780 214 C 716 202 652 214 600 266 C 662 242 732 242 796 260 Z"
          />
          <path
            data-anim="page-upper-left"
            fill={illustrationBgColor}
            stroke="#321B12"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M 422 210 C 482 194 548 206 600 264 C 546 232 480 228 422 246 Z"
          />
          <path
            data-anim="page-upper-right"
            fill={illustrationBgColor}
            stroke="#321B12"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M 778 210 C 718 194 652 206 600 264 C 654 232 720 228 778 246 Z"
          />
        </g>

        <g data-anim="cap">
          <path
            fill="#321B12"
            d="M 564 118 L 564 146 Q 600 166 636 146 L 636 118 Z"
          />
          <path
            fill={bgColor}
            stroke="#321B12"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M 600 64 L 676 98 L 600 132 L 524 98 Z"
          />
          <g data-anim="tassel">
            <path
              stroke="#321B12"
              strokeWidth="5"
              strokeLinecap="round"
              d="M 662 104 L 662 142"
            />
            <circle cx="662" cy="144" r="5" fill="#321B12" />
            <path fill="#321B12" d="M 662 146 L 656 164 L 668 164 Z" />
          </g>
        </g>
      </svg>
    </div>
  );
}
