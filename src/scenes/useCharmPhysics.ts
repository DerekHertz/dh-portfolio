import { useEffect, useRef } from "react";

type Spring = { angle: number; velocity: number };

// Closed-form underdamped spring. Degrees, degrees per second and elapsed seconds.
export function stepCharmSpring(
  { angle, velocity }: Spring,
  seconds: number,
  frequency = 12,
): Spring {
  const damping = 4;
  const decay = Math.exp(-damping * seconds);
  const cos = Math.cos(frequency * seconds);
  const sin = Math.sin(frequency * seconds) / frequency;
  return {
    angle: decay * (angle * cos + (velocity + damping * angle) * sin),
    velocity:
      decay *
      (velocity * cos -
        (damping * velocity + (frequency ** 2 + damping ** 2) * angle) * sin),
  };
}

export function useCharmPhysics() {
  const device = useRef<HTMLElement>(null);
  const lastMove = useRef(0);
  const impulse = useRef<(index: number, speed: number) => void>(() => {});
  useEffect(() => {
    const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const charms = Array.from(
      device.current!.querySelectorAll<HTMLElement>(".charm"),
      (node) => ({ node, spring: { angle: 0, velocity: 0 }, last: 0 }),
    );
    let frame = 0;
    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      for (const charm of charms) {
        charm.spring = { angle: 0, velocity: 0 };
        charm.node.style.removeProperty("transform");
      }
    }
    function tick(now: number) {
      frame = 0;
      charms.forEach((charm, i) => {
        const { node, spring } = charm;
        if (!spring.angle && !spring.velocity) return;
        const elapsed = Math.max(0, now - charm.last) / 1000;
        charm.last = now;
        const next = stepCharmSpring(spring, elapsed, 10 + i * 1.8);
        if (Math.abs(next.angle) < 0.025 && Math.abs(next.velocity) < 0.25) {
          node.style.removeProperty("transform");
          charm.spring = { angle: 0, velocity: 0 };
          return;
        }
        charm.spring = next;
        node.style.transform =
          "rotate(" +
          next.angle +
          "deg) translateY(" +
          -Math.abs(next.angle) * 0.24 +
          "%)";
        if (!frame) frame = requestAnimationFrame(tick);
      });
    }
    impulse.current = (index, speed) => {
      if (document.hidden || motion?.matches) return;
      const charm = charms[index];
      if (!charm.spring.angle && !charm.spring.velocity)
        charm.last = performance.now();
      charm.spring.velocity = Math.max(
        -240,
        Math.min(240, charm.spring.velocity + speed),
      );
      if (!frame) frame = requestAnimationFrame(tick);
    };
    motion?.addEventListener("change", reset);
    document.addEventListener("visibilitychange", reset);
    return () => {
      reset();
      motion?.removeEventListener("change", reset);
      document.removeEventListener("visibilitychange", reset);
    };
  }, []);
  function nudge(index: number, event: React.PointerEvent) {
    const dt = event.timeStamp - lastMove.current;
    lastMove.current = event.timeStamp;
    if (dt <= 0 || !event.movementX) return;
    const velocity = event.movementX / Math.min(dt, 32);
    impulse.current(index, -velocity * 48);
  }
  return { device, impulse, nudge };
}
