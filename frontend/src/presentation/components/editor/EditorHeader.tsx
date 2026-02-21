import { useRef, useState } from "react";
import {
    Download,
    Loader2,
    RefreshCw,
    AlertTriangle,
    CheckCircle,
} from "lucide-react";
import { useWorkflowStore } from "@/presentation/store/workflowStore";
import { cn } from "@/presentation/utils/cn";

export function EditorHeader() {
    const { workflow, isExporting, exportWarning, error, updateWorkflowName, exportShortcut, reset } =
        useWorkflowStore();
    const inputRef = useRef<HTMLInputElement>(null);
    const [showWarning, setShowWarning] = useState(false);

    if (!workflow) return null;

    const handleExport = async () => {
        await exportShortcut();
        setShowWarning(true);
        setTimeout(() => setShowWarning(false), 6000);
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
                <div className="flex items-center gap-1.5 rounded-md border border-yellow-800/50 bg-yellow-900/20 px-3 py-1">
                    <AlertTriangle size={12} className="shrink-0 text-yellow-400" />
                    <span className="max-w-xs truncate text-[11px] text-yellow-300">
                        {exportWarning ?? error}
                    </span>
                </div>
            )}

            {/* Action buttons */}
            <div className="flex items-center gap-2">
                <button
                    onClick={reset}
                    title="Start over"
                    className="flex items-center gap-1.5 rounded-lg border border-zinc-700 px-3 py-1.5 text-[12px] text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-200"
                >
                    <RefreshCw size={12} />
                    Reset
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
