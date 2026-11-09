import { FC, useCallback, useEffect, useState } from "react";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import RefreshIcon from "@mui/icons-material/Refresh";
import Stack from "@mui/material/Stack";

import { OutboxCounts } from "@shared/types/outbox.ts";

const EMPTY_COUNTS: OutboxCounts = { pending: 0, failed: 0 };

// A silent outbox is indistinguishable from a working one (task 12.5) —
// this makes pending/failed captures visible on every popup page.
export const OutboxStatus: FC = () => {
  const [counts, setCounts] = useState<OutboxCounts>(EMPTY_COUNTS);
  const [flushing, setFlushing] = useState(false);

  const refresh = useCallback(() => {
    chrome.runtime.sendMessage({ action: "getOutboxStatus" }, (response: OutboxCounts) => {
      if (response) setCounts(response);
    });
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handleFlush = useCallback(() => {
    setFlushing(true);
    chrome.runtime.sendMessage({ action: "flushOutbox" }, () => {
      setFlushing(false);
      refresh();
    });
  }, [refresh]);

  if (counts.pending === 0 && counts.failed === 0) {
    return null;
  }

  return (
    <Stack direction="row" spacing={1} alignItems="center">
      {counts.pending > 0 && (
        <Chip size="small" label={`${counts.pending} pending`} color="default" />
      )}
      {counts.failed > 0 && (
        <Chip size="small" label={`${counts.failed} failed`} color="error" />
      )}
      <IconButton size="small" onClick={handleFlush} disabled={flushing} title="Retry now">
        <RefreshIcon fontSize="small" />
      </IconButton>
    </Stack>
  );
};
