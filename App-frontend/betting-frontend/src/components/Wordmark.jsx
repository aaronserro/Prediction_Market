// The PRYZM wordmark from the landing page, in the brand's blue-to-violet gradient.
// The gradient's colours come from --wordmark-a/b/c, so it brightens in dark mode.
import { useId } from "react";

export default function Wordmark({ height = 20, className = "", title = "Pryzm" }) {
  const id = `pz-wm-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg
      viewBox="40 40 1385 293"
      height={height}
      width={(height * 1385) / 293}
      role="img"
      aria-label={title}
      className={`block flex-none overflow-visible ${className}`}
      fill={`url(#${id})`}
      stroke={`url(#${id})`}
      strokeWidth="9"
      strokeLinejoin="round"
    >
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="50" y1="60" x2="1414" y2="320">
          <stop offset="0" style={{ stopColor: "var(--wordmark-a)" }} />
          <stop offset=".5" style={{ stopColor: "var(--wordmark-b)" }} />
          <stop offset="1" style={{ stopColor: "var(--wordmark-c)" }} />
        </linearGradient>
      </defs>
      <path d="M55 56H195C243 56 280 92 280 143S243 230 195 230H101V317H55V188H195A45 45 0 0 0 195 98H55Z" />
      <path d="M327 56H468C518 56 552 94 552 143 552 180 532 206 496 217L553 317H503L445 225H373V317H327V184H462A43 43 0 0 0 462 98H327Z" />
      <path d="M578 56H629L671 127 646 165ZM778 56H825L726 217V317H679V212Z" />
      <path d="M863 56H1076V98L919 274H1082V317H857V279L1015 98H863Z" />
      <path d="M1135 157L1182 214V317H1135ZM1135 56H1184L1272 176 1358 56H1409V317H1363V129L1272 244 1135 62Z" />
    </svg>
  );
}
