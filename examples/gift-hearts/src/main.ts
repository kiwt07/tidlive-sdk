/** Bundle entry, loaded by index.html inside the sandboxed iframe. */
import { createDomStage } from './dom-stage.js';
import { startGiftHearts } from './widget.js';

const stage = document.getElementById('stage');
if (stage) startGiftHearts(createDomStage(stage));
