import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MessageCircle } from "lucide-react";
import { OPEN_CHAT_EVENT } from "@/lib/chat";
import { DUR, EASE } from "@/lib/motion";

// The panel and the AI SDK load only when someone first reaches for the chat
const loadPanel = () => import("@/components/ui/ChatPanel");
const ChatPanel = lazy(loadPanel);

/** Below md, where the button sits over full-width text and the scenes' bottom captions */
const PHONE = "(max-width: 767px)";
/** Scroll smaller than this (a settling bounce, a toolbar resize) doesn't count as a direction */
const SCROLL_SLACK = 12;
/** How long after a touch, wheel or key a scroll still counts as the visitor's: a flick coasts on */
const INPUT_WINDOW_MS = 2500;

/**
 * The floating "Ask AI" button in the bottom-right corner, and the panel it opens. Also opens on
 * the page-wide openChat() event (the footer's "Ask me anything"). Steps aside while the footer's
 * bottom strip is on screen, so it never covers the controls there.
 */
const ChatLauncher = () => {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [question, setQuestion] = useState<string | undefined>();
  const [aside, setAside] = useState(false);
  const button = useRef<HTMLButtonElement | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const show = useCallback((q?: string) => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuestion(q);
    setLoaded(true);
    setOpen(true);
  }, []);
  // The launcher leaves the page while the panel is open, so focus goes back to it once it has
  // returned; anything else that opened the panel (the footer's "Ask me anything") gets it at once
  const refocus = useRef(false);
  const close = useCallback(() => {
    setOpen(false);
    const from = returnFocus.current;
    if (from && from.isConnected && from !== button.current) from.focus();
    else refocus.current = true;
  }, []);
  const taken = useCallback(() => setQuestion(undefined), []);

  useEffect(() => {
    const onOpen = (e: Event) => show((e as CustomEvent<string | undefined>).detail);
    window.addEventListener(OPEN_CHAT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, onOpen);
  }, [show]);

  // Out of the way of whatever is marked data-chat-avoid (the footer's control strip), and on
  // phones of whatever is marked data-chat-avoid-mobile (the hero's copy), where the button
  // would sit on top of the text
  useEffect(() => {
    const phone = window.matchMedia(PHONE);
    const seen = new Set<Element>();
    const update = () => setAside([...seen].some((el) => el.hasAttribute("data-chat-avoid") || phone.matches));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => (entry.isIntersecting ? seen.add(entry.target) : seen.delete(entry.target)));
      update();
    });
    phone.addEventListener("change", update);
    const watch = () =>
      document.querySelectorAll("[data-chat-avoid], [data-chat-avoid-mobile]").forEach((el) => io.observe(el));
    watch();
    // The footer mounts after the page's lazy sections: look again as the page grows
    const mo = new MutationObserver(watch);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      phone.removeEventListener("change", update);
    };
  }, []);

  // On phones the pinned scenes put captions and counters along the bottom of the screen, under
  // the button, so it steps aside while the visitor scrolls down and comes back on the way up
  const [scrollingDown, setScrollingDown] = useState(false);
  useEffect(() => {
    const phone = window.matchMedia(PHONE);
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < SCROLL_SLACK) return;
      // Only the visitor's own scrolling counts: a jump to a section (from the chat, the menu)
      // leaves the button where it is, so it is still there to go back to
      const byVisitor = performance.now() - inputAt < INPUT_WINDOW_MS;
      if (byVisitor) setScrollingDown(phone.matches && y > last);
      last = y;
    };
    let inputAt = -Infinity;
    const onInput = (e: Event) => {
      if (e.target instanceof Element && e.target.closest('[role="dialog"]')) return;
      inputAt = performance.now();
    };
    const inputs = ["touchstart", "touchmove", "wheel", "keydown"] as const;
    inputs.forEach((type) => window.addEventListener(type, onInput, { passive: true }));
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      inputs.forEach((type) => window.removeEventListener(type, onInput));
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <>
      <AnimatePresence>
        {!open && !aside && !scrollingDown && (
          <motion.button
            ref={(el) => {
              button.current = el;
              if (el && refocus.current) {
                refocus.current = false;
                el.focus();
              }
            }}
            type="button"
            onClick={() => show()}
            onPointerEnter={() => void loadPanel()}
            onFocus={() => void loadPanel()}
            aria-label="Ask AI about Achyuth"
            aria-haspopup="dialog"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: DUR.base, ease: EASE }}
            className="fixed z-[55] bottom-5 right-5 md:bottom-6 md:right-6 inline-flex items-center gap-2 h-11 pl-4 pr-5 rounded-full border border-snow/15 bg-night text-snow text-[14px] font-semibold shadow-[0_12px_32px_-10px_rgba(0,0,0,0.7)] hover:bg-snow hover:text-night hover:border-snow transition-colors"
          >
            <MessageCircle className="w-[18px] h-[18px]" aria-hidden="true" />
            Ask AI
          </motion.button>
        )}
      </AnimatePresence>
      {loaded && (
        <Suspense fallback={null}>
          <ChatPanel open={open} onClose={close} question={question} onQuestionTaken={taken} />
        </Suspense>
      )}
    </>
  );
};

export default ChatLauncher;
