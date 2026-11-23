import type { Gender, TestCase } from '../types/testPlan';

export const TARGET_SAMPLE_RATE = 16000;
export const TARGET_CHANNELS = 1;

export const ELEVENLABS_VOICE_IDS: Record<string, string> = {
  'George (Male)': 'JBFqnCBsd6RMkjVDRZzb',
  'Adam (Male)': 'pNInz6obpgDQGcFmaJgB',
  'Sarah (Female)': 'EXAVITQu4vr4xnSDxMaL',
};

export function resolveElevenLabsVoiceId(
  voiceLabel: string | null,
  gender: Gender
): string {
  if (voiceLabel) {
    if (voiceLabel in ELEVENLABS_VOICE_IDS) {
      return ELEVENLABS_VOICE_IDS[voiceLabel];
    }
    const normalized = voiceLabel.trim().toLowerCase();
    for (const [label, id] of Object.entries(ELEVENLABS_VOICE_IDS)) {
      if (label.toLowerCase() === normalized || normalized.includes(label.split(' ')[0].toLowerCase())) {
        return id;
      }
    }
  }
  return gender === 'female'
    ? ELEVENLABS_VOICE_IDS['Sarah (Female)']
    : ELEVENLABS_VOICE_IDS['George (Male)'];
}

export interface StandardizedAudioResult {
  wavBlob: Blob;
  durationSeconds: number;
  sampleRate: number;
  channels: number;
  codec: 'pcm_s16le';
}

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Encodes a mono Float32Array into a strict 44-byte RIFF/WAVE header + 16-bit
 * signed little-endian PCM (pcm_s16le) Blob with zero metadata chunks.
 */
export function encodePcm16MonoWav(
  samples: Float32Array,
  sampleRate: number = TARGET_SAMPLE_RATE
): Blob {
  const numChannels = TARGET_CHANNELS;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * bytesPerSample;
  const headerSize = 44;

  const buffer = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(buffer);

  // RIFF chunk descriptor (12 bytes)
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');

  // fmt sub-chunk (24 bytes)
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM subchunk1 size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data sub-chunk (8-byte header + PCM payload; zero INFO/LIST metadata chunks)
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Decodes any browser-supported audio ArrayBuffer (MP3, WAV, M4A) with AudioContext,
 * resamples and downmixes to 16,000 Hz Mono via OfflineAudioContext, and encodes
 * a clean 16-bit signed PCM WAV with a 44-byte header and zero metadata.
 */
export async function standardizeAudioTo16kMonoWav(
  inputBuffer: ArrayBuffer
): Promise<StandardizedAudioResult> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }

  const decodeCtx = new AudioCtx();
  try {
    // Clone buffer because decodeAudioData detaches its input ArrayBuffer
    const decoded = await decodeCtx.decodeAudioData(inputBuffer.slice(0));
    const duration = decoded.duration;
    const frameCount = Math.max(1, Math.ceil(duration * TARGET_SAMPLE_RATE));

    const offlineCtx = new OfflineAudioContext(
      TARGET_CHANNELS,
      frameCount,
      TARGET_SAMPLE_RATE
    );
    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0);

    const rendered = await offlineCtx.startRendering();
    const monoSamples = rendered.getChannelData(0);
    const wavBlob = encodePcm16MonoWav(monoSamples, TARGET_SAMPLE_RATE);

    return {
      wavBlob,
      durationSeconds: rendered.length / TARGET_SAMPLE_RATE,
      sampleRate: TARGET_SAMPLE_RATE,
      channels: TARGET_CHANNELS,
      codec: 'pcm_s16le',
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to decode audio file.';
    throw new Error(`Audio standardization failed: ${msg}`);
  } finally {
    await decodeCtx.close().catch(() => {
      // Ignore close errors
    });
  }
}

export async function synthesizeElevenLabsAudio(
  testCase: TestCase,
  apiKey: string
): Promise<StandardizedAudioResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Enter an ElevenLabs API key in Settings to synthesize live TTS.');
  }

  const voiceId = resolveElevenLabsVoiceId(testCase.voice_label, testCase.gender);
  const modelId = testCase.tts_model || 'eleven_v4';
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(
    voiceId
  )}?output_format=mp3_44100_128`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
      'xi-api-key': trimmedKey,
    },
    body: JSON.stringify({
      text: testCase.script,
      model_id: modelId,
    }),
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const errJson = (await response.json()) as {
        detail?: { message?: string; status?: string } | string;
      };
      if (typeof errJson.detail === 'string') {
        detail = errJson.detail;
      } else if (errJson.detail?.message) {
        detail = errJson.detail.message;
      }
    } catch {
      // Fallback to status text
      if (response.statusText) detail = `${response.status} ${response.statusText}`;
    }

    if (response.status === 401) {
      throw new Error(`ElevenLabs rejected the API key (${detail}). Check Settings / API Key.`);
    }
    throw new Error(`ElevenLabs TTS failed (${detail}).`);
  }

  const mp3Buffer = await response.arrayBuffer();
  if (mp3Buffer.byteLength === 0) {
    throw new Error('ElevenLabs returned an empty audio response.');
  }

  return standardizeAudioTo16kMonoWav(mp3Buffer);
}
