import { createContext } from "react";
import type { useBoardSelection } from "./use-board-selection";

export const BoardSelection = createContext<ReturnType<typeof useBoardSelection> | null>(null);
