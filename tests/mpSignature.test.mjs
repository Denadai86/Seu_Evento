// tests/mpSignature.test.mjs
// Testes da conferência de assinatura do webhook do Mercado Pago. Rodar:  pnpm test
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { buildManifest, parseSignatureHeader, verifyMpSignature } from "../src/lib/mpSignature.ts";

const SECRET = "segredo-de-teste-123";
const sign = (manifest, secret = SECRET) => createHmac("sha256", secret).update(manifest).digest("hex");

function signed({ dataId = "123456789", requestId = "req-abc", ts = "1704908010", secret = SECRET } = {}) {
  const v1 = sign(buildManifest({ dataId, requestId, ts }), secret);
  return { xSignature: `ts=${ts},v1=${v1}`, xRequestId: requestId, dataId, secret: SECRET };
}

test("o texto assinado segue o formato id;request-id;ts", () => {
  assert.equal(buildManifest({ dataId: "123", requestId: "r1", ts: "99" }), "id:123;request-id:r1;ts:99;");
});

test("data.id alfanumérico vai em minúsculas; numérico não muda", () => {
  assert.equal(buildManifest({ dataId: "ABC123", requestId: "r", ts: "1" }), "id:abc123;request-id:r;ts:1;");
  assert.equal(buildManifest({ dataId: "987", requestId: "r", ts: "1" }), "id:987;request-id:r;ts:1;");
});

test("valores ausentes são omitidos do texto", () => {
  assert.equal(buildManifest({ dataId: "", requestId: "r", ts: "1" }), "request-id:r;ts:1;");
  assert.equal(buildManifest({ dataId: "5", requestId: null, ts: "1" }), "id:5;ts:1;");
  assert.equal(buildManifest({ ts: "1" }), "ts:1;");
});

test("lê o cabeçalho x-signature (e rejeita os malformados)", () => {
  assert.deepEqual(parseSignatureHeader("ts=1704908010,v1=abc"), { ts: "1704908010", v1: "abc" });
  assert.deepEqual(parseSignatureHeader(" ts=1 , v1=zz "), { ts: "1", v1: "zz" });
  for (const bad of [null, undefined, "", "abc", "ts=1", "v1=abc", "ts=,v1="]) assert.equal(parseSignatureHeader(bad), null, String(bad));
});

test("assinatura correta passa", () => {
  assert.deepEqual(verifyMpSignature(signed()), { ok: true });
});

test("assinatura correta passa mesmo sem request-id ou com data.id alfanumérico em maiúsculas", () => {
  assert.equal(verifyMpSignature({ ...signed({ requestId: "" }), xRequestId: "" }).ok, true);
  assert.equal(verifyMpSignature({ ...signed({ dataId: "ORD01ABC" }), dataId: "ORD01ABC" }).ok, true);
});

test("SEGURANÇA: segredo errado, data.id adulterado ou request-id trocado NÃO passam", () => {
  assert.equal(verifyMpSignature({ ...signed({ secret: "outro-segredo" }) }).ok, false);
  assert.equal(verifyMpSignature({ ...signed(), dataId: "999999999" }).ok, false);
  assert.equal(verifyMpSignature({ ...signed(), xRequestId: "req-outro" }).ok, false);
});

test("SEGURANÇA: ts adulterado no cabeçalho NÃO passa", () => {
  const s = signed();
  assert.equal(verifyMpSignature({ ...s, xSignature: s.xSignature.replace("ts=1704908010", "ts=1704908011") }).ok, false);
});

test("sem cabeçalho, sem segredo ou com v1 de tamanho errado: recusa sem estourar erro", () => {
  assert.equal(verifyMpSignature({ ...signed(), xSignature: null }).ok, false);
  assert.equal(verifyMpSignature({ ...signed(), secret: "" }).ok, false);
  assert.equal(verifyMpSignature({ ...signed(), secret: undefined }).ok, false);
  assert.equal(verifyMpSignature({ ...signed(), xSignature: "ts=1704908010,v1=abc" }).ok, false);
});

test("a recusa diz o motivo (para o log)", () => {
  assert.match(verifyMpSignature({ ...signed(), xSignature: null }).reason, /x-signature/);
  assert.match(verifyMpSignature({ ...signed(), dataId: "1" }).reason, /não confere/);
  assert.match(verifyMpSignature({ ...signed(), secret: "" }).reason, /segredo/);
});

test("maiúsculas no v1 não atrapalham (hexadecimal é o mesmo)", () => {
  const s = signed();
  const upper = s.xSignature.replace(/v1=(.*)$/, (_, h) => `v1=${h.toUpperCase()}`);
  assert.equal(verifyMpSignature({ ...s, xSignature: upper }).ok, true);
});
