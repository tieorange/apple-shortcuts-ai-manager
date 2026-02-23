import { useMemo, useCallback } from "react";
import { type Node, type Edge, useNodesState, useEdgesState, useReactFlow } from "@xyflow/react";
import type { Workflow, CatalogAction } from "@/domain/types";
import { applyDagreLayout } from "./layoutUtils";
import type { ActionNodeData } from "./ActionNode";

export function useEditorLayout(workflow: Workflow | null, catalog: CatalogAction[]) {
    const { fitView } = useReactFlow();

    const { initialNodes, initialEdges } = useMemo(() => {
        if (!workflow) return { initialNodes: [], initialEdges: [] };

        const nodes: Node<ActionNodeData>[] = workflow.actions.map((action) => {
            const catalogAction = catalog.find((c) => c.identifier === action.actionIdentifier);
            return {
                id: action.id,
                type: "action",
                position: { x: 0, y: 0 },
                data: {
                    actionIdentifier: action.actionIdentifier,
                    actionName: catalogAction?.name ?? action.actionIdentifier.split(".").pop() ?? action.actionIdentifier,
                    category: catalogAction?.category ?? "Unknown",
                    parameters: action.parameters,
                    catalogAction,
                    isTargetConnected: false,
                },
                deletable: true,
            };
        });

        const edges: Edge[] = [];

        // 1. Sequential execution edges
        if (workflow.actions.length > 1) {
            for (let i = 0; i < workflow.actions.length - 1; i++) {
                edges.push({
                    id: `e-${workflow.actions[i].id}-${workflow.actions[i + 1].id}`,
                    source: workflow.actions[i].id,
                    target: workflow.actions[i + 1].id,
                    style: { stroke: "#7c3aed", strokeWidth: 2 },
                    animated: false,
                });
            }
        }

        // 2. Data flow edges (Magic Variables)
        workflow.actions.forEach((targetAction) => {
            Object.values(targetAction.parameters).forEach((paramValue) => {
                const isMagicVarObj =
                    typeof paramValue === "object" &&
                    paramValue !== null &&
                    "WFSerializationType" in (paramValue as Record<string, unknown>);

                if (isMagicVarObj) {
                    const magic = paramValue as any;
                    const sourceId = magic.Value?.OutputUUID;
                    if (sourceId) {
                        edges.push({
                            id: `mv-${sourceId}-${targetAction.id}`,
                            source: sourceId,
                            target: targetAction.id,
                            style: { stroke: "#3b82f6", strokeWidth: 2, strokeDasharray: "5 5" },
                            animated: true,
                        });
                    }
                }
            });
        });

        // Update isTargetConnected for nodes
        nodes.forEach((node) => {
            node.data.isTargetConnected = edges.some(e => e.target === node.id);
        });

        const laidOutNodes = applyDagreLayout(nodes, edges);

        return { initialNodes: laidOutNodes, initialEdges: edges };
    }, [workflow, catalog]);

    const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

    const performAutoLayout = useCallback(() => {
        setNodes((nds) => applyDagreLayout(nds, edges));
        window.requestAnimationFrame(() => fitView({ padding: 0.3, duration: 400 }));
    }, [edges, setNodes, fitView]);

    return {
        nodes,
        edges,
        setNodes,
        setEdges,
        onNodesChange,
        onEdgesChange,
        performAutoLayout
    };
}
