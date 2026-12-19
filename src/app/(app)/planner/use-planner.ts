"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PlannerProjectDto, PlannerTaskDto } from "@/lib/planner";

type Res<T> = { ok: true; data: T } | { ok: false; status: number; error: string; body: Record<string, unknown> };

async function call<T>(url: string, method: "GET" | "POST" | "PATCH" | "DELETE", body?: unknown): Promise<Res<T>> {
  try {
    const res = await fetch(url, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.status === 401) window.location.assign(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    if (!res.ok) return { ok: false, status: res.status, error: typeof data.error === "string" ? data.error : "Có lỗi nhỏ xảy ra, thử lại nhé.", body: data };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, status: 0, error: "Mất kết nối. Kiểm tra mạng rồi thử lại.", body: {} };
  }
}

/**
 * Một nguồn dữ liệu cho mọi chế độ xem (Ngày/Tuần/Tháng/Kanban/Danh sách): sửa ở đâu cũng thấy ngay ở chỗ khác.
 * - Cập nhật lạc quan, lỗi thì hoàn tác.
 * - Các lần sửa CÙNG một việc xếp hàng tuần tự và luôn gửi `version` mới nhất (kéo liên tục không tự gây xung đột).
 * - Tab/thiết bị khác sửa → máy chủ trả 409 kèm bản mới nhất, ta thay vào.
 * - Quay lại tab → tải lại để đồng bộ.
 */
export function usePlanner(initial: { tasks: PlannerTaskDto[]; projects: PlannerProjectDto[] }, onError: (msg: string) => void) {
  const [tasks, setTasks] = useState(initial.tasks);
  const [projects, setProjects] = useState(initial.projects);
  const ref = useRef(tasks);
  ref.current = tasks;
  const queue = useRef(new Map<number, Promise<unknown>>());
  // Phiên bản mới nhất máy chủ đã trả về, ghi NGAY (không chờ render): lần sửa xếp hàng kế tiếp đọc ở đây,
  // nếu đọc từ state/ref sẽ gửi phiên bản cũ khi người dùng đổi trạng thái hai lần liên tiếp → 409 giả.
  const versions = useRef(new Map<number, number>());
  // Số lần sửa lạc quan đang chờ máy chủ: hiện “Đang lưu…” và cảnh báo khi đóng/tải lại trang lúc còn thay đổi chưa lưu
  const [pending, setPending] = useState(0);
  useEffect(() => {
    if (!pending) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  const upsert = useCallback((list: PlannerTaskDto[]) => {
    for (const t of list) if ((versions.current.get(t.id) ?? -1) < t.version) versions.current.set(t.id, t.version);
    setTasks((prev) => {
      const m = new Map(prev.map((t) => [t.id, t]));
      for (const t of list) m.set(t.id, t);
      return [...m.values()];
    });
  }, []);

  const refresh = useCallback(async () => {
    const r = await call<{ tasks: PlannerTaskDto[]; projects: PlannerProjectDto[] }>("/api/planner/tasks", "GET");
    if (r.ok) {
      setTasks(r.data.tasks);
      setProjects(r.data.projects);
    }
  }, []);

  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);

  const create = useCallback(async (input: Record<string, unknown>) => {
    const r = await call<{ tasks: PlannerTaskDto[] }>("/api/planner/tasks", "POST", input);
    if (!r.ok) return r;
    upsert(r.data.tasks);
    return r;
  }, [upsert]);

  /** `optimistic`: giá trị hiển thị ngay (vd. giờ mới khi kéo). */
  const update = useCallback((id: number, patch: Record<string, unknown>, optimistic?: Partial<PlannerTaskDto>, scope: "one" | "future" = "one") => {
    const before = ref.current.find((t) => t.id === id);
    if (optimistic && before) upsert([{ ...before, ...optimistic }]);
    const run = async () => {
      const latest = ref.current.find((t) => t.id === id);
      const version = Math.max(versions.current.get(id) ?? -1, latest?.version ?? before?.version ?? -1);
      const r = await call<{ tasks: PlannerTaskDto[] }>(`/api/planner/tasks/${id}`, "PATCH", { ...patch, version, scope });
      if (r.ok) upsert(r.data.tasks);
      else {
        // Máy chủ từ chối → hoàn tác hiển thị lạc quan về đúng trạng thái máy chủ đang giữ
        const fresh = r.body.task as PlannerTaskDto | undefined;
        if (fresh) upsert([fresh]);
        else if (before) setTasks((prev) => prev.map((t) => (t.id === id ? before : t)));
        onError(r.error);
      }
      return r;
    };
    const prev = queue.current.get(id) ?? Promise.resolve();
    setPending((n) => n + 1);
    const next = prev.then(run, run).finally(() => setPending((n) => n - 1));
    queue.current.set(id, next);
    return next;
  }, [upsert, onError]);

  const remove = useCallback(async (id: number, scope: "one" | "future" = "one") => {
    const r = await call<{ deleted: number[] }>(`/api/planner/tasks/${id}${scope === "future" ? "?scope=future" : ""}`, "DELETE");
    if (r.ok) setTasks((prev) => prev.filter((t) => !r.data.deleted.includes(t.id)));
    else onError(r.error);
    return r;
  }, [onError]);

  const saveProject = useCallback(async (name: string, id?: number) => {
    const r = await call<{ project: PlannerProjectDto }>(id ? `/api/planner/projects/${id}` : "/api/planner/projects", id ? "PATCH" : "POST", { name });
    if (r.ok) setProjects((prev) => [...prev.filter((p) => p.id !== r.data.project.id), r.data.project].sort((a, b) => a.name.localeCompare(b.name, "vi")));
    else onError(r.error);
    return r;
  }, [onError]);

  const deleteProject = useCallback(async (id: number) => {
    const r = await call(`/api/planner/projects/${id}`, "DELETE");
    if (r.ok) setProjects((prev) => prev.filter((p) => p.id !== id));
    else onError(r.error);
    return r;
  }, [onError]);

  return { tasks, projects, saving: pending > 0, create, update, remove, refresh, saveProject, deleteProject, call };
}

export { call };
