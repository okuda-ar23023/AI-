import React, { useState, useCallback } from "react";
import { AlertTriangle, X } from "lucide-react";

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

/**
 * アプリ内の確認ダイアログ。
 *
 * window.confirm はサンドボックス化された iframe（AI Studio のプレビューなど）では
 * ブラウザに無視され、常に false を返す。confirm で囲んだ削除処理が
 * まったく実行されなくなるため、自前のダイアログに置き換えている。
 *
 * 使い方:
 *   const { confirm, confirmDialog } = useConfirm();
 *   const handleDelete = async () => {
 *     if (!(await confirm("削除しますか？"))) return;
 *     ...
 *   };
 *   return (<> ... {confirmDialog} </>);
 */
export function useConfirm() {
  const [state, setState] = useState<{
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);

  const confirm = useCallback((options: ConfirmOptions | string): Promise<boolean> => {
    const opts: ConfirmOptions = typeof options === "string" ? { message: options } : options;
    return new Promise<boolean>((resolve) => {
      setState({ options: opts, resolve });
    });
  }, []);

  const settle = (result: boolean) => {
    setState((curr) => {
      curr?.resolve(result);
      return null;
    });
  };

  const confirmDialog = state ? (
    <div
      className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4"
      onClick={() => settle(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-xl w-full max-w-sm shadow-2xl overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 p-4 border-b border-slate-200">
          <div className="flex items-start gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                state.options.danger !== false
                  ? "bg-rose-50 text-rose-600"
                  : "bg-blue-50 text-blue-600"
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </span>
            <h3 className="text-sm font-bold text-slate-900 pt-1.5">
              {state.options.title || "確認"}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => settle(false)}
            className="p-1 rounded hover:bg-slate-100 text-slate-500 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 text-xs text-slate-700 whitespace-pre-line leading-relaxed">
          {state.options.message}
        </div>

        <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-200">
          <button
            type="button"
            onClick={() => settle(false)}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
          >
            {state.options.cancelLabel || "キャンセル"}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => settle(true)}
            className={`px-4 py-2 rounded-lg text-xs font-bold text-white transition cursor-pointer ${
              state.options.danger !== false
                ? "bg-rose-600 hover:bg-rose-700"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {state.options.confirmLabel || "削除する"}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return { confirm, confirmDialog };
}
