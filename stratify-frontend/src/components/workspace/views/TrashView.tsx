import { useEffect, useState, useCallback } from "react";
import { Trash2, RotateCcw, X, AlertTriangle, Package } from "lucide-react";

type DeletedItem = {
  id: number;
  name: string;
  deletedAt: string;
};

type ToastType = "success" | "error";

type Toast = {
  id: number;
  message: string;
  type: ToastType;
};

const BASE_URL = "http://127.0.0.1:8000";

// ── Toast ────────────────────────────────────────────────────────────────────
function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(toast.id), 3200);
    return () => clearTimeout(t);
  }, [toast.id, onDismiss]);

  const colors =
    toast.type === "success"
      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
      : "bg-red-50 border-red-200 text-red-800";

  return (
    <div
      className={`flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium shadow-md animate-slide-in ${colors}`}
      style={{ animation: "slideIn 0.2s ease" }}
    >
      <span>{toast.message}</span>
      <button onClick={() => onDismiss(toast.id)} className="ml-1 opacity-60 hover:opacity-100">
        <X size={13} />
      </button>
    </div>
  );
}

// ── Confirm Dialog ────────────────────────────────────────────────────────────
function ConfirmDialog({
  itemName,
  onConfirm,
  onCancel,
}: {
  itemName: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-[2px]">
      <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm mx-4 border border-gray-100">
        <div className="flex items-start gap-3 mb-4">
          <div className="mt-0.5 flex-shrink-0 w-9 h-9 bg-red-100 rounded-full flex items-center justify-center">
            <AlertTriangle size={16} className="text-red-600" />
          </div>
          <div>
            <p className="font-semibold text-gray-900 text-sm">Delete permanently?</p>
            <p className="text-sm text-gray-500 mt-0.5">
              <span className="font-medium text-gray-700">"{itemName}"</span> will be gone forever.
              This cannot be undone.
            </p>
          </div>
        </div>
        <div className="flex gap-2 justify-end">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-700 active:scale-95 transition-all"
          >
            Delete Forever
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Skeleton loader ───────────────────────────────────────────────────────────
function SkeletonRow() {
  return (
    <div className="flex items-center justify-between p-4 border border-gray-100 rounded-xl bg-white">
      <div className="space-y-2 flex-1">
        <div className="h-3.5 w-40 bg-gray-100 rounded animate-pulse" />
        <div className="h-2.5 w-28 bg-gray-100 rounded animate-pulse" />
      </div>
      <div className="flex gap-2">
        <div className="h-7 w-16 bg-gray-100 rounded-lg animate-pulse" />
        <div className="h-7 w-24 bg-gray-100 rounded-lg animate-pulse" />
      </div>
    </div>
  );
}

// ── TrashView ─────────────────────────────────────────────────────────────────
export default function TrashView() {
  const [deletedItems, setDeletedItems] = useState<DeletedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<Record<number, "restore" | "delete" | null>>(
    {}
  );
  const [confirmDelete, setConfirmDelete] = useState<DeletedItem | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((message: string, type: ToastType) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const fetchTrash = useCallback(async () => {
    try {
      const res = await fetch(`${BASE_URL}/trash`);
      if (!res.ok) throw new Error("Failed to fetch");
      const data = await res.json();
      setDeletedItems(data);
    } catch {
      addToast("Could not load trash. Is the server running?", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchTrash();
  }, [fetchTrash]);

  const handleRestore = async (item: DeletedItem) => {
    setActionLoading((prev) => ({ ...prev, [item.id]: "restore" }));
    try {
      const res = await fetch(`${BASE_URL}/restore/${item.id}`, { method: "POST" });
      if (!res.ok) throw new Error();
      setDeletedItems((prev) => prev.filter((i) => i.id !== item.id));
      addToast(`"${item.name}" restored successfully.`, "success");
    } catch {
      addToast(`Failed to restore "${item.name}".`, "error");
    } finally {
      setActionLoading((prev) => ({ ...prev, [item.id]: null }));
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDelete) return;
    const item = confirmDelete;
    setConfirmDelete(null);
    setActionLoading((prev) => ({ ...prev, [item.id]: "delete" }));
    try {
      const res = await fetch(`${BASE_URL}/trash/${item.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setDeletedItems((prev) => prev.filter((i) => i.id !== item.id));
      addToast(`"${item.name}" permanently deleted.`, "success");
    } catch {
      addToast(`Failed to delete "${item.name}".`, "error");
    } finally {
      setActionLoading((prev) => ({ ...prev, [item.id]: null }));
    }
  };

  return (
    <>
      {/* Toasts */}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 items-end">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismissToast} />
        ))}
      </div>

      {/* Confirm dialog */}
      {confirmDelete && (
        <ConfirmDialog
          itemName={confirmDelete.name}
          onConfirm={handleDeleteConfirmed}
          onCancel={() => setConfirmDelete(null)}
        />
      )}

      <div className="h-full w-full flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <Trash2 size={18} className="text-gray-400" />
            <h2 className="text-lg font-semibold text-gray-900">Trash</h2>
            {!loading && deletedItems.length > 0 && (
              <span className="text-xs bg-gray-100 text-gray-500 font-medium px-2 py-0.5 rounded-full">
                {deletedItems.length}
              </span>
            )}
          </div>
          {!loading && deletedItems.length > 0 && (
            <p className="text-xs text-gray-400">Items are permanently deleted after 30 days</p>
          )}
        </div>

        {/* Content */}
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <SkeletonRow key={i} />
            ))}
          </div>
        ) : deletedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center flex-1 min-h-[50vh] text-center select-none">
            <div className="w-16 h-16 rounded-2xl bg-gray-50 border border-gray-100 flex items-center justify-center mb-4">
              <Package size={24} className="text-gray-300" />
            </div>
            <p className="text-sm font-semibold text-gray-700">Trash is empty</p>
            <p className="text-xs text-gray-400 mt-1 max-w-xs leading-relaxed">
              Items you delete will appear here. You can restore them or remove them permanently.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {deletedItems.map((item) => {
              const busy = actionLoading[item.id];
              return (
                <div
                  key={item.id}
                  className={`group flex items-center justify-between px-4 py-3 border rounded-xl bg-white transition-all duration-150 ${
                    busy ? "opacity-60 pointer-events-none" : "hover:border-gray-200 hover:shadow-sm"
                  } border-gray-100`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center flex-shrink-0">
                      <Trash2 size={13} className="text-gray-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-gray-800 truncate">{item.name}</p>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Deleted {new Date(item.deletedAt).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                        {" · "}
                        {new Date(item.deletedAt).toLocaleTimeString(undefined, {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 ml-3 flex-shrink-0">
                    <button
                      onClick={() => handleRestore(item)}
                      disabled={!!busy}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 active:scale-95 transition-all border border-emerald-100"
                    >
                      {busy === "restore" ? (
                        <span className="w-3 h-3 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <RotateCcw size={11} />
                      )}
                      Restore
                    </button>
                    <button
                      onClick={() => setConfirmDelete(item)}
                      disabled={!!busy}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 active:scale-95 transition-all border border-transparent hover:border-red-100"
                    >
                      {busy === "delete" ? (
                        <span className="w-3 h-3 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <X size={11} />
                      )}
                      Delete Forever
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <style>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(12px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}</style>
    </>
  );
}
