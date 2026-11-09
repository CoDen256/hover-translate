import { lazy } from "react";

export const QuickNotePageAsync = lazy(
  () => import("./QuickNotePage.tsx")
);
