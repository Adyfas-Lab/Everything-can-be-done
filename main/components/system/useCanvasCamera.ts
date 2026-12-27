"use client";

import { useSyncExternalStore } from "react";
import {
  getCamera,
  subscribeCamera,
  type CanvasCamera,
} from "@/lib/ai-ui/camera-store";

export function useCanvasCamera(): CanvasCamera {
  return useSyncExternalStore(subscribeCamera, getCamera, getCamera);
}
