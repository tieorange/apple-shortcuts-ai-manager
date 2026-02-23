import dagre from "dagre";
import type { Node, Edge } from "@xyflow/react";

const NODE_WIDTH = 260;
const NODE_HEIGHT = 90;

/**
 * Applies a Dagre-based directed acyclic graph layout to xyflow nodes.
 */
export function applyDagreLayout<T extends Record<string, unknown>>(
    nodes: Node<T>[],
    edges: Edge[],
    direction: "TB" | "LR" = "TB"
): Node<T>[] {
    const dagreGraph = new dagre.graphlib.Graph();
    dagreGraph.setDefaultEdgeLabel(() => ({}));
    dagreGraph.setGraph({ rankdir: direction, nodesep: 50, ranksep: 50 });

    nodes.forEach((node) => {
        dagreGraph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
    });
    edges.forEach((edge) => {
        dagreGraph.setEdge(edge.source, edge.target);
    });

    dagre.layout(dagreGraph);

    return nodes.map((node) => {
        const nodeWithPosition = dagreGraph.node(node.id);
        return {
            ...node,
            position: {
                x: nodeWithPosition.x - NODE_WIDTH / 2 + 320, // Center horizontally + offset
                y: nodeWithPosition.y - NODE_HEIGHT / 2 + 40, // Center vertically + top padding
            },
        };
    });
}
