// The landing page's starry sky: falling, twinkling WebGL stars, a CSS starfield and three
// layers of shooting stars. The CSS colours are the --star-* tokens in index.css, so they
// follow the nearest data-theme.
import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { startStars } from "../landing/starEngine.js";
import { useTheme } from "../lib/theme.jsx";
import { usePrefersReducedMotion } from "../lib/usePrefersReducedMotion.js";
import { ShootingStars } from "./ShootingStars.jsx";

/** The CSS stars and shooting stars; fills its nearest positioned parent. */
export function Starfield() {
  return (
    <>
      <div className="pz-stars absolute inset-0" />
      <ShootingStars starColor="var(--star-violet)" trailColor="var(--star-teal)" minSpeed={15} maxSpeed={35} minDelay={1000} maxDelay={3000} />
      <ShootingStars starColor="var(--star-purple)" trailColor="var(--star-blue)" minSpeed={10} maxSpeed={25} minDelay={2000} maxDelay={4000} />
      <ShootingStars starColor="var(--star-aqua)" trailColor="var(--star-violet)" minSpeed={20} maxSpeed={40} minDelay={1500} maxDelay={3500} />
    </>
  );
}

function Sky() {
  const { theme } = useTheme();
  const still = usePrefersReducedMotion();
  const root = useRef(null);
  const stars = useRef(null);
  const day = theme === "light";

  useEffect(() => {
    stars.current = startStars(root.current, { still });
    return () => stars.current.stop();
  }, [still]);
  useEffect(() => { stars.current.setDay(day); }, [day, still]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div ref={root} className="absolute inset-0" />
      <Starfield />
    </div>
  );
}

/** The sky behind every page, except the two that draw their own scene (the landing page and /storm-test). */
export default function StarryBackground() {
  const { pathname } = useLocation();
  if (pathname === "/" || pathname.startsWith("/storm-test")) return null;
  return <Sky />;
}
