import { openSession } from './session';
import { attachOrderedExecutionWorker } from './ordered-port.mjs';
attachOrderedExecutionWorker(self,openSession());
