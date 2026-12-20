export interface ProfileOptions {
  readonly period: number;
  readonly stride: number;
  readonly moduli: readonly number[];
}
export interface ResidueProfile {
  remainingCount: number;
  maxima: number[];
  scaledMaxima: number[];
}
export interface DeletionProfile {
  period: number;
  stride: number;
  moduli: number[];
  residues: ResidueProfile[];
}
export const LIMITS: Readonly<{
  maxPositions: number;
  maxStride: number;
  maxModuli: number;
  maxOutputCells: number;
  maxPositionModulusPairs: number;
}>;
export function profileAfterResidueDeletion(
  positions: readonly number[],
  options: ProfileOptions
): DeletionProfile;
