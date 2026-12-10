/**
 * Background previews (page thumbnails, print sheets) are drawn one at a time so they never crowd
 * out the main page in the geometry workers.
 */
let queue: Promise<unknown> = Promise.resolve();

export function enqueuePreview<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => undefined);
  return result;
}
