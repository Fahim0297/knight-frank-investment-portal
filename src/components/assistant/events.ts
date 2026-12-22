// Lets any part of the portal open the assistant with a question.
export const ASK_EVENT = "kf-portal:ask-assistant";

/**
 * What the question builds on: the conversation's last answer, the listing page on screen,
 * or nothing (a complete question of its own).
 */
export type AskContext = "conversation" | "page" | "fresh";
export type AskDetail = { question: string; context: AskContext };

export function askAssistant(question: string, context: AskContext = "conversation") {
  window.dispatchEvent(new CustomEvent<AskDetail>(ASK_EVENT, { detail: { question, context } }));
}
