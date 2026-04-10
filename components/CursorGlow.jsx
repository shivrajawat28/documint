import { useEffect } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";

export default function CursorGlow({ mode }) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 100, damping: 30 });
  const sy = useSpring(y, { stiffness: 100, damping: 30 });

  useEffect(() => {
    const handleMouseMove = (event) => {
      x.set(event.clientX);
      y.set(event.clientY);
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [x, y]);

  return (
    <motion.div
      style={{
        position: "fixed",
        zIndex: 0,
        pointerEvents: "none",
        left: sx,
        top: sy,
        width: 480,
        height: 480,
        borderRadius: "50%",
        transform: "translate(-50%, -50%)",
        background:
          mode === "dark"
            ? "radial-gradient(circle, rgba(79,142,247,0.06) 0%, transparent 70%)"
            : "radial-gradient(circle, rgba(37,99,235,0.04) 0%, transparent 70%)",
        filter: "blur(20px)",
      }}
    />
  );
}
