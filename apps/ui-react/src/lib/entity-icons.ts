import type { LucideIcon } from "lucide-react";

import {
  Briefcase,
  Car,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  PiggyBank,
  Plane,
  Shapes,
  Shirt,
  ShoppingCart,
  Tag,
  Utensils,
  Zap,
} from "lucide-react";

/**
 * The opinionated entity icon set: a small monochrome vocabulary for
 * categories, subcategories and projects, replacing free-form emojis.
 * Keys are stored in the entity's `emoji` column (a plain string field,
 * so no schema change was needed); legacy emoji values are mapped
 * through LEGACY_EMOJI_KEYS and anything unmapped falls back to Tag.
 */
export const ENTITY_ICONS = {
  briefcase: { icon: Briefcase, label: "Work" },
  home: { icon: Home, label: "Home" },
  "shopping-cart": { icon: ShoppingCart, label: "Groceries" },
  utensils: { icon: Utensils, label: "Dining" },
  car: { icon: Car, label: "Transport" },
  plane: { icon: Plane, label: "Travel" },
  "heart-pulse": { icon: HeartPulse, label: "Health" },
  "graduation-cap": { icon: GraduationCap, label: "Education" },
  gamepad: { icon: Gamepad2, label: "Leisure" },
  shirt: { icon: Shirt, label: "Clothing" },
  zap: { icon: Zap, label: "Utilities" },
  "piggy-bank": { icon: PiggyBank, label: "Savings" },
  landmark: { icon: Landmark, label: "Bank" },
  gift: { icon: Gift, label: "Gifts" },
  tag: { icon: Tag, label: "Other" },
  shape: { icon: Shapes, label: "Misc" },
} as const satisfies Record<string, { icon: LucideIcon; label: string }>;

export type EntityIconKey = keyof typeof ENTITY_ICONS;

/** Common emoji values already stored in existing data, mapped to the set. */
const LEGACY_EMOJI_KEYS: Record<string, EntityIconKey> = {
  "💼": "briefcase",
  "💻": "briefcase",
  "🏠": "home",
  "🏡": "home",
  "🛒": "shopping-cart",
  "🛍️": "shopping-cart",
  "🍽️": "utensils",
  "🍔": "utensils",
  "🍕": "utensils",
  "☕": "utensils",
  "🍺": "utensils",
  "🚗": "car",
  "🚕": "car",
  "⛽": "car",
  "🚌": "car",
  "🚇": "car",
  "🚲": "car",
  "✈️": "plane",
  "🏖️": "plane",
  "🏨": "plane",
  "🗺️": "plane",
  "❤️": "heart-pulse",
  "💊": "heart-pulse",
  "🏥": "heart-pulse",
  "🩺": "heart-pulse",
  "🎓": "graduation-cap",
  "📚": "graduation-cap",
  "✏️": "graduation-cap",
  "🎮": "gamepad",
  "🎬": "gamepad",
  "🎵": "gamepad",
  "🎧": "gamepad",
  "⚽": "gamepad",
  "👕": "shirt",
  "👗": "shirt",
  "👟": "shirt",
  "💡": "zap",
  "⚡": "zap",
  "💧": "zap",
  "🔥": "zap",
  "📱": "zap",
  "🐷": "piggy-bank",
  "💰": "piggy-bank",
  "🪙": "piggy-bank",
  "🏦": "landmark",
  "💳": "landmark",
  "🧾": "landmark",
  "🎁": "gift",
  "🎉": "gift",
  "🎂": "gift",
  "🏷️": "tag",
  "📌": "tag",
  "📎": "tag",
};

/** Resolve any stored value (icon key, legacy emoji, anything else) to an icon. */
export function resolveEntityIcon(
  value: string | null | undefined,
): LucideIcon {
  if (!value) return Tag;
  if (value in ENTITY_ICONS) return ENTITY_ICONS[value as EntityIconKey].icon;
  const mapped = LEGACY_EMOJI_KEYS[value];
  if (mapped) return ENTITY_ICONS[mapped].icon;
  return Tag;
}
