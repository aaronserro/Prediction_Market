// Adapted from 21st.dev "shooting-stars" (Aceternity UI), converted to JSX.
// Changes from upstream:
//  - the timer that launches the next star is cleared on unmount (upstream keeps
//    launching stars forever, and twice under React StrictMode)
//  - each instance gets its own gradient id; upstream's shared id="gradient" makes
//    every layer on a page draw in the first layer's colours
//  - one requestAnimationFrame loop per star instead of one effect run per frame
//  - draws nothing when the visitor has asked for reduced motion
import { useEffect, useId, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { cn } from "../lib/utils.js";

// A star enters from a random edge and flies diagonally inwards.
function randomStart() {
  const w = window.innerWidth, h = window.innerHeight;
  switch (Math.floor(Math.random() * 4)) {
    case 0: return { x: Math.random() * w, y: 0, angle: 45 };
    case 1: return { x: w, y: Math.random() * h, angle: 135 };
    case 2: return { x: Math.random() * w, y: h, angle: 225 };
    default: return { x: 0, y: Math.random() * h, angle: 315 };
  }
}

export function ShootingStars({
  minSpeed = 10,
  maxSpeed = 30,
  minDelay = 1200,
  maxDelay = 4200,
  starColor = "#9E00FF",
  trailColor = "#2EB9DF",
  starWidth = 10,
  starHeight = 1,
  className,
}) {
  const [star, setStar] = useState(null);
  const reduced = useReducedMotion();
  const gradientId = `shooting-star-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  useEffect(() => {
    if (reduced) return undefined;
    let timer, frame, current = null;

    const step = () => {
      if (!current) return;
      const rad = (current.angle * Math.PI) / 180;
      const x = current.x + current.speed * Math.cos(rad);
      const y = current.y + current.speed * Math.sin(rad);
      const distance = current.distance + current.speed;
      if (x < -20 || x > window.innerWidth + 20 || y < -20 || y > window.innerHeight + 20) {
        current = null;
        setStar(null);
        return;
      }
      current = { ...current, x, y, distance, scale: 1 + distance / 100 };
      setStar(current);
      frame = requestAnimationFrame(step);
    };

    const launch = () => {
      cancelAnimationFrame(frame);
      current = { id: Date.now(), ...randomStart(), scale: 1, distance: 0, speed: minSpeed + Math.random() * (maxSpeed - minSpeed) };
      setStar(current);
      frame = requestAnimationFrame(step);
      timer = setTimeout(launch, minDelay + Math.random() * (maxDelay - minDelay));
    };

    launch();
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [minSpeed, maxSpeed, minDelay, maxDelay, reduced]);

  return (
    <svg aria-hidden="true" className={cn("absolute inset-0 h-full w-full", className)}>
      {star && !reduced && (
        <rect
          key={star.id}
          x={star.x}
          y={star.y}
          width={starWidth * star.scale}
          height={starHeight}
          fill={`url(#${gradientId})`}
          transform={`rotate(${star.angle}, ${star.x + (starWidth * star.scale) / 2}, ${star.y + starHeight / 2})`}
        />
      )}
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style={{ stopColor: trailColor, stopOpacity: 0 }} />
          <stop offset="100%" style={{ stopColor: starColor, stopOpacity: 1 }} />
        </linearGradient>
      </defs>
    </svg>
  );
}

export default ShootingStars;
