import {buildCatShapes} from './shape.js';

const shapes = buildCatShapes();
const buffers = Object.values(shapes).flatMap((mesh) =>
  Object.values(mesh as Record<string, Float32Array>).map((array) => array.buffer),
);
(self as unknown as Worker).postMessage(shapes, buffers);
