"use client";

import styles from "./ExamScoreField.module.css";

const ABSENT = "Gəlmədi";
const CANCELLED = "Ləğv edildi";

export const SCORE_OVER_MAX = "Bal 50-dən çox ola bilməz";

export function scoreOverMax(raw: string): boolean {
  const s = raw.trim().replace(",", ".");
  if (!s) return false;
  const n = Number(s);
  return Number.isFinite(n) && n > 50;
}

export function anyScoreOverMax(values: string[]): boolean {
  return values.some(scoreOverMax);
}

function statusOf(raw: string): "" | "absent" | "cancelled" {
  const low = raw.trim().toLocaleLowerCase("az-AZ");
  if (!low) return "";
  if (low.startsWith("gəlmədi") || low.startsWith("gelmedi")) return "absent";
  if (low.startsWith("ləğv") || low.startsWith("legv") || low.startsWith("iəğv")) return "cancelled";
  return "";
}

export function ExamScoreField({
  value,
  onChange,
  disabled = false,
  inputClassName,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  inputClassName?: string;
}) {
  const status = statusOf(value);
  const numeric = status ? "" : value;

  return (
    <div className={styles.wrap}>
      <input
        className={inputClassName || styles.input}
        value={numeric}
        disabled={disabled || Boolean(status)}
        inputMode="decimal"
        placeholder="0–50"
        onChange={(e) => {
          const next = e.target.value.replace(",", ".");
          if (next === "" || /^\d{0,2}(\.\d{0,2})?$/.test(next)) onChange(next);
        }}
      />
      <select
        className={styles.select}
        value={status}
        disabled={disabled}
        aria-label="Gəlmədi və ya ləğv edildi"
        onChange={(e) => {
          const next = e.target.value;
          if (next === "absent") onChange(ABSENT);
          else if (next === "cancelled") onChange(CANCELLED);
          else onChange("");
        }}
      >
        <option value="">—</option>
        <option value="absent">gəlmədi</option>
        <option value="cancelled">ləğv edildi</option>
      </select>
    </div>
  );
}
