import { shrinkPicture } from '../lib/shrink-picture';

// Makes one small picture apart from the page, for components/use-small-picture.ts, which ends it after its answer.
self.onmessage = async (e: MessageEvent<Parameters<typeof shrinkPicture>>) =>
  self.postMessage(await shrinkPicture(...e.data).catch(() => ''));
