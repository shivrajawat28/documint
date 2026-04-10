import { motion, useScroll, useSpring } from "framer-motion";
import { getTheme } from "../theme";

export default function ScrollProgressBar({ mode }) {
  const theme = getTheme(mode);
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 400, damping: 40 });

  return (
    <motion.div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: 2,
        zIndex: 9999,
        background: theme.grad,
        scaleX,
        transformOrigin: "left",
      }}
    />
  );
}
