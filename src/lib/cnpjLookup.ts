// src/lib/cnpjLookup.ts
//
// Traduz a resposta das consultas públicas de CNPJ para um formato único. Funções puras, com testes.
// Cada provedor tem seus nomes de campo; aqui fica tudo isolado, então trocar de provedor não mexe no resto.
// Defensivo: qualquer campo que falte vira null (nunca estoura erro por causa de dado de terceiros).

export type CnpjInfo = {
  cnpj: string;
  legalName: string; // razão social
  tradeName: string | null; // nome fantasia
  statusText: string; // situação cadastral como veio ("Ativa", "BAIXADA"...)
  active: boolean;
  city: string | null;
  state: string | null;
};

const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {});
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

const isActive = (status: string) => status.trim().toLowerCase() === "ativa";

/** publica.cnpj.ws/cnpj/{cnpj} — aceita CNPJ numérico e alfanumérico. */
export function mapCnpjWs(json: unknown): CnpjInfo | null {
  const root = obj(json);
  const est = obj(root.estabelecimento);
  const legalName = str(root.razao_social);
  const cnpj = str(est.cnpj);
  if (!legalName || !cnpj) return null;
  const statusText = str(est.situacao_cadastral) ?? "Desconhecida";
  return {
    cnpj: cnpj.toUpperCase(),
    legalName,
    tradeName: str(est.nome_fantasia),
    statusText,
    active: isActive(statusText),
    city: str(obj(est.cidade).nome),
    state: str(obj(est.estado).sigla),
  };
}

/** brasilapi.com.br/api/cnpj/v1/{cnpj} (campos conforme a documentação pública; confirmar no teste real). */
export function mapBrasilApi(json: unknown): CnpjInfo | null {
  const root = obj(json);
  const legalName = str(root.razao_social);
  const cnpj = str(root.cnpj);
  if (!legalName || !cnpj) return null;
  const statusText = str(root.descricao_situacao_cadastral) ?? "Desconhecida";
  return {
    cnpj: cnpj.toUpperCase(),
    legalName,
    tradeName: str(root.nome_fantasia),
    statusText,
    active: isActive(statusText),
    city: str(root.municipio),
    state: str(root.uf),
  };
}

const LOWER_WORDS = new Set(["de", "da", "do", "das", "dos", "e", "em", "no", "na", "nos", "nas", "a", "o", "para", "por", "com"]);
const KEEP_UPPER = new Set(["ltda", "me", "epp", "eireli", "mei", "s/a", "sa", "apae", "ong", "cnpj"]);

/** "ASSOCIACAO DOS AMIGOS DA PAROQUIA LTDA" → "Associacao dos Amigos da Paroquia LTDA" (a Receita manda tudo em maiúsculas). */
export function titleCaseName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => {
      if (KEEP_UPPER.has(w)) return w.toUpperCase();
      if (i > 0 && LOWER_WORDS.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}
