import { memo, useMemo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { CatalogAction } from "@/domain/types";
import { getActionIcon, getCategoryColor } from "@/presentation/utils/actionIcons";
import { cn } from "@/presentation/utils/cn";
import { AlertTriangle } from "lucide-react";

export interface ActionNodeData extends Record<string, unknown> {
    actionIdentifier: string;
    actionName: string;
    category: string;
    parameters: Record<string, unknown>;
    catalogAction?: CatalogAction;
    isTargetConnected?: boolean;
}

export const ActionNode = memo(({ data, selected }: NodeProps) => {
    const nodeData = data as unknown as ActionNodeData;
    const Icon = getActionIcon(nodeData.actionIdentifier);
    const colorClass = getCategoryColor(nodeData.category);

    // Compute missing required parameters
    const missingParams = useMemo(() => {
        if (!nodeData.catalogAction) return [];
        return nodeData.catalogAction.parameters.filter(
            (p) =>
                p.required &&
                (nodeData.parameters[p.key] === undefined ||
                    nodeData.parameters[p.key] === null ||
                    nodeData.parameters[p.key] === "")
        );
    }, [nodeData.catalogAction, nodeData.parameters]);

    // Show first 2 parameter previews (key: value)
    const paramEntries = Object.entries(nodeData.parameters ?? {}).slice(0, 2);

    return (
        <div
            className={cn(
                "min-w-[200px] max-w-[260px] rounded-xl border bg-zinc-900 shadow-xl transition-all duration-150 relative",
                selected
                    ? "border-brand-500 ring-2 ring-brand-500/30"
                    : "border-zinc-700/60 hover:border-zinc-600"
            )}
        >
            {/* Warning indicator */}
            {missingParams.length > 0 && !nodeData.isTargetConnected && (
                <div
                    className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-yellow-500 shadow-sm"
                    title={`Missing required parameters: ${missingParams.map((p) => p.label).join(", ")}`}
                >
                    <AlertTriangle size={12} className="text-yellow-950" />
                </div>
            )}

            {/* Top handle (input) */}
            <Handle
                type="target"
                position={Position.Top}
                className="!border-zinc-600 !bg-zinc-700 !w-3 !h-3"
            />

            {/* Header */}
            <div className="flex items-center gap-2.5 px-3 pt-3 pb-2">
                <span
                    className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm",
                        colorClass
                    )}
                >
                    <Icon size={14} />
                </span>
                <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold leading-tight text-zinc-100">
                        {nodeData.actionName}
                    </p>
                    <p className="text-[10px] leading-tight text-zinc-500">
                        {nodeData.category}
                    </p>
                </div>
            </div>

            {/* Parameter preview */}
            {paramEntries.length > 0 && (
                <div className="mx-3 mb-3 mt-1 space-y-1 rounded-md bg-zinc-800/60 px-2 py-1.5">
                    {paramEntries.map(([key, value]) => (
                        <div key={key} className="flex gap-1 text-[10px]">
                            <span className="shrink-0 text-zinc-500">{key}:</span>
                            <span className="truncate text-zinc-300">
                                {typeof value === "object"
                                    ? "‹variable›"
                                    : String(value).slice(0, 24)}
                            </span>
                        </div>
                    ))}
                </div>
            )}

            {/* Bottom handle (output) */}
            <Handle
                type="source"
                position={Position.Bottom}
                className="!border-zinc-600 !bg-zinc-700 !w-3 !h-3"
            />
        </div>
    );
});

ActionNode.displayName = "ActionNode";
