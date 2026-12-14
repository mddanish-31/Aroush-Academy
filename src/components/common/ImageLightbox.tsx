"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import { ArrowLeft, ChevronLeft, ChevronRight, Expand, X } from "lucide-react";

export interface LightboxImage {
  url: string;
  alt: string;
  caption?: string;
  width?: number;
  height?: number;
}

interface LightboxState {
  items: LightboxImage[];
  index: number;
}

interface ImageLightboxContextValue {
  openLightbox: (items: LightboxImage[], startIndex?: number) => void;
}

const ImageLightboxContext = createContext<ImageLightboxContextValue>({
  openLightbox: () => {},
});

let cachedDisplayTransitionSupport: boolean | undefined;

function supportsTopLayerExit(): boolean {
  if (typeof window === "undefined" || !window.CSS?.supports) return false;
  if (!window.CSS.supports("overlay", "auto")) return false;
  if (cachedDisplayTransitionSupport !== undefined) {
    return cachedDisplayTransitionSupport;
  }
  if (!window.CSS.supports("transition-behavior", "allow-discrete") || !document.body) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  void getComputedStyle(probe).display;
  probe.style.display = "none";
  cachedDisplayTransitionSupport = getComputedStyle(probe).display === "block";
  probe.remove();
  return cachedDisplayTransitionSupport;
}

export function useImageLightbox(): ImageLightboxContextValue {
  return useContext(ImageLightboxContext);
}

export function ImageLightboxProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LightboxState | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pushedHistoryRef = useRef(false);
  const closingRef = useRef(false);
  const pointerDownOutsideRef = useRef(false);
  const swipeStartXRef = useRef<number | null>(null);
  const swipeStartYRef = useRef<number | null>(null);
  const activeCount = state?.items.length ?? 0;

  const markCachedLoaded = useCallback((node: HTMLImageElement | null) => {
    if (node && node.complete && node.naturalWidth > 0) {
      setLoadedUrl(node.getAttribute("src") ?? null);
    }
  }, []);

  const finalizeClose = useCallback(() => {
    closingRef.current = false;
    setState(null);
    setLoadedUrl(null);
    setFailedUrl(null);
  }, []);

  const requestClose = useCallback(
    (fromPopState = false) => {
      const dialog = dialogRef.current;
      if (!dialog || !dialog.open || closingRef.current) return;
      closingRef.current = true;

      if (!fromPopState && pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        window.history.back();
      } else if (fromPopState) {
        pushedHistoryRef.current = false;
      }

      if (supportsTopLayerExit()) {
        dialog.close();
        return;
      }

      dialog.setAttribute("data-closing", "");
      const animations = dialog.getAnimations({ subtree: true });
      if (animations.length === 0) {
        dialog.removeAttribute("data-closing");
        dialog.close();
        return;
      }
      void Promise.race([
        Promise.allSettled(animations.map((animation) => animation.finished)),
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]).then(() => {
        if (!dialog.hasAttribute("data-closing")) return;
        dialog.removeAttribute("data-closing");
        if (dialog.open) dialog.close();
      });
    },
    []
  );

  const openLightbox = useCallback((items: LightboxImage[], startIndex = 0) => {
    const validItems = items.filter((item) => item.url && item.url.trim().length > 0);
    if (validItems.length === 0) return;
    const safeIndex = Math.max(0, Math.min(startIndex, validItems.length - 1));
    closingRef.current = false;
    setLoadedUrl(null);
    setFailedUrl(null);
    setState({ items: validItems, index: safeIndex });

    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.removeAttribute("data-closing");
      dialog.showModal();
      try {
        window.history.pushState(
          { ...(window.history.state ?? {}), aroushLightbox: true },
          ""
        );
        pushedHistoryRef.current = true;
      } catch {
        pushedHistoryRef.current = false;
      }
    }
  }, []);

  const stepImage = useCallback((delta: number) => {
    setState((prev) => {
      if (!prev || prev.items.length < 2) return prev;
      const nextIndex = (prev.index + delta + prev.items.length) % prev.items.length;
      return { ...prev, index: nextIndex };
    });
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const onClose = () => {
      dialog.returnValue = "";
      if (pushedHistoryRef.current && !closingRef.current) {
        pushedHistoryRef.current = false;
        window.history.back();
      }
      finalizeClose();
    };

    const onCancel = (event: Event) => {
      event.preventDefault();
      requestClose(false);
    };

    const onPopState = () => {
      if (dialog.open) {
        pushedHistoryRef.current = false;
        requestClose(true);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (!dialog.open) return;
      if (event.key === "ArrowLeft" && activeCount > 1) {
        event.preventDefault();
        stepImage(-1);
      } else if (event.key === "ArrowRight" && activeCount > 1) {
        event.preventDefault();
        stepImage(1);
      }
    };

    dialog.addEventListener("close", onClose);
    dialog.addEventListener("cancel", onCancel);
    window.addEventListener("popstate", onPopState);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      dialog.removeEventListener("close", onClose);
      dialog.removeEventListener("cancel", onCancel);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeCount, finalizeClose, requestClose, stepImage]);

  const isBackdropClickTarget = (target: EventTarget | null) => {
    const dialog = dialogRef.current;
    const stage = stageRef.current;
    return target === dialog || target === stage;
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDialogElement>) => {
    pointerDownOutsideRef.current = isBackdropClickTarget(event.target);
    if (event.pointerType === "touch" && activeCount > 1 && !event.isPrimary) {
      swipeStartXRef.current = null;
      return;
    }
    if (event.pointerType === "touch" && activeCount > 1) {
      swipeStartXRef.current = event.clientX;
      swipeStartYRef.current = event.clientY;
    } else {
      swipeStartXRef.current = null;
      swipeStartYRef.current = null;
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDialogElement>) => {
    const startedX = swipeStartXRef.current;
    const startedY = swipeStartYRef.current;
    swipeStartXRef.current = null;
    swipeStartYRef.current = null;

    if (startedX !== null && startedY !== null && activeCount > 1) {
      const dx = event.clientX - startedX;
      const dy = event.clientY - startedY;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        pointerDownOutsideRef.current = false;
        stepImage(dx < 0 ? 1 : -1);
        return;
      }
    }

    if (pointerDownOutsideRef.current && isBackdropClickTarget(event.target)) {
      requestClose(false);
    }
    pointerDownOutsideRef.current = false;
  };

  const activeItem = state ? state.items[state.index] : null;
  const isImageLoading =
    activeItem !== null &&
    loadedUrl !== activeItem.url &&
    failedUrl !== activeItem.url;
  const isImageFailed = activeItem !== null && failedUrl === activeItem.url;
  const captionText = activeItem?.caption?.trim() || "";
  const hasMultiple = activeCount > 1;

  return (
    <ImageLightboxContext.Provider value={{ openLightbox }}>
      {children}
      <dialog
        ref={dialogRef}
        className="aroush-lightbox"
        aria-label={activeItem ? `Image preview: ${activeItem.alt || "Photograph"}` : "Image preview"}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerDownOutsideRef.current = false;
          swipeStartXRef.current = null;
          swipeStartYRef.current = null;
        }}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className="aroush-lightbox-topbar">
          <div className="aroush-lightbox-topbar-left">
            <button
              type="button"
              className="aroush-lightbox-btn aroush-lightbox-back-btn"
              onClick={() => requestClose(false)}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back to Page</span>
            </button>
            {hasMultiple && state && (
              <span className="aroush-lightbox-counter" aria-live="polite">
                {state.index + 1} / {state.items.length}
              </span>
            )}
          </div>
          <button
            type="button"
            autoFocus
            className="aroush-lightbox-btn aroush-lightbox-icon-btn"
            aria-label="Close image preview"
            onClick={() => requestClose(false)}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div ref={stageRef} className="aroush-lightbox-stage">
          {hasMultiple && (
            <button
              type="button"
              className="aroush-lightbox-btn aroush-lightbox-nav aroush-lightbox-nav-prev"
              aria-label="Previous image"
              onClick={() => stepImage(-1)}
            >
              <ChevronLeft size={24} aria-hidden="true" />
            </button>
          )}

          {activeItem && (
            <figure key={activeItem.url} className="aroush-lightbox-figure">
              {isImageLoading && (
                <div className="aroush-lightbox-status" role="status">
                  Loading full image...
                </div>
              )}
              {isImageFailed ? (
                <div className="aroush-lightbox-status" role="alert">
                  Unable to load this image.
                </div>
              ) : (
                <Image
                  ref={markCachedLoaded}
                  src={activeItem.url}
                  alt={activeItem.alt}
                  width={activeItem.width ?? 1600}
                  height={activeItem.height ?? 1200}
                  unoptimized
                  decoding="async"
                  className="aroush-lightbox-img"
                  data-loaded={loadedUrl === activeItem.url ? "true" : "false"}
                  onLoad={() => setLoadedUrl(activeItem.url)}
                  onError={() => setFailedUrl(activeItem.url)}
                  draggable={false}
                />
              )}
            </figure>
          )}

          {hasMultiple && (
            <button
              type="button"
              className="aroush-lightbox-btn aroush-lightbox-nav aroush-lightbox-nav-next"
              aria-label="Next image"
              onClick={() => stepImage(1)}
            >
              <ChevronRight size={24} aria-hidden="true" />
            </button>
          )}
        </div>

        {activeItem && (captionText || activeItem.alt) && (
          <div className="aroush-lightbox-caption">
            <p className="aroush-lightbox-caption-text">
              {captionText || activeItem.alt}
            </p>
          </div>
        )}
      </dialog>
    </ImageLightboxContext.Provider>
  );
}

export function LightboxTrigger({
  items,
  initialIndex = 0,
  label,
  className,
  style,
  children,
}: {
  items: LightboxImage[];
  initialIndex?: number;
  label: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  const { openLightbox } = useImageLightbox();
  return (
    <button
      type="button"
      className={className ? `lightbox-trigger ${className}` : "lightbox-trigger"}
      style={style}
      aria-label={label}
      onClick={() => openLightbox(items, initialIndex)}
    >
      {children}
      <span className="lightbox-trigger-hint" aria-hidden="true">
        <Expand size={15} />
      </span>
    </button>
  );
}
