import MemoryRoundedIcon from "@mui/icons-material/MemoryRounded";
import { Box, LinearProgress, Stack, Tooltip, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";

export default function ContextUsage({
  used,
  limit,
}: {
  used: number | null;
  limit: number | null;
}) {
  if (limit === null || !Number.isSafeInteger(limit) || limit <= 0) return null;
  const known =
    used !== null && Number.isSafeInteger(used) && used >= 0 && used <= limit;
  const percentage = known ? (used / limit) * 100 : 0;
  const color =
    percentage >= 95 ? "error" : percentage >= 80 ? "warning" : "primary";
  const detail = `${known ? used : "Неизвестно"}/${limit} токенов. По последнему завершённому ответу.`;
  const format = (value: number) => value.toLocaleString("ru-RU");

  return (
    <Tooltip title={detail} describeChild>
      <Box
        role="group"
        tabIndex={0}
        aria-label={detail}
        data-testid="context-usage"
        sx={{
          minWidth: 0,
          mb: 1,
          px: 1.25,
          py: 1,
          border: 1,
          borderColor: "divider",
          borderRadius: 2,
          bgcolor: "action.hover",
          "&:focus-visible": {
            outline: "2px solid",
            outlineColor: "primary.main",
            outlineOffset: 2,
          },
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
        >
          <Stack direction="row" alignItems="center" spacing={0.75}>
            <MemoryRoundedIcon
              aria-hidden
              sx={{ fontSize: 17, color: "text.secondary" }}
            />
            <Typography variant="caption" fontWeight={600}>
              Контекст
            </Typography>
          </Stack>
          <Box
            component="span"
            data-testid="context-percentage"
            sx={(theme) => ({
              px: 0.75,
              py: 0.125,
              borderRadius: 1,
              fontSize: 12,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
              color: known ? `${color}.main` : "text.secondary",
              bgcolor: known
                ? alpha(theme.palette[color].main, 0.12)
                : "action.selected",
            })}
          >
            {known ? `${percentage.toFixed(1)}%` : "—"}
          </Box>
        </Stack>
        <LinearProgress
          variant="determinate"
          value={percentage}
          color={color}
          aria-label="Заполнение контекста"
          aria-valuenow={known ? Number(percentage.toFixed(1)) : undefined}
          aria-valuetext={detail}
          sx={{
            height: 5,
            my: 0.75,
            borderRadius: 3,
            bgcolor: "action.selected",
            "& .MuiLinearProgress-bar": {
              borderRadius: 3,
              "@media (prefers-reduced-motion: reduce)": { transition: "none" },
            },
          }}
        />
        <Typography
          component="div"
          variant="caption"
          color="text.secondary"
          sx={{ fontSize: 11, fontVariantNumeric: "tabular-nums" }}
        >
          {known
            ? `${format(used)} / ${format(limit)} токенов`
            : "Данные появятся после завершённого ответа"}
        </Typography>
      </Box>
    </Tooltip>
  );
}
