import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { usePrefersReducedMotion } from "../lib/usePrefersReducedMotion.js";
import "./LandingPage.css";

const EMAIL = "pryzmcompany@gmail.com";
const INVITE_HREF = "mailto:pryzmcompany@gmail.com?subject=Pryzm%20invite%20request";
const ASSET = "/storm/pryzm-landing";
const ALT = "A beam of light enters a prism and splits into Yes, 60%, and No, 40%.";
const RESPONSIVE_MEDIA = "(max-width: 900px), (max-aspect-ratio: 11/10)";
const MARKET = 60;

function usePhoneLayout() {
  const [phone, setPhone] = useState(() => window.matchMedia(RESPONSIVE_MEDIA).matches);

  useEffect(() => {
    const query = window.matchMedia(RESPONSIVE_MEDIA);
    const update = (event) => setPhone(event.matches);
    setPhone(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  return phone;
}

function HeroVideo() {
  const reduced = usePrefersReducedMotion();
  const phone = usePhoneLayout();
  const videoRef = useRef(null);

  useEffect(() => {
    if (reduced) return;
    const play = videoRef.current?.play();
    if (play && typeof play.catch === "function") play.catch(() => {});
  }, [phone, reduced]);

  return (
    <section className="landing-hero">
      {!reduced && (
        <video
          key={phone ? "phone" : "wide"}
          ref={videoRef}
          className={phone ? "phone" : "wide"}
          src={`${ASSET}/pryzm-hero-${phone ? "phone" : "wide"}.mp4`}
          muted
          playsInline
          autoPlay
          preload="auto"
          aria-label={ALT}
        />
      )}
      <picture>
        <source media={RESPONSIVE_MEDIA} srcSet={`${ASSET}/pryzm-hero-phone-still.jpg`} />
        <img src={`${ASSET}/pryzm-hero-wide-still.jpg`} alt={ALT} />
      </picture>
      <div className="landing-copy">
        <h1>Call what happens next. Prove you saw it coming.</h1>
        <p>An invite-only prediction market for sports. Play money only.</p>
        <a className="landing-btn" href={INVITE_HREF}>Request an invite</a>
      </div>
    </section>
  );
}

function ChanceSplit() {
  const [chance, setChance] = useState(72);
  const noChance = 100 - chance;
  const trade = chance > MARKET
    ? "You’re more sure than the market, so you’d buy Yes. 10 shares cost 6.00 PZC and pay 10.00 if Toronto wins."
    : chance < MARKET
      ? "You’re less sure than the market, so you’d buy No. 10 shares cost 4.00 PZC and pay 10.00 if Toronto doesn’t win."
      : "You agree with the market, so there’s no trade to make.";

  return (
    <>
      <div className="landing-split" style={{ "--q": chance }}>
        <div className="landing-yes" />
        <div className="landing-lab landing-ly" style={{ opacity: chance < 34 ? 0 : 1 }}>
          Yes<span className="landing-big">{chance}%</span>
        </div>
        <div className="landing-lab landing-ln" style={{ opacity: chance > 80 ? 0 : 1 }}>
          No<span className="landing-big">{noChance}%</span>
        </div>
        <div className="landing-grip" />
        <p className="landing-trade" aria-live="polite">{trade}</p>
        <input
          className="landing-range"
          type="range"
          min="1"
          max="99"
          value={chance}
          onChange={(event) => setChance(Number(event.target.value))}
          aria-label="Your chance that Toronto wins, in percent"
        />
      </div>
      <p className="landing-note">An example, not a live market. PZC is play money and has no cash value.</p>
    </>
  );
}

export default function LandingPage() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Pryzm: an invite-only prediction market";
    return () => { document.title = previousTitle; };
  }, []);

  return (
    <div className="landing-page">
      <header>
        <Link className="landing-mark" to="/">PRYZM</Link>
        <Link to="/login">Log in</Link>
      </header>
      <main>
        <HeroVideo />
        <section aria-labelledby="landing-question">
          <div className="landing-ask">
            <h2 id="landing-question">Will Toronto win on Friday?</h2>
            <p>The market says 60%. Drag to say what you think.</p>
          </div>
          <ChanceSplit />
        </section>
        <section className="landing-end">
          <h2>Think you’d be right?</h2>
          <a className="landing-btn" href={INVITE_HREF}>Request an invite</a>
        </section>
      </main>
      <footer>
        <span>© 2026 Pryzm</span>
        <a href="/terms">Terms</a>
        <a href="/privacy">Privacy</a>
        <a href={`mailto:${EMAIL}`}>Contact</a>
      </footer>
    </div>
  );
}
