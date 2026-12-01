/**
 * The render service with its inline Web Worker. The `?worker&inline` import lives here, apart
 * from `render-service.ts`, so tests can load the service with a fake worker.
 */
import RenderWorker from './music/worker?worker&inline';
import { createRenderService, type RenderService } from './render-service';

export const createWorkerRenderService = (): RenderService => createRenderService(() => new RenderWorker());
