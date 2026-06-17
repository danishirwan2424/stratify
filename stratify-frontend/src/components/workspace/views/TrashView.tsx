import { useEffect, useState, useCallback } from "react";
import { Trash2, X, Package } from "lucide-react";
import Swal from "sweetalert2";

type DeletedItem = { id: number; name: string; deletedAt: string };
type ToastType = "success" | "error";
type Toast = { id: number; message: string; type: ToastType };

const BASE_URL = "http://127.0.0.1:8000";

// ✅ FIXED: Helper function pointing to sessionStorage instead of global localStorage
function getCurrentUser(): { user_id: number } | null {
  try {
    const raw = sessionStorage.getItem("user");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.user_id || typeof parsed.user_id !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(toast.id), 3500);
    return () => clearTimeout(t);
  }, [toast.id, onDismiss]);

  const colors =
    toast.type === "success"
      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
      : "bg-red-50 border-red-200 text-red-800";

  return (
    <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border shadow ${colors}`}>
      <span className="text-sm">{toast.message}</span>
      <button onClick={() => onDismiss(toast.id)}>
        <X size={14} />
      </button>
    </div>
  );
}

export default function TrashView() {
  const [deletedItems, setDeletedItems] = useState<DeletedItem[]>([]);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedItems, setSelectedItems] = useState<Set<number>>(new Set());
  const [toasts, setToasts] = useState<Toast[]>([]);

  /* ── toasts ── */
  const addToast = useCallback((message: string, type: ToastType) => {
    setToasts((prev) => [...prev, { id: Date.now(), message, type }]);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  /* ── extract session active user ── */
  useEffect(() => {
    const user = getCurrentUser();
    if (user) {
      setCurrentUserId(user.user_id);
    } else {
      setLoading(false);
    }
  }, []);

  /* ── fetch trash list ── */
  useEffect(() => {
    if (!currentUserId) return;

    const token = sessionStorage.getItem("token");

    fetch(`${BASE_URL}/trash?user_id=${currentUserId}`, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${token}` // ✅ Added authentication header
      }
    })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then(setDeletedItems)
      .catch(() => addToast("Failed to load trash", "error"))
      .finally(() => setLoading(false));
  }, [addToast, currentUserId]);

  /* ── selection logic ── */
  const isAllSelected = deletedItems.length > 0 && selectedItems.size === deletedItems.length;
  const isIndeterminate = selectedItems.size > 0 && selectedItems.size < deletedItems.length;

  const toggleSelect = (id: number) => {
    setSelectedItems((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedItems(new Set());
    } else {
      setSelectedItems(new Set(deletedItems.map((i) => i.id)));
    }
  };

  const clearSelection = () => setSelectedItems(new Set());

  /* ── single restore ── */
  const handleRestore = async (item: DeletedItem) => {
    if (!currentUserId) return;
    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch(
        `${BASE_URL}/restore/${item.id}?user_id=${currentUserId}`,
        { 
          method: "POST",
          headers: {
            "Authorization": `Bearer ${token}` // ✅ Added authentication header
          }
        }
      );

      if (!res.ok) throw new Error();

      setDeletedItems((prev) => prev.filter((i) => i.id !== item.id));
      setSelectedItems((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });

      addToast(`Restored "${item.name}"`, "success");
    } catch {
      addToast(`Failed to restore "${item.name}"`, "error");
    }
  };

  /* ── single delete ── */
  const handleDeleteConfirmed = async (item: DeletedItem) => {
    if (!currentUserId) return;

    const result = await Swal.fire({
      title: "Delete permanently?",
      text: `"${item.name}" will be removed forever and cannot be recovered.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: "#6b7280",
      confirmButtonText: "Yes, delete it",
    });

    if (!result.isConfirmed) return;

    try {
      const token = sessionStorage.getItem("token");
      const res = await fetch(
        `${BASE_URL}/trash/${item.id}?user_id=${currentUserId}`,
        { 
          method: "DELETE",
          headers: {
            "Authorization": `Bearer ${token}` // ✅ Added authentication header
          }
        }
      );

      if (!res.ok) throw new Error();

      setDeletedItems((prev) => prev.filter((i) => i.id !== item.id));
      addToast(`Deleted "${item.name}"`, "success");
    } catch {
      addToast(`Failed to delete "${item.name}"`, "error");
    }
  };

  /* ── bulk restore ── */
  const handleBulkRestore = async () => {
    if (!currentUserId) return;
    const ids = [...selectedItems];
    const token = sessionStorage.getItem("token");

    const results = await Promise.allSettled(
      ids.map((id) => 
        fetch(`${BASE_URL}/restore/${id}?user_id=${currentUserId}`, { 
          method: "POST",
          headers: { "Authorization": `Bearer ${token}` } // ✅ Added authentication header
        })
      )
    );
    const succeeded = ids.filter((_, i) => results[i].status === "fulfilled");
    if (succeeded.length > 0) {
      setDeletedItems((prev) => prev.filter((i) => !succeeded.includes(i.id)));
      setSelectedItems((prev) => {
        const next = new Set(prev);
        succeeded.forEach((id) => next.delete(id));
        return next;
      });
      addToast(`Restored ${succeeded.length} item${succeeded.length > 1 ? "s" : ""}`, "success");
    }
    if (succeeded.length < ids.length) {
      addToast(`${ids.length - succeeded.length} item(s) failed to restore`, "error");
    }
  };

  /* ── bulk delete ── */
  const handleBulkDelete = async () => {
    if (!currentUserId) return;

    const result = await Swal.fire({
      title: "Delete selected items?",
      text: `${selectedItems.size} item(s) will be permanently deleted.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      confirmButtonText: "Yes, delete them",
    });

    if (!result.isConfirmed) return;

    const ids = [...selectedItems];
    const token = sessionStorage.getItem("token");

    const results = await Promise.allSettled(
      ids.map((id) =>
        fetch(`${BASE_URL}/trash/${id}?user_id=${currentUserId}`, {
          method: "DELETE",
          headers: { "Authorization": `Bearer ${token}` } // ✅ Added authentication header
        })
      )
    );

    const succeeded = ids.filter((_, i) => results[i].status === "fulfilled");

    if (succeeded.length > 0) {
      setDeletedItems((prev) => prev.filter((i) => !succeeded.includes(i.id)));
      setSelectedItems(new Set());
      addToast(`Deleted ${succeeded.length} item(s) forever`, "success");
    }
  };

  /* ── restore all ── */
  const handleRestoreAll = async () => {
    if (!currentUserId) return;
    const all = [...deletedItems];
    const token = sessionStorage.getItem("token");

    const results = await Promise.allSettled(
      all.map((item) => 
        fetch(`${BASE_URL}/restore/${item.id}?user_id=${currentUserId}`, { 
          method: "POST",
          headers: { "Authorization": `Bearer ${token}` } // ✅ Added authentication header
        })
      )
    );
    const succeeded = all.filter((_, i) => results[i].status === "fulfilled");
    if (succeeded.length > 0) {
      setDeletedItems((prev) => prev.filter((i) => !succeeded.some((s) => s.id === i.id)));
      setSelectedItems(new Set());
      addToast(`Restored ${succeeded.length} item${succeeded.length > 1 ? "s" : ""}`, "success");
    }
    if (succeeded.length < all.length) {
      addToast(`${all.length - succeeded.length} item(s) failed to restore`, "error");
    }
  };

  if (!currentUserId && !loading) {
    return <p className="text-gray-500 p-4">Please log in to view your trash container.</p>;
  }

  return (
    <>
      {/* toasts */}
      <div className="fixed top-4 right-4 space-y-2 z-50">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismissToast} />
        ))}
      </div>

      <div className="p-4">
        {/* header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <Trash2 size={16} className="text-gray-400" />
            <h2 className="text-base font-semibold text-gray-900">Trash</h2>
            {!loading && deletedItems.length > 0 && (
              <span className="text-xs bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full">
                {deletedItems.length}
              </span>
            )}
          </div>

          {!loading && deletedItems.length > 0 && (
            <div className="flex items-center gap-3">
              <button
                onClick={handleRestoreAll}
                className="text-xs text-emerald-600 hover:underline"
              >
                Restore all
              </button>
              <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-blue-600"
                  checked={isAllSelected}
                  ref={(el) => { if (el) el.indeterminate = isIndeterminate; }}
                  onChange={toggleSelectAll}
                />
                Select all
              </label>
            </div>
          )}
        </div>

        {/* bulk action bar */}
        {selectedItems.size > 0 && (
          <div className="sticky top-0 z-10 mb-3 flex items-center justify-between bg-blue-50 border border-blue-100 px-4 py-2 rounded-xl">
            <p className="text-sm font-medium text-blue-700">
              {selectedItems.size} selected
            </p>
            <div className="flex gap-2">
              <button
                onClick={clearSelection}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-200 bg-white hover:bg-gray-50 transition"
              >
                Clear
              </button>
              <button
                onClick={handleBulkRestore}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 transition"
              >
                Restore
              </button>
              <button
                onClick={handleBulkDelete}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-red-500 text-white hover:bg-red-600 transition"
              >
                Delete forever
              </button>
            </div>
          </div>
        )}

        {/* list */}
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-gray-100 animate-pulse" />
            ))}
          </div>
        ) : deletedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-14 h-14 rounded-2xl bg-gray-50 border flex items-center justify-center mb-4">
              <Package size={22} className="text-gray-300" />
            </div>
            <p className="text-sm font-semibold text-gray-700">Trash is empty</p>
            <p className="text-xs text-gray-400 mt-1">Deleted items will appear here</p>
          </div>
        ) : (
          <div className="space-y-2">
            {deletedItems.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between px-4 py-3 rounded-xl border transition-all ${
                  selectedItems.has(item.id)
                    ? "bg-blue-50 border-blue-200"
                    : "bg-white border-gray-100 hover:border-gray-200 hover:shadow-sm"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <input
                    type="checkbox"
                    className="w-4 h-4 accent-blue-600"
                    checked={selectedItems.has(item.id)}
                    onChange={() => toggleSelect(item.id)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-800 truncate">{item.name}</p>
                    <p className="text-xs text-gray-400">
                      Deleted {new Date(item.deletedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                {/* Individual Action Triggers */}
                <div className="flex gap-2 ml-4">
                  <button
                    onClick={() => handleRestore(item)}
                    className="px-2 py-1 text-xs border rounded-lg hover:bg-emerald-50 text-emerald-600 transition"
                  >
                    Restore
                  </button>
                  <button
                    onClick={() => handleDeleteConfirmed(item)}
                    className="p-1 rounded-lg hover:bg-red-50 text-red-500 transition"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}