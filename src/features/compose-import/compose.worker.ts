/**
 * Parses off the main thread, so a hostile file can be stopped by ending the
 * worker. The reply holds image names or an error code, never the text.
 */
import { parseImages } from './parse-images';

self.onmessage = (event: MessageEvent<string>) => {
  self.postMessage(parseImages(event.data));
};
