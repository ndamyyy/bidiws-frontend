// src/hooks/usePageAnimation.ts
import { useAnimation, useInView } from "framer-motion";
import { useEffect, useRef } from "react";
import { useMouvementReduit } from "./useMouvementReduit";

export const usePageAnimation = () => {
  const reduit = useMouvementReduit();
  const controls = useAnimation();
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, {
    once: true,
    amount: 0.1,
    margin: "0px 0px -100px 0px",
  });

  useEffect(() => {
    if (!isInView) return;
    // set : état final immédiat, sans transition.
    if (reduit) controls.set("animate");
    else void controls.start("animate");
  }, [controls, isInView, reduit]);

  return { controls, ref, isInView };
};

// ── Pour les animations au scroll ──
export const useScrollAnimation = (delay: number = 0) => {
  const reduit = useMouvementReduit();
  const controls = useAnimation();
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, {
    once: true,
    amount: 0.15,
    margin: "0px 0px -80px 0px",
  });

  useEffect(() => {
    if (!isInView) return;
    if (reduit) {
      controls.set("animate");
      return;
    }
    const minuteur = setTimeout(() => void controls.start("animate"), delay);
    return () => clearTimeout(minuteur);
  }, [controls, isInView, delay, reduit]);

  return { controls, ref, isInView };
};