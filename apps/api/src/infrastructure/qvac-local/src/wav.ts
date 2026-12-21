/**
 * Codifica muestras PCM mono de 16 bits (o flotantes normalizadas en [-1, 1])
 * a un contenedor WAV RIFF estándar sin requerir FFmpeg externo.
 */
export function encodePcmToWav(
  samples: readonly number[] | Int16Array | Float32Array,
  sampleRate = 24000,
): Buffer {
  const safeRate =
    Number.isInteger(sampleRate) && sampleRate >= 8000 && sampleRate <= 96000
      ? sampleRate
      : 24000;
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16); // Subchunk1Size (PCM)
  buffer.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  buffer.writeUInt16LE(1, 22); // NumChannels = 1 (mono)
  buffer.writeUInt32LE(safeRate, 24);
  buffer.writeUInt32LE(safeRate * 2, 28); // ByteRate
  buffer.writeUInt16LE(2, 32); // BlockAlign
  buffer.writeUInt16LE(16, 34); // BitsPerSample
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataSize, 40);

  const isFloatInput =
    samples instanceof Float32Array ||
    (numSamples > 0 &&
      !(samples instanceof Int16Array) &&
      Math.abs(samples[0] ?? 0) <= 1 &&
      samples.some((v) => !Number.isInteger(v)));

  for (let i = 0; i < numSamples; i++) {
    const raw = samples[i] ?? 0;
    const scaled = isFloatInput
      ? Math.round(Math.max(-1, Math.min(1, raw)) * 32767)
      : Math.round(Math.max(-32768, Math.min(32767, raw)));
    buffer.writeInt16LE(scaled, 44 + i * 2);
  }

  return buffer;
}
