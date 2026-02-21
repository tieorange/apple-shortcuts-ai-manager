import { X } from "lucide-react";
import { useWorkflowStore } from "@/presentation/store/workflowStore";
import type { CatalogAction } from "@/domain/types";

interface Props {
    catalog: CatalogAction[];
    onClose: () => void;
}

export function PreviewModal({ catalog, onClose }: Props) {
    const { workflow } = useWorkflowStore();

    if (!workflow) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={onClose}>
            <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-4 py-3">
                    <h2 className="text-[15px] font-semibold text-zinc-100">Shortcut Outline Preview</h2>
                    <button onClick={onClose} className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100">
                        <X size={16} />
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[70vh]">
                    {workflow.actions.length === 0 ? (
                        <p className="text-zinc-500 text-sm">No actions in this shortcut yet.</p>
                    ) : (
                        workflow.actions.map((act, i) => {
                            const cat = catalog.find(c => c.identifier === act.actionIdentifier);
                            return (
                                <div key={act.id} className="rounded-lg border border-zinc-800 bg-zinc-900 p-3">
                                    <div className="flex items-center gap-2">
                                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-zinc-800 text-[10px] text-zinc-400">{i + 1}</div>
                                        <p className="text-[13px] font-medium text-zinc-200">{cat?.name ?? act.actionIdentifier}</p>
                                    </div>
                                    {Object.entries(act.parameters).length > 0 && (
                                        <div className="ml-7 mt-2 space-y-1">
                                            {Object.entries(act.parameters).map(([k, v]) => (
                                                <div key={k} className="flex gap-2 text-[11px]">
                                                    <span className="text-zinc-500">{k}:</span>
                                                    <span className="text-zinc-300 font-mono truncate">{typeof v === 'object' ? '‹variable›' : String(v)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
}
