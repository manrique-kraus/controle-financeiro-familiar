import type { PGlite } from '@electric-sql/pglite';
export const CHAVE_USO: string;
export const CHAVE_ADMIN: string;
export const resumo: (chave: string) => string;
// O corpo vem do banco, em JSON livre.
export function criarBanco(opcoes?: { familia?: boolean }): Promise<{ db: PGlite; rpc: (nome: string, corpo: Record<string, unknown>, ip?: string) => Promise<{ status: number; corpo: any }> }>;
