import type { CatalogAction, CatalogParameter } from "../domain/types";

/**
 * Returns a list of required parameters that are missing from the current parameter map.
 */
export function getMissingRequiredParameters(
    catalogAction: CatalogAction | undefined,
    parameters: Record<string, unknown>
): CatalogParameter[] {
    if (!catalogAction) return [];

    return catalogAction.parameters.filter(
        (p) =>
            p.required &&
            (parameters[p.key] === undefined ||
                parameters[p.key] === null ||
                parameters[p.key] === "")
    );
}
