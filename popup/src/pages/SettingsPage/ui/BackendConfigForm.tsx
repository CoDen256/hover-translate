import { FC, useCallback, useEffect, useState } from "react";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import FormControl from "@mui/material/FormControl";

import { BackendConfig } from "@shared/types/backendConfig.ts";
import { BackendConfigService } from "@shared/services/backendConfigService.ts";
import { SmiaClient } from "@shared/translators/SmiaClient.ts";
import { StabburClient } from "@shared/services/StabburClient.ts";

type ServiceResult = { ok: boolean; message: string };

const EMPTY_CONFIG: BackendConfig = { host: "", operatorToken: "" };

const backendConfigService = new BackendConfigService();
const smiaClient = new SmiaClient();
const stabburClient = new StabburClient();

export const BackendConfigForm: FC = () => {
  const [config, setConfig] = useState<BackendConfig>(EMPTY_CONFIG);
  // Two results, never one. Translation (smia) and capture (stabbur) are
  // independent failure domains behind the same gateway and the same
  // credential, so a half outage must be visible AS a half outage — see
  // StabburClient.testConnection.
  const [smiaResult, setSmiaResult] = useState<ServiceResult | null>(null);
  const [stabburResult, setStabburResult] = useState<ServiceResult | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    backendConfigService.get().then((stored) => {
      if (stored) setConfig(stored);
    });
  }, []);

  const handleChange = useCallback((field: keyof BackendConfig) => (event: { target: { value: string } }) => {
    setConfig((prev) => {
      const next = { ...prev, [field]: event.target.value };
      backendConfigService.set(next);
      return next;
    });
    setSmiaResult(null);
    setStabburResult(null);
  }, []);

  const handleTestConnection = useCallback(async () => {
    setTesting(true);
    setSmiaResult(null);
    setStabburResult(null);
    try {
      await backendConfigService.set(config);
      // Both probes are issued, and each is rendered from its own settled
      // outcome. Neither client throws out of testConnection, and they are not
      // chained — one service being down can neither skip nor fail the other's
      // probe.
      const [smia, stabbur] = await Promise.all([
        smiaClient.testConnection(),
        stabburClient.testConnection(),
      ]);
      setSmiaResult(smia.ok ? { ok: true, message: "smia: connected" } : { ok: false, message: `smia: ${smia.error ?? "failed"}` });
      setStabburResult(stabbur.ok ? { ok: true, message: "stabbur: connected" } : { ok: false, message: `stabbur: ${stabbur.error ?? "failed"}` });
    } finally {
      setTesting(false);
    }
  }, [config]);

  return (
    <Stack spacing={2}>
      <FormControl fullWidth>
        <TextField
          label="Backend host"
          placeholder="https://example.com"
          value={config.host}
          onChange={handleChange("host")}
          size="small"
        />
      </FormControl>
      <FormControl fullWidth>
        <TextField
          label="Operator token"
          type="password"
          value={config.operatorToken}
          onChange={handleChange("operatorToken")}
          size="small"
          helperText={"One credential for the whole backend, sent as HTTP Basic with the username \"operator\". Replaces the separate smia and stabbur tokens; an existing one was carried over automatically."}
        />
      </FormControl>
      <Stack spacing={1}>
        <Button variant="outlined" onClick={handleTestConnection} disabled={testing} sx={{ alignSelf: "flex-start" }}>
          Test connection
        </Button>
        {smiaResult && (
          <Alert severity={smiaResult.ok ? "success" : "error"}>{smiaResult.message}</Alert>
        )}
        {stabburResult && (
          <Alert severity={stabburResult.ok ? "success" : "error"}>{stabburResult.message}</Alert>
        )}
      </Stack>
    </Stack>
  );
};
