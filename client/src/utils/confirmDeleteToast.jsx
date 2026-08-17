import toast from 'react-hot-toast';

// Shared by any "confirm before doing this" action — a toast with inline Cancel/Confirm
// buttons instead of the browser's native window.confirm, matching the rest of the
// app's UI. `danger` picks red (destructive) vs the normal primary blue.
export function confirmActionToast(message, { confirmLabel = 'Confirm', danger = false } = {}, onConfirm) {
  toast(
    (t) => (
      <div className="flex flex-col gap-2">
        <span>{message}</span>
        <div className="flex gap-2 justify-end">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => toast.dismiss(t.id)}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => {
              toast.dismiss(t.id);
              onConfirm();
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    ),
    { duration: 8000 }
  );
}

// Thin wrapper — kept as its own export since "delete" call sites outnumber generic
// ones and read better without the options object at every call site.
export function confirmDeleteToast(message, onConfirm) {
  confirmActionToast(message, { confirmLabel: 'Delete', danger: true }, onConfirm);
}
