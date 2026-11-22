import OpenAI from "openai";
import { readFile } from "node:fs/promises";
import { z } from "zod";

const { base_url: baseUrl } = { base_url: "https://api.infrai.cc/v1" };

type Envelope<T> = { ok: boolean; data?: T; error?: { code?: string; message?: string }; metadata?: unknown };
type OcrResult = { job_id?: string; text?: string };
type JobResult = { status?: string; text?: string; result?: { text?: string } };
type VectorQueryResult = { matches?: Array<{ id?: string; score?: number; metadata?: Record<string, string> }> };
const ocrBody = z.object({ pdf: z.string(), lang: z.string(), quality: z.string() });
const upsertBody = z.object({ collection: z.string(), vectors: z.array(z.object({ id: z.string(), values: z.array(z.number()), metadata: z.record(z.string()) })) });
const queryBody = z.object({ collection: z.string(), embedding: z.array(z.number()), top_k: z.number(), filter: z.record(z.string()), include_metadata: z.boolean() });

export class InfraiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, method: "POST" | "GET", body?: Record<string, unknown>): Promise<T> {
  const apiKey = process.env.INFRAI_API_KEY;
  if (!apiKey) throw new Error("INFRAI_API_KEY is required");
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: method === "POST" ? JSON.stringify(body ?? {}) : undefined
    });
    const envelope = await response.json() as Envelope<T>;
    if (!envelope.ok) {
      if (response.status === 429 && attempt < 3) {
        const retryAfter = Number(response.headers.get("retry-after"));
        const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 250 * 2 ** attempt;
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw new InfraiError(envelope.error?.code ?? "REQUEST_REJECTED", envelope.error?.message ?? "Request rejected", response.status);
    }
    if (response.status >= 500) throw new Error(`Infrai transport status ${response.status}`);
    return envelope.data as T;
  }
  throw new Error("Request retry budget exhausted");
}

export function chooseSearchableText(result: JobResult): string {
  const text = result.text ?? result.result?.text ?? "";
  return text.trim();
}

async function pollOcr(jobId: string): Promise<string> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const job = await request<JobResult>(`/pdf/job/get/${encodeURIComponent(jobId)}`, "GET");
    const text = chooseSearchableText(job);
    if (text) return text;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("OCR job did not produce text in the polling window");
}

export async function indexReceipt(orderId: string, pdf: Buffer): Promise<VectorQueryResult> {
  const ocrPayload = ocrBody.parse({
    pdf: pdf.toString("base64"), lang: "eng", quality: "quality"
  });
  const ocr = await request<OcrResult>("/pdf/ocr", "POST", ocrPayload);
  const text = ocr.text ?? (ocr.job_id ? await pollOcr(ocr.job_id) : "");
  if (!text) throw new Error("OCR returned no searchable text");

  const apiKey = process.env.INFRAI_API_KEY;
  if (!apiKey) throw new Error("INFRAI_API_KEY is required");
  const openai = new OpenAI({ apiKey, baseURL: baseUrl });
  const embedding = await openai.embeddings.create({ model: "text-embedding-3-small", input: text });
  const vector = embedding.data[0]?.embedding;
  if (!vector) throw new Error("Embedding response did not include a vector");

  const upsertPayload = upsertBody.parse({
    collection: "storefront-receipts", vectors: [{ id: `order-${orderId}`, values: vector, metadata: { order_id: orderId, text } }]
  });
  await request("/vector/upsert", "POST", upsertPayload);
  const queryPayload = queryBody.parse({
    collection: "storefront-receipts", embedding: vector, top_k: 3, filter: { order_id: orderId }, include_metadata: true
  });
  return request<VectorQueryResult>("/vector/query", "POST", queryPayload);
}

const pdfPath = process.argv[2];
if (pdfPath) {
  const result = await indexReceipt("order-1042", await readFile(pdfPath));
  console.log(JSON.stringify(result, null, 2));
}
