import { useCallback, useEffect, useRef } from "react";
import type { MutableRefObject } from "react";
import type { EliasShape } from "./types";

const POINTS = 1700;
// The first points are always the emerald ones: the signal, the innermost room, the core
const SPARKS = 270;
// Half the tunnel's length
const REACH = 1.2;
const MORPH = { duration: 1.2, stagger: 0.6 };

// A repeatable random number from 0 to 1, so every visit draws the same sculpture
const noise = (index: number, seed: number) => {
  const value = Math.sin(index * 12.9898 + seed * 78.233) * 43758.5453;
  return value - Math.floor(value);
};

type Point = [x: number, y: number, z: number];

/** A point spread evenly over a sphere */
const onSphere = (index: number, count: number, radius: number): Point => {
  const y = 1 - (2 * (index + 0.5)) / count;
  const ring = Math.sqrt(1 - y * y);
  const angle = index * Math.PI * (3 - Math.sqrt(5));
  return [Math.cos(angle) * ring * radius, y * radius, Math.sin(angle) * ring * radius];
};

/** A point along the twelve edges of a cube */
const onCube = (index: number, count: number, half: number): Point => {
  const edge = index % 12;
  const along = ((Math.floor(index / 12) / Math.max(1, Math.ceil(count / 12) - 1)) * 2 - 1) * half;
  const a = edge & 1 ? half : -half;
  const b = edge & 2 ? half : -half;
  if (edge < 4) return [along, a, b];
  if (edge < 8) return [a, along, b];
  return [a, b, along];
};

const SHAPES: Record<EliasShape, (index: number) => Point> = {
  // Rings flaring toward both ends, with three bursts of signal down the middle
  tunnel: (index) => {
    if (index < SPARKS) {
      const x = (index % 3) * ((REACH * 2) / 3) + noise(index, 1) ** 2 * 0.42 - REACH;
      return [x, (noise(index, 2) - 0.5) * 0.07, (noise(index, 3) - 0.5) * 0.07];
    }
    const rings = 26;
    const place = index - SPARKS;
    const x = ((place % rings) / (rings - 1)) * REACH * 2 - REACH;
    const angle = (Math.floor(place / rings) / Math.ceil((POINTS - SPARKS) / rings)) * Math.PI * 2;
    const radius = 0.24 + 0.36 * (x / REACH) ** 2;
    return [x, Math.cos(angle) * radius, Math.sin(angle) * radius];
  },
  // Three rooms, one inside another
  rooms: (index) => {
    if (index < SPARKS) return onCube(index, SPARKS, 0.15);
    const place = index - SPARKS;
    const inner = Math.round((POINTS - SPARKS) * 0.38);
    return place < inner ? onCube(place, inner, 0.32) : onCube(place - inner, POINTS - SPARKS - inner, 0.54);
  },
  // Deep learning inside machine learning inside AI, with data science as a ring that only overlaps them
  layers: (index) => {
    if (index < SPARKS) return onSphere(index, SPARKS, 0.19);
    const place = index - SPARKS;
    const total = POINTS - SPARKS;
    const middle = Math.round(total * 0.26);
    const ring = Math.round(total * 0.16);
    if (place < middle) return onSphere(place, middle, 0.42);
    if (place < middle + ring) {
      const angle = ((place - middle) / ring) * Math.PI * 2;
      return [0.66 + Math.cos(angle) * 0.46, Math.sin(angle) * 0.46, 0];
    }
    return onSphere(place - middle - ring, total - middle - ring, 0.72);
  },
};

type SculptureProps = {
  shape: EliasShape;
  running: boolean;
  still: boolean;
  /** Where the cursor is over the sculpture, from -1 to 1 on each axis */
  pointer: MutableRefObject<{ x: number; y: number }>;
};

/**
 * The points, drawn on a canvas. Each shape turns slowly and leans toward the cursor; when the shape changes,
 * every point leaves from wherever it is, swings outward and settles into the next one. It only draws while
 * running; under reduced motion each shape is drawn once, at rest.
 */
export const Sculpture = ({ shape, running, still, pointer }: SculptureProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef({
    time: 0,
    morph: 0,
    lean: { x: 0, y: 0 },
    from: Float32Array.from({ length: POINTS * 3 }, (_, i) => (noise(i, 5) - 0.5) * (i % 3 === 0 ? 3.4 : 2)),
    now: new Float32Array(POINTS * 3),
    target: new Float32Array(POINTS * 3),
    shape,
  });

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const state = stateRef.current;
    const { time, morph, from, now, target } = state;
    const { width, height } = canvas;
    const tunnel = state.shape === "tunnel";
    const turn = time * 0.32;
    const [turnCos, turnSin] = [Math.cos(turn), Math.sin(turn)];
    const yaw = -0.5 + Math.sin(time * 0.4) * 0.16 + state.lean.x * 0.4;
    const pitch = 0.34 + state.lean.y * 0.3;
    const [yawCos, yawSin, pitchCos, pitchSin] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const scale = Math.min(height * 0.56, width * 0.36);
    const dot = Math.max(1, height / 190);
    const style = getComputedStyle(canvas);
    const ink = style.getPropertyValue("--color-ea-ink");
    const spark = style.getPropertyValue("--color-ea-spark");

    context.clearRect(0, 0, width, height);
    // The emerald points come first in the list and are drawn last, on top
    for (let index = POINTS - 1; index >= 0; index -= 1) {
      const at = index * 3;
      let x = target[at];
      let y = target[at + 1];
      let z = target[at + 2];
      if (tunnel) {
        // The tube turns around its length, and the signal runs along it
        if (index < SPARKS) x = ((x + REACH + time * 0.3) % (REACH * 2)) - REACH;
        [y, z] = [y * turnCos - z * turnSin, y * turnSin + z * turnCos];
      } else {
        [x, z] = [x * turnCos + z * turnSin, z * turnCos - x * turnSin];
      }

      const progress = Math.min(1, Math.max(0, (morph - noise(index, 4) * MORPH.stagger) / MORPH.duration));
      if (progress < 1) {
        const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (2 - 2 * progress) ** 3 / 2;
        const swing = 1 + Math.sin(Math.PI * eased) * 0.3;
        x = (from[at] + (x - from[at]) * eased) * swing;
        y = (from[at + 1] + (y - from[at + 1]) * eased) * swing;
        z = (from[at + 2] + (z - from[at + 2]) * eased) * swing;
      }
      now[at] = x;
      now[at + 1] = y;
      now[at + 2] = z;

      const depthX = x * yawCos + z * yawSin;
      const depthZ = z * yawCos - x * yawSin;
      const screenY = y * pitchCos - depthZ * pitchSin;
      const near = y * pitchSin + depthZ * pitchCos;
      const perspective = 3.4 / (3.4 - near);
      const light = Math.min(1, Math.max(0, (near + 1) / 2));
      const isSpark = index < SPARKS;
      const size = dot * perspective * (isSpark ? 1.35 : 0.65 + light * 0.6);
      context.globalAlpha = isSpark ? 0.55 + light * 0.45 : 0.1 + light * light * 0.85;
      context.fillStyle = isSpark ? spark : ink;
      context.fillRect(
        width / 2 + depthX * scale * perspective - size / 2,
        height / 2 + screenY * scale * perspective - size / 2,
        size,
        size,
      );
    }
  }, []);

  // A new shape: every point sets off from where it was last drawn
  useEffect(() => {
    const state = stateRef.current;
    if (state.shape !== shape) state.from.set(state.now);
    state.shape = shape;
    state.morph = still ? MORPH.duration + MORPH.stagger : 0;
    for (let index = 0; index < POINTS; index += 1) state.target.set(SHAPES[shape](index), index * 3);
    if (still) draw();
  }, [shape, still, draw]);

  // Sharp at any size
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      draw();
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [draw]);

  useEffect(() => {
    if (!running || still) return;
    let frame = 0;
    let last = performance.now();
    const tick = (timestamp: number) => {
      const state = stateRef.current;
      const step = Math.min(0.05, Math.max(0, (timestamp - last) / 1000));
      last = timestamp;
      state.time += step;
      state.morph += step;
      state.lean.x += (pointer.current.x - state.lean.x) * 0.06;
      state.lean.y += (pointer.current.y - state.lean.y) * 0.06;
      draw();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, still, draw, pointer]);

  return <canvas ref={canvasRef} aria-hidden className="ea-essay-canvas" />;
};
