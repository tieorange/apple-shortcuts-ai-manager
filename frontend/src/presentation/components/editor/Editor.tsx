import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ReactFlow,
    Background,
    Controls,
    MiniMap,
    useNodesState,
    useEdgesState,
    addEdge,
    ReactFlowProvider,
    useReactFlow,
    BackgroundVariant,
    type Connection,
    type Edge,
    type Node,
    type OnConnect,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import type { CatalogAction } from "@/domain/types";
import { useWorkflowStore } from "@/presentation/store/workflowStore";
import { ActionNode, type ActionNodeData } from "./ActionNode";
import { ActionCatalogSidebar } from "./ActionCatalogSidebar";
import { ParameterInspector } from "./ParameterInspector";
import { EditorHeader } from "./EditorHeader";
import { v4 as uuidv4 } from "uuid";

const NODE_TYPES = { action: ActionNode };

// Vertical spacing between auto-laid-out nodes
const NODE_HEIGHT = 90;
const NODE_GAP = 30;

interface Props {
    catalog: CatalogAction[];
}

function EditorInner({ catalog }: Props) {
    const { workflow, addAction, removeAction } = useWorkflowStore();
    const { screenToFlowPosition } = useReactFlow();

    const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

    // ---------------------------------------------------------------------------
    // Convert workflow actions → React Flow nodes
    // ---------------------------------------------------------------------------
    const initialNodes = useMemo<Node<ActionNodeData>[]>(() => {
        if (!workflow) return [];
        return workflow.actions.map((action, i) => {
            const catalogAction = catalog.find(
                (c) => c.identifier === action.actionIdentifier
            );
            const nodeData: ActionNodeData = {
                actionIdentifier: action.actionIdentifier,
                actionName: catalogAction?.name ?? action.actionIdentifier.split(".").pop() ?? action.actionIdentifier,
                category: catalogAction?.category ?? "Unknown",
                parameters: action.parameters,
                catalogAction,
            };
            return {
                id: action.id,
                type: "action",
                position: { x: 320, y: i * (NODE_HEIGHT + NODE_GAP) + 20 },
                data: nodeData,
                deletable: true,
            } satisfies Node<ActionNodeData>;
        });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // Edges: connect consecutive actions with a simple directed edge
    const initialEdges = useMemo<Edge[]>(() => {
        if (!workflow || workflow.actions.length < 2) return [];
        return workflow.actions.slice(0, -1).map((action, i) => ({
            id: `e-${action.id}-${workflow.actions[i + 1].id}`,
            source: action.id,
            target: workflow.actions[i + 1].id,
            style: { stroke: "#7c3aed", strokeWidth: 2 },
            animated: false,
        }));
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

    // Sync workflow changes (from inspector edits) back to node data
    useEffect(() => {
        if (!workflow) return;
        setNodes((prevNodes) =>
            prevNodes.map((node) => {
                const action = workflow.actions.find((a) => a.id === node.id);
                if (!action) return node;
                const prevData = node.data as unknown as ActionNodeData;
                return {
                    ...node,
                    data: {
                        ...prevData,
                        parameters: action.parameters,
                    } satisfies ActionNodeData,
                };
            })
        );
    }, [workflow, setNodes]);

    const onConnect: OnConnect = useCallback(
        (params: Connection) => {
            setEdges((eds) =>
                addEdge(
                    {
                        ...params,
                        style: { stroke: "#7c3aed", strokeWidth: 2 },
                    },
                    eds
                )
            );
        },
        [setEdges]
    );

    // ---------------------------------------------------------------------------
    // Drag-and-drop from sidebar
    // ---------------------------------------------------------------------------
    const onDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
    }, []);

    const onDrop = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault();
            const raw = e.dataTransfer.getData("application/reactflow");
            if (!raw) return;

            const { catalogAction, id: preAssignedId } = JSON.parse(raw) as {
                catalogAction: CatalogAction;
                id: string;
            };
            const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });

            const newAction = {
                id: preAssignedId ?? uuidv4(),
                actionIdentifier: catalogAction.identifier,
                parameters: Object.fromEntries(
                    catalogAction.parameters
                        .filter((p) => p.defaultValue !== undefined)
                        .map((p) => [p.key, p.defaultValue as string])
                ),
            };

            addAction(newAction);

            const nodeData: ActionNodeData = {
                actionIdentifier: catalogAction.identifier,
                actionName: catalogAction.name,
                category: catalogAction.category,
                parameters: newAction.parameters,
                catalogAction,
            };

            setNodes((nds) => [
                ...nds,
                {
                    id: newAction.id,
                    type: "action",
                    position,
                    data: nodeData,
                    deletable: true,
                } satisfies Node<ActionNodeData>,
            ]);
        },
        [screenToFlowPosition, addAction, setNodes]
    );

    // ---------------------------------------------------------------------------
    // Node deletion
    // ---------------------------------------------------------------------------
    const onNodesDelete = useCallback(
        (deleted: Node<ActionNodeData>[]) => {
            deleted.forEach((node) => removeAction(node.id));
        },
        [removeAction]
    );

    // ---------------------------------------------------------------------------
    // Selected action (for parameter inspector)
    // ---------------------------------------------------------------------------
    const selectedAction = useMemo(() => {
        if (!selectedNodeId || !workflow) return null;
        return workflow.actions.find((a) => a.id === selectedNodeId) ?? null;
    }, [selectedNodeId, workflow]);

    return (
        <div className="flex h-full flex-col bg-zinc-950">
            <EditorHeader />

            <div className="flex flex-1 overflow-hidden">
                <ActionCatalogSidebar catalog={catalog} />

                {/* React Flow Canvas */}
                <div className="flex-1" onDragOver={onDragOver} onDrop={onDrop}>
                    <ReactFlow
                        nodes={nodes}
                        edges={edges}
                        onNodesChange={onNodesChange}
                        onEdgesChange={onEdgesChange}
                        onConnect={onConnect}
                        onNodesDelete={onNodesDelete}
                        onNodeClick={(_, node) => setSelectedNodeId(node.id)}
                        onPaneClick={() => setSelectedNodeId(null)}
                        nodeTypes={NODE_TYPES}
                        fitView
                        fitViewOptions={{ padding: 0.3 }}
                        deleteKeyCode="Backspace"
                        proOptions={{ hideAttribution: true }}
                        className="bg-zinc-950"
                    >
                        <Background
                            variant={BackgroundVariant.Dots}
                            gap={20}
                            size={1}
                            color="#27272a"
                        />
                        <Controls
                            className="!border-zinc-700 !bg-zinc-900 !shadow-lg"
                            showInteractive={false}
                        />
                        <MiniMap
                            nodeColor="#7c3aed"
                            maskColor="rgba(9, 9, 11, 0.75)"
                            className="!border-zinc-700 !bg-zinc-900"
                        />
                    </ReactFlow>
                </div>

                <ParameterInspector
                    selectedAction={selectedAction}
                    catalogActions={catalog}
                    onClose={() => setSelectedNodeId(null)}
                />
            </div>
        </div>
    );
}

/** Wrap with ReactFlowProvider so hooks like useReactFlow() work. */
export function Editor({ catalog }: Props) {
    return (
        <ReactFlowProvider>
            <EditorInner catalog={catalog} />
        </ReactFlowProvider>
    );
}
