/**
 * What the chat panel (src/components/ui/ChatPanel.tsx) and the function (api/chat.ts) must agree
 * on. It lives under api/ so the function never imports from src/; the leading underscore keeps
 * Vercel from serving it as a route.
 */

/** Messages sent to the model: the newest ones, enough for follow-up questions */
export const CHAT_HISTORY = 12;

/** Characters in one visitor message (the function's limit can be raised with CHAT_MAX_MESSAGE_LENGTH) */
export const CHAT_MAX_MESSAGE = 1_000;

/** Shown when the model is busy or rate-limited; the panel retries once on it */
export const CHAT_BUSY = "The assistant is getting a lot of questions right now. Please try again in a minute.";

/** Shown when the model call fails for any other reason; the panel retries once on it too */
export const CHAT_FAILED = "Something went wrong while answering. Please try again.";
