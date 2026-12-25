import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Flame, Gauge, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/store";
import { type RewardDetail } from "@/lib/rewards";

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  spin: number;
  spinSpeed: number;
  tilt: number;
  size: number;
  color: string;
  shape: "ribbon" | "foil" | "spark" | "coin";
  life: number;
};
type Flash = RewardDetail & { id: number; x: number; y: number };

/** One ephemeral reward surface; financial state and page layout remain untouched. */
export function RewardEffects() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const frameRef = useRef<number>(0);
  const lastRef = useRef<number>(0);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [mounted, setMounted] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const palette = () => {
      const css = getComputedStyle(document.documentElement);
      return ["--primary", "--hud-accent", "--warning", "--chart-2", "--card"].map((token) =>
        css.getPropertyValue(token).trim(),
      );
    };
    const rootCss = getComputedStyle(document.documentElement);
    const gold = rootCss.getPropertyValue("--gold").trim() || "gold";
    const ink = rootCss.getPropertyValue("--ink").trim() || "black";
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = (now: number) => {
      const dt = Math.min((now - (lastRef.current || now)) / 16.67, 2);
      lastRef.current = now;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      particlesRef.current = particlesRef.current.filter(
        (p) => p.life > 0 && p.y < window.innerHeight + 40,
      );
      for (const p of particlesRef.current) {
        p.vx *= Math.pow(0.992, dt);
        p.vy += 0.15 * dt;
        p.x += p.vx * dt + Math.sin(now / 300 + p.tilt) * 0.32 * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vz *= Math.pow(0.96, dt);
        p.spin += p.spinSpeed * dt;
        p.life -= dt;
        const perspective = Math.max(0.55, Math.min(1.7, 1 + p.z / 220));
        const fade = Math.min(1, p.life / 22);
        const turn = Math.cos(p.spin);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.tilt + Math.sin(p.spin) * 0.3);
        ctx.globalAlpha = fade * (0.68 + Math.abs(turn) * 0.32);
        ctx.fillStyle = p.color;
        if (p.shape === "coin") {
          const w = Math.max(1.2, p.size * 1.25 * perspective * Math.abs(turn));
          const h = p.size * 1.25 * perspective;
          ctx.fillStyle = gold;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (Math.abs(turn) > 0.45) {
            ctx.beginPath();
            ctx.ellipse(0, 0, w * 0.6, h * 0.6, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else if (p.shape === "spark") {
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.ellipse(
            0,
            0,
            p.size * perspective * 0.42,
            p.size * perspective * 0.42,
            0,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        } else if (p.shape === "ribbon") {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(0.7, Math.abs(turn) * 2.5 * perspective);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(-p.size * perspective, -p.size * 0.5);
          ctx.quadraticCurveTo(
            0,
            p.size * (1.3 + Math.sin(p.spin)),
            p.size * perspective,
            p.size * 0.3,
          );
          ctx.stroke();
        } else {
          ctx.fillRect(
            (-p.size * perspective) / 2,
            -p.size * 0.32 * perspective,
            Math.max(0.7, p.size * perspective * Math.abs(turn)),
            p.size * 0.62 * perspective,
          );
        }
        ctx.restore();
      }
      if (particlesRef.current.length) frameRef.current = requestAnimationFrame(draw);
      else {
        frameRef.current = 0;
        lastRef.current = 0;
      }
    };

    const burst = (x: number, y: number, count: number, colors: string[], power: number) => {
      for (let i = 0; i < count; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 3.9;
        const speed = (3 + Math.random() * 9) * power;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          z: (Math.random() - 0.5) * 140,
          vz: (Math.random() - 0.5) * 4,
          spin: Math.random() * Math.PI * 2,
          spinSpeed: (Math.random() - 0.5) * 0.23,
          tilt: Math.random() * Math.PI * 2,
          size: 3 + Math.random() * 7,
          color: colors[Math.floor(Math.random() * colors.length)],
          shape: i % 4 === 0 ? "coin" : i % 7 === 0 ? "ribbon" : i % 5 === 0 ? "spark" : "foil",
          life: 58 + Math.random() * 65,
        });
      }
      if (!frameRef.current) frameRef.current = requestAnimationFrame(draw);
    };

    const onReward = (event: Event) => {
      const detail = (event as CustomEvent<RewardDetail>).detail;
      const { kind, x: requestedX, y: requestedY } = detail;
      const ceremony = kind === "goal" || kind === "streak";
      const x = ceremony ? window.innerWidth / 2 : (requestedX ?? window.innerWidth / 2);
      const y = ceremony ? window.innerHeight / 2 : (requestedY ?? window.innerHeight * 0.38);
      if (flashTimer.current) clearTimeout(flashTimer.current);
      // The whole detail: its own title and message, and the length of a streak.
      setFlash({ ...detail, x, y, id: Date.now() });
      flashTimer.current = setTimeout(
        () => setFlash(null),
        ceremony ? 5200 : kind === "corrective" ? 3600 : 2600,
      );
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const colors = palette();
      burst(
        x,
        ceremony ? y - 45 : y,
        ceremony
          ? 135
          : kind === "trip" || kind === "break-even"
            ? 64
            : kind === "corrective"
              ? 18
              : 42,
        colors,
        ceremony ? 1.3 : kind === "corrective" ? 0.55 : 1,
      );
      if (ceremony) {
        window.setTimeout(() => burst(x, y - 80, 90, colors, 1.1), 390);
      }
    };
    window.addEventListener("driver-reward", onReward);
    return () => {
      window.removeEventListener("driver-reward", onReward);
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(frameRef.current);
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
  }, [mounted]);

  if (!mounted) return null;
  return createPortal(
    <div className="reward-layer" aria-live="polite">
      {flash && (flash.kind === "goal" || flash.kind === "streak") && (
        <div key={flash.id} className="reward-ceremony" dir="rtl">
          <div
            className="reward-ceremony-card"
            role="status"
            aria-label={flash.title ?? "הישג חדש"}
          >
            <div className="reward-medal">
              <span className="reward-medal-orbit" aria-hidden="true" />
              <span className="reward-medal-core">
                {flash.kind === "streak" ? (
                  <Flame aria-hidden="true" />
                ) : (
                  <Trophy aria-hidden="true" />
                )}
              </span>
            </div>
            <h2>{flash.title ?? "כל הכבוד!"}</h2>
            <p>{flash.message ?? "הגעת ליעד היומי שלך!"}</p>
            {typeof flash.amount === "number" && flash.amount > 0 && (
              <div className="reward-amount">
                <span className="reward-amount-label">נשמרו עכשיו</span>
                <strong dir="ltr">{fmt(flash.amount, flash.currency)}</strong>
              </div>
            )}
            <div className="reward-progress">
              <div>
                <span>{flash.kind === "streak" ? "רצף עבודה" : "יעד יומי"}</span>
                <span>{flash.kind === "streak" ? `${flash.streak ?? 0} ימים` : "100%"}</span>
              </div>
              <span className="reward-progress-track">
                <span />
              </span>
            </div>
            <Button className="reward-continue" onClick={() => setFlash(null)}>
              המשך לעבודה
            </Button>
          </div>
        </div>
      )}
      <canvas ref={canvasRef} aria-hidden="true" />
      {flash && flash.kind !== "corrective" && (
        <div
          key={`burst-${flash.id}`}
          className="comic-burst"
          style={{ left: flash.x, top: flash.y }}
          aria-hidden="true"
        >
          <svg viewBox="-100 -100 200 200">
            <path
              className="comic-burst-star"
              d="M0 -92 L18 -40 L70 -62 L40 -16 L94 6 L38 22 L60 74 L12 40 L-6 96 L-20 42 L-72 68 L-40 18 L-96 -6 L-42 -22 L-66 -70 L-16 -40 Z"
            />
          </svg>
          <b>
            {flash.kind === "goal"
              ? "יֶעַד!"
              : flash.kind === "streak"
                ? "רֶצֶף!"
                : flash.kind === "trip"
                  ? "וְרוּם!"
                  : flash.kind === "break-even"
                    ? "רֶוַח!"
                    : "צ׳ינג!"}
          </b>
        </div>
      )}
      {flash && flash.kind === "corrective" && (
        <div
          key={`oof-${flash.id}`}
          className="comic-burst comic-burst-oof"
          style={{ left: flash.x, top: flash.y }}
          aria-hidden="true"
        >
          <b>אוּף!</b>
        </div>
      )}
      {flash && flash.kind !== "goal" && flash.kind !== "streak" && (
        <div
          key={flash.id}
          className={`reward-flash reward-flash-${flash.kind}`}
          style={{ left: flash.x, top: flash.y }}
        >
          <span className="reward-halo" aria-hidden="true" />
          <span className="reward-ring" aria-hidden="true" />
          <span className="reward-message">
            {flash.kind === "corrective" ? (
              <Gauge aria-hidden="true" size={18} />
            ) : (
              <Check aria-hidden="true" size={18} />
            )}
            <span>
              <b>
                {flash.title ??
                  (flash.kind === "trip"
                    ? "נסיעה הושלמה"
                    : flash.kind === "break-even"
                      ? "עברת לרווח"
                      : "ההכנסה נשמרה")}
              </b>
              {flash.message && <small>{flash.message}</small>}
            </span>
          </span>
        </div>
      )}
    </div>,
    document.body,
  );
}
