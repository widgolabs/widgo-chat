/**
 * Decodes a byte stream as UTF-8, keeping multi-byte characters that are split
 * across chunks intact. Cancelling the consumer cancels the underlying stream.
 */
export async function* readText(body: ReadableStream<Uint8Array>): AsyncIterable<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      if (text !== "") yield text;
    }
    // Flush any bytes the decoder was holding on to.
    const tail = decoder.decode();
    if (tail !== "") yield tail;
  } finally {
    // An errored stream rejects the cancel with that same error; the read
    // error is the one that matters and is already propagating.
    await reader.cancel().catch(() => undefined);
  }
}
