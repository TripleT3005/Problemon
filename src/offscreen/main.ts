// Chrome and Edge play sounds here, because the service worker has no audio; the background script creates this
// document when it needs it, and the browser closes it after some time without sound.
import { errorDetail } from "../shared/errors.ts";
import { isPlaySoundMessage, playSound } from "../shared/sounds.ts";

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!isPlaySoundMessage(message)) {
    return false;
  }
  void playSound(message).then(
    () => sendResponse({ ok: true }),
    (error: unknown) => sendResponse({ ok: false, detail: errorDetail(error) }),
  );
  return true;
});
