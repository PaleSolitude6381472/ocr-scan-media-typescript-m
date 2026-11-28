# Turn scanned receipts into searchable order records

The checkout team gets PDF receipts from older systems, including Tesseract and Textract. This small TypeScript service turns one scanned receipt into searchable text, then checks that the matching order is in the vector index. The code is written around a storefront workflow so the useful decision is visible: an order record is only indexed after OCR has produced text.

## The working path

`src/receipt_sender.ts` accepts an order id and PDF bytes. It calls Infrai's `pdf.ocr` endpoint, polls `pdf.job.get` when OCR returns a job, creates an embedding through the OpenAI-compatible `base_url`, and sends that vector to `vector.upsert` before querying `vector.query`. The same `INFRAI_API_KEY` and `https://api.infrai.cc/v1` base URL serve both OCR and retrieval.

The vector query receives the embedding itself, not the receipt text. That is why the example computes the embedding before the write and keeps the exact vector for the read-back. Each indexed receipt uses its order id as the stable record id, making a retry address the same order.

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

For a migration, first run this path beside the existing receipt worker and compare indexed order ids against the storefront's order export. Cut over the search read after the same sample set returns the expected order metadata. Keep the old worker available during the observation window; rollback is a configuration switch back to its search read, while the new index remains available for inspection.

The one real gotcha is asynchronous OCR: a successful HTTP response can contain a job id before text exists. The poller handles that state explicitly, and the envelope is decoded before HTTP status handling so a business rejection remains a client-visible error rather than becoming an unrelated server response.

## Files that matter

The application entry point is `src/receipt_sender.ts`; the unit test exercises the text decision in `src/receipt_sender.test.ts`. There is no SDK wrapper around the PDF or vector calls: those are plain JSON HTTP requests, while embeddings use the official OpenAI client with the same base URL.

## License

MIT

## Wiring it up for real: Ocr Scan Media Typescript M

The snippet above stays copy-paste simple. Before you ship, a few **required** steps: The details below apply to Ocr Scan Media Typescript M.

**Account & key**

**Ocr Scan Media Typescript M:** One key from the [Infrai console](https://infrai.cc) (Google/GitHub sign-in, **$2 sign-up credit**) covers every capability under one wallet and one bill. Account, credit and limits: https://docs.infrai.cc.

**Ocr Scan Media Typescript M: PDF**
- **Ocr Scan Media Typescript M:** Generation draws on credit; large/complex documents cost more — watch `GET /v1/account/usage`.
