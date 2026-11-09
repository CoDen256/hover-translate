import { lazy } from "react";

export const AttachAudioPageAsync = lazy(
  () => import("./AttachAudioPage.tsx")
);
