// Cores de cada gangue. main é a cor da roupa; dark, das sombras e contornos;
// light, dos brilhos.

import type { GangId } from "../sim/types";

export type GangStyle = { main: string; dark: string; light: string };

export const GANG_STYLE: Record<GangId, GangStyle> = {
  green: { main: "#46c25a", dark: "#1f6b2c", light: "#a6efb1" },
  gray: { main: "#a7adb5", dark: "#565b63", light: "#e6e9ed" },
  purple: { main: "#a066e0", dark: "#552a8a", light: "#d8bdf7" },
  red: { main: "#ec4b4b", dark: "#8a1f1f", light: "#f9b0b0" },
};

export const SKIN = "#f0c49b";
export const OUTLINE = "#15171c";

/** Cor da barra de vida conforme quanto resta. */
export function healthColor(ratio: number): string {
  if (ratio > 0.5) return "#5fd16b";
  if (ratio > 0.25) return "#f2c94c";
  return "#e5484d";
}
