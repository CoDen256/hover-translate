import { FC, useCallback, useEffect, useState } from "react";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import FormControl from "@mui/material/FormControl";

import { BackendConfig } from "@shared/types/backendConfig.ts";
import { BackendConfigService } from "@shared/services/backendConfigService.ts";
import { SmiaClient } from "@shared/translators/SmiaClient.ts";

const EMPTY_CONFIG: BackendConfig = { host: "", smiaToken: "", stabburToken: "" };

const backendConfigService = new BackendConfigService();
const smiaClient = new SmiaClient();

export const BackendConfigForm: FC = () => {
  const [config, setConfig] = useState<BackendConfig>(EMPTY_CONFIG);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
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
    setTestResult(null);
  }, []);

  const handleTestConnection = useCallback(async () => {
    setTesting(true);
    setTestResult(null);
    try {
      await backendConfigService.set(config);
      const result = await smiaClient.testConnection();
      setTestResult(result.ok ? { ok: true, message: "Connected" } : { ok: false, message: result.error ?? "Failed" });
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
          label="smia token"
          type="password"
          value={config.smiaToken}
          onChange={handleChange("smiaToken")}
          size="small"
        />
      </FormControl>
      <FormControl fullWidth>
        <TextField
          label="stabbur token"
          type="password"
          value={config.stabburToken}
          onChange={handleChange("stabburToken")}
          size="small"
        />
      </FormControl>
      <Stack direction="row" spacing={2} alignItems="center">
        <Button variant="outlined" onClick={handleTestConnection} disabled={testing}>
          Test connection
        </Button>
        {testResult && (
          <Alert severity={testResult.ok ? "success" : "error"} sx={{ flex: 1 }}>
            {testResult.message}
          </Alert>
        )}
      </Stack>
    </Stack>
  );
};
