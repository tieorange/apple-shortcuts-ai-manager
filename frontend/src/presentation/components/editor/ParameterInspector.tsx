import type { Action, CatalogAction, CatalogParameter, MagicVariableValue } from "@/domain/types";
import { useWorkflowStore } from "@/presentation/store/workflowStore";
import { X, CornerDownRight } from "lucide-react";
import { cn } from "@/presentation/utils/cn";

interface Props {
    selectedAction: Action | null;
    catalogActions: CatalogAction[];
    onClose: () => void;
}

export function ParameterInspector({ selectedAction, catalogActions, onClose }: Props) {
    const { workflow, updateAction } = useWorkflowStore();

    if (!selectedAction || !workflow) {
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

    // Compute upstream actions (actions that occur before this one)
    const actionIndex = workflow.actions.findIndex(a => a.id === selectedAction.id);
    const upstreamActions = actionIndex > 0 ? workflow.actions.slice(0, actionIndex) : [];

    const handleChange = (key: string, value: unknown) => {
        updateAction(selectedAction.id, {
            ...selectedAction.parameters,
            [key]: value as string | number | boolean | Record<string, unknown>,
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
                        {catalogAction?.category ?? "Unknown"}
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
                            upstreamActions={upstreamActions}
                            catalogActions={catalogActions}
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
    upstreamActions: Action[];
    catalogActions: CatalogAction[];
    onChange: (value: unknown) => void;
}

function ParameterField({ param, value, upstreamActions, catalogActions, onChange }: FieldProps) {
    const isMagicVarObj =
        typeof value === "object" &&
        value !== null &&
        "WFSerializationType" in (value as Record<string, unknown>);

    const magicValue = isMagicVarObj ? (value as any).Value as MagicVariableValue : null;

    const inputBase = cn(
        "w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5",
        "text-[13px] text-zinc-200 placeholder:text-zinc-600",
        "focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500/30"
    );

    return (
        <div className="space-y-1">
            <label htmlFor={`param-${param.key}`} className="flex items-center gap-1 text-[11px] font-medium text-zinc-400">
                {param.label}
                {param.required && <span className="text-brand-400">*</span>}
            </label>

            {param.type === "magicVariable" ? (
                <div className="space-y-1.5">
                    <select
                        id={`param-${param.key}`}
                        value={magicValue ? magicValue.OutputUUID : (typeof value === "string" ? value : "")}
                        onChange={(e) => {
                            const selectedId = e.target.value;
                            if (!selectedId) {
                                onChange(""); // Reset to string empty if None selected
                            } else {
                                const sourceAction = upstreamActions.find(a => a.id === selectedId);
                                const sourceCatalog = catalogActions.find(c => c.identifier === sourceAction?.actionIdentifier);
                                onChange({
                                    Value: {
                                        Type: "ActionOutput",
                                        OutputUUID: selectedId,
                                        OutputName: sourceCatalog?.name ?? "Output"
                                    },
                                    WFSerializationType: "WFTextTokenAttachment"
                                });
                            }
                        }}
                        className={cn(inputBase, "cursor-pointer font-mono text-[11px]")}
                    >
                        <option value="" className="bg-zinc-900 text-zinc-500">-- Enter Text manually --</option>
                        {upstreamActions.map((act) => {
                            const c = catalogActions.find(c => c.identifier === act.actionIdentifier);
                            return (
                                <option key={act.id} value={act.id} className="bg-zinc-900">
                                    Output of {c?.name ?? act.actionIdentifier}
                                </option>
                            );
                        })}
                    </select>

                    {!magicValue && (
                        <input
                            id={`param-${param.key}-input`}
                            type="text"
                            value={typeof value === "string" ? value : ""}
                            onChange={(e) => onChange(e.target.value)}
                            placeholder="Static text value..."
                            className={inputBase}
                        />
                    )}
                </div>
            ) : (param.type as string) === "magicVariable" ? (
                // Fallback display if an AI stuck a MagicVariable in a non-magicVariable field
                <div className="rounded-md border border-dashed border-brand-700 bg-brand-900/20 px-2.5 py-1.5 flex flex-col gap-1">
                    <div className="flex items-center gap-1.5">
                        <CornerDownRight size={12} className="text-brand-400" />
                        <span className="font-mono text-[11px] text-brand-300">
                            {magicValue?.OutputName ?? "Variable"}
                        </span>
                    </div>
                </div>
            ) : param.type === "boolean" ? (
                <button
                    id={`param-${param.key}`}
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
                    id={`param-${param.key}`}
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
                    id={`param-${param.key}`}
                    type="number"
                    value={typeof value === "number" ? value : ""}
                    onChange={(e) => onChange(Number(e.target.value))}
                    placeholder={String(param.defaultValue ?? "")}
                    className={inputBase}
                />
            ) : (
                <textarea
                    id={`param-${param.key}`}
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
