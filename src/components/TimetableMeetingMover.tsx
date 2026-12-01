"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import styles from "./TimetableMeetingMover.module.css";
import { fmtClockRange } from "@/lib/clock-time";
import {
  adminTimetableMeetings,
  adminTimetableMoveMeeting,
  adminTimetableRestoreMeeting,
  type TimetableAssignedSlot,
  type TimetableMeetingItem,
} from "@/lib/api-client";

type Clock = { id: string; start_time: string | null; end_time: string | null };
type Room = { id: string; name: string | null };

type Props = {
  groupId: string;
  assigned: TimetableAssignedSlot[];
  clocks: Clock[];
  rooms: Room[];
  onChanged: () => void;
};

const DAY_SHORT = ["", "B.e.", "Ç.a.", "Çər.", "C.a.", "Cümə", "Şən.", "Baz."];

function fmtDot(iso?: string | null) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
}

function lessonKey(a: { course_id: string; lesson_type_id: string; course_group_id?: string | null }) {
  return `${a.course_id}:${a.lesson_type_id}:${a.course_group_id || ""}`;
}

/** Cədvəldə tək tarixli dərsin yerini (tarix, saat, otaq) dəyişmək; həftəlik cədvəlin qalanına toxunmur. */
export function TimetableMeetingMover({ groupId, assigned, clocks, rooms, onChanged }: Props) {
  const lessons = useMemo(() => {
    const map = new Map<string, { key: string; label: string; slot: TimetableAssignedSlot }>();
    for (const a of assigned) {
      const key = lessonKey(a);
      if (map.has(key)) continue;
      const label = [a.subject_name_az, a.lesson_type_az ?? a.lesson_letter, a.half_group_az].filter(Boolean).join(" · ");
      map.set(key, { key, label, slot: a });
    }
    return [...map.values()].sort((x, y) => x.label.localeCompare(y.label, "az"));
  }, [assigned]);

  const [open, setOpen] = useState(false);
  const [lessonSel, setLessonSel] = useState("");
  const [items, setItems] = useState<TimetableMeetingItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [newDate, setNewDate] = useState("");
  const [newClock, setNewClock] = useState("");
  const [newRoom, setNewRoom] = useState("");

  const current = lessons.find((l) => l.key === lessonSel) ?? null;
  const clockLabel = useCallback(
    (id: string | null) => {
      const c = clocks.find((x) => x.id === id);
      return c ? fmtClockRange(c.start_time, c.end_time) || "—" : "—";
    },
    [clocks],
  );

  useEffect(() => {
    setLessonSel("");
    setItems([]);
    setEditId(null);
    setErr(null);
    setOk(null);
  }, [groupId]);

  const load = useCallback(async () => {
    if (!current) {
      setItems([]);
      return;
    }
    setLoading(true);
    const res = await adminTimetableMeetings({
      course_id: current.slot.course_id,
      lesson_type_id: current.slot.lesson_type_id,
      course_group_id: current.slot.course_group_id || null,
    });
    setLoading(false);
    if (!res.ok) {
      setErr(res.error);
      setItems([]);
      return;
    }
    setItems(res.items);
  }, [current]);

  useEffect(() => {
    void load();
  }, [load]);

  function startEdit(it: TimetableMeetingItem) {
    setEditId(it.id);
    setNewDate(it.meeting_date ?? "");
    setNewClock(it.clock_id ?? "");
    setNewRoom(it.room_id ?? "");
    setErr(null);
    setOk(null);
  }

  async function save(it: TimetableMeetingItem) {
    if (!newDate) {
      setErr("Yeni tarixi seçin");
      return;
    }
    setBusy(true);
    setErr(null);
    setOk(null);
    const res = await adminTimetableMoveMeeting({
      education_group_id: groupId,
      meeting_id: it.id,
      new_date: newDate,
      clock_id: newClock || null,
      room_id: newRoom || null,
    });
    setBusy(false);
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    setEditId(null);
    setOk(`Dərs ${fmtDot(newDate)} tarixinə köçürüldü`);
    await load();
    onChanged();
  }

  async function restore(it: TimetableMeetingItem) {
    if (!window.confirm(`${fmtDot(it.meeting_date)} dərsini əvvəlki yerinə (${fmtDot(it.moved_from_date)}) qaytarmaq istəyirsiniz?`)) return;
    setBusy(true);
    setErr(null);
    setOk(null);
    const res = await adminTimetableRestoreMeeting({ education_group_id: groupId, meeting_id: it.id });
    setBusy(false);
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    setOk("Dərs əvvəlki yerinə qaytarıldı");
    await load();
    onChanged();
  }

  if (!groupId) return null;

  return (
    <section className={styles.card}>
      <button type="button" className={styles.toggle} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span>Tək tarixli dərsin yerini dəyiş</span>
        <span className={styles.chev}>{open ? "▴" : "▾"}</span>
      </button>
      {open ? (
        <div className={styles.body}>
          <p className={styles.hint}>
            Semestr sonunda və ya başqa hallarda yalnız bir tarixin dərsini başqa gün, saat və ya otağa köçürün. Həftəlik cədvəl
            dəyişmir. Təsdiqlənmiş dərs köçürülə bilməz.
          </p>
          <label className={styles.field}>
            <span className={styles.label}>Fənn və dərs növü</span>
            <select className={styles.select} value={lessonSel} onChange={(e) => setLessonSel(e.target.value)}>
              <option value="">Seçin…</option>
              {lessons.map((l) => (
                <option key={l.key} value={l.key}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          {err ? <div className={styles.error}>{err}</div> : null}
          {ok ? <div className={styles.okMsg}>{ok}</div> : null}
          {current ? (
            loading ? (
              <div className={styles.muted}>Yüklənir…</div>
            ) : items.length === 0 ? (
              <div className={styles.muted}>Bu dərs üçün tarix yoxdur.</div>
            ) : (
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Tarix</th>
                      <th>Gün</th>
                      <th>Saat</th>
                      <th>Otaq</th>
                      <th>Vəziyyət</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it) => {
                      const editing = editId === it.id;
                      return (
                        <tr key={it.id} className={it.moved ? styles.rowMoved : undefined}>
                          <td>{fmtDot(it.meeting_date)}</td>
                          <td>{it.week_day ? DAY_SHORT[it.week_day] : "—"}</td>
                          <td>{clockLabel(it.clock_id)}</td>
                          <td>{it.room_name || "—"}</td>
                          <td>
                            {it.confirmed ? <span className={styles.tagConfirmed}>Təsdiqlənib</span> : null}
                            {it.moved ? (
                              <span className={styles.tagMoved}>Köçürülüb{it.moved_from_date ? ` (${fmtDot(it.moved_from_date)})` : ""}</span>
                            ) : null}
                            {it.has_marks && !it.confirmed ? <span className={styles.tagMarks}>Qiymət var</span> : null}
                          </td>
                          <td className={styles.actions}>
                            {editing ? (
                              <div className={styles.editor}>
                                <input
                                  type="date"
                                  className={styles.input}
                                  value={newDate}
                                  disabled={busy}
                                  onChange={(e) => setNewDate(e.target.value)}
                                />
                                <select className={styles.select} value={newClock} disabled={busy} onChange={(e) => setNewClock(e.target.value)}>
                                  {clocks.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {fmtClockRange(c.start_time, c.end_time) || c.id}
                                    </option>
                                  ))}
                                </select>
                                <select className={styles.select} value={newRoom} disabled={busy} onChange={(e) => setNewRoom(e.target.value)}>
                                  <option value="">Otaq (eyni)</option>
                                  {rooms.map((r) => (
                                    <option key={r.id} value={r.id}>
                                      {r.name || r.id}
                                    </option>
                                  ))}
                                </select>
                                <button type="button" className={styles.btnPrimary} disabled={busy} onClick={() => void save(it)}>
                                  Yadda saxla
                                </button>
                                <button type="button" className={styles.btn} disabled={busy} onClick={() => setEditId(null)}>
                                  Ləğv et
                                </button>
                              </div>
                            ) : (
                              <>
                                <button type="button" className={styles.btn} disabled={busy || it.confirmed} onClick={() => startEdit(it)}>
                                  Yerini dəyiş
                                </button>
                                {it.moved ? (
                                  <button type="button" className={styles.btn} disabled={busy || it.confirmed} onClick={() => void restore(it)}>
                                    Geri qaytar
                                  </button>
                                ) : null}
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
