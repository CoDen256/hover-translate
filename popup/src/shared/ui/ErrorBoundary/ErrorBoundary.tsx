import { Component, ErrorInfo, ReactNode } from "react";
import Alert from "@mui/material/Alert";
import AlertTitle from "@mui/material/AlertTitle";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

// capture-reliability item 11: a render throw inside a routed page used to
// leave the popup a white box with no signal at all. This is a backstop,
// not the fix (normalizeSettings in defaultValues.ts is) — it exists so the
// next unguarded dereference is reported instead of silent.
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[hover-translate popup] page render failed:", error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="error">
          <AlertTitle>This page failed to render</AlertTitle>
          <Typography variant="body2" component="span">
            {error.message || "Unknown error"}
          </Typography>
        </Alert>
      </Box>
    );
  }
}
