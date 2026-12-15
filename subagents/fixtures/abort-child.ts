import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

/** Abort inside the child, after it has streamed partial output. */
export default function abortChild(pi: ExtensionAPI): void {
  pi.on("message_update", ({ assistantMessageEvent }, ctx) => {
    if (assistantMessageEvent.type === "text_delta") ctx.abort();
  });
}
