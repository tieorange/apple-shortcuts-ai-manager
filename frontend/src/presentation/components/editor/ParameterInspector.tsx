import type { Action, CatalogAction, CatalogParameter } from "@/domain/types";
import { useWorkflowStore } from "@/presentation/store/workflowStore";
import { X } from "lucide-react";
import { cn } from "@/presentation/utils/cn";

interface Props {
    selectedAction: Action | null;
    catalogActions: CatalogAction[];
    onClose: () => void;
}

export function ParameterInspector({ selectedAction, catalogActions, onClose }: Props) {
    const updateAction = useWorkflowStore((s) => s.updateAction);

    if (!selectedAction) {
        return (
            <aside className="flex h-full w-72 flex-col items-center justify-center border-l border-zinc-800 bg-zinc-950 p-6 text-center">
                <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4">
                    <p className="text-[13px] text-zinc-500">
                        Select a node to inspect and edit its parameters.
                    </p>
                </div>
            </aside>
        );
    }

    const catalogAction = catalogActions.find(
        (a) => a.identifier === selectedAction.actionIdentifier
    );

    const handleChange = (key: string, value: unknown) => {
        updateAction(selectedAction.id, {
            ...selectedAction.parameters,
            [key]: value as string | number | boolean,
        });
    };

    return (
        <aside className="flex h-full w-72 flex-col border-l border-zinc-800 bg-zinc-950">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
                <div>
                    <p className="text-[13px] font-semibold text-zinc-100">
                        {catalogAction?.name ?? selectedAction.actionIdentifier}
                    </p>
                    <p className="font-mono text-[10px] text-zinc-500">
                        {selectedAction.actionIdentifier}
                    </p>
                </div>
                <button
                    onClick={onClose}
                    className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                >
                    <X size={14} />
                </button>
            </div>

            {/* Parameters */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {!catalogAction || catalogAction.parameters.length === 0 ? (
                    <p className="text-[12px] text-zinc-600">
                        This action has no configurable parameters.
                    </p>
                ) : (
                    catalogAction.parameters.map((param) => (
                        <ParameterField
                            key={param.key}
                            param={param}
                            value={selectedAction.parameters[param.key]}
                            onChange={(v) => handleChange(param.key, v)}
                        />
                    ))
                )}
            </div>
        </aside>
    );
}

// ---------------------------------------------------------------------------
// Individual parameter field renderer
// ---------------------------------------------------------------------------

interface FieldProps {
    param: CatalogParameter;
    value: unknown;
    onChange: (value: unknown) => void;
}

function ParameterField({ param, value, onChange }: FieldProps) {
    const isMagicVar =
        typeof value === "object" &&
        value !== null &&
        "WFSerializationType" in (value as Record<string, unknown>);

    const inputBase = cn(
        "w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5",
        "text-[13px] text-zinc-200 placeholder:text-zinc-600",
        "focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500/30"
    );

    return (
        <div className="space-y-1">
            <label className="flex items-center gap-1 text-[11px] font-medium text-zinc-400">
                {param.label}
                {param.required && <span className="text-brand-400">*</span>}
            </label>

            {isMagicVar ? (
                <div className="rounded-md border border-dashed border-brand-700 bg-brand-900/20 px-2.5 py-1.5">
                    <span className="font-mono text-[11px] text-brand-300">‹magic variable›</span>
                    <p className="mt-0.5 text-[10px] text-zinc-600">
                        Connected via node edge. Edit by rewiring.
                    </p>
                </div>
            ) : param.type === "boolean" ? (
                <button
                    type="button"
                    onClick={() => onChange(!value)}
                    className={cn(
                        "flex h-6 w-11 items-center rounded-full border transition-colors",
                        value
                            ? "border-brand-600 bg-brand-600"
                            : "border-zinc-600 bg-zinc-800"
                    )}
                >
                    <span
                        className={cn(
                            "mx-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform",
                            value ? "translate-x-5" : "translate-x-0"
                        )}
                    />
                </button>
            ) : param.type === "enum" && param.options ? (
                <select
                    value={typeof value === "string" ? value : (param.defaultValue as string) ?? ""}
                    onChange={(e) => onChange(e.target.value)}
                    className={cn(inputBase, "cursor-pointer")}
                >
                    {param.options.map((opt) => (
                        <option key={opt} value={opt} className="bg-zinc-900">
                            {opt}
                        </option>
                    ))}
                </select>
            ) : param.type === "number" ? (
                <input
                    type="number"
                    value={typeof value === "number" ? value : ""}
                    onChange={(e) => onChange(Number(e.target.value))}
                    placeholder={String(param.defaultValue ?? "")}
                    className={inputBase}
                />
            ) : (
                <textarea
                    value={typeof value === "string" ? value : ""}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={String(param.defaultValue ?? "")}
                    rows={2}
                    className={cn(inputBase, "resize-none")}
                />
            )}
        </div>
    );
}
