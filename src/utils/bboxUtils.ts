import { BBox } from '../types/layout';
import React from 'react';

export function rotateBBox(bbox: BBox, rotation: number = 0): BBox {
  const [x0, y0, x1, y1] = bbox;
  const normRot = ((rotation % 360) + 360) % 360;

  switch (normRot) {
    case 90:
      return [1 - y1, x0, 1 - y0, x1];
    case 180:
      return [1 - x1, 1 - y1, 1 - x0, 1 - y0];
    case 270:
      return [y0, 1 - x1, y1, 1 - x0];
    default:
      return bbox;
  }
}

export function bboxToPercentStyle(bbox: BBox, rotation: number = 0): React.CSSProperties {
  const [x0, y0, x1, y1] = rotateBBox(bbox, rotation);
  const left = Math.max(0, Math.min(100, x0 * 100));
  const top = Math.max(0, Math.min(100, y0 * 100));
  const width = Math.max(0.5, Math.min(100 - left, (x1 - x0) * 100));
  const height = Math.max(0.5, Math.min(100 - top, (y1 - y0) * 100));

  return {
    left: `${left}%`,
    top: `${top}%`,
    width: `${width}%`,
    height: `${height}%`,
  };
}
