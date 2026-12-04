"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import styles from "./TimetableLessonSequence.module.css";
import { fmtClockRange } from "@/lib/clock-time";
import {
  adminTimetableCourseSequence,
  adminTimetableInsertMeeting,
  adminTimetableRestoreMeeting,
  adminTimetableRetypeMeeting,
  adminTimetableSwapMeetingTypes,
  type TimetableCourseSequence,
  type TimetableSequenceItem,
  type TimetableSequenceType,
} from "@/lib/api-client";

export type SequenceCourseOption = { id: string; label: string };

type Props = {
  groupId: string;
  courses: SequenceCourseOption[];
  clocks: { id: string; start_time: string | null; end_time: string | null }[];
  rooms: { id: string; name: string | null }[];
  onChanged: () => void;
};

const DAY_SHORT = ["", "B.e.", "Ç.a.", "Çər.", "C.a.", "Cümə", "Şən.", "Baz."];
/** Ard-arda bu qədər və ya daha çox eyni növ dərs «uzun sıra» sayılır. */
const LONG_RUN = 3;

function fmtDot(iso?: string | null) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
}

function letterClass(letter: string, s: typeof styles) {
  if (letter === "M") return s.lM;
  if (letter === "S") return s.lS;
  if (letter === "L") return s.lL;
  return s.lF;
}

type RunInfo = { pos: number; len: number };

/**
 * Eyni tarix və saatda olan yarımqrup dərsləri (məs. L-A və L-B) bir dərs sayılır;
 * sonra ard-arda gələn eyni növlü dərslərin sırası hesablanır.
 */
function computeRuns(items: TimetableSequenceItem[]): Map<string, RunInfo> {
  const slots: { key: string; letter: string; ids: string[] }[] = [];
  const slotByKey = new Map<string, number>();
  for (const it of items) {
    const key = `${it.meeting_date}|${it.clock_id}|${it.lesson_letter}`;
    const idx = slotByKey.get(key);
    if (idx != null) {
      slots[idx].ids.push(it.id);
      continue;
    }
    slotByKey.set(key, slots.length);
    slots.push({ key, letter: it.lesson_letter, ids: [it.id] });
  }
  const out = new Map<string, RunInfo>();
  let i = 0;
  while (i < slots.length) {
    let j = i;
    while (j + 1 < slots.length && slots[j + 1].letter === slots[i].letter) j++;
    const len = j - i + 1;
    for (let k = i; k <= j; k++) {
      for (const id of slots[k].ids) out.set(id, { pos: k - i + 1, len });
    }
    i = j + 1;
  }
  return out;
}

/** Fənn qrupunun bütün dərslərini tarix sırası ilə göstərir; keçmiş sıralamanı (M, M, M, M → M, S, M, S …) düzəldir. */
export function TimetableLessonSequence({ groupId, courses, clocks, rooms, onChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [courseId, setCourseId] = useState("");
  const [data, setData] = useState<TimetableCourseSequence | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [mode, setMode] = useState<"single" | "swap">("single");
  const [newType, setNewType] = useState("");
  const [newGroup, setNewGroup] = useState("");
  const [swapWith, setSwapWith] = useState("");
  const [focusId, setFocusId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addType, setAddType] = useState("");
  const [addGroup, setAddGroup] = useState("");
  const [addDate, setAddDate] = useState("");
  const [addClock, setAddClock] = useState("");
  const [addRoom, setAddRoom] = useState("");

  const clockLabel = useCallback(
    (it: TimetableSequenceItem) => {
      const c = clocks.find((x) => x.id === it.clock_id);
      return (c ? fmtClockRange(c.start_time, c.end_time) : "") || it.start_time || "—";
    },
    [clocks],
  );

  useEffect(() => {
    setCourseId("");
    setData(null);
    setEditId(null);
    setErr(null);
    setOk(null);
  }, [groupId]);

  const load = useCallback(async () => {
    if (!courseId) {
      setData(null);
      return;
    }
    setLoading(true);
    const res = await adminTimetableCourseSequence(courseId);
    setLoading(false);
    if (!res.ok) {
      setErr(res.error);
      setData(null);
      return;
    }
    setData(res.data);
  }, [courseId]);

  useEffect(() => {
    setEditId(null);
    setAddOpen(false);
    void load();
  }, [load]);

  const items = useMemo(() => data?.items ?? [], [data]);
  const runs = useMemo(() => computeRuns(items), [items]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of items) m.set(it.lesson_letter, (m.get(it.lesson_letter) ?? 0) + 1);
    return m;
  }, [items]);
  const longRuns = useMemo(() => {
    const seen = new Set<string>();
    const out: { letter: string; len: number; from: string | null }[] = [];
    for (const it of items) {
      const r = runs.get(it.id);
      if (!r || r.pos !== 1 || r.len < LONG_RUN) continue;
      const key = `${it.meeting_date}|${it.lesson_letter}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ letter: it.lesson_letter, len: r.len, from: it.meeting_date });
    }
    return out;
  }, [items, runs]);

  const typeById = useMemo(() => new Map((data?.types ?? []).map((t) => [t.lesson_type_id, t])), [data]);

  function startEdit(it: TimetableSequenceItem) {
    setEditId(it.id);
    setMode("single");
    const first = (data?.types ?? []).find((t) => t.has_teacher && t.lesson_type_id !== it.lesson_type_id);
    setNewType(first?.lesson_type_id ?? "");
    setNewGroup(first && first.groups.length === 1 ? first.groups[0].id : "");
    setSwapWith("");
    setErr(null);
    setOk(null);
  }

  function pickType(t: TimetableSequenceType | undefined) {
    setNewType(t?.lesson_type_id ?? "");
    setNewGroup(t && t.groups.length === 1 ? t.groups[0].id : "");
  }

  async function afterChange(message: string) {
    setEditId(null);
    setOk(message);
    await load();
    onChanged();
  }

  async function save(it: TimetableSequenceItem) {
    setBusy(true);
    setErr(null);
    setOk(null);
    try {
      if (mode === "single") {
        if (!newType) {
          setErr("Yeni dərs növünü seçin");
          return;
        }
        const target = typeById.get(newType);
        if (target && target.groups.length >= 2 && !newGroup) {
          setErr("Bu dərs növü yarımqruplara bölünüb, yarımqrup seçin");
          return;
        }
        const body = {
          education_group_id: groupId,
          meeting_id: it.id,
          lesson_type_id: newType,
          course_group_id: newGroup || null,
        };
        let res = await adminTimetableRetypeMeeting(body);
        if (!res.ok && res.needsMarksConfirm) {
          if (!window.confirm(`${res.error}\n\nDavam edilsin?`)) return;
          res = await adminTimetableRetypeMeeting({ ...body, allow_marks: true });
        }
        if (!res.ok) {
          setErr(res.error);
          return;
        }
        await afterChange(`${fmtDot(it.meeting_date)} dərsi ${target?.letter ?? ""} növünə keçirildi`);
        return;
      }
      if (!swapWith) {
        setErr("Növünü dəyişəcəyiniz ikinci dərsi seçin");
        return;
      }
      const other = items.find((x) => x.id === swapWith);
      const body = { education_group_id: groupId, meeting_id: it.id, other_meeting_id: swapWith };
      let res = await adminTimetableSwapMeetingTypes(body);
      if (!res.ok && res.needsMarksConfirm) {
        if (!window.confirm(`${res.error}\n\nDavam edilsin?`)) return;
        res = await adminTimetableSwapMeetingTypes({ ...body, allow_marks: true });
      }
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      await afterChange(
        `${fmtDot(it.meeting_date)} (${it.lesson_letter}) ilə ${fmtDot(other?.meeting_date)} (${other?.lesson_letter ?? ""}) dərslərinin növü bir-biri ilə dəyişdi`,
      );
    } finally {
      setBusy(false);
    }
  }

  function openAdd() {
    // Ən çox işlənən saat və ən az olan növ standart təklif olunur.
    const clockCount = new Map<string, number>();
    for (const it of items) if (it.clock_id) clockCount.set(it.clock_id, (clockCount.get(it.clock_id) ?? 0) + 1);
    const topClock = [...clockCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? clocks[0]?.id ?? "";
    const usable = (data?.types ?? []).filter((t) => t.has_teacher);
    const rare = [...usable].sort((a, b) => (counts.get(a.letter) ?? 0) - (counts.get(b.letter) ?? 0))[0];
    setAddClock((c) => c || topClock);
    setAddType(rare?.lesson_type_id ?? "");
    setAddGroup(rare && rare.groups.length === 1 ? rare.groups[0].id : "");
    setAddOpen(true);
    setErr(null);
    setOk(null);
  }

  async function insertMeeting() {
    if (!addType || !addDate || !addClock) {
      setErr("Dərs növünü, tarixi və saatı seçin");
      return;
    }
    const target = typeById.get(addType);
    if (target && target.groups.length >= 2 && !addGroup) {
      setErr("Bu dərs növü yarımqruplara bölünüb, yarımqrup seçin");
      return;
    }
    setBusy(true);
    setErr(null);
    setOk(null);
    const res = await adminTimetableInsertMeeting({
      education_group_id: groupId,
      course_id: courseId,
      lesson_type_id: addType,
      course_group_id: addGroup || null,
      meeting_date: addDate,
      clock_id: addClock,
      room_id: addRoom || null,
    });
    setBusy(false);
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    setAddOpen(false);
    setAddDate("");
    setOk(`${fmtDot(addDate)} tarixinə ${target?.letter ?? ""} dərsi əlavə olundu`);
    await load();
    onChanged();
  }

  async function restore(it: TimetableSequenceItem) {
    if (it.inserted) {
      if (!window.confirm(`${fmtDot(it.meeting_date)} tarixinə əlavə olunmuş ${it.lesson_letter} dərsi silinsin?`)) return;
      setBusy(true);
      setErr(null);
      setOk(null);
      const res = await adminTimetableRestoreMeeting({ education_group_id: groupId, meeting_id: it.id });
      setBusy(false);
      if (!res.ok) {
        setErr(res.error);
        return;
      }
      await afterChange("Əlavə olunmuş dərs silindi");
      return;
    }
    const what = it.retyped ? `${it.lesson_letter} → ${it.original_letter ?? ""} (əvvəlki növə)` : "əvvəlki yerinə";
    if (!window.confirm(`${fmtDot(it.meeting_date)} dərsini ${what} qaytarmaq istəyirsiniz?`)) return;
    setBusy(true);
    setErr(null);
    setOk(null);
    const res = await adminTimetableRestoreMeeting({ education_group_id: groupId, meeting_id: it.id });
    setBusy(false);
    if (!res.ok) {
      setErr(res.error);
      return;
    }
    await afterChange("Dərs əvvəlki vəziyyətinə qaytarıldı");
  }

  if (!groupId) return null;

  const swapCandidates = (it: TimetableSequenceItem) =>
    items.filter((x) => x.id !== it.id && x.lesson_letter !== it.lesson_letter && !x.confirmed);

  return (
    <section className={styles.card}>
      <button type="button" className={styles.toggle} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span>Dərs sıralaması (M / S / L növünü dəyiş)</span>
        <span className={styles.chev}>{open ? "▴" : "▾"}</span>
      </button>
      {open ? (
        <div className={styles.body}>
          <p className={styles.hint}>
            Cədvəl dəyişikliyi yalnız bu gündən sonrakı tarixlərə şamil olunur. Semestrin əvvəlində ard-arda düşmüş eyni növlü dərslərin
            (məs. M, M, M, M) arasına S və ya L qoymaq üçün: (1) boş tarixə yeni dərs əlavə edin, (2) mövcud dərsin növünü dəyişin və ya
            (3) iki dərsin növünü bir-biri ilə əvəz edin (dərslərin ümumi sayı dəyişmir). Həftəlik cədvələ toxunulmur. «Geri qaytar»
            dəyişikliyi ləğv edir (əlavə olunmuş dərsi silir). Təsdiqlənmiş dərs dəyişdirilə bilməz.
          </p>
          <label className={styles.field}>
            <span className={styles.label}>Fənn</span>
            <select className={styles.select} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">Seçin…</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          {err ? <div className={styles.error}>{err}</div> : null}
          {ok ? <div className={styles.okMsg}>{ok}</div> : null}
          {courseId ? (
            loading && !data ? (
              <div className={styles.muted}>Yüklənir…</div>
            ) : !data || items.length === 0 ? (
              <div className={styles.muted}>Bu fənn üçün tarixli dərs yoxdur.</div>
            ) : (
              <>
                <div className={styles.summary}>
                  {data.types.map((t) => (
                    <span key={t.lesson_type_id} className={styles.summaryItem}>
                      <span className={`${styles.badge} ${letterClass(t.letter, styles)}`}>{t.letter}</span>
                      {counts.get(t.letter) ?? 0} dərs
                      {t.planned_hours ? <span className={styles.muted}> / plan {t.planned_hours} saat</span> : null}
                    </span>
                  ))}
                </div>
                {longRuns.length > 0 ? (
                  <div className={styles.warn}>
                    Uzun sıra:{" "}
                    {longRuns.map((r) => `${fmtDot(r.from)}-dən ard-arda ${r.len} ədəd ${r.letter}`).join("; ")}
                  </div>
                ) : null}
                <div>
                  <button type="button" className={styles.btnPrimary} disabled={busy} onClick={() => (addOpen ? setAddOpen(false) : openAdd())}>
                    {addOpen ? "Bağla" : "＋ Tarixə dərs əlavə et"}
                  </button>
                </div>
                {addOpen ? (
                  <div className={styles.addForm}>
                    <select
                      className={styles.select}
                      value={addType}
                      disabled={busy}
                      onChange={(e) => {
                        const t = typeById.get(e.target.value);
                        setAddType(e.target.value);
                        setAddGroup(t && t.groups.length === 1 ? t.groups[0].id : "");
                      }}
                    >
                      <option value="">Dərs növü…</option>
                      {data.types.map((t) => (
                        <option key={t.lesson_type_id} value={t.lesson_type_id} disabled={!t.has_teacher}>
                          {t.letter} · {t.name_az ?? ""}
                          {t.teacher_fullname ? ` · ${t.teacher_fullname}` : t.has_teacher ? "" : " (müəllim yoxdur)"}
                        </option>
                      ))}
                    </select>
                    {(typeById.get(addType)?.groups.length ?? 0) >= 2 ? (
                      <select className={styles.select} value={addGroup} disabled={busy} onChange={(e) => setAddGroup(e.target.value)}>
                        <option value="">Yarımqrup…</option>
                        {typeById.get(addType)?.groups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.half_group_az || g.id}
                            {g.teacher_fullname ? ` · ${g.teacher_fullname}` : ""}
                          </option>
                        ))}
                      </select>
                    ) : null}
                    <input type="date" className={styles.select} value={addDate} disabled={busy} onChange={(e) => setAddDate(e.target.value)} />
                    <select className={styles.select} value={addClock} disabled={busy} onChange={(e) => setAddClock(e.target.value)}>
                      <option value="">Saat…</option>
                      {clocks.map((c) => (
                        <option key={c.id} value={c.id}>
                          {fmtClockRange(c.start_time, c.end_time) || c.id}
                        </option>
                      ))}
                    </select>
                    <select className={styles.select} value={addRoom} disabled={busy} onChange={(e) => setAddRoom(e.target.value)}>
                      <option value="">Otaq (fənnin otağı)</option>
                      {rooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name || r.id}
                        </option>
                      ))}
                    </select>
                    <button type="button" className={styles.btnPrimary} disabled={busy} onClick={() => void insertMeeting()}>
                      Əlavə et
                    </button>
                  </div>
                ) : null}
                <div className={styles.strip} aria-label="Dərs sıralaması">
                  {items.map((it, idx) => {
                    const r = runs.get(it.id);
                    const long = r != null && r.len >= LONG_RUN;
                    return (
                      <button
                        key={it.id}
                        type="button"
                        className={`${styles.chip} ${letterClass(it.lesson_letter, styles)} ${long ? styles.chipLong : ""} ${
                          focusId === it.id ? styles.chipFocus : ""
                        }`}
                        title={`${idx + 1}. ${fmtDot(it.meeting_date)} · ${it.lesson_letter}${it.half_group_az ? ` · ${it.half_group_az}` : ""}`}
                        onClick={() => {
                          setFocusId(it.id);
                          document.getElementById(`seq-row-${it.id}`)?.scrollIntoView({ block: "nearest" });
                        }}
                      >
                        {it.lesson_letter}
                      </button>
                    );
                  })}
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>№</th>
                        <th>Tarix</th>
                        <th>Gün</th>
                        <th>Saat</th>
                        <th>Növ</th>
                        <th>Müəllim</th>
                        <th>Vəziyyət</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((it, idx) => {
                        const editing = editId === it.id;
                        const r = runs.get(it.id);
                        const long = r != null && r.len >= LONG_RUN;
                        const target = typeById.get(newType);
                        return (
                          <tr
                            key={it.id}
                            id={`seq-row-${it.id}`}
                            className={`${it.retyped || it.moved || it.inserted ? styles.rowChanged : ""} ${focusId === it.id ? styles.rowFocus : ""}`}
                          >
                            <td>{idx + 1}</td>
                            <td>{fmtDot(it.meeting_date)}</td>
                            <td>{it.week_day ? DAY_SHORT[it.week_day] : "—"}</td>
                            <td>{clockLabel(it)}</td>
                            <td>
                              <span className={`${styles.badge} ${letterClass(it.lesson_letter, styles)}`}>{it.lesson_letter}</span>
                              {it.half_group_az ? <span className={styles.muted}> {it.half_group_az}</span> : null}
                              {long && r ? (
                                <span className={styles.runTag} title="Ard-arda gələn eyni növ dərslər">
                                  {r.pos}/{r.len}
                                </span>
                              ) : null}
                            </td>
                            <td>{it.teacher_fullname || "—"}</td>
                            <td>
                              {it.confirmed ? <span className={styles.tagConfirmed}>Təsdiqlənib</span> : null}
                              {it.inserted ? <span className={styles.tagMoved}>Əlavə olunub</span> : null}
                              {it.retyped ? <span className={styles.tagMoved}>Növü dəyişib ({it.original_letter} → {it.lesson_letter})</span> : null}
                              {it.moved ? (
                                <span className={styles.tagMoved}>Köçürülüb{it.moved_from_date ? ` (${fmtDot(it.moved_from_date)})` : ""}</span>
                              ) : null}
                              {it.has_marks && !it.confirmed ? <span className={styles.tagMarks}>Qiymət var</span> : null}
                            </td>
                            <td className={styles.actions}>
                              {editing ? (
                                <div className={styles.editor}>
                                  <div className={styles.modes}>
                                    <label>
                                      <input type="radio" checked={mode === "single"} disabled={busy} onChange={() => setMode("single")} /> Yalnız bu dərs
                                    </label>
                                    <label>
                                      <input type="radio" checked={mode === "swap"} disabled={busy} onChange={() => setMode("swap")} /> Başqa dərslə əvəz et
                                    </label>
                                  </div>
                                  {mode === "single" ? (
                                    <>
                                      <select
                                        className={styles.select}
                                        value={newType}
                                        disabled={busy}
                                        onChange={(e) => pickType(typeById.get(e.target.value))}
                                      >
                                        <option value="">Yeni növ…</option>
                                        {data.types
                                          .filter((t) => t.lesson_type_id !== it.lesson_type_id || t.groups.length >= 2)
                                          .map((t) => (
                                            <option key={t.lesson_type_id} value={t.lesson_type_id} disabled={!t.has_teacher}>
                                              {t.letter} · {t.name_az ?? ""}
                                              {t.teacher_fullname ? ` · ${t.teacher_fullname}` : t.has_teacher ? "" : " (müəllim yoxdur)"}
                                            </option>
                                          ))}
                                      </select>
                                      {target && target.groups.length >= 2 ? (
                                        <select className={styles.select} value={newGroup} disabled={busy} onChange={(e) => setNewGroup(e.target.value)}>
                                          <option value="">Yarımqrup…</option>
                                          {target.groups.map((g) => (
                                            <option key={g.id} value={g.id}>
                                              {g.half_group_az || g.id}
                                              {g.teacher_fullname ? ` · ${g.teacher_fullname}` : ""}
                                            </option>
                                          ))}
                                        </select>
                                      ) : null}
                                    </>
                                  ) : (
                                    <select className={styles.select} value={swapWith} disabled={busy} onChange={(e) => setSwapWith(e.target.value)}>
                                      <option value="">İkinci dərs…</option>
                                      {swapCandidates(it).map((x) => (
                                        <option key={x.id} value={x.id}>
                                          {fmtDot(x.meeting_date)} · {x.lesson_letter}
                                          {x.half_group_az ? ` ${x.half_group_az}` : ""} · {clockLabel(x)}
                                        </option>
                                      ))}
                                    </select>
                                  )}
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
                                    Növü dəyiş
                                  </button>
                                  {it.retyped || it.moved || it.inserted ? (
                                    <button type="button" className={styles.btn} disabled={busy || it.confirmed} onClick={() => void restore(it)}>
                                      {it.inserted ? "Sil" : "Geri qaytar"}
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
              </>
            )
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
