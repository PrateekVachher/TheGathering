import { useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { colors, MAX_POINTS, MAX_STROKES } from "./ink";
import type { Stroke } from "./ink";

interface Props {
  strokes: Stroke[];
  readOnly?: boolean;
  label?: string;
  onStroke?: (stroke: Stroke) => void;
  onUndo?: () => void;
  onClear?: () => void;
}

export default function Canvas({
  strokes,
  readOnly = false,
  label = "Drawing canvas",
  onStroke,
  onUndo,
  onClear,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const active = useRef<{ pointer: number; stroke: Stroke } | null>(null);
  const [draft, setDraft] = useState<Stroke | null>(null);
  const [color, setColor] = useState<Stroke["color"]>(colors[0]);
  const [width, setWidth] = useState(4);
  const [size, setSize] = useState({ width: 800, height: 600 });
  const full = strokes.length >= MAX_STROKES;

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const observer = new ResizeObserver(() => {
      const bounds = node.getBoundingClientRect();
      setSize({
        width: Math.max(1, bounds.width),
        height: Math.max(1, bounds.height),
      });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (readOnly || full) {
      active.current = null;
    }
  }, [readOnly, full]);

  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext("2d");
    if (!node || !context) return;
    const scale = window.devicePixelRatio || 1;
    node.width = Math.round(size.width * scale);
    node.height = Math.round(size.height * scale);
    context.scale(scale, scale);
    context.fillStyle = "#fffaf0";
    context.fillRect(0, 0, size.width, size.height);
    const paint = (stroke: Stroke) => {
      context.strokeStyle = stroke.color;
      context.fillStyle = stroke.color;
      context.lineWidth = (stroke.width * size.width) / 800;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.beginPath();
      stroke.points.forEach((point, index) => {
        const x = point.x * size.width;
        const y = point.y * size.height;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      if (stroke.points.length === 1) {
        const point = stroke.points[0]!;
        context.arc(
          point.x * size.width,
          point.y * size.height,
          context.lineWidth / 2,
          0,
          Math.PI * 2,
        );
        context.fill();
      } else context.stroke();
    };
    strokes.forEach(paint);
    if (draft && !readOnly && !full && active.current?.stroke.id === draft.id)
      paint(draft);
  }, [strokes, draft, size, readOnly, full]);

  const point = (event: PointerEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x:
        Math.round(
          Math.max(
            0,
            Math.min(
              1,
              (event.clientX - bounds.left) / Math.max(1, bounds.width),
            ),
          ) * 1000,
        ) / 1000,
      y:
        Math.round(
          Math.max(
            0,
            Math.min(
              1,
              (event.clientY - bounds.top) / Math.max(1, bounds.height),
            ),
          ) * 1000,
        ) / 1000,
    };
  };
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = active.current;
    if (!current || current.pointer !== event.pointerId) return;
    let points = current.stroke.points;
    if (points.length >= MAX_POINTS)
      points = points.filter((_, index) => index % 2 === 0);
    current.stroke = { ...current.stroke, points: [...points, point(event)] };
    setDraft(current.stroke);
  };
  const finish = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = active.current;
    if (!current || current.pointer !== event.pointerId) return;
    active.current = null;
    setDraft(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    onStroke?.(current.stroke);
  };

  return (
    <div className="ink-board">
      <canvas
        ref={canvas}
        aria-label={label}
        role="img"
        style={{
          display: "block",
          width: "100%",
          aspectRatio: "4 / 3",
          background: "#fffaf0",
          border: "2px solid #d5b78f",
          borderRadius: 18,
          touchAction: readOnly ? "auto" : "none",
          cursor: readOnly ? "default" : "crosshair",
        }}
        onPointerDown={(event) => {
          if (readOnly || full || active.current || event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          const stroke: Stroke = {
            id: crypto.randomUUID(),
            color,
            width,
            points: [point(event)],
          };
          active.current = { pointer: event.pointerId, stroke };
          setDraft(stroke);
        }}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={(event) => {
          if (active.current?.pointer === event.pointerId) {
            active.current = null;
            setDraft(null);
          }
        }}
      />
      {!readOnly && (
        <div
          className="ink-tools"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            paddingTop: 12,
            alignItems: "center",
          }}
        >
          {colors.map((value, index) => (
            <button
              key={value}
              type="button"
              className="button"
              aria-pressed={value === color}
              aria-label={["Ink", "Coral", "Teal", "Violet", "Gold"][index]}
              onClick={() => setColor(value)}
              style={{ borderBottom: `6px solid ${value}` }}
            >
              {value === color ? "●" : "○"}
            </button>
          ))}
          <label>
            Brush{" "}
            <select
              value={width}
              onChange={(event) => setWidth(Number(event.target.value))}
            >
              <option value={3}>Fine</option>
              <option value={4}>Medium</option>
              <option value={9}>Bold</option>
            </select>
          </label>
          <button
            type="button"
            className="button"
            onClick={onUndo}
            disabled={!strokes.length}
          >
            Undo
          </button>
          <button
            type="button"
            className="button"
            onClick={onClear}
            disabled={!strokes.length}
          >
            Clear
          </button>
          <small aria-live="polite">
            {strokes.length}/{MAX_STROKES} strokes
            {full ? " · Undo or clear to keep drawing." : ""}
          </small>
        </div>
      )}
    </div>
  );
}
