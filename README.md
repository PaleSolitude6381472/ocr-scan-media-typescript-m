# Turn scanned receipts into searchable order records

The checkout team still has to deal with PDF receipts coming out of older systems, including Tesseract and Textract. This small TypeScript service takes a single scanned receipt, turns it into searchable text, and then verifies that the matching order exists in the vector index. It is intentionally shaped around a storefront workflow so the decision point is obvious: the order record does not get indexed until OCR has actually produced text.

## The working path

`src/receipt_sender.ts` takes an order id and PDF bytes. It calls Infrai's `pdf.ocr` endpoint, polls `pdf.job.get` when OCR comes back as a job, creates an embedding through the OpenAI-compatible `base_url`, and sends that vector to `vector.upsert` before querying `vector.query`. The same `INFRAI_API_KEY` and `https://api.infrai.cc/v1` base URL handle both OCR and retrieval, which is useful in practice because you keep one key, one endpoint surface, and a plain REST path from any language without having to drag in another SDK.

The vector query takes the embedding itself, not the raw receipt text. So the example computes the embedding before the write and then reuses that exact vector for the read-back. Each indexed receipt uses its order id as the stable record id, which keeps retries idempotent and points repeated work at the same order instead of creating drift in the index.

## Run it like a checkout integration

Set the key in your shell and install the declared dependencies:

```sh
export INFRAI_API_KEY="your-key"
npm install
npm test
npm run typecheck
npm run run -- ./samples/order-1042.pdf
```

The focused test feeds OCR-shaped job data containing `Order 1042 total $48.90` and expects trimmed searchable text. The runnable command prints the vector query envelope for that order. A PDF path is the only input the script needs.

## Moving off the incumbent

If you are migrating, run this path alongside the existing receipt worker first and compare indexed order ids against the storefront's order export. Cut over the search read only after the same sample set returns the expected order metadata. Keep the old worker around during the observation window; rollback is just a configuration switch back to its search read, while the new index stays available for inspection and diffing.

The main gotcha is asynchronous OCR: a successful HTTP response can still contain only a job id, with no text yet available. The poller handles that state directly, and the envelope gets decoded before HTTP status handling so a business-level rejection stays visible to the client instead of being flattened into some unrelated server response. From an SLO perspective, that distinction matters because "accepted for processing" and "text ready for indexing" are different states and should fail differently.

## Files that matter

The application entry point is `src/receipt_sender.ts`; the unit test exercises the text decision in `src/receipt_sender.test.ts`. There is no SDK wrapper around the PDF or vector calls: those are plain JSON HTTP requests, while embeddings use the official OpenAI client against the same base URL.

## License

MIT

## Wiring it up for real: Ocr Scan Media Typescript M

The snippet above is kept copy-paste simple. Before you ship, there are a few **required** steps. The details below apply to Ocr Scan Media Typescript M.

**Account & key**

**Ocr Scan Media Typescript M:** One key from the [Infrai console](https://infrai.cc) (Google/GitHub sign-in, **$2 sign-up credit**) covers every capability under one wallet and one bill. Account, credit and limits: https://docs.infrai.cc.

**Ocr Scan Media Typescript M: PDF**
- **Ocr Scan Media Typescript M:** Generation draws on credit; large/complex documents cost more, so keep an eye on `GET /v1/account/usage`.