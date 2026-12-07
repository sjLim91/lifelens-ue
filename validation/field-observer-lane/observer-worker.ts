import { openSession } from './observer-core-session';
import { attachOrderedExecutionWorker } from './ordered-port.mjs';
attachOrderedExecutionWorker(self,openSession());
