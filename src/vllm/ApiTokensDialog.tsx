import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import {
  tokenRequest,
  type TokenCreation,
  type TokenItem,
  type TokenPage,
} from "./tokens";

interface Props {
  onClose: () => void;
  verify: () => Promise<boolean>;
  valid: () => boolean;
}
export default function ApiTokensDialog({ onClose, verify, valid }: Props) {
  const alive = useRef(true);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const [name, setName] = useState("");
  const [days, setDays] = useState("30");
  const [perpetual, setPerpetual] = useState(false);
  const [quota, setQuota] = useState("1000");
  const [unlimited, setUnlimited] = useState(false);
  const [secret, setSecret] = useState("");
  const [items, setItems] = useState<TokenItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copy, setCopy] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const live = () => alive.current && valid();
  const authenticated = async () => live() && (await verify()) && live();
  const close = () => {
    alive.current = false;
    setSecret("");
    onClose();
  };
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      if ((await verify()) && live()) await action();
    } catch {
      if (live())
        setError(
          "Запрос не выполнен. При ошибке создания результат неизвестен: проверьте список и отзовите лишний токен перед новой попыткой.",
        );
    } finally {
      if (live()) setBusy(false);
    }
  }
  async function load(next: string | null) {
    const page = await tokenRequest<TokenPage>(
      `?limit=50${next ? `&cursor=${encodeURIComponent(next)}` : ""}`,
      "GET",
      authenticated,
    );
    if (live()) {
      setItems((old) => (next ? [...old, ...page.items] : page.items));
      setCursor(page.next_cursor);
    }
  }
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        if (!(await verify()) || !active || !live()) return;
        const page = await tokenRequest<TokenPage>(
          "?limit=50",
          "GET",
          async () => active && (await authenticated()),
        );
        if (active && live()) {
          setItems(page.items);
          setCursor(page.next_cursor);
        }
      } catch {
        if (active && live()) setError("Не удалось загрузить токены");
      }
    })();
    return () => {
      active = false;
    };
    // Identity and callbacks are fixed for this dialog instance.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const integer = (value: string, max: number) =>
    /^\d+$/.test(value) &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) >= 1 &&
    Number(value) <= max;
  const validForm =
    Array.from(name.trim()).length >= 1 &&
    Array.from(name.trim()).length <= 80 &&
    !Array.from(name).some(
      (char) =>
        char.charCodeAt(0) < 32 ||
        (char.charCodeAt(0) >= 127 && char.charCodeAt(0) <= 159),
    ) &&
    (perpetual || integer(days, 365)) &&
    (unlimited || integer(quota, 2147483647));
  return (
    <Dialog
      open
      onClose={close}
      fullWidth
      maxWidth="sm"
      aria-labelledby="api-tokens-title"
    >
      <DialogTitle id="api-tokens-title">API-токены</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Typography>
            Лимит запросов обновляется ежедневно в полночь UTC. Можно выбрать
            срок в днях или бессрочный токен. Любой токен можно отозвать.
          </Typography>
          {error && <Alert severity="error">{error}</Alert>}
          <Stack
            component="form"
            spacing={2}
            autoComplete="off"
            onSubmit={(event) => {
              event.preventDefault();
              if (!validForm || busy) return;
              void run(async () => {
                const result = await tokenRequest<TokenCreation>(
                  "",
                  "POST",
                  authenticated,
                  {
                    name: name.trim(),
                    duration_days: perpetual ? null : Number(days),
                    daily_request_quota: unlimited ? null : Number(quota),
                  },
                );
                if (live()) {
                  if (!/^vllm_[A-Za-z0-9_-]{43}$/.test(result.token))
                    throw new Error("Invalid token");
                  setSecret(result.token);
                  setCopy("");
                  setItems((old) => [result.item, ...old]);
                }
              });
            }}
          >
            <TextField
              label="Название (1–80 символов)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
              required
            />
            <FormControlLabel
              control={
                <Switch
                  checked={perpetual}
                  onChange={(_, checked) => setPerpetual(checked)}
                />
              }
              label="Без срока действия"
            />
            {!perpetual && (
              <TextField
                label="Срок (дни, 1–365)"
                value={days}
                onChange={(e) => setDays(e.target.value)}
                autoComplete="off"
                inputMode="numeric"
                required
              />
            )}
            <FormControlLabel
              control={
                <Switch
                  checked={unlimited}
                  onChange={(_, checked) => setUnlimited(checked)}
                />
              }
              label="Без ограничений"
            />
            {!unlimited && (
              <TextField
                label="Запросов в сутки (1–2147483647)"
                value={quota}
                onChange={(e) => setQuota(e.target.value)}
                autoComplete="off"
                inputMode="numeric"
                required
              />
            )}
            <Button type="submit" disabled={busy || !validForm || !!secret}>
              Создать токен
            </Button>
          </Stack>
          {secret && (
            <>
              <Alert severity="warning">
                Скопируйте сейчас: после закрытия токен нельзя восстановить.
              </Alert>
              <TextField
                label="Новый API-токен"
                value={secret}
                autoComplete="off"
                slotProps={{
                  input: { readOnly: true },
                  htmlInput: { spellCheck: false },
                }}
              />
              <Button
                onClick={() => {
                  void (async () => {
                    try {
                      await navigator.clipboard.writeText(secret);
                      if (live()) setCopy("Скопировано");
                    } catch {
                      if (live())
                        setCopy(
                          "Не удалось скопировать. Выделите токен вручную.",
                        );
                    }
                  })();
                }}
              >
                Копировать
              </Button>
              <Typography role="status">{copy}</Typography>
            </>
          )}
          <Typography>
            Для локального импорта выполните{" "}
            <code>agentmemory-token import-token</code> и вставьте токен в
            скрытый ввод. Команда сохранит ~/.agentmemory_token/token.txt с
            правами 0600. Не передавайте токен аргументом команды. Браузер не
            записывает этот файл.
          </Typography>
          <Typography variant="h6">Ваши токены</Typography>
          {!items.length && <Typography>Токенов нет</Typography>}
          {items.map((item) => (
            <Stack
              key={item.id}
              spacing={1}
              sx={{
                borderBottom: 1,
                borderColor: "divider",
                pb: 1,
                overflowWrap: "anywhere",
              }}
            >
              <Typography>{item.name}</Typography>
              <Typography variant="body2">
                Создан: {item.created_at}; истекает:{" "}
                {item.expires_at ?? "никогда"}. Лимит:{" "}
                {item.daily_request_quota ?? "Без ограничений"}. Использовано (
                {item.usage.date} UTC): {item.usage.requests}; осталось:{" "}
                {item.usage.remaining ?? "Без ограничений"}; сброс:{" "}
                {item.usage.resets_at}.
              </Typography>
              {item.revoked_at ? (
                <Typography>Отозван: {item.revoked_at}</Typography>
              ) : confirm === item.id ? (
                <Stack direction="row">
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await tokenRequest<void>(
                          `/${encodeURIComponent(item.id)}`,
                          "DELETE",
                          authenticated,
                        );
                        if (live()) {
                          setConfirm(null);
                          await load(null);
                          if (live()) closeButton.current?.focus();
                        }
                      })
                    }
                  >
                    Подтвердить отзыв
                  </Button>
                  <Button onClick={() => setConfirm(null)}>Отмена</Button>
                </Stack>
              ) : (
                <Button disabled={busy} onClick={() => setConfirm(item.id)}>
                  Отозвать {item.name}
                </Button>
              )}
            </Stack>
          ))}
          <Button disabled={busy} onClick={() => void run(() => load(null))}>
            Обновить список
          </Button>
          {cursor && (
            <Button
              disabled={busy}
              onClick={() => void run(() => load(cursor))}
            >
              Ещё токены
            </Button>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button ref={closeButton} onClick={close}>
          Закрыть
        </Button>
      </DialogActions>
    </Dialog>
  );
}
