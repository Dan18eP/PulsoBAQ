import { execFile } from "node:child_process";

const MAX_PCM_BYTES = 16 * 1024 * 1024;

export function decodeSpeechAudio(audio: Uint8Array, ffmpeg = "ffmpeg"): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // QVAC treats audio buffers as raw PCM. Decode containers through pipes.
    const decoder = execFile(
      ffmpeg,
      [
        "-nostdin", "-hide_banner", "-loglevel", "error",
        "-protocol_whitelist", "pipe",
        "-format_whitelist", "ogg,matroska,webm,wav", "-i", "pipe:0",
        "-map", "0:a:0", "-ac", "1", "-ar", "16000",
        "-c:a", "pcm_s16le", "-f", "s16le", "pipe:1",
      ],
      { encoding: "buffer", maxBuffer: MAX_PCM_BYTES, timeout: 20_000, windowsHide: true },
      (error, pcm) => {
        if (error || pcm.length === 0) {
          reject(new Error("No se pudo decodificar el audio para Whisper.", { cause: error }));
          return;
        }
        resolve(pcm);
      },
    );
    decoder.stdin?.on("error", () => {
      // execFile reports process failures and timeouts when the pipe closes.
    });
    decoder.stdin?.end(audio);
  });
}
