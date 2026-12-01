"use client";

import React, { useEffect, useRef, useState } from "react";
import { useMotion } from "@/lib/motion/MotionProvider";

interface RevealProps {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  style?: React.CSSProperties;
}

export function Reveal({ children, delay = 0, className = "", style = {} }: RevealProps) {
  const { motion } = useMotion();
  const isReduced = motion === "reduced";
  const [isVisible, setIsVisible] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isReduced) return;

    const node = ref.current;
    if (!node) return;

    const checkInView = () => {
      const rect = node.getBoundingClientRect();
      if (rect.top <= window.innerHeight + 120) {
        setIsVisible(true);
        return true;
      }
      return false;
    };

    const rafId = requestAnimationFrame(() => {
      if (checkInView()) return;
    });

    const onScroll = () => {
      if (checkInView()) {
        window.removeEventListener("scroll", onScroll);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight + 120) {
            setIsVisible(true);
            observer?.unobserve(node);
          }
        },
        { threshold: 0.01, rootMargin: "120px 0px 120px 0px" },
      );
      observer.observe(node);
    } else {
      requestAnimationFrame(() => setIsVisible(true));
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      observer?.disconnect();
    };
  }, [isReduced]);

  const shown = isReduced || isVisible;

  return (
    <div
      ref={ref}
      className={`reveal-item ${className}`.trim()}
      style={{
        opacity: shown ? 1 : 0,
        transform: shown ? "translateY(0)" : "translateY(10px)",
        transitionProperty: isReduced ? "none" : "opacity, transform",
        transitionDuration: isReduced ? "0ms" : "300ms",
        transitionTimingFunction: "ease-out",
        transitionDelay: isReduced ? "0ms" : `${delay}ms`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
