import React from "react";
import type { PedagogicalActivityType } from "./types";
import {
  IconCode,
  IconRuler,
  IconChart,
  IconCanvas,
  IconTarget,
  IconEdit,
  IconDocument,
} from "../../components/icons/PlatformIcons";

export const PedagogicalTypeIcon: React.FC<{
  type: PedagogicalActivityType;
  size?: number;
  color?: string;
  className?: string;
}> = ({ type, size = 16, color = "currentColor", className = "" }) => {
  switch (type) {
    case "code":
      return <IconCode size={size} color={color} className={className} />;
    case "math":
      return <IconRuler size={size} color={color} className={className} />;
    case "diagram":
      return <IconChart size={size} color={color} className={className} />;
    case "freeform":
      return <IconCanvas size={size} color={color} className={className} />;
    case "quiz":
      return <IconTarget size={size} color={color} className={className} />;
    case "fill_blank":
      return <IconEdit size={size} color={color} className={className} />;
    default:
      return <IconDocument size={size} color={color} className={className} />;
  }
};
