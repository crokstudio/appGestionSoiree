export type SplitMethod = "equal" | "exact" | "shares" | "percentage";

export type SplitInput = {
  participantId: string;
  value?: number;
};

export type SplitShare = {
  participantId: string;
  inputUnits: number;
  owedMinor: number;
};

export function allocateExpense(totalMinor: number, method: SplitMethod, inputs: SplitInput[]): SplitShare[] {
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) throw new Error("Le montant doit être exprimé en centimes positifs.");
  if (!inputs.length) throw new Error("Choisis au moins une personne.");
  if (new Set(inputs.map((input) => input.participantId)).size !== inputs.length) throw new Error("Une personne ne peut apparaître qu’une fois.");

  if (method === "exact") {
    const shares = inputs.map((input) => ({ participantId: input.participantId, inputUnits: input.value ?? 0, owedMinor: input.value ?? 0 }));
    if (shares.some((share) => !Number.isSafeInteger(share.owedMinor) || share.owedMinor < 0)) throw new Error("Chaque montant exact doit être un nombre entier de centimes.");
    if (shares.reduce((sum, share) => sum + share.owedMinor, 0) !== totalMinor) throw new Error("Les montants exacts doivent correspondre au total.");
    return shares;
  }

  const units = inputs.map((input) => method === "equal" ? 1 : input.value ?? 0);
  if (units.some((unit) => !Number.isSafeInteger(unit) || unit < 0)) throw new Error("Les parts doivent être des nombres entiers positifs.");
  const unitTotal = units.reduce((sum, unit) => sum + unit, 0);
  if (unitTotal <= 0) throw new Error("La somme des parts doit être positive.");
  if (method === "percentage" && unitTotal !== 10_000) throw new Error("Les pourcentages doivent totaliser 100 % (10 000 points de base).");

  const provisional = inputs.map((input, index) => {
    const numerator = totalMinor * units[index];
    return {
      participantId: input.participantId,
      inputUnits: units[index],
      owedMinor: Math.floor(numerator / unitTotal),
      remainder: numerator % unitTotal,
      order: index,
    };
  });

  let centsLeft = totalMinor - provisional.reduce((sum, share) => sum + share.owedMinor, 0);
  for (const share of [...provisional].sort((a, b) => b.remainder - a.remainder || a.order - b.order)) {
    if (centsLeft-- <= 0) break;
    share.owedMinor += 1;
  }

  return provisional.map(({ participantId, inputUnits, owedMinor }) => ({ participantId, inputUnits, owedMinor }));
}
