// src/components/ui/AnimatedCard/AnimatedCard.tsx
import { motion } from "framer-motion";
import { ReactNode } from "react";
import "./AnimatedCard.css";
import { useMouvementReduit } from "../../../hooks/useMouvementReduit";

interface AnimatedCardProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  onClick?: () => void;
  hoverScale?: number;
  glow?: boolean;
}

export const AnimatedCard = ({
  children,
  className = "",
  delay = 0,
  onClick,
  hoverScale = 1.02,
  glow = true,
}: AnimatedCardProps) => {
  const reduit = useMouvementReduit();
  return (
    <motion.div
      className={`animated-card ${className}`}
      initial={reduit ? false : { opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduit ? { duration: 0 } : {
        type: "spring",
        stiffness: 350,
        damping: 30,
        delay,
        duration: 0.4,
      }}
      whileHover={reduit ? undefined : {
        y: -4,
        scale: hoverScale,
        transition: {
          type: "spring",
          stiffness: 400,
          damping: 25,
        },
      }}
      whileTap={reduit ? undefined : { scale: 0.97 }}
      onClick={onClick}
      style={{
        boxShadow: glow ? "var(--shadow-glow)" : "none",
      }}
    >
      {children}
    </motion.div>
  );
};