function levenshteinDistance(s1: string, s2: string): number {
    if (s1.length < s2.length) return levenshteinDistance(s2, s1);
    if (s2.length === 0) return s1.length;
    let previousRow = Array.from({ length: s2.length + 1 }, (_, i) => i);
    for (let i = 0; i < s1.length; i++) {
        let currentRow = [i + 1];
        for (let j = 0; j < s2.length; j++) {
            let insertions = previousRow[j + 1] + 1;
            let deletions = currentRow[j] + 1;
            let substitutions = previousRow[j] + (s1[i] === s2[j] ? 0 : 1);
            currentRow.push(Math.min(insertions, deletions, substitutions));
        }
        previousRow = currentRow;
    }
    return previousRow[previousRow.length - 1];
}

export function fuzzyMatchActionIdentifier(
    rawIdentifier: string,
    validIdentifiers: Set<string>,
    maxDistance: number = 3
): string | null {
    if (validIdentifiers.has(rawIdentifier)) return rawIdentifier;

    let bestMatch: string | null = null;
    let minDistance = Infinity;

    for (const valid of validIdentifiers) {
        const dist = levenshteinDistance(rawIdentifier, valid);
        if (dist < minDistance) {
            minDistance = dist;
            bestMatch = valid;
        }
    }

    return minDistance <= maxDistance ? bestMatch : null;
}
