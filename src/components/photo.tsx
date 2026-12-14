import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  RotateCcw,
  Sun,
  Sunset,
  Moon,
} from "lucide-react";
import { VIEWS, viewAt, zoomBy } from "@/game/photo";
import type { Bridge } from "@/game/types";
import type { Light } from "@/game/types";

export function Photo({
  bridge,
  close,
  lighting,
  onLight,
}: {
  bridge: Bridge;
  close: () => void;
  lighting: Light;
  onLight: (l: Light) => void;
}) {
  const [index, setIndex] = useState(bridge.photo!.index);
  const [zoom, setZoom] = useState(1);
  const [message, setMessage] = useState("");
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const notice = useRef<number | undefined>(undefined);
  function move(step: number) {
    bridge.photo = viewAt(index + step);
    setIndex(bridge.photo.index);
    setZoom(1);
  }
  function magnify(factor: number) {
    if (!bridge.photo) return;
    setZoom((bridge.photo.zoom = zoomBy(bridge.photo.zoom, factor)));
  }
  function save() {
    if (!bridge.photo || bridge.photo.capture) return;
    const current = bridge.photo;
    const name =
      "Lakeshore-" + VIEWS[index]!.name.replace(/[^a-zA-Z0-9]+/g, "-") + "-" + lighting + ".png";
    current.capture = (blob) => {
      if (bridge.photo !== current) return;
      if (blob) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(a.href), 20000);
      }
      setMessage(blob ? "Photo captured" : "Capture unavailable");
      clearTimeout(notice.current);
      notice.current = window.setTimeout(() => setMessage(""), 1900);
    };
  }
  useEffect(() => {
    surface.current?.focus();
    return () => clearTimeout(notice.current);
  }, []);
  return (
    <div
      className="photo-mode"
      role="region"
      aria-label="Photo mode"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
        else if (e.key === "ArrowLeft") move(-1);
        else if (e.key === "ArrowRight") move(1);
        else if (e.key === "+" || e.key === "=") magnify(1.15);
        else if (e.key === "-") magnify(1 / 1.15);
        else if (e.key === " " && e.target === surface.current) {
          e.preventDefault();
          save();
        }
      }}
    >
      <div
        role="group"
        aria-label="Drag to look around. Use arrow keys for views and space for a photo."
        ref={surface}
        tabIndex={-1}
        className="photo-pan"
        onWheel={(e) => magnify(Math.exp(-e.deltaY * 0.001))}
        onPointerDown={(e) => {
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current,
            v = bridge.photo;
          if (!d || d.id !== e.pointerId || !v) return;
          const k = 1.26 / (Math.max(300, e.currentTarget.clientHeight) * v.zoom);
          v.yaw += (e.clientX - d.x) * k;
          v.pitch += (e.clientY - d.y) * k;
          v.pitch = Math.max(-1.4, Math.min(1.75, v.pitch));
          d.x = e.clientX;
          d.y = e.clientY;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      />
      <div className="photo-top">
        <button onClick={close}>
          <ArrowLeft /> Back
        </button>
        <div className="photo-light">
          {(["day", "golden", "dusk"] as const).map((l, i) => {
            const Icon = [Sun, Sunset, Moon][i]!;
            return (
              <button
                key={l}
                aria-label={["Midday", "Golden hour", "Dusk"][i]}
                title={["Midday", "Golden hour", "Dusk"][i]}
                aria-pressed={lighting === l}
                onClick={() => onLight(l)}
              >
                <Icon />
              </button>
            );
          })}
        </div>
      </div>
      <div className="photo-bottom">
        <div className="photo-place">
          <button aria-label="Previous view" onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <div aria-live="polite">
            <small>
              VIEW 0{index + 1} / 0{VIEWS.length}
            </small>
            {VIEWS[index]!.name}
          </div>
          <button aria-label="Next view" onClick={() => move(1)}>
            <ChevronRight />
          </button>
        </div>
        <div className="photo-tools">
          <button title="Reset camera" aria-label="Reset camera" onClick={() => move(0)}>
            <RotateCcw />
          </button>
          <button aria-label="Zoom out" onClick={() => magnify(1 / 1.2)}>
            <Minus />
          </button>
          <span>{zoom.toFixed(1)}×</span>
          <button aria-label="Zoom in" onClick={() => magnify(1.2)}>
            <Plus />
          </button>
          <button className="shutter" onClick={save}>
            <Camera /> Save photo
          </button>
        </div>
      </div>
      <div className="photo-help" role="status">
        {message || "Drag to look around"}
      </div>
    </div>
  );
}
