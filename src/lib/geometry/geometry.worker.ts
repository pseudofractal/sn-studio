/// <reference lib="webworker" />
/**
 * Computes object geometry off the main thread. Each request carries the objects to process; a
 * failure on one object is reported for that object and does not stop the others.
 */
import type { PageObject } from '../format/note';
import {
  objectGeometry,
  transferables,
  type GeometryFailure,
  type GeometryQuality,
  type ObjectGeometry,
} from './objects';

export interface GeometryRequest {
  id: number;
  objects: PageObject[];
  widthScale: number;
  quality: GeometryQuality;
}

export interface GeometryResponse {
  id: number;
  results: ObjectGeometry[];
  failures: GeometryFailure[];
}

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (event: MessageEvent<GeometryRequest>) => {
  const { id, objects, widthScale, quality } = event.data;
  const results: ObjectGeometry[] = [];
  const failures: GeometryFailure[] = [];
  for (const object of objects) {
    try {
      results.push(objectGeometry(object, widthScale, quality));
    } catch (error) {
      failures.push({ uuid: object.uuid, message: (error as Error).message });
    }
  }
  const response: GeometryResponse = { id, results, failures };
  scope.postMessage(response, results.flatMap(transferables));
};
