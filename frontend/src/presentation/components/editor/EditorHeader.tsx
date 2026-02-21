import { useRef, useState } from "react";
import {
    Download,
    Loader2,
    RefreshCw,
    AlertTriangle,
    CheckCircle2,
    Undo2,
    Redo2,
} from "lucide-react";
import { useWorkflowStore } from "@/presentation/store/workflowStore";
import { cn } from "@/presentation/utils/cn";

interface Props {
    onAutoLayout: () => void;
    onTogglePreview: () => void;
}

export function EditorHeader({ onAutoLayout, onTogglePreview }: Props) {
    const { workflow, isExporting, exportWarning, error, updateWorkflowName, exportShortcut, clearWorkspace } =
        useWorkflowStore();
    const inputRef = useRef<HTMLInputElement>(null);
    const [showWarning, setShowWarning] = useState(false);
    const [showSuccess, setShowSuccess] = useState(false);

    if (!workflow) return null;

    const handleExport = async () => {
        setShowSuccess(false);
        setShowWarning(false);
        await exportShortcut();

        const state = useWorkflowStore.getState();
        if (state.exportWarning || state.error) {
            setShowWarning(true);
            setTimeout(() => setShowWarning(false), 6000);
        } else {
            setShowSuccess(true);
            setTimeout(() => setShowSuccess(false), 3000);
        }
    };

    return (
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-zinc-800 bg-zinc-950 px-4">
            {/* Editable workflow name */}
            <div className="flex flex-1 items-center gap-2">
                <div className="h-2 w-2 rounded-full bg-brand-500" />
                <input
                    ref={inputRef}
                    value={workflow.name}
                    onChange={(e) => updateWorkflowName(e.target.value)}
                    className={cn(
                        "flex-1 bg-transparent text-[15px] font-semibold text-zinc-100",
                        "focus:outline-none",
                        "border-b border-transparent focus:border-zinc-600"
                    )}
                    maxLength={64}
                />
            </div>

            {/* Status / warnings */}
            {(exportWarning || error) && showWarning && (
                <div className="flex items-center gap-1.5 rounded-md border border-yellow-800/50 bg-yellow-900/20 px-3 py-1 animate-in fade-in slide-in-from-top-2">
                    <AlertTriangle size={12} className="shrink-0 text-yellow-400" />
                    <span className="max-w-xs truncate text-[11px] text-yellow-300">
                        {exportWarning ?? error}
                    </span>
                </div>
            )}

            {showSuccess && (
                <div className="flex items-center gap-1.5 rounded-md border border-green-800/50 bg-green-900/20 px-3 py-1 animate-in fade-in slide-in-from-top-2">
                    <CheckCircle2 size={12} className="shrink-0 text-green-400" />
                    <span className="text-[11px] font-medium text-green-300">
                        Export Successful
                    </span>
                </div>
            )}

            {/* Action buttons */}
            <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 border-r border-zinc-800 pr-2 mr-1">
                    <button
                        onClick={() => useWorkflowStore.temporal.getState().undo()}
                        disabled={useWorkflowStore.temporal.getState().pastStates.length === 0}
                        title="Undo"
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                        <Undo2 size={14} />
                    </button>
                    <button
                        onClick={() => useWorkflowStore.temporal.getState().redo()}
                        disabled={useWorkflowStore.temporal.getState().futureStates.length === 0}
                        title="Redo"
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 disabled:opacity-30 disabled:hover:bg-transparent"
                    >
                        <Redo2 size={14} />
                    </button>
                </div>

                <button
                    onClick={() => {
                        if (window.confirm("Are you sure you want to clear this shortcut? All progress will be lost.")) {
                            clearWorkspace();
                        }
                    }}
                    title="Start over"
                    className="flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-[12px] text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-200"
                >
                    <RefreshCw size={12} />
                    Reset
                </button>

                <button
                    onClick={onAutoLayout}
                    title="Clean up layout"
                    className="flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-[12px] text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-200"
                >
                    Auto Layout
                </button>

                <button
                    onClick={onTogglePreview}
                    title="Preview Output"
                    className="flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-[12px] text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-200"
                >
                    Preview
                </button>

                <button
                    onClick={handleExport}
                    disabled={isExporting}
                    className={cn(
                        "flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-[12px] font-semibold transition-all",
                        isExporting
                            ? "cursor-not-allowed bg-brand-700/50 text-brand-300"
                            : "bg-brand-600 text-white hover:bg-brand-500 active:scale-95 shadow-lg shadow-brand-600/20"
                    )}
                >
                    {isExporting ? (
                        <>
                            <Loader2 size={12} className="animate-spin" />
                            Exporting…
                        </>
                    ) : (
                        <>
                            <Download size={12} />
                            Export .shortcut
                        </>
                    )}
                </button>
            </div>
        </header>
    );
}
