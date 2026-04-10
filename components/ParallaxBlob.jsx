import { motion, useScroll, useTransform } from "framer-motion";

export default function ParallaxBlob({ x: xPct, y: yPct, size, color, speed = 0.3 }) {
  const { scrollY } = useScroll();
  const yValue = useTransform(scrollY, [0, 2000], [0, -2000 * speed]);

  return (
    <motion.div
      style={{
        position: "absolute",
        left: `${xPct}%`,
        top: `${yPct}%`,
        width: size,
        height: size,
        borderRadius: "50%",
        background: `radial-gradient(circle, ${color} 0%, transparent 70%)`,
        filter: "blur(60px)",
        pointerEvents: "none",
        y: yValue,
        willChange: "transform",
      }}
    />
  );
}
