import { Transform } from 'node:stream';
import { parse as csvParse } from 'csv-parse';

/**
 * Creates a streaming parser for either CSV (via `csv-parse`) or NDJSON/JSONL
 * (custom line-buffered Transform stream). Emits `{ rowNumber, raw }` objects
 * with full Node.js backpressure support and constant memory footprint.
 */
export function createSeatManifestParser(format) {
  if (format === 'csv') {
    let rowNumber = 1; // header is row 1
    const csvStream = csvParse({
      columns: true,
      skip_empty_lines: true,
      trim: true,
      relax_column_count: true,
    });

    const rowNumberWrapper = new Transform({
      objectMode: true,
      transform(record, _encoding, callback) {
        rowNumber += 1;
        callback(null, { rowNumber, raw: record });
      },
    });

    csvStream.pipe(rowNumberWrapper);
    csvStream.on('error', (err) => rowNumberWrapper.destroy(err));
    return { input: csvStream, output: rowNumberWrapper };
  }

  // Custom line-buffered NDJSON Transform stream
  let buffer = '';
  let rowNumber = 0;

  const ndjsonTransform = new Transform({
    readableObjectMode: true,
    writableObjectMode: false,
    transform(chunk, _encoding, callback) {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        rowNumber += 1;
        try {
          this.push({ rowNumber, raw: JSON.parse(trimmed) });
        } catch (err) {
          this.push({
            rowNumber,
            raw: { __parseError: err.message, __rawLine: trimmed.slice(0, 300) },
          });
        }
      }
      callback();
    },
    flush(callback) {
      const trimmed = buffer.trim();
      if (trimmed) {
        rowNumber += 1;
        try {
          this.push({ rowNumber, raw: JSON.parse(trimmed) });
        } catch (err) {
          this.push({
            rowNumber,
            raw: { __parseError: err.message, __rawLine: trimmed.slice(0, 300) },
          });
        }
      }
      callback();
    },
  });

  return { input: ndjsonTransform, output: ndjsonTransform };
}
